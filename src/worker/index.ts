try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local is optional in production where env vars are injected
}

import { Worker } from "bullmq";
import {
  QUEUE_NAMES,
  type BroadcastJobData,
  type InboundWebhookJobData,
  type OutboundMessageJobData,
  type WebhookDeliveryJobData,
  type WorkflowResumeJobData,
} from "@/lib/queue/queues";
import { createRedisConnection } from "@/lib/redis";
import { processWebhookDelivery } from "@/lib/webhooks/deliver";
import { processBroadcast } from "@/lib/whatsapp/broadcast-processor";
import { processInboundWebhook } from "@/lib/whatsapp/inbound-processor";
import { processOutboundMessage } from "@/lib/whatsapp/outbound-processor";
import { advanceWorkflowRun } from "@/lib/workflows/engine";

function startWorkers() {
  const inboundWorker = new Worker<InboundWebhookJobData>(
    QUEUE_NAMES.INBOUND_WEBHOOK,
    async (job) => {
      await processInboundWebhook(job.data);
    },
    {
      connection: createRedisConnection(),
      concurrency: 10,
    },
  );

  const outboundWorker = new Worker<OutboundMessageJobData>(
    QUEUE_NAMES.OUTBOUND_MESSAGE,
    async (job) => {
      await processOutboundMessage(job.data);
    },
    {
      connection: createRedisConnection(),
      concurrency: 10,
    },
  );

  const broadcastWorker = new Worker<BroadcastJobData>(
    QUEUE_NAMES.BROADCAST,
    async (job) => {
      await processBroadcast(job.data);
    },
    {
      connection: createRedisConnection(),
      concurrency: 2,
    },
  );

  const workflowWorker = new Worker<WorkflowResumeJobData>(
    QUEUE_NAMES.WORKFLOW,
    async (job) => {
      await advanceWorkflowRun(job.data.runId, "", job.data.expectedNodeId);
    },
    {
      connection: createRedisConnection(),
      concurrency: 5,
    },
  );

  const webhookWorker = new Worker<WebhookDeliveryJobData>(
    QUEUE_NAMES.WEBHOOK_DELIVERY,
    async (job) => {
      await processWebhookDelivery(job.data);
    },
    {
      connection: createRedisConnection(),
      concurrency: 5,
    },
  );

  inboundWorker.on("failed", (job, err) => {
    console.error(`[worker:inbound] job ${job?.id} failed:`, err);
  });

  outboundWorker.on("failed", (job, err) => {
    console.error(`[worker:outbound] job ${job?.id} failed:`, err);
  });

  broadcastWorker.on("failed", (job, err) => {
    console.error(`[worker:broadcast] job ${job?.id} failed:`, err);
  });

  workflowWorker.on("failed", (job, err) => {
    console.error(`[worker:workflow] job ${job?.id} failed:`, err);
  });

  webhookWorker.on("failed", (job, err) => {
    console.error(`[worker:webhook] job ${job?.id} failed:`, err);
  });

  console.log(
    "[inai-worker] BullMQ workers online (inbound, outbound, broadcast, workflow, webhook)",
  );

  const shutdown = async () => {
    await Promise.all([
      inboundWorker.close(),
      outboundWorker.close(),
      broadcastWorker.close(),
      workflowWorker.close(),
      webhookWorker.close(),
    ]);
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startWorkers();
