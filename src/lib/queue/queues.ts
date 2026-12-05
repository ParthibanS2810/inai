import { Queue } from "bullmq";
import { createRedisConnection } from "@/lib/redis";
import type { OutboundSendInput } from "@/lib/whatsapp/types";

export const QUEUE_NAMES = {
  INBOUND_WEBHOOK: "inai-inbound-webhook",
  OUTBOUND_MESSAGE: "inai-outbound-message",
  BROADCAST: "inai-broadcast",
  WORKFLOW: "inai-workflow",
  WEBHOOK_DELIVERY: "inai-webhook-delivery",
} as const;

export interface InboundWebhookJobData {
  provider: "meta_cloud" | "evolution";
  payload: unknown;
  receivedAt: number;
}

export interface OutboundMessageJobData {
  workspaceId: string;
  channelId: string;
  conversationId: string;
  messageRowId: string;
  input: OutboundSendInput;
}

export interface BroadcastJobData {
  workspaceId: string;
  broadcastId: string;
}

export interface WorkflowResumeJobData {
  runId: string;
  expectedNodeId: string;
}

export interface WebhookDeliveryJobData {
  workspaceId: string;
  endpointId: string;
  event: string;
  payload: Record<string, unknown>;
}

const globalForQueues = globalThis as unknown as {
  inaiInboundQueue?: Queue<InboundWebhookJobData>;
  inaiOutboundQueue?: Queue<OutboundMessageJobData>;
  inaiBroadcastQueue?: Queue<BroadcastJobData>;
  inaiWorkflowQueue?: Queue<WorkflowResumeJobData>;
  inaiWebhookDeliveryQueue?: Queue<WebhookDeliveryJobData>;
};

export function getInboundWebhookQueue(): Queue<InboundWebhookJobData> {
  if (!globalForQueues.inaiInboundQueue) {
    globalForQueues.inaiInboundQueue = new Queue<InboundWebhookJobData>(
      QUEUE_NAMES.INBOUND_WEBHOOK,
      {
        connection: createRedisConnection(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 1000 },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 5000 },
        },
      },
    );
  }
  return globalForQueues.inaiInboundQueue;
}

export function getOutboundMessageQueue(): Queue<OutboundMessageJobData> {
  if (!globalForQueues.inaiOutboundQueue) {
    globalForQueues.inaiOutboundQueue = new Queue<OutboundMessageJobData>(
      QUEUE_NAMES.OUTBOUND_MESSAGE,
      {
        connection: createRedisConnection(),
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: "exponential", delay: 1500 },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 5000 },
        },
      },
    );
  }
  return globalForQueues.inaiOutboundQueue;
}

export function getBroadcastQueue(): Queue<BroadcastJobData> {
  if (!globalForQueues.inaiBroadcastQueue) {
    globalForQueues.inaiBroadcastQueue = new Queue<BroadcastJobData>(QUEUE_NAMES.BROADCAST, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 1000 },
      },
    });
  }
  return globalForQueues.inaiBroadcastQueue;
}

export function getWorkflowQueue(): Queue<WorkflowResumeJobData> {
  if (!globalForQueues.inaiWorkflowQueue) {
    globalForQueues.inaiWorkflowQueue = new Queue<WorkflowResumeJobData>(QUEUE_NAMES.WORKFLOW, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 2000 },
      },
    });
  }
  return globalForQueues.inaiWorkflowQueue;
}

export function getWebhookDeliveryQueue(): Queue<WebhookDeliveryJobData> {
  if (!globalForQueues.inaiWebhookDeliveryQueue) {
    globalForQueues.inaiWebhookDeliveryQueue = new Queue<WebhookDeliveryJobData>(
      QUEUE_NAMES.WEBHOOK_DELIVERY,
      {
        connection: createRedisConnection(),
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: "exponential", delay: 2000 },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 2000 },
        },
      },
    );
  }
  return globalForQueues.inaiWebhookDeliveryQueue;
}
