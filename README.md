# Inai (இணை) — WhatsApp CRM

> **Inai** (*இணை* — *connect · sync · pair*) is a modern, self-hostable WhatsApp CRM built for speed, multi-workspace teams, and reliable message automation.

## Overview

Inai unifies customer conversations, contact management, sales pipelines, broadcasts, visual workflow automations, and AI-assisted replies into a single high-efficiency platform—backed by durable job queues and a pluggable WhatsApp provider layer.

## Core Capabilities

- **Multi-Workspace & RBAC:** Native organization support (`owner`, `admin`, `agent`, `viewer`) so one login can belong to multiple teams.
- **Multi-Number WhatsApp Channels:** Pluggable `WhatsAppProvider` adapter interface (Meta Cloud API v21+ out of the box, extensible to other bridges).
- **Realtime Shared Inbox:** Single multiplexed SSE stream (`/api/realtime`) per tab with optimistic messaging, cursor pagination, quick replies, templates, and internal notes.
- **CRM & Kanban Pipelines:** Contacts with phone/BSUID deduplication, tags, custom fields, CSV import, and drag-and-drop deal boards linked to conversations.
- **Durable Broadcasts:** Chunked, rate-limited campaign delivery via BullMQ with automatic `429`/`5xx` exponential backoff and live SSE progress.
- **Unified Workflow Engine:** Visual node-graph automation (`@xyflow/react`) backed by a durable state machine and delayed BullMQ jobs.
- **AI Copilot & Knowledge Base:** Bring-your-own LLM key (OpenAI, Anthropic, or OpenAI-compatible) with hybrid `pgvector` + PostgreSQL full-text RAG, agent drafting, and auto-reply handoff.
- **Public REST API & MCP Server:** Scoped `inai_live_` API keys (`/api/v1`), SSRF-hardened outbound webhooks with retries, and an MCP server (`mcp/`) for AI assistants.

## Tech Stack

- **Frontend:** Next.js 16 (App Router, RSC), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query
- **Backend & Data:** PostgreSQL 17 (`pgvector`), Drizzle ORM, Better Auth
- **Queue & Realtime:** Redis 7, BullMQ, Server-Sent Events (SSE)

## Documentation

- [Architecture Overview](./docs/architecture.md)
- [Phased Build Roadmap](./docs/roadmap.md)
- [Security Model](./docs/security.md)
