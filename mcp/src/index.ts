#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { InaiClient } from "./client.js";
import { loadMcpConfig } from "./config.js";

async function main() {
  const config = loadMcpConfig();
  const client = new InaiClient(config);

  const server = new McpServer({
    name: "inai-mcp",
    version: "0.1.0",
  });

  server.tool("inai_me", "Get current workspace and API key scopes", {}, async () => {
    const data = await client.request("/api/v1/me");
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool(
    "inai_list_contacts",
    "List workspace contacts (cursor-paginated)",
    { limit: z.number().int().min(1).max(100).optional() },
    async ({ limit }) => {
      const qs = limit ? `?limit=${limit}` : "";
      const data = await client.request(`/api/v1/contacts${qs}`);
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    },
  );

  server.tool(
    "inai_list_conversations",
    "List workspace WhatsApp conversations",
    { limit: z.number().int().min(1).max(100).optional() },
    async ({ limit }) => {
      const qs = limit ? `?limit=${limit}` : "";
      const data = await client.request(`/api/v1/conversations${qs}`);
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    },
  );

  if (config.enableWrites) {
    server.tool(
      "inai_create_contact",
      "Create a new CRM contact",
      {
        name: z.string().min(1),
        phone: z.string().min(4),
        email: z.string().email().optional(),
      },
      async (input) => {
        const data = await client.request("/api/v1/contacts", {
          method: "POST",
          body: JSON.stringify(input),
        });
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      },
    );

    server.tool(
      "inai_send_message",
      "Queue an outbound WhatsApp text message",
      {
        conversationId: z.string().uuid(),
        text: z.string().min(1).max(4096),
      },
      async ({ conversationId, text }) => {
        const data = await client.request("/api/v1/messages", {
          method: "POST",
          body: JSON.stringify({ conversationId, type: "text", text }),
        });
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      },
    );
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[inai-mcp] fatal:", err);
  process.exit(1);
});
