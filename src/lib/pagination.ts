export interface KeysetCursor {
  ts: Date;
  id: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(ts: Date, id: string): string {
  return Buffer.from(`${ts.toISOString()}|${id}`, "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null): KeysetCursor | null {
  if (!raw) return null;
  try {
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    const [iso, id] = decoded.split("|");
    if (!iso || !id || !UUID_REGEX.test(id)) return null;
    const ts = new Date(iso);
    if (Number.isNaN(ts.getTime())) return null;
    return { ts, id };
  } catch {
    return null;
  }
}
