import { phoneVariants } from "./phone";
import type {
  InboundMessageEvent,
  InboundStatusEvent,
  MessageContentType,
  OutboundSendInput,
  OutboundSendResult,
  ParsedWebhookBatch,
  ProviderCredentials,
  WhatsAppProvider,
} from "./types";

const GRAPH_API_VERSION = "v21.0";
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_MEDIA_BYTES = 16 * 1024 * 1024;

export class MetaApiError extends Error {
  readonly statusCode: number;
  readonly metaCode?: number;
  readonly isRetryable: boolean;
  readonly isRecipientNotAllowed: boolean;

  constructor(message: string, statusCode: number, metaCode?: number) {
    super(message);
    this.name = "MetaApiError";
    this.statusCode = statusCode;
    this.metaCode = metaCode;
    this.isRetryable = statusCode === 429 || statusCode >= 500;
    this.isRecipientNotAllowed = metaCode === 131030;
  }
}

async function metaFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
  });
}

function buildMetaMessageBody(to: string, input: OutboundSendInput): Record<string, unknown> {
  const base: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
  };

  if (input.replyToExternalId) {
    base.context = { message_id: input.replyToExternalId };
  }

  switch (input.type) {
    case "text":
      return {
        ...base,
        type: "text",
        text: { preview_url: true, body: input.text ?? "" },
      };
    case "template":
      return {
        ...base,
        type: "template",
        template: {
          name: input.templateName,
          language: { code: input.templateLanguage ?? "en_US" },
          ...(input.templateComponents ? { components: input.templateComponents } : {}),
        },
      };
    case "image":
    case "video":
    case "audio":
    case "document":
      return {
        ...base,
        type: input.type,
        [input.type]: {
          link: input.mediaUrl,
          ...(input.caption && input.type !== "audio" ? { caption: input.caption } : {}),
          ...(input.filename && input.type === "document" ? { filename: input.filename } : {}),
        },
      };
    case "interactive":
      return {
        ...base,
        type: "interactive",
        interactive: input.interactivePayload,
      };
  }
}

export class MetaCloudProvider implements WhatsAppProvider {
  readonly providerName = "meta_cloud" as const;

  async sendMessage(
    creds: ProviderCredentials,
    input: OutboundSendInput,
  ): Promise<OutboundSendResult> {
    const candidates = phoneVariants(input.to);
    const targets = candidates.length > 0 ? candidates : [input.to];

    let lastError: unknown;

    for (const target of targets) {
      const res = await metaFetch(`${GRAPH_API_BASE}/${creds.externalChannelId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildMetaMessageBody(target, input)),
      });

      const data = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string; code?: number };
      };

      if (res.ok && data.messages?.[0]?.id) {
        return {
          externalMessageId: data.messages[0].id,
          resolvedRecipient: target,
        };
      }

      const err = new MetaApiError(
        data.error?.message ?? `Meta API error (${res.status})`,
        res.status,
        data.error?.code,
      );
      lastError = err;

      if (!err.isRecipientNotAllowed) {
        throw err;
      }
    }

    throw lastError;
  }

  async sendReaction(
    creds: ProviderCredentials,
    to: string,
    targetExternalMessageId: string,
    emoji: string,
  ): Promise<void> {
    const res = await metaFetch(`${GRAPH_API_BASE}/${creds.externalChannelId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "reaction",
        reaction: { message_id: targetExternalMessageId, emoji },
      }),
    });

    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string; code?: number };
      };
      throw new MetaApiError(
        data.error?.message ?? `Meta reaction error (${res.status})`,
        res.status,
        data.error?.code,
      );
    }
  }

  async downloadMedia(
    creds: ProviderCredentials,
    mediaId: string,
    maxBytes: number = DEFAULT_MAX_MEDIA_BYTES,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const metaRes = await metaFetch(`${GRAPH_API_BASE}/${mediaId}`, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
    });

    if (!metaRes.ok) {
      throw new MetaApiError(
        `Failed to resolve media metadata (${metaRes.status})`,
        metaRes.status,
      );
    }

    const metaJson = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!metaJson.url) {
      throw new MetaApiError("Media metadata missing download URL", 502);
    }

    const binRes = await metaFetch(metaJson.url, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
    });

    if (!binRes.ok) {
      throw new MetaApiError(`Failed to download media (${binRes.status})`, binRes.status);
    }

    const buf = Buffer.from(await binRes.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`Media exceeds max allowed size (${maxBytes} bytes)`);
    }

    return {
      buffer: buf,
      mimeType:
        metaJson.mime_type ?? binRes.headers.get("content-type") ?? "application/octet-stream",
    };
  }

  parseWebhook(payload: unknown): ParsedWebhookBatch {
    const messages: InboundMessageEvent[] = [];
    const statuses: InboundStatusEvent[] = [];

    const root = payload as {
      entry?: Array<{
        changes?: Array<{
          field?: string;
          value?: {
            metadata?: { phone_number_id?: string };
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<Record<string, unknown>>;
            statuses?: Array<Record<string, unknown>>;
          };
        }>;
      }>;
    };

    for (const entry of root?.entry ?? []) {
      for (const change of entry?.changes ?? []) {
        if (change.field !== "messages" || !change.value) continue;
        const channelId = change.value.metadata?.phone_number_id;
        if (!channelId) continue;

        const contactNames = new Map<string, string>();
        for (const c of change.value.contacts ?? []) {
          if (c.wa_id && c.profile?.name) {
            contactNames.set(c.wa_id, c.profile.name);
          }
        }

        for (const msg of change.value.messages ?? []) {
          const parsed = parseMetaMessage(channelId, msg, contactNames);
          if (parsed) messages.push(parsed);
        }

        for (const st of change.value.statuses ?? []) {
          const parsed = parseMetaStatus(channelId, st);
          if (parsed) statuses.push(parsed);
        }
      }
    }

    return { messages, statuses };
  }
}

function parseMetaMessage(
  channelId: string,
  msg: Record<string, unknown>,
  contactNames: Map<string, string>,
): InboundMessageEvent | null {
  const externalMessageId = typeof msg.id === "string" ? msg.id : null;
  const fromPhone = typeof msg.from === "string" ? msg.from : "";
  const fromWaUserId = typeof msg.from_user_id === "string" ? msg.from_user_id : undefined;
  if (!externalMessageId || (!fromPhone && !fromWaUserId)) return null;

  const tsSec = Number(msg.timestamp);
  const timestamp = Number.isFinite(tsSec) && tsSec > 0 ? new Date(tsSec * 1000) : new Date();
  const rawType = typeof msg.type === "string" ? msg.type : "unsupported";
  const contextObj = msg.context as { id?: string } | undefined;
  const replyToExternalId = typeof contextObj?.id === "string" ? contextObj.id : undefined;

  const base: InboundMessageEvent = {
    externalChannelId: channelId,
    externalMessageId,
    fromPhone,
    fromWaUserId,
    fromName: contactNames.get(fromPhone) ?? undefined,
    timestamp,
    contentType: "unsupported",
    replyToExternalId,
  };

  if (rawType === "text") {
    const textObj = msg.text as { body?: string } | undefined;
    return { ...base, contentType: "text", contentText: textObj?.body ?? "" };
  }

  if (
    rawType === "image" ||
    rawType === "video" ||
    rawType === "document" ||
    rawType === "audio" ||
    rawType === "sticker"
  ) {
    const mediaObj = msg[rawType] as
      { id?: string; mime_type?: string; caption?: string } | undefined;
    return {
      ...base,
      contentType: rawType as MessageContentType,
      contentText: mediaObj?.caption,
      mediaId: mediaObj?.id,
      mediaMimeType: mediaObj?.mime_type,
    };
  }

  if (rawType === "interactive") {
    const inter = msg.interactive as
      | {
          button_reply?: { id?: string; title?: string };
          list_reply?: { id?: string; title?: string };
        }
      | undefined;
    const reply = inter?.button_reply ?? inter?.list_reply;
    return {
      ...base,
      contentType: "interactive",
      contentText: reply?.title ?? "",
      interactiveReplyId: reply?.id,
    };
  }

  if (rawType === "reaction") {
    const reaction = msg.reaction as { message_id?: string; emoji?: string } | undefined;
    return {
      ...base,
      contentType: "text",
      reactionTargetExternalId: reaction?.message_id,
      reactionEmoji: reaction?.emoji ?? "",
    };
  }

  return { ...base, unsupportedReason: rawType };
}

function parseMetaStatus(
  channelId: string,
  st: Record<string, unknown>,
): InboundStatusEvent | null {
  const externalMessageId = typeof st.id === "string" ? st.id : null;
  const status = typeof st.status === "string" ? st.status : null;
  if (!externalMessageId || !status) return null;
  if (status !== "sent" && status !== "delivered" && status !== "read" && status !== "failed") {
    return null;
  }

  const tsSec = Number(st.timestamp);
  const timestamp = Number.isFinite(tsSec) && tsSec > 0 ? new Date(tsSec * 1000) : new Date();
  const errors = Array.isArray(st.errors)
    ? (st.errors[0] as Record<string, unknown> | undefined)
    : undefined;

  return {
    externalChannelId: channelId,
    externalMessageId,
    status,
    timestamp,
    errorCode: errors?.code !== undefined ? String(errors.code) : undefined,
    errorTitle: typeof errors?.title === "string" ? errors.title : undefined,
    errorDetails:
      typeof (errors?.error_data as { details?: unknown } | undefined)?.details === "string"
        ? (errors?.error_data as { details: string }).details
        : undefined,
  };
}

export const metaCloudProvider = new MetaCloudProvider();
