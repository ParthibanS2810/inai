<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/brand/inai-wordmark-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./public/brand/inai-wordmark-light.svg">
    <img alt="இணை inai — Self-Hosted WhatsApp CRM" src="./public/brand/inai-wordmark-light.svg" width="520">
  </picture>
  <p>
    <strong>Multi-workspace, self-hostable WhatsApp Business CRM built for speed, data sovereignty, and reliable automation.</strong>
  </p>
</div>

<p align="center">
  <img src="./public/brand/inai-social-banner.svg" alt="Inai (இணை) — Connect, Sync, Pair" width="840" />
</p>

---

## Overview

**Inai** (*இணை* — *connect · sync · pair*) unifies customer conversations, contact management, Kanban sales pipelines, template broadcasts, visual workflow automations, an AI Copilot with hybrid RAG, a public REST API (`/api/v1`), and an MCP server (`mcp/`) into one self-hosted platform.

## Core Capabilities

- **Multi-Workspace & RBAC:** Better Auth Organizations (`owner`, `admin`, `agent`, `viewer`) with team invitations (`/join/[invitationId]`) and role management.
- **Multi-Number & Pluggable WhatsApp Channels:** Connect multiple numbers per workspace via **Meta Cloud API v21.0** or self-hosted **Evolution API (Baileys)** behind a unified `WhatsAppProvider` interface.
- **Realtime Shared Inbox:** Single multiplexed Server-Sent Events stream (`/api/realtime`) backed by Redis Pub/Sub—supporting media rendering, agent assignment, template sending, contact tags, internal notes, and AI reply drafting.
- **CRM & Contacts:** Phone + Meta BSUID deduplication, `.vcf` (vCard 2.1/3.0/4.0) contact import, tags, custom fields, and one-click conversation launch.
- **Sales Pipelines:** `@dnd-kit` Kanban deal boards with optimistic stage transitions and server-aggregated Dashboard KPIs.
- **Durable Broadcasts & Template Sync:** Chunked BullMQ campaign delivery with automatic `429`/`5xx` exponential backoff, Meta template syncing, and live per-recipient delivery reports.
- **Unified Visual Workflow Engine:** Interactive `@xyflow/react` node editor (`trigger`, `send_text`, `condition`, `wait`, `handoff`) backed by BullMQ delayed jobs—no external cron required.
- **AI Copilot & Hybrid RAG:** Bring-your-own OpenAI, Anthropic, or OpenAI-compatible key (e.g., Ollama/vLLM) with `pgvector` cosine + PostgreSQL full-text search, agent drafting, and capped auto-reply.
- **Public REST API & MCP Server:** Scoped `inai_live_` API keys (`/api/v1/*`), SSRF-hardened outbound webhooks (`X-Inai-Signature`), and a standalone `inai-mcp` server ([mcp/](./mcp)).

## Tech Stack

- **Frontend:** Next.js 16 (App Router, RSC), React 19, TypeScript, Tailwind CSS v4, TanStack Query, `@dnd-kit/core`, `@xyflow/react`
- **Backend & Data:** PostgreSQL 17 (`pgvector`), Drizzle ORM (33 tables), Better Auth
- **Queues & Realtime:** Redis 7, BullMQ (5 workers), Server-Sent Events (SSE)

## Quick Start

```bash
cp .env.example .env.local
sed -i "s|replace-with-32-plus-char-random-secret|$(openssl rand -hex 24)|" .env.local
sed -i "s|replace-with-64-hex-characters|$(openssl rand -hex 32)|" .env.local
ln -sf .env.local .env

docker compose up -d
docker exec -it inai-postgres-1 psql -U inai -d inai -c "CREATE EXTENSION IF NOT EXISTS vector;"
npm run db:migrate

npm run dev     # App on http://localhost:3000
npm run worker  # BullMQ workers in a second terminal
```

## Documentation

- [Brand Kit & Logo Guidelines](./docs/brand-kit.md)
- [Architecture Overview](./docs/architecture.md)
- [Phased Build Roadmap](./docs/roadmap.md)
- [Security Model](./docs/security.md)
- [Public API & MCP Server](./docs/api-and-mcp.md)
- [Engineering Runbook (.docx)](./Inai_Runbook_and_Architecture_Guide.docx)
