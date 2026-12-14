import type {
  BucketSummary,
  HouseholdSummary,
  IncomeSource,
  NetWorthItem,
  NetWorthSummary,
  Owner,
  Person,
  PretaxContribution,
  ResolvedBudgetItem,
  RetirementProjection,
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
  settings: { retirementDate: string; expectedReturn: number };
  people: Person[];
  incomeSources: IncomeSource[];
  budgetItems: ResolvedBudgetItem[];
  pretaxContributions: PretaxContribution[];
  subscriptions: Subscription[];
  household: HouseholdSummary;
  netWorthItems: NetWorthItem[];
  netWorth: NetWorthSummary;
  netWorthByOwner: Record<Owner, NetWorthSummary>;
  retirement: RetirementProjection;
  snapshots: Snapshot[];
}

/** "Joint" or the person's name, for any owner value. */
export function ownerLabel(owner: Owner, people: Person[]): string {
  if (owner === "joint") return "Joint";
  return people.find((p) => String(p.id) === owner)?.name ?? "Unknown";
}

/** Joint first, then each person, as owner values. */
export const ownerOptions = (people: Person[]): Owner[] => ["joint", ...people.map((p) => String(p.id))];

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
