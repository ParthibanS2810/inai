# Architecture Overview

Inai is designed around **server-first rendering**, **durable background execution**, and **low-overhead realtime delivery**.

## System Topology

```text
Browser (RSC + TanStack Query + Single SSE Stream)
   │
   ├──► Next.js App Server (App Router, Better Auth, BFF, /api/v1)
   │       ├──► PostgreSQL 17 + pgvector (Drizzle ORM)
   │       └──► Redis 7 (Pub/Sub, Rate Limiting, BullMQ)
   │
   └──◄── BullMQ Worker Process
           ├── Inbound Webhook Processing & Media Mirroring
           ├── Outbound WhatsApp Delivery (429/5xx Backoff)
           ├── Chunked Broadcast Campaigns
           ├── Delayed Workflow Steps & Timeouts
           └── Outbound Webhook Retries
```

## Key Architectural Decisions

1. **Server Components + TanStack Query:** Layouts and initial views load on the server to eliminate client auth/data waterfalls. Client mutations and cursor-paginated lists (Inbox, Contacts, Pipelines) use TanStack Query with optimistic updates.
2. **Drizzle ORM + PostgreSQL:** All domain queries are strongly typed and executed through server-side authorization guards, avoiding per-row `SECURITY DEFINER` RLS evaluation overhead.
3. **Redis + BullMQ:** Long-running work (broadcasts, media downloads, workflow `wait` delays, webhook retries) runs in a dedicated worker process rather than inside HTTP request lifecycles.
4. **Multiplexed SSE (`/api/realtime`):** Each active tab maintains one workspace-scoped Server-Sent Events connection backed by Redis Pub/Sub for messages, unread counts, presence, and campaign progress.
5. **Pluggable `WhatsAppProvider`:** Channel adapters implement a common contract (`sendText`, `sendTemplate`, `sendMedia`, `sendInteractive`, `parseWebhook`), supporting multiple WhatsApp numbers per workspace.
6. **Unified Workflow State Machine:** Rule-based triggers and multi-step conversational bots share a single `workflows` + `workflow_runs` execution model.
