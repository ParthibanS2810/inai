export const WORKSPACE_ROLES = ["viewer", "agent", "admin", "owner"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

const ROLE_RANK: Record<WorkspaceRole, number> = {
  viewer: 1,
  agent: 2,
  admin: 3,
  owner: 4,
};

export function isWorkspaceRole(value: string): value is WorkspaceRole {
  return (WORKSPACE_ROLES as readonly string[]).includes(value);
}

export function roleRank(role: string | null | undefined): number {
  if (!role || !isWorkspaceRole(role)) return 0;
  return ROLE_RANK[role];
}

export function hasMinRole(
  currentRole: string | null | undefined,
  requiredRole: WorkspaceRole,
): boolean {
  return roleRank(currentRole) >= ROLE_RANK[requiredRole];
}

export const canSendMessages = (role: string | null | undefined) => hasMinRole(role, "agent");
export const canEditContacts = (role: string | null | undefined) => hasMinRole(role, "agent");
export const canManageChannels = (role: string | null | undefined) => hasMinRole(role, "admin");
export const canManageMembers = (role: string | null | undefined) => hasMinRole(role, "admin");
export const canDeleteWorkspace = (role: string | null | undefined) => hasMinRole(role, "owner");
