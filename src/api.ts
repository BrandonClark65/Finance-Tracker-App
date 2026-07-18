import type {
  BucketSummary,
  IncomeSource,
  NetWorthItem,
  NetWorthSummary,
  PlanSummary,
  PretaxContribution,
  ResolvedBudgetItem,
  RetirementProjection,
  SplitBill,
  SplitPerson,
  SplitResult,
  Subscription,
} from "../shared/finance";

export interface Snapshot {
  id: number;
  takenAt: string;
  assets: number;
  investments: number;
  savings: number;
  debt: number;
  total: number;
  values: { name: string; category: string; value: number }[];
}

export interface Plan {
  settings: { retirementDate: string; expectedReturn: number; myName: string };
  incomeSources: IncomeSource[];
  budgetItems: ResolvedBudgetItem[];
  pretaxContributions: PretaxContribution[];
  subscriptions: Subscription[];
  splitPeople: SplitPerson[];
  splitBills: SplitBill[];
  split: SplitResult;
  summary: PlanSummary;
  netWorthItems: NetWorthItem[];
  netWorth: NetWorthSummary;
  retirement: RetirementProjection;
  snapshots: Snapshot[];
}

export type { BucketSummary };

export async function fetchPlan(): Promise<Plan> {
  const res = await fetch("/api/plan");
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.json();
}

async function send(method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}`);
  return res.json();
}

export const api = {
  post: (url: string, body: unknown) => send("POST", `/api/${url}`, body),
  put: (url: string, body: unknown) => send("PUT", `/api/${url}`, body),
  del: (url: string) => send("DELETE", `/api/${url}`),
};

// ---------- formatting ----------

export const fmtMoney = (n: number, decimals = 0) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const fmtMoneyCents = (n: number) => fmtMoney(n, 2);

export const fmtPct = (n: number, decimals = 1) => `${(n * 100).toFixed(decimals)}%`;

export const fmtCompact = (n: number) =>
  n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(2)}M`
    : n >= 1_000
      ? `$${(n / 1_000).toFixed(0)}k`
      : fmtMoney(n);
