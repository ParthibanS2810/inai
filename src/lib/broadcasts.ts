export interface BroadcastScheduleResult {
  scheduledAt: Date | null;
  delayMs: number;
  initialStatus: "queued" | "scheduled";
}

/**
 * Validates an optional ISO timestamp for scheduled broadcasts and computes
 * the BullMQ delay in milliseconds. Rejects past timestamps (> 60s old).
 */
export function computeBroadcastSchedule(
  scheduledAtIso: string | null | undefined,
  nowMs: number = Date.now(),
): BroadcastScheduleResult {
  if (!scheduledAtIso || !scheduledAtIso.trim()) {
    return { scheduledAt: null, delayMs: 0, initialStatus: "queued" };
  }

  const parsed = new Date(scheduledAtIso);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid scheduledAt timestamp");
  }

  const diffMs = parsed.getTime() - nowMs;
  if (diffMs < -60_000) {
    throw new Error("scheduledAt must be in the future");
  }

  if (diffMs <= 5_000) {
    return { scheduledAt: parsed, delayMs: 0, initialStatus: "queued" };
  }

  return { scheduledAt: parsed, delayMs: diffMs, initialStatus: "scheduled" };
}

export interface RecipientSeed {
  contactId: string | null;
  phone: string;
}

/**
 * Deduplicates broadcast recipients by normalized phone number while preserving
 * the first non-null contactId seen for each phone.
 */
export function deduplicateRecipients(rows: RecipientSeed[]): RecipientSeed[] {
  const byPhone = new Map<string, RecipientSeed>();
  for (const row of rows) {
    if (!row.phone) continue;
    const existing = byPhone.get(row.phone);
    if (!existing) {
      byPhone.set(row.phone, { contactId: row.contactId, phone: row.phone });
    } else if (!existing.contactId && row.contactId) {
      existing.contactId = row.contactId;
    }
  }
  return Array.from(byPhone.values());
}
