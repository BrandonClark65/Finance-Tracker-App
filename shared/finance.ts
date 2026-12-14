// Pure computation engine for the Conscious Spending Plan.
// All money math lives here — the server exposes it via /api/plan and the UI
// only ever renders what it's given, so numbers can never disagree between pages.
//
// Household model: income lands in a JOINT plan that pays shared costs. Whatever
// is left (the joint guilt-free money) is split between the people in proportion
// to their annual incomes and becomes each person's take-home for their own
// INDIVIDUAL plan, which has the same four buckets.

/** Which plan a row belongs to: "joint", or a person's id as a string. */
export type Owner = string;
export const JOINT: Owner = "joint";
export const personOwner = (personId: number): Owner => String(personId);

export type IncomeKind = "biweekly" | "monthly";

export interface IncomeSource {
  id: number;
  name: string;
  kind: IncomeKind;
  amount: number; // biweekly: per-paycheck take-home; monthly: per-month
  grossMonthly: number; // pre-tax monthly amount for this source (0 if unknown)
}

export interface Person {
  id: number;
  name: string;
  annualIncome: number; // sets their share of the joint guilt-free money
  isMe: boolean;
}

export type BillingCycle = "monthly" | "yearly";

export interface Subscription {
  id: number;
  owner: Owner;
  name: string;
  cost: number; // price per billing cycle
  cycle: BillingCycle;
  active: boolean;
}

export type Bucket = "fixed" | "investments" | "savings";

export type BudgetSource = "manual" | "subscriptions" | "misc";

export interface BudgetItem {
  id: number;
  owner: Owner;
  bucket: Bucket;
  name: string;
  // manual: $/month. misc: the percentage (0.10 = 10%) of the plan's other fixed
  // costs. subscriptions: ignored (auto-totalled).
  amount: number;
  source: BudgetSource;
  note: string;
  sort: number;
  excludeFromMisc: boolean; // fixed rows: leave out of the Misc % base
  countsTowardRetirement: boolean; // investment rows: feed the retirement projection
}

export interface PretaxContribution {
  id: number;
  owner: Owner; // person id
  name: string;
  amount: number; // monthly, pre-tax (401k) — excluded from buckets, included in retirement
}

export type NetWorthCategory = "assets" | "investments" | "savings" | "debt";

export interface NetWorthItem {
  id: number;
  owner: Owner;
  category: NetWorthCategory;
  name: string;
  value: number;
  sort: number;
  countsTowardRetirement: boolean; // investments: part of the retirement starting balance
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

// ---------- subscriptions ----------

export function subscriptionMonthly(s: Pick<Subscription, "cost" | "cycle">): number {
  return s.cycle === "yearly" ? s.cost / 12 : s.cost;
}

export function subscriptionsTotal(subs: Subscription[], owner?: Owner): number {
  return subs
    .filter((s) => s.active && (owner === undefined || s.owner === owner))
    .reduce((sum, s) => sum + subscriptionMonthly(s), 0);
}

// ---------- guilt-free split ----------

export interface PersonShare {
  personId: number;
  name: string;
  annualIncome: number;
  share: number; // fraction of the joint guilt-free money
  isMe: boolean;
}

export function incomeShares(people: Person[]): PersonShare[] {
  const total = people.reduce((s, p) => s + p.annualIncome, 0);
  return people.map((p) => ({
    personId: p.id,
    name: p.name,
    annualIncome: p.annualIncome,
    share: total > 0 ? p.annualIncome / total : 0,
    isMe: p.isMe,
  }));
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

/**
 * Resolves auto rows. "subscriptions" totals the active subscriptions with the
 * same owner; "misc" is its percentage of every other fixed row in the same plan
 * (subscriptions included) except rows marked excludeFromMisc.
 */
export function resolveBudgetItems(items: BudgetItem[], subscriptions: Subscription[]): ResolvedBudgetItem[] {
  const firstPass = items.map((item): ResolvedBudgetItem => {
    if (item.source === "subscriptions") {
      return {
        ...item,
        resolvedAmount: subscriptionsTotal(subscriptions, item.owner),
        linkedLabel: "Subscriptions",
      };
    }
    if (item.source === "misc") return { ...item, resolvedAmount: 0, linkedLabel: null };
    return { ...item, resolvedAmount: item.amount, linkedLabel: null };
  });

  return firstPass.map((item) => {
    if (item.source !== "misc") return item;
    const base = firstPass
      .filter(
        (o) => o.owner === item.owner && o.bucket === "fixed" && o.source !== "misc" && !o.excludeFromMisc
      )
      .reduce((s, o) => s + o.resolvedAmount, 0);
    return { ...item, resolvedAmount: base * item.amount, linkedLabel: `${+(item.amount * 100).toFixed(2)}% of fixed` };
  });
}

export interface PlanSummary {
  owner: Owner;
  netMonthly: number;
  grossMonthly: number;
  buckets: BucketSummary[];
  fixedTotal: number;
  investmentsTotal: number;
  savingsTotal: number;
  guiltFree: number;
  guiltFreeWeekly: number;
}

/** One plan's four buckets, given its take-home and its (already resolved) rows. */
export function computePlanSummary(
  owner: Owner,
  netMonthly: number,
  grossMonthly: number,
  resolved: ResolvedBudgetItem[]
): PlanSummary {
  const mine = resolved.filter((i) => i.owner === owner);
  const totalFor = (b: Bucket) => mine.filter((i) => i.bucket === b).reduce((s, i) => s + i.resolvedAmount, 0);

  const fixedTotal = totalFor("fixed");
  const investmentsTotal = totalFor("investments");
  const savingsTotal = totalFor("savings");
  const guiltFree = netMonthly - fixedTotal - investmentsTotal - savingsTotal;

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
    owner,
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
  };
}

export interface IndividualPlan extends PersonShare {
  summary: PlanSummary; // netMonthly = share × joint guilt-free
}

export interface HouseholdSummary {
  joint: PlanSummary;
  individuals: IndividualPlan[];
  pretaxMonthly: number;
  retirementMonthlyContribution: number; // flagged investment rows (all plans) + pre-tax
}

export function computeHousehold(
  sources: IncomeSource[],
  people: Person[],
  resolved: ResolvedBudgetItem[],
  pretax: PretaxContribution[]
): HouseholdSummary {
  const joint = computePlanSummary(JOINT, netMonthlyIncome(sources), grossMonthlyIncome(sources), resolved);
  const individuals = incomeShares(people).map((s) => ({
    ...s,
    summary: computePlanSummary(personOwner(s.personId), joint.guiltFree * s.share, 0, resolved),
  }));
  const pretaxMonthly = pretax.reduce((s, p) => s + p.amount, 0);
  const flaggedInvestments = resolved
    .filter((i) => i.bucket === "investments" && i.countsTowardRetirement)
    .reduce((s, i) => s + i.resolvedAmount, 0);
  return {
    joint,
    individuals,
    pretaxMonthly,
    retirementMonthlyContribution: flaggedInvestments + pretaxMonthly,
  };
}

// ---------- net worth ----------

export interface NetWorthSummary {
  assets: number;
  investments: number;
  savings: number;
  debt: number;
  total: number;
  retirementBalance: number; // investments flagged as counting toward retirement
}

export function computeNetWorth(items: NetWorthItem[]): NetWorthSummary {
  const sum = (c: NetWorthCategory) =>
    items.filter((i) => i.category === c).reduce((s, i) => s + i.value, 0);
  const assets = sum("assets");
  const investments = sum("investments");
  const savings = sum("savings");
  const debt = sum("debt");
  const retirementBalance = items
    .filter((i) => i.category === "investments" && i.countsTowardRetirement)
    .reduce((s, i) => s + i.value, 0);
  return { assets, investments, savings, debt, total: assets + investments + savings - debt, retirementBalance };
}

/** Net worth per owner (joint + each person), for the per-person subtotals. */
export function netWorthByOwner(items: NetWorthItem[]): Record<Owner, NetWorthSummary> {
  const owners = [...new Set(items.map((i) => i.owner))];
  return Object.fromEntries(owners.map((o) => [o, computeNetWorth(items.filter((i) => i.owner === o))]));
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
