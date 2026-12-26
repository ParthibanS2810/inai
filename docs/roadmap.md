# Phased Build Roadmap

Inai is built incrementally across 8 phases, with verification gates at each stage:

| Phase       | Focus                                | Key Deliverables                                                                                                                                                |
| ----------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 0** | Foundation & Dev Environment         | Repo scaffold, Next.js + Tailwind v4 + shadcn/ui, `docker-compose.yml` (Postgres `pgvector`, Redis), Drizzle setup, versioned crypto, Redis rate limiter, CI    |
| **Phase 1** | Multi-Workspace Auth & Core Schema   | Better Auth (Organizations + RBAC), Drizzle schema (`workspaces`, `channels`, `contacts`, `conversations`, `messages`), RSC shell, Workspace & Channel Settings |
| **Phase 2** | WhatsApp Provider & Durable Queue    | `WhatsAppProvider` + Meta Cloud API adapter, HMAC-verified fast-ack webhook, BullMQ inbound/outbound/media workers                                              |
| **Phase 3** | Realtime Shared Inbox & CRM          | Redis Pub/Sub → SSE `/api/realtime`, 3-pane cursor-paginated Inbox, optimistic sends/reactions, Contacts, tags, custom fields, CSV import                       |
| **Phase 4** | Sales Pipelines & Dashboard          | `@dnd-kit` Kanban deal boards linked to conversations, server-aggregated Analytics Dashboard                                                                    |
| **Phase 5** | Broadcasts & Campaign Engine         | Meta template sync/submit, 4-step Broadcast Wizard, BullMQ chunked delivery with live SSE progress                                                              |
| **Phase 6** | Unified Workflow Engine & AI Copilot | Graph-based workflow state machine (`@xyflow/react` lazy-loaded), BullMQ delayed steps, BYOK AI drafting/auto-reply with `pgvector` + FTS RAG                   |
| **Phase 7** | Public API, Webhooks & MCP           | `/api/v1` (`inai_live_` keys), SSRF-safe outbound webhooks with BullMQ retries, tested `mcp/` server                                                            |
