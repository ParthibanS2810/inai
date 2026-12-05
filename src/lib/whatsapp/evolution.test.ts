import { describe, expect, it } from "vitest";
import { evolutionProvider } from "./evolution-provider";
import { getWhatsAppProvider } from "./registry";

describe("evolutionProvider", () => {
  it("is registered in WhatsAppProvider registry", () => {
    expect(getWhatsAppProvider("evolution").providerName).toBe("evolution");
  });

  it("parses Evolution messages.upsert and messages.update webhooks", () => {
    const upsert = evolutionProvider.parseWebhook({
      event: "messages.upsert",
      instance: "inai-support",
      data: {
        key: { id: "evo-msg-1", remoteJid: "919876543210@s.whatsapp.net", fromMe: false },
        pushName: "Karthik",
        messageTimestamp: 1700000000,
        message: { conversation: "Vanakkam from Baileys" },
      },
    });

    expect(upsert.messages).toHaveLength(1);
    expect(upsert.messages[0]).toMatchObject({
      externalChannelId: "inai-support",
      externalMessageId: "evo-msg-1",
      fromPhone: "919876543210",
      fromName: "Karthik",
      contentText: "Vanakkam from Baileys",
    });

    const update = evolutionProvider.parseWebhook({
      event: "messages.update",
      instance: "inai-support",
      data: { key: { id: "evo-msg-1" }, status: "READ" },
    });

    expect(update.statuses).toHaveLength(1);
    expect(update.statuses[0].status).toBe("read");
  });
});
