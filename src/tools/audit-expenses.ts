import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "../prompt/system.js";
import type { AuditExpensesInput, AuditExpensesOutput } from "../types/index.js";

const client = new Anthropic();

function formatInput(input: AuditExpensesInput): string {
  let prompt = `Audit the following expense report:\n\n${input.expenses}`;
  if (input.format) {
    prompt += `\n\nData format: ${input.format}`;
  }
  if (input.policy) {
    prompt += `\n\nCompany expense policy:\n${input.policy}`;
  }
  return prompt;
}

function parseOutput(raw: string): AuditExpensesOutput {
  const cleaned = raw.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
  return JSON.parse(cleaned) as AuditExpensesOutput;
}

export async function handleAuditExpenses(input: AuditExpensesInput): Promise<AuditExpensesOutput> {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: formatInput(input) }],
  });

  const raw = msg.content[0].type === "text" ? msg.content[0].text : "";
  return parseOutput(raw);
}
