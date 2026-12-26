# Security Model

Inai enforces defense-in-depth across transport, authentication, secrets management, and webhook delivery:

## 1. Secrets & Encryption at Rest

- Provider tokens, AI API keys, and webhook signing secrets are encrypted with **AES-256-GCM** using a versioned envelope (`v1:<iv>:<ciphertext>:<authTag>`).
- API keys (`inai_live_...`) and invitation tokens are stored strictly as **SHA-256** digests and shown only once at creation.
- Secret columns are never returned to client components or read-only `viewer` roles.

## 2. Webhook & SSRF Hardening

- **Inbound WhatsApp Webhooks:** Capped request body size (4 MB) and verified with `crypto.timingSafeEqual` against HMAC-SHA256 (`x-hub-signature-256`) before enqueueing.
- **Outbound Webhooks:** Signed with `X-Inai-Signature` (`t.<payload>` HMAC-SHA256). Destination URLs are validated against private/loopback/link-local/metadata IP ranges with `redirect: 'manual'` and strict request timeouts.

## 3. Rate Limiting & Headers

- Redis-backed sliding-window rate limiting runs _before_ database API-key lookups on `/api/v1/*` and on public auth/invite endpoints.
- Enforced Content Security Policy (CSP), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Cache-Control: no-store` on API routes.
- Invite and callback URLs derive strictly from a validated `APP_URL` environment variable rather than trusting arbitrary `Host` headers.
