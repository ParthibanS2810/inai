import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, sha256Hex, timingSafeEqualText } from "./crypto";

describe("crypto", () => {
  it("encrypts and decrypts using versioned v1 AES-256-GCM envelopes", () => {
    const plaintext = "EAA_test_whatsapp_token_12345";
    const envelope = encryptSecret(plaintext);

    expect(envelope.startsWith("v1:")).toBe(true);
    expect(envelope.split(":")).toHaveLength(4);
    expect(decryptSecret(envelope)).toBe(plaintext);
  });

  it("produces unique IVs for identical plaintexts", () => {
    const a = encryptSecret("same-secret");
    const b = encryptSecret("same-secret");
    expect(a).not.toBe(b);
  });

  it("rejects tampered ciphertexts or invalid envelopes", () => {
    const envelope = encryptSecret("sensitive");
    const parts = envelope.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${parts[2].slice(0, -2)}00:${parts[3]}`;

    expect(() => decryptSecret(tampered)).toThrow();
    expect(() => decryptSecret("legacy:only:two")).toThrow();
    expect(() => decryptSecret("v2:aa:bb:cc")).toThrow();
  });

  it("hashes consistently with sha256Hex and compares in constant time", () => {
    const hash = sha256Hex("inai_live_abc123");
    expect(hash).toHaveLength(64);
    expect(timingSafeEqualText(hash, sha256Hex("inai_live_abc123"))).toBe(true);
    expect(timingSafeEqualText(hash, sha256Hex("inai_live_other"))).toBe(false);
    expect(timingSafeEqualText("short", "longer-string")).toBe(false);
  });
});
