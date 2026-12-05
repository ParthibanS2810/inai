export type MessageContentType =
  | "text"
  | "image"
  | "video"
  | "document"
  | "audio"
  | "sticker"
  | "template"
  | "interactive"
  | "unsupported";

export type DeliveryStatus = "queued" | "sent" | "delivered" | "read" | "failed";

export interface OutboundSendInput {
  to: string;
  type: "text" | "template" | "image" | "video" | "document" | "audio" | "interactive";
  text?: string;
  mediaUrl?: string;
  caption?: string;
  filename?: string;
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: Record<string, unknown>[];
  interactivePayload?: Record<string, unknown>;
  replyToExternalId?: string;
}

export interface OutboundSendResult {
  externalMessageId: string;
  resolvedRecipient: string;
}

export interface InboundMessageEvent {
  externalChannelId: string;
  externalMessageId: string;
  fromPhone: string;
  fromWaUserId?: string;
  fromName?: string;
  timestamp: Date;
  contentType: MessageContentType;
  contentText?: string;
  mediaId?: string;
  mediaMimeType?: string;
  replyToExternalId?: string;
  interactiveReplyId?: string;
  reactionTargetExternalId?: string;
  reactionEmoji?: string;
  unsupportedReason?: string;
}

export interface InboundStatusEvent {
  externalChannelId: string;
  externalMessageId: string;
  status: Extract<DeliveryStatus, "sent" | "delivered" | "read" | "failed">;
  timestamp: Date;
  errorCode?: string;
  errorTitle?: string;
  errorDetails?: string;
}

export interface ParsedWebhookBatch {
  messages: InboundMessageEvent[];
  statuses: InboundStatusEvent[];
}

export interface ProviderCredentials {
  externalChannelId: string;
  accessToken: string;
}

export interface WhatsAppProvider {
  readonly providerName: "meta_cloud" | "evolution";
  sendMessage(
    creds: ProviderCredentials,
    input: OutboundSendInput,
  ): Promise<OutboundSendResult>;
  sendReaction(
    creds: ProviderCredentials,
    to: string,
    targetExternalMessageId: string,
    emoji: string,
  ): Promise<void>;
  downloadMedia(
    creds: ProviderCredentials,
    mediaId: string,
    maxBytes?: number,
  ): Promise<{ buffer: Buffer; mimeType: string }>;
  parseWebhook(payload: unknown): ParsedWebhookBatch;
}
