import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { metaCloudProvider } from "./meta-provider";
import { normalizePhone, phoneVariants } from "./phone";
import { verifyMetaWebhookSignature } from "./signature";

describe("whatsapp phone utilities", () => {
  it("normalizes formatted phone numbers to digits only", () => {
    expect(normalizePhone("+91 98765-43210")).toBe("919876543210");
  });

  it("generates fallback variant when leading zero is present", () => {
    expect(phoneVariants("09876543210")).toEqual(["09876543210", "9876543210"]);
  });
});

describe("whatsapp webhook signature", () => {
  it("verifies valid x-hub-signature-256 against single or multi-app secrets", () => {
    const rawBody = Buffer.from('{"entry":[]}', "utf8");
    const secret = "app-secret-two";
    const sig = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    expect(verifyMetaWebhookSignature(rawBody, sig, "app-secret-one, app-secret-two")).toBe(true);
    expect(verifyMetaWebhookSignature(rawBody, sig, "wrong-secret")).toBe(false);
    expect(verifyMetaWebhookSignature(rawBody, sig, "")).toBe(false);
    expect(verifyMetaWebhookSignature(rawBody, null, secret)).toBe(false);
  });
});

describe("metaCloudProvider.parseWebhook", () => {
  it("extracts inbound text, interactive replies, reactions, and status updates", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "100200300" },
                contacts: [{ wa_id: "919876543210", profile: { name: "Ananya" } }],
                messages: [
                  {
                    id: "wamid.1",
                    from: "919876543210",
                    timestamp: "1700000000",
                    type: "text",
                    text: { body: "Vanakkam!" },
                  },
                  {
                    id: "wamid.2",
                    from: "919876543210",
                    timestamp: "1700000005",
                    type: "reaction",
                    reaction: { message_id: "wamid.out.1", emoji: "👍" },
                  },
                ],
                statuses: [
                  {
                    id: "wamid.out.1",
                    status: "read",
                    timestamp: "1700000010",
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const parsed = metaCloudProvider.parseWebhook(payload);
    expect(parsed.messages).toHaveLength(2);
    expect(parsed.messages[0]).toMatchObject({
      externalChannelId: "100200300",
      externalMessageId: "wamid.1",
      fromName: "Ananya",
      contentType: "text",
      contentText: "Vanakkam!",
    });
    expect(parsed.messages[1]).toMatchObject({
      reactionTargetExternalId: "wamid.out.1",
      reactionEmoji: "👍",
    });
    expect(parsed.statuses).toHaveLength(1);
    expect(parsed.statuses[0]).toMatchObject({
      externalMessageId: "wamid.out.1",
      status: "read",
    });
  });
});
