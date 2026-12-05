import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./pagination";

describe("pagination cursor", () => {
  it("round-trips valid timestamp and UUID", () => {
    const ts = new Date("2026-12-05T12:00:00.000Z");
    const id = "550e8400-e29b-41d4-a716-446655440000";
    const encoded = encodeCursor(ts, id);

    expect(decodeCursor(encoded)).toEqual({ ts, id });
  });

  it("rejects malformed cursors or non-UUID ids", () => {
    expect(decodeCursor(null)).toBeNull();
    expect(decodeCursor("not-valid")).toBeNull();
    const badId = Buffer.from("2026-12-05T12:00:00.000Z|not-a-uuid", "utf8").toString("base64url");
    expect(decodeCursor(badId)).toBeNull();
  });
});
