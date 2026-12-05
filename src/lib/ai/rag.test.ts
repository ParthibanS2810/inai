import { describe, expect, it } from "vitest";
import { canTriggerAiAutoReply } from "./rag";

describe("AI auto-reply gating", () => {
  const base = {
    autoReplyEnabled: true,
    aiAutoReplyDisabled: false,
    assignedToUserId: null,
    aiReplyCount: 1,
    maxPerConversation: 5,
    inboundText: "What are your pricing plans?",
  };

  it("allows auto-reply when enabled, unassigned, and under cap", () => {
    expect(canTriggerAiAutoReply(base)).toBe(true);
  });

  it("blocks auto-reply when assigned, handed off, disabled, or at cap", () => {
    expect(canTriggerAiAutoReply({ ...base, autoReplyEnabled: false })).toBe(false);
    expect(canTriggerAiAutoReply({ ...base, aiAutoReplyDisabled: true })).toBe(false);
    expect(canTriggerAiAutoReply({ ...base, assignedToUserId: "user-1" })).toBe(false);
    expect(canTriggerAiAutoReply({ ...base, aiReplyCount: 5 })).toBe(false);
    expect(canTriggerAiAutoReply({ ...base, inboundText: "   " })).toBe(false);
  });
});
