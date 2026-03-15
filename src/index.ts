#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { handleAuditExpenses } from "./tools/audit-expenses.js";

const server = new McpServer({
  name: "expense-auditor",
  version: "1.0.0",
}, {
  capabilities: { tools: {} },
});

server.registerTool(
  "audit_expenses",
  {
    title: "Audit Expenses",
    description: "Audits expense reports for anomalies, policy violations, and categorization",
    inputSchema: {
      expenses: z.string().describe("CSV or JSON of expense records"),
      policy: z.string().optional().describe("Company expense policy text"),
      format: z.string().optional().describe('Data format: "csv" | "json" | "auto"'),
    },
  },
  async (input) => {
    try {
      const result = await handleAuditExpenses(input);
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }] };
    }
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("expense-auditor MCP server running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
