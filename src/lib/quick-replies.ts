export interface QuickReplyContext {
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
}

export interface QuickReplyItem {
  id: string;
  title: string;
  shortcut: string | null;
  category: string | null;
  contentText: string | null;
  updatedAt?: string | Date;
}

/**
 * Normalizes a quick-reply shortcut into a lowercase slug without leading slashes.
 * Returns `null` when the input is empty or contains no alphanumeric characters.
 */
export function normalizeShortcut(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^\/+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 48) : null;
}

/**
 * Extracts an active slash-command query when the composer text starts with `/`
 * and has no whitespace yet (e.g. `"/pri"` -> `"pri"`, `"/"` -> `""`, `"hi /pri"` -> `null`).
 */
export function extractSlashQuery(draft: string): string | null {
  if (!draft.startsWith("/")) return null;
  const afterSlash = draft.slice(1);
  if (/\s/.test(afterSlash)) return null;
  return afterSlash.toLowerCase();
}

/**
 * Interpolates supported `{{variable}}` placeholders using the active conversation's
 * contact details. Unknown placeholders are preserved verbatim so agents notice them.
 */
export function renderQuickReply(template: string, ctx: QuickReplyContext): string {
  const fullName = (ctx.contactName ?? "").trim();
  const firstName = fullName.split(/\s+/)[0] ?? "";
  const phone = (ctx.contactPhone ?? "").trim();
  const email = (ctx.contactEmail ?? "").trim();

  const vars: Record<string, string> = {
    name: fullName || phone || "there",
    first_name: firstName || phone || "there",
    phone,
    email,
  };

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const normalized = key.toLowerCase();
    return Object.prototype.hasOwnProperty.call(vars, normalized) ? vars[normalized] : match;
  });
}

/**
 * Filters quick replies by a search query across shortcut, title, category, and body.
 */
export function filterQuickReplies<T extends QuickReplyItem>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => {
    const haystack = [item.shortcut ?? "", item.title, item.category ?? "", item.contentText ?? ""]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}
