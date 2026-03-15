import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname2 = dirname(fileURLToPath(import.meta.url));

const { createMock } = vi.hoisted(() => {
  const createMock = vi.fn();
  return { createMock };
});

vi.mock("@anthropic-ai/sdk", () => {
  return {
    default: class Anthropic {
      messages = { create: createMock };
    },
  };
});

import { handleAuditExpenses } from "../src/tools/audit-expenses.js";
import type { AuditExpensesOutput } from "../src/types/index.js";

function loadFixture(name: string): string {
  return readFileSync(join(__dirname2, "fixtures", name), "utf-8");
}

function mockResponse(output: AuditExpensesOutput) {
  createMock.mockResolvedValueOnce({
    content: [{ type: "text", text: JSON.stringify(output) }],
  });
}

describe("audit_expenses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns clean result for normal expenses", async () => {
    const fixture = loadFixture("clean_expenses.csv");
    const expected: AuditExpensesOutput = {
      findings: [],
      categorization: [
        { expense_ref: "1", description: "Flight SFO to NYC", amount: 387.50, suggested_category: "Travel", confidence: "high" },
        { expense_ref: "2", description: "Hotel 2 nights NYC", amount: 298.00, suggested_category: "Travel", confidence: "high" },
        { expense_ref: "3", description: "Ride to client office", amount: 24.50, suggested_category: "Travel", confidence: "high" },
        { expense_ref: "4", description: "Team lunch (3 people)", amount: 42.75, suggested_category: "Meals", confidence: "high" },
        { expense_ref: "5", description: "Monthly cloud hosting", amount: 1250.00, suggested_category: "Software", confidence: "high" },
        { expense_ref: "6", description: "Meeting room rental", amount: 85.00, suggested_category: "Professional Services", confidence: "high" },
      ],
      summary: { total_expenses: 6, total_amount: 2087.75, findings_count: 0, categories: { "Travel": 710.00, "Meals": 42.75, "Software": 1250.00, "Professional Services": 85.00 } },
      risk_level: "low",
    };
    mockResponse(expected);

    const result = await handleAuditExpenses({ expenses: fixture, format: "csv" });

    expect(result.findings).toHaveLength(0);
    expect(result.risk_level).toBe("low");
  });

  it("detects duplicate expense submissions", async () => {
    const fixture = loadFixture("duplicate_receipts.csv");
    const expected: AuditExpensesOutput = {
      findings: [
        { type: "duplicate", severity: "high", expense_ref: "2", description: "Exact duplicate of expense #1: same vendor, date, and amount", amount: 387.50, recommendation: "Remove duplicate submission. Verify only one receipt exists." },
        { type: "duplicate", severity: "medium", expense_ref: "5", description: "Likely duplicate of expense #4: same vendor, date, similar description, same amount", amount: 199.00, recommendation: "Verify if these are two separate charges or one duplicate." },
        { type: "duplicate", severity: "low", expense_ref: "7", description: "Possible duplicate of expense #6: same vendor, date, similar amount", amount: 5.75, recommendation: "Verify if both coffee purchases are legitimate." },
      ],
      categorization: [],
      summary: { total_expenses: 7, total_amount: 1209.00, findings_count: 3, categories: { "Travel": 797.50, "Meals": 11.50 } },
      risk_level: "high",
    };
    mockResponse(expected);

    const result = await handleAuditExpenses({ expenses: fixture });

    expect(result.findings.length).toBeGreaterThanOrEqual(1);
    expect(result.findings.some((f) => f.type === "duplicate")).toBe(true);
  });

  it("flags round-number expense patterns", async () => {
    const fixture = loadFixture("round_numbers.csv");
    const expected: AuditExpensesOutput = {
      findings: [
        { type: "anomaly", severity: "medium", expense_ref: "all", description: "All 6 expenses are exact round numbers ($100-$500), suggesting estimated rather than actual amounts", amount: null, recommendation: "Request itemized receipts for all expenses. Round numbers across all submissions suggest estimation." },
      ],
      categorization: [],
      summary: { total_expenses: 6, total_amount: 1600.00, findings_count: 1, categories: { "Equipment": 1600.00 } },
      risk_level: "medium",
    };
    mockResponse(expected);

    const result = await handleAuditExpenses({ expenses: fixture });

    expect(result.findings.length).toBeGreaterThanOrEqual(1);
    expect(result.findings.some((f) => f.type === "anomaly")).toBe(true);
  });

  it("detects threshold-splitting pattern", async () => {
    const fixture = loadFixture("threshold_splitting.csv");
    const expected: AuditExpensesOutput = {
      findings: [
        { type: "anomaly", severity: "high", expense_ref: "1-5", description: "5 charges from TechCorp Solutions all just below $500, totaling $2,477. Pattern suggests intentional splitting to avoid $500 approval threshold.", amount: 2477.00, recommendation: "Investigate if these are legitimate separate engagements or one project split to avoid approval." },
      ],
      categorization: [],
      summary: { total_expenses: 7, total_amount: 2797.00, findings_count: 1, categories: { "Professional Services": 2477.00, "Travel": 320.00 } },
      risk_level: "high",
    };
    mockResponse(expected);

    const result = await handleAuditExpenses({
      expenses: fixture,
      policy: "Expenses over $500 require manager approval. Splitting transactions to avoid thresholds is prohibited.",
    });

    expect(result.findings.length).toBeGreaterThanOrEqual(1);
    expect(result.findings.some((f) => f.type === "anomaly" && f.severity === "high")).toBe(true);
  });

  it("validates output schema structure", async () => {
    const expected: AuditExpensesOutput = {
      findings: [{ type: "missing_info", severity: "low", expense_ref: "1", description: "No receipt", amount: 50, recommendation: "Attach receipt" }],
      categorization: [{ expense_ref: "1", description: "Lunch", amount: 50, suggested_category: "Meals", confidence: "high" }],
      summary: { total_expenses: 1, total_amount: 50, findings_count: 1, categories: { "Meals": 50 } },
      risk_level: "low",
    };
    mockResponse(expected);

    const result = await handleAuditExpenses({ expenses: "id,amount\n1,50" });

    expect(result).toHaveProperty("findings");
    expect(result).toHaveProperty("categorization");
    expect(result).toHaveProperty("summary");
    expect(result).toHaveProperty("risk_level");
    expect(Array.isArray(result.findings)).toBe(true);
    expect(Array.isArray(result.categorization)).toBe(true);

    for (const finding of result.findings) {
      expect(finding).toHaveProperty("type");
      expect(finding).toHaveProperty("severity");
      expect(finding).toHaveProperty("expense_ref");
      expect(finding).toHaveProperty("description");
      expect(finding).toHaveProperty("recommendation");
      expect(["duplicate", "policy_violation", "anomaly", "categorization_error", "missing_info"]).toContain(finding.type);
    }

    expect(["high", "medium", "low"]).toContain(result.risk_level);
  });
});
