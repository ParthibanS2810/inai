import { describe, expect, it } from "vitest";
import { computeBroadcastSchedule, deduplicateRecipients } from "./broadcasts";

describe("computeBroadcastSchedule", () => {
  const now = new Date("2026-12-15T18:00:00.000Z").getTime();

  it("defaults to immediate queued when scheduledAt is omitted", () => {
    expect(computeBroadcastSchedule(undefined, now)).toEqual({
      scheduledAt: null,
      delayMs: 0,
      initialStatus: "queued",
    });
  });

  it("computes delayMs and scheduled status for future timestamps", () => {
    const future = "2026-12-15T18:15:00.000Z";
    const result = computeBroadcastSchedule(future, now);
    expect(result.initialStatus).toBe("scheduled");
    expect(result.delayMs).toBe(15 * 60 * 1000);
    expect(result.scheduledAt?.toISOString()).toBe(future);
  });

  it("throws on invalid or past timestamps", () => {
    expect(() => computeBroadcastSchedule("not-a-date", now)).toThrow("Invalid scheduledAt");
    expect(() => computeBroadcastSchedule("2026-12-15T17:50:00.000Z", now)).toThrow(
      "scheduledAt must be in the future",
    );
  });
});

describe("deduplicateRecipients", () => {
  it("deduplicates by phone and preserves non-null contactId", () => {
    const result = deduplicateRecipients([
      { contactId: null, phone: "+919876543210" },
      { contactId: "c1", phone: "+919876543210" },
      { contactId: "c2", phone: "+919876543211" },
      { contactId: "c3", phone: "" },
    ]);
    expect(result).toEqual([
      { contactId: "c1", phone: "+919876543210" },
      { contactId: "c2", phone: "+919876543211" },
    ]);
  });
});
