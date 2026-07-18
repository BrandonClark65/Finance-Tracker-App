// Pure computation engine for the Conscious Spending Plan.
// All money math lives here — the server exposes it via /api/plan and the UI
// only ever renders what it's given, so numbers can never disagree between pages.

export type IncomeKind = "biweekly" | "monthly";

export interface IncomeSource {
  id: number;
  name: string;
  kind: IncomeKind;
  amount: number; // biweekly: per-paycheck take-home; monthly: per-month
  grossMonthly: number; // pre-tax monthly amount for this source (0 if unknown)
}

export interface SplitPerson {
  id: number;
  name: string;
  annualIncome: number;
  isMe: boolean;
}

export interface SplitBill {
  id: number;
  name: string;
  totalMonthly: number;
  flatAddonMine: number; // flat $ added to my share (e.g. pet rent)
  roundShare: boolean; // sheet rounds the share % to 2dp for some bills
}

export interface Subscription {
  id: number;
  name: string;
  monthlyCost: number;
  active: boolean;
}

export type Bucket = "fixed" | "investments" | "savings";

export interface BudgetItem {
  id: number;
  bucket: Bucket;
  name: string;
  amount: number; // ignored when source !== "manual"
  source: string; // "manual" | "subscriptions" | `split:${billId}`
  note: string;
  sort: number;
}

export interface PretaxContribution {
  id: number;
  name: string;
  amount: number; // monthly, pre-tax (401k) — excluded from buckets, included in retirement
}

export type NetWorthCategory = "assets" | "investments" | "savings" | "debt";

export interface NetWorthItem {
  id: number;
  category: NetWorthCategory;
  name: string;
  value: number;
  sort: number;
}

// ---------- income ----------

export function monthlyFromSource(s: Pick<IncomeSource, "kind" | "amount">): number {
  // Biweekly paychecks: 26 checks a year spread over 12 months (the sheet's ((pay/2)*52)/12).
  return s.kind === "biweekly" ? (s.amount * 26) / 12 : s.amount;
}

export function netMonthlyIncome(sources: IncomeSource[]): number {
  return sources.reduce((sum, s) => sum + monthlyFromSource(s), 0);
}

export function grossMonthlyIncome(sources: IncomeSource[]): number {
  return sources.reduce((sum, s) => sum + s.grossMonthly, 0);
}

// ---------- house split ----------

export interface SplitResult {
  totalIncome: number;
  shares: { personId: number; name: string; annualIncome: number; share: number; isMe: boolean }[];
  myShare: number;
  bills: {
    billId: number;
    name: string;
    totalMonthly: number;
    myAmount: number;
    partnerAmount: number;
    flatAddonMine: number;
    roundShare: boolean;
  }[];
  myTotal: number;
}

export function computeSplit(people: SplitPerson[], bills: SplitBill[]): SplitResult {
  const totalIncome = people.reduce((s, p) => s + p.annualIncome, 0);
  const shares = people.map((p) => ({
    personId: p.id,
    name: p.name,
    annualIncome: p.annualIncome,
    share: totalIncome > 0 ? p.annualIncome / totalIncome : 0,
    isMe: p.isMe,
  }));
  const myShare = shares.find((s) => s.isMe)?.share ?? 0;

  const billRows = bills.map((b) => {
    const share = b.roundShare ? Math.round(myShare * 100) / 100 : myShare;
    const myAmount = b.totalMonthly * share + b.flatAddonMine;
    return {
      billId: b.id,
      name: b.name,
      totalMonthly: b.totalMonthly,
      myAmount,
      partnerAmount: b.totalMonthly - (b.totalMonthly * share),
      flatAddonMine: b.flatAddonMine,
      roundShare: b.roundShare,
    };
  });

  return {
    totalIncome,
    shares,
    myShare,
    bills: billRows,
    myTotal: billRows.reduce((s, b) => s + b.myAmount, 0),
  };
}

// ---------- budget buckets ----------

export interface ResolvedBudgetItem extends BudgetItem {
  resolvedAmount: number;
  linkedLabel: string | null; // human label for auto rows, null for manual
}

export interface BucketSummary {
  bucket: Bucket | "guiltFree";
  label: string;
  total: number;
  pctOfNet: number;
  targetLow: number;
  targetHigh: number;
  inBand: boolean;
}

export const BUCKET_TARGETS: Record<Bucket | "guiltFree", { low: number; high: number; label: string }> = {
  fixed: { low: 0.5, high: 0.6, label: "Fixed Costs" },
  investments: { low: 0.1, high: 0.1, label: "Investments" },
  savings: { low: 0.05, high: 0.1, label: "Savings Goals" },
  guiltFree: { low: 0.2, high: 0.35, label: "Guilt-Free Spending" },
};

export function resolveBudgetItems(
  items: BudgetItem[],
  subscriptions: Subscription[],
  split: SplitResult
): ResolvedBudgetItem[] {
  return items.map((item) => {
    if (item.source === "subscriptions") {
      const total = subscriptions.filter((s) => s.active).reduce((sum, s) => sum + s.monthlyCost, 0);
      return { ...item, resolvedAmount: total, linkedLabel: "Subscriptions tab" };
    }
    if (item.source.startsWith("split:")) {
      const billId = Number(item.source.slice("split:".length));
      const bill = split.bills.find((b) => b.billId === billId);
      return {
        ...item,
        resolvedAmount: bill?.myAmount ?? 0,
        linkedLabel: bill ? `House split · ${bill.name}` : "House split (missing bill)",
      };
    }
    return { ...item, resolvedAmount: item.amount, linkedLabel: null };
  });
}

export interface PlanSummary {
  netMonthly: number;
  grossMonthly: number;
  buckets: BucketSummary[];
  fixedTotal: number;
  investmentsTotal: number;
  savingsTotal: number;
  guiltFree: number;
  guiltFreeWeekly: number;
  pretaxMonthly: number;
  retirementMonthlyContribution: number; // investments bucket + pre-tax 401k
}

export function computePlanSummary(
  sources: IncomeSource[],
  resolved: ResolvedBudgetItem[],
  pretax: PretaxContribution[]
): PlanSummary {
  const netMonthly = netMonthlyIncome(sources);
  const grossMonthly = grossMonthlyIncome(sources);
  const totalFor = (b: Bucket) =>
    resolved.filter((i) => i.bucket === b).reduce((s, i) => s + i.resolvedAmount, 0);

  const fixedTotal = totalFor("fixed");
  const investmentsTotal = totalFor("investments");
  const savingsTotal = totalFor("savings");
  const guiltFree = netMonthly - fixedTotal - investmentsTotal - savingsTotal;
  const pretaxMonthly = pretax.reduce((s, p) => s + p.amount, 0);

  const mk = (bucket: Bucket | "guiltFree", total: number): BucketSummary => {
    const t = BUCKET_TARGETS[bucket];
    const pct = netMonthly > 0 ? total / netMonthly : 0;
    return {
      bucket,
      label: t.label,
      total,
      pctOfNet: pct,
      targetLow: t.low,
      targetHigh: t.high,
      inBand: pct >= t.low && pct <= t.high,
    };
  };

  return {
    netMonthly,
    grossMonthly,
    buckets: [
      mk("fixed", fixedTotal),
      mk("investments", investmentsTotal),
      mk("savings", savingsTotal),
      mk("guiltFree", guiltFree),
    ],
    fixedTotal,
    investmentsTotal,
    savingsTotal,
    guiltFree,
    guiltFreeWeekly: (guiltFree * 12) / 52,
    pretaxMonthly,
    retirementMonthlyContribution: investmentsTotal + pretaxMonthly,
  };
}

// ---------- net worth ----------

export interface NetWorthSummary {
  assets: number;
  investments: number;
  savings: number;
  debt: number;
  total: number;
}

export function computeNetWorth(items: NetWorthItem[]): NetWorthSummary {
  const sum = (c: NetWorthCategory) =>
    items.filter((i) => i.category === c).reduce((s, i) => s + i.value, 0);
  const assets = sum("assets");
  const investments = sum("investments");
  const savings = sum("savings");
  const debt = sum("debt");
  return { assets, investments, savings, debt, total: assets + investments + savings - debt };
}

// ---------- retirement / compound interest ----------

export function yearsBetween(from: Date, to: Date): number {
  // The sheet's convention: (date - today) / 365 in whole days, like Excel —
  // count calendar days via UTC so DST transitions don't skew the fraction.
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return (b - a) / (24 * 60 * 60 * 1000) / 365;
}

/**
 * Future value with monthly compounding.
 * principal grows at (1 + r/12)^(12t); each monthly contribution c accumulates
 * the standard annuity factor. (The sheet's no-contribution cell used 12t − 1
 * in the exponent — an off-by-one we deliberately fix here.)
 */
export function futureValue(principal: number, monthlyContribution: number, annualReturn: number, years: number): number {
  if (years <= 0) return principal;
  const i = annualReturn / 12;
  const n = 12 * years;
  const growth = Math.pow(1 + i, n);
  const contribFactor = i > 0 ? (growth - 1) / i : n;
  return principal * growth + monthlyContribution * contribFactor;
}

export interface RetirementYearRow {
  year: number;
  date: string; // ISO of Jan 1
  yearsRemaining: number;
  withContributions: number;
  withoutContributions: number;
  incomeWith3: number;
  incomeWith4: number;
  incomeWithout3: number;
  incomeWithout4: number;
}

export interface RetirementProjection {
  yearsToRetirement: number;
  retirementDate: string;
  atRetirementWith: number;
  atRetirementWithout: number;
  incomeAt3: number; // with contributions
  incomeAt4: number;
  incomeWithoutAt3: number;
  incomeWithoutAt4: number;
  rows: RetirementYearRow[];
}

export function retirementProjection(
  currentInvestments: number,
  monthlyContribution: number,
  annualReturn: number,
  retirementDate: Date,
  today: Date = new Date()
): RetirementProjection {
  const yearsToRetirement = yearsBetween(today, retirementDate);
  const rows: RetirementYearRow[] = [];
  const startYear = today.getFullYear() + 1;
  const endYear = retirementDate.getFullYear();

  for (let year = startYear; year <= endYear; year++) {
    const jan1 = new Date(year, 0, 1);
    const t = yearsBetween(today, jan1);
    if (t <= 0) continue;
    const withC = futureValue(currentInvestments, monthlyContribution, annualReturn, t);
    const withoutC = futureValue(currentInvestments, 0, annualReturn, t);
    rows.push({
      year,
      date: jan1.toISOString().slice(0, 10),
      yearsRemaining: t,
      withContributions: withC,
      withoutContributions: withoutC,
      incomeWith3: withC * 0.03,
      incomeWith4: withC * 0.04,
      incomeWithout3: withoutC * 0.03,
      incomeWithout4: withoutC * 0.04,
    });
  }

  const atRetirementWith = futureValue(currentInvestments, monthlyContribution, annualReturn, yearsToRetirement);
  const atRetirementWithout = futureValue(currentInvestments, 0, annualReturn, yearsToRetirement);

  return {
    yearsToRetirement,
    retirementDate: retirementDate.toISOString().slice(0, 10),
    atRetirementWith,
    atRetirementWithout,
    incomeAt3: atRetirementWith * 0.03,
    incomeAt4: atRetirementWith * 0.04,
    incomeWithoutAt3: atRetirementWithout * 0.03,
    incomeWithoutAt4: atRetirementWithout * 0.04,
    rows,
  };
}

// ---------- milestones ----------

export function milestonesCrossed(rows: RetirementYearRow[], milestones: number[]): { amount: number; year: number }[] {
  const out: { amount: number; year: number }[] = [];
  for (const m of milestones) {
    const row = rows.find((r) => r.withContributions >= m);
    if (row) out.push({ amount: m, year: row.year });
  }
  return out;
}
