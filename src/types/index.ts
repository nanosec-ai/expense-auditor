export interface AuditExpensesInput {
  expenses: string;
  policy?: string;
  format?: string;
}

export interface Finding {
  type: "duplicate" | "policy_violation" | "anomaly" | "categorization_error" | "missing_info";
  severity: "critical" | "high" | "medium" | "low";
  expense_ref: string;
  description: string;
  amount: number | null;
  recommendation: string;
}

export interface Categorization {
  expense_ref: string;
  description: string;
  amount: number;
  suggested_category: string;
  confidence: "high" | "medium" | "low";
}

export interface ExpenseSummary {
  total_expenses: number;
  total_amount: number;
  findings_count: number;
  categories: Record<string, number>;
}

export interface AuditExpensesOutput {
  findings: Finding[];
  categorization: Categorization[];
  summary: ExpenseSummary;
  risk_level: "high" | "medium" | "low";
}
