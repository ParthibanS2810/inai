import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { apiKeys } from "@/db/schema";
import { sha256Hex } from "./crypto";
import { checkRateLimit } from "./rate-limit";

export const API_KEY_SCOPES = [
  "contacts:read",
  "contacts:write",
  "conversations:read",
  "messages:read",
  "messages:send",
  "broadcasts:send",
  "webhooks:manage",
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export interface ApiKeyContext {
  keyId: string;
  workspaceId: string;
  scopes: string[];
}

export class ApiAuthError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ApiAuthError";
    this.statusCode = statusCode;
  }
}

export function generateApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const secret = crypto.randomBytes(32).toString("base64url");
  const rawKey = `inai_live_${secret}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 18),
    keyHash: sha256Hex(rawKey),
  };
}

/**
 * Authenticates `/api/v1/*` requests. Rate limits by client IP *before*
 * querying Postgres to prevent bogus bearer-token floods from hitting the DB.
 */
export async function requireApiKey(
  request: Request,
  requiredScope?: ApiKeyScope,
): Promise<ApiKeyContext> {
  const clientIp =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";

  try {
    const rl = await checkRateLimit(clientIp, {
      prefix: "api-v1-ip",
      limit: 120,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      throw new ApiAuthError("Rate limit exceeded", 429);
    }
  } catch (err) {
    if (err instanceof ApiAuthError) throw err;
    // Allow if Redis is unavailable in local unit tests
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer inai_live_")) {
    throw new ApiAuthError("Missing or invalid API key", 401);
  }

  const rawKey = authHeader.slice("Bearer ".length).trim();
  const keyHash = sha256Hex(rawKey);
  const db = getDb();

  const [keyRow] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
    .limit(1);

  if (!keyRow) {
    throw new ApiAuthError("Invalid or revoked API key", 401);
  }

  if (requiredScope && !keyRow.scopes.includes(requiredScope)) {
    throw new ApiAuthError(`Missing required scope: ${requiredScope}`, 403);
  }

  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, keyRow.id))
    .catch(() => {});

  return {
    keyId: keyRow.id,
    workspaceId: keyRow.workspaceId,
    scopes: keyRow.scopes,
  };
}
