import { describe, expect, it } from "vitest";
import {
  canDeleteWorkspace,
  canEditContacts,
  canManageChannels,
  canManageMembers,
  canSendMessages,
  hasMinRole,
  roleRank,
} from "./rbac";

describe("rbac", () => {
  it("ranks roles monotonically from viewer to owner", () => {
    expect(roleRank("viewer")).toBeLessThan(roleRank("agent"));
    expect(roleRank("agent")).toBeLessThan(roleRank("admin"));
    expect(roleRank("admin")).toBeLessThan(roleRank("owner"));
    expect(roleRank("unknown")).toBe(0);
    expect(roleRank(null)).toBe(0);
  });

  it("enforces minimum role capabilities", () => {
    expect(hasMinRole("viewer", "viewer")).toBe(true);
    expect(hasMinRole("viewer", "agent")).toBe(false);

    expect(canSendMessages("viewer")).toBe(false);
    expect(canSendMessages("agent")).toBe(true);
    expect(canEditContacts("agent")).toBe(true);

    expect(canManageChannels("agent")).toBe(false);
    expect(canManageChannels("admin")).toBe(true);
    expect(canManageMembers("admin")).toBe(true);

    expect(canDeleteWorkspace("admin")).toBe(false);
    expect(canDeleteWorkspace("owner")).toBe(true);
  });
});
