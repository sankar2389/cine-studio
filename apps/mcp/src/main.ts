#!/usr/bin/env node
/**
 * Cine Studio MCP server — stdio transport.
 *
 * Spawned by Claude Code / Cursor via .mcp.json. Reads CINE_API_URL and either
 * CINE_API_TOKEN or CINE_USER_EMAIL+CINE_USER_PASSWORD from env.
 *
 * All meaningful logging goes to stderr — stdout is reserved for the JSON-RPC
 * protocol stream and any extra writes corrupt it.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { CineApiClient } from "./api-client";
import { buildTools } from "./tools";
import { listResources, readResource } from "./resources";

const log = (msg: string) => process.stderr.write(`[cine-mcp] ${msg}\n`);

async function main() {
  const api = new CineApiClient();
  const ok = await api.ensureAuth();
  if (!ok) {
    log(
      "Warning: no auth token. Set CINE_API_TOKEN or CINE_USER_EMAIL + CINE_USER_PASSWORD.",
    );
  } else {
    log(
      `Authenticated against ${process.env.CINE_API_URL ?? "http://localhost:4000"}`,
    );
  }

  const tools = buildTools();
  const toolMap = new Map(tools.map((t) => [t.name, t]));

  const server = new Server(
    { name: "cine-studio", version: "0.1.0" },
    { capabilities: { tools: {}, resources: {} } },
  );

  // ============== Tools ==============
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema as any,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const tool = toolMap.get(req.params.name);
    if (!tool) {
      return {
        content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }],
        isError: true,
      };
    }
    try {
      const result = await tool.handler(req.params.arguments ?? {}, api);
      const text =
        typeof result === "string" ? result : JSON.stringify(result, null, 2);
      return { content: [{ type: "text", text }] };
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      log(`Tool error ${tool.name}: ${msg}`);
      return {
        content: [{ type: "text", text: `Error: ${msg}` }],
        isError: true,
      };
    }
  });

  // ============== Resources ==============
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: await listResources(api),
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    return readResource(req.params.uri, api);
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  log(`Ready — ${tools.length} tools registered.`);
}

main().catch((e) => {
  log(`Fatal: ${e?.message ?? e}`);
  process.exit(1);
});
