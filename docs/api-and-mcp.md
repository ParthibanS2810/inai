# Public REST API (`/api/v1`) & MCP Server

## Authentication

Generate an `inai_live_...` key in **Settings → Public API Keys** (`admin` or `owner` role required). Pass it as:

```text
Authorization: Bearer inai_live_...
```

All `/api/v1/*` routes enforce Redis IP rate limiting _before_ database key lookups.

## Endpoints

| Method | Path                    | Required Scope       | Description                     |
| ------ | ----------------------- | -------------------- | ------------------------------- |
| `GET`  | `/api/v1/me`            | _(any valid key)_    | Current workspace ID and scopes |
| `GET`  | `/api/v1/contacts`      | `contacts:read`      | Keyset-paginated contacts       |
| `POST` | `/api/v1/contacts`      | `contacts:write`     | Create a contact                |
| `GET`  | `/api/v1/conversations` | `conversations:read` | Keyset-paginated conversations  |
| `POST` | `/api/v1/messages`      | `messages:send`      | Queue outbound WhatsApp message |
| `GET`  | `/api/v1/webhooks`      | `webhooks:manage`    | List outbound webhook endpoints |
| `POST` | `/api/v1/webhooks`      | `webhooks:manage`    | Register public HTTPS webhook   |

## MCP Server (`mcp/`)

`inai-mcp` wraps `/api/v1` over stdio for AI assistants. Write tools (`inai_create_contact`, `inai_send_message`) are disabled by default unless `INAI_ENABLE_WRITES=true`.

```json
{
  "mcpServers": {
    "inai": {
      "command": "node",
      "args": ["/path/to/inai/mcp/dist/index.js"],
      "env": {
        "INAI_BASE_URL": "https://your-inai-domain.com",
        "INAI_API_KEY": "inai_live_...",
        "INAI_ENABLE_WRITES": "false"
      }
    }
  }
}
```
