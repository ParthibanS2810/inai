import { describe, expect, it } from "vitest";
import { generateApiKey } from "@/lib/api-keys";
import { signWebhookPayload } from "./deliver";
import { isSafeWebhookUrl } from "./ssrf";

describe("outbound webhook SSRF & signing", () => {
  it("blocks private, loopback, metadata, and non-HTTPS URLs", () => {
    expect(isSafeWebhookUrl("https://hooks.example.com/inai")).toBe(true);
    expect(isSafeWebhookUrl("http://hooks.example.com/inai")).toBe(false);
    expect(isSafeWebhookUrl("https://localhost:3000/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://127.0.0.1/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeWebhookUrl("https://10.0.0.5/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://192.168.1.10/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://[::1]/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://[::ffff:127.0.0.1]/hook")).toBe(false);
  });

  it("signs webhook payloads with timestamped HMAC-SHA256", () => {
    const sig = signWebhookPayload("whsec_test", 1700000000, '{"event":"message.received"}');
    expect(sig).toMatch(/^t=1700000000,v1=[0-9a-f]{64}$/);
  });
});

describe("api keys", () => {
  it("generates prefixed inai_live_ keys with 64-char SHA-256 hash", () => {
    const { rawKey, keyPrefix, keyHash } = generateApiKey();
    expect(rawKey.startsWith("inai_live_")).toBe(true);
    expect(keyPrefix).toBe(rawKey.slice(0, 18));
    expect(keyHash).toHaveLength(64);
  });
});
