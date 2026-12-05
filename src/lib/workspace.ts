import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/db";
import { member, organization } from "@/db/schema";
import { getAuth } from "./auth";
import { hasMinRole, type WorkspaceRole } from "./rbac";

export interface WorkspaceContext {
  userId: string;
  userEmail: string;
  userName: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  role: WorkspaceRole;
}

export class UnauthorizedError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Insufficient workspace permissions") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Resolves the authenticated user and active workspace from request headers.
 * If the user has no activeOrganizationId on their session, falls back to their
 * first workspace membership.
 */
export async function getWorkspaceContext(): Promise<WorkspaceContext | null> {
  const reqHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: reqHeaders });
  if (!session?.user) return null;

  const db = getDb();
  const activeOrgId = session.session.activeOrganizationId;

  const rows = await db
    .select({
      workspaceId: organization.id,
      workspaceName: organization.name,
      workspaceSlug: organization.slug,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      activeOrgId
        ? and(eq(member.userId, session.user.id), eq(member.organizationId, activeOrgId))
        : eq(member.userId, session.user.id),
    )
    .limit(1);

  const match = rows[0];
  if (!match) return null;

  return {
    userId: session.user.id,
    userEmail: session.user.email,
    userName: session.user.name,
    workspaceId: match.workspaceId,
    workspaceName: match.workspaceName,
    workspaceSlug: match.workspaceSlug,
    role: match.role as WorkspaceRole,
  };
}

/**
 * Requires an authenticated workspace member with at least `minRole`.
 */
export async function requireWorkspaceRole(
  minRole: WorkspaceRole = "viewer",
): Promise<WorkspaceContext> {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    throw new UnauthorizedError();
  }
  if (!hasMinRole(ctx.role, minRole)) {
    throw new ForbiddenError(`Requires ${minRole} role or higher`);
  }
  return ctx;
}
