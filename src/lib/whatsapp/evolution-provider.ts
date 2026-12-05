import { normalizePhone } from "./phone";
import type {
  InboundMessageEvent,
  InboundStatusEvent,
  OutboundSendInput,
  OutboundSendResult,
  ParsedWebhookBatch,
  ProviderCredentials,
  WhatsAppProvider,
} from "./types";

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Self-hosted Evolution API (Baileys) WhatsApp provider adapter.
 * Expects `creds.externalChannelId` as `<instanceName>` and `EVOLUTION_API_URL`
 * in environment (or defaults to `http://localhost:8080`).
 */
export class EvolutionProvider implements WhatsAppProvider {
  readonly providerName = "evolution" as const;

  private getBaseUrl(): string {
    return (process.env.EVOLUTION_API_URL || "http://localhost:8080").replace(/\/$/, "");
  }

  async sendMessage(
    creds: ProviderCredentials,
    input: OutboundSendInput,
  ): Promise<OutboundSendResult> {
    const number = normalizePhone(input.to) || input.to;
    const baseUrl = this.getBaseUrl();

    const isMedia =
      input.type === "image" ||
      input.type === "video" ||
      input.type === "document" ||
      input.type === "audio";

    const endpoint = isMedia
      ? `${baseUrl}/message/sendMedia/${creds.externalChannelId}`
      : `${baseUrl}/message/sendText/${creds.externalChannelId}`;

    const body = isMedia
      ? {
          number,
          mediatype: input.type,
          media: input.mediaUrl,
          caption: input.caption ?? "",
          fileName: input.filename,
        }
      : {
          number,
          text: input.text ?? `[${input.type}]`,
        };

    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
      headers: {
        apikey: creds.accessToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = (await res.json().catch(() => ({}))) as {
      key?: { id?: string };
      message?: string;
    };

    if (!res.ok || !data.key?.id) {
      throw new Error(data.message ?? `Evolution API error (${res.status})`);
    }

    return {
      externalMessageId: data.key.id,
      resolvedRecipient: number,
    };
  }

  async sendReaction(
    creds: ProviderCredentials,
    to: string,
    targetExternalMessageId: string,
    emoji: string,
  ): Promise<void> {
    const res = await fetch(
      `${this.getBaseUrl()}/message/sendReaction/${creds.externalChannelId}`,
      {
        method: "POST",
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
        headers: {
          apikey: creds.accessToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          key: {
            remoteJid: `${normalizePhone(to)}@s.whatsapp.net`,
            id: targetExternalMessageId,
          },
          reaction: emoji,
        }),
      },
    );

    if (!res.ok) {
      throw new Error(`Evolution reaction failed (${res.status})`);
    }
  }

  async downloadMedia(
    creds: ProviderCredentials,
    mediaId: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const res = await fetch(
      `${this.getBaseUrl()}/chat/getBase64FromMediaMessage/${creds.externalChannelId}`,
      {
        method: "POST",
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
        headers: {
          apikey: creds.accessToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: { key: { id: mediaId } } }),
      },
    );

    if (!res.ok) {
      throw new Error(`Evolution media download failed (${res.status})`);
    }

    const json = (await res.json()) as { base64?: string; mimetype?: string };
    return {
      buffer: Buffer.from(json.base64 ?? "", "base64"),
      mimeType: json.mimetype ?? "application/octet-stream",
    };
  }

  parseWebhook(payload: unknown): ParsedWebhookBatch {
    const messages: InboundMessageEvent[] = [];
    const statuses: InboundStatusEvent[] = [];

    const root = payload as {
      event?: string;
      instance?: string;
      data?: {
        key?: { id?: string; remoteJid?: string; fromMe?: boolean };
        pushName?: string;
        messageTimestamp?: number;
        message?: {
          conversation?: string;
          extendedTextMessage?: { text?: string };
          imageMessage?: { caption?: string; mimetype?: string };
        };
        status?: string;
      };
    };

    const instance = root?.instance;
    if (!instance || !root.data) return { messages, statuses };

    if (root.event === "messages.upsert" && root.data.key && !root.data.key.fromMe) {
      const msgId = root.data.key.id;
      const remoteJid = root.data.key.remoteJid ?? "";
      const phone = remoteJid.replace(/@s\.whatsapp\.net$/i, "");
      if (msgId && phone) {
        const text =
          root.data.message?.conversation ??
          root.data.message?.extendedTextMessage?.text ??
          root.data.message?.imageMessage?.caption ??
          "";

        messages.push({
          externalChannelId: instance,
          externalMessageId: msgId,
          fromPhone: phone,
          fromName: root.data.pushName,
          timestamp: root.data.messageTimestamp
            ? new Date(root.data.messageTimestamp * 1000)
            : new Date(),
          contentType: root.data.message?.imageMessage ? "image" : "text",
          contentText: text,
        });
      }
    }

    if (root.event === "messages.update" && root.data.key?.id && root.data.status) {
      const raw = root.data.status.toLowerCase();
      const mapped =
        raw === "delivery_ack"
          ? "delivered"
          : raw === "read"
            ? "read"
            : raw === "server_ack"
              ? "sent"
              : null;
      if (mapped) {
        statuses.push({
          externalChannelId: instance,
          externalMessageId: root.data.key.id,
          status: mapped,
          timestamp: new Date(),
        });
      }
    }

    return { messages, statuses };
  }
}

export const evolutionProvider = new EvolutionProvider();
