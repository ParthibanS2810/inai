import { z } from "zod";

export interface McpConfig {
  baseUrl: string;
  apiKey: string;
  enableWrites: boolean;
  timeoutMs: number;
}

const configSchema = z.object({
  INAI_BASE_URL: z.string().url().default("http://localhost:3000"),
  INAI_API_KEY: z.string().startsWith("inai_live_", "INAI_API_KEY must start with inai_live_"),
  INAI_ENABLE_WRITES: z.string().optional().default("false"),
  INAI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
});

/**
 * Loads MCP server config and enforces HTTPS for non-local hosts so bearer
 * API keys are never transmitted in cleartext over public networks.
 */
export function loadMcpConfig(env: Record<string, string | undefined> = process.env): McpConfig {
  const parsed = configSchema.parse(env);
  const url = new URL(parsed.INAI_BASE_URL);
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";

  if (url.protocol !== "https:" && !isLocal) {
    throw new Error("INAI_BASE_URL must use https:// for non-local hosts");
  }

  return {
    baseUrl: parsed.INAI_BASE_URL.replace(/\/$/, ""),
    apiKey: parsed.INAI_API_KEY,
    enableWrites: parsed.INAI_ENABLE_WRITES.toLowerCase() === "true",
    timeoutMs: parsed.INAI_TIMEOUT_MS,
  };
}
