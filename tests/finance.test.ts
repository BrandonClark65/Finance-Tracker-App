// Engine tests over the demo-seed fixtures. Expected values were computed
// independently (Python mirror of the formulas), so these catch regressions
// in the TS implementation rather than restating it.
import { describe, expect, it } from "vitest";
import {
  computeNetWorth,
  computePlanSummary,
  computeSplit,
  futureValue,
  netMonthlyIncome,
  resolveBudgetItems,
  retirementProjection,
  type BudgetItem,
  type IncomeSource,
  type NetWorthItem,
  type SplitBill,
  type SplitPerson,
  type Subscription,
} from "../shared/finance";

const TEST_TODAY = new Date(2026, 0, 1); // fixed date so projections are deterministic

const sources: IncomeSource[] = [
  { id: 1, name: "Paycheck", kind: "biweekly", amount: 2000, grossMonthly: 6000 },
  { id: 2, name: "Side hustle", kind: "monthly", amount: 100, grossMonthly: 0 },
];

const people: SplitPerson[] = [
  { id: 1, name: "Me", annualIncome: 90000, isMe: true },
  { id: 2, name: "Partner", annualIncome: 120000, isMe: false },
];

const bills: SplitBill[] = [
  { id: 1, name: "Rent", totalMonthly: 2000, flatAddonMine: 50, roundShare: true },
  { id: 2, name: "Water / Garbage", totalMonthly: 80, flatAddonMine: 0, roundShare: true },
  { id: 3, name: "Electric", totalMonthly: 120, flatAddonMine: 0, roundShare: false },
  { id: 4, name: "Internet", totalMonthly: 60, flatAddonMine: 0, roundShare: false },
  { id: 5, name: "Gas", totalMonthly: 40, flatAddonMine: 0, roundShare: false },
];

const subscriptions: Subscription[] = [
  { id: 1, name: "Streaming", monthlyCost: 15.99, active: true },
  { id: 2, name: "Music", monthlyCost: 10.99, active: true },
  { id: 3, name: "Cloud storage", monthlyCost: 2.99, active: true },
];

const budgetItems: BudgetItem[] = [
  { id: 1, bucket: "fixed", name: "Rent", amount: 0, source: "split:1", note: "", sort: 0 },
  { id: 2, bucket: "fixed", name: "Water", amount: 0, source: "split:2", note: "", sort: 1 },
  { id: 3, bucket: "fixed", name: "Electric", amount: 0, source: "split:3", note: "", sort: 2 },
  { id: 4, bucket: "fixed", name: "Internet", amount: 0, source: "split:4", note: "", sort: 3 },
  { id: 5, bucket: "fixed", name: "Gas", amount: 0, source: "split:5", note: "", sort: 4 },
  { id: 6, bucket: "fixed", name: "Insurance", amount: 150, source: "manual", note: "", sort: 5 },
  { id: 7, bucket: "fixed", name: "Car", amount: 200, source: "manual", note: "", sort: 6 },
  { id: 8, bucket: "fixed", name: "Debt Payments", amount: 50, source: "manual", note: "", sort: 7 },
  { id: 9, bucket: "fixed", name: "Groceries", amount: 400, source: "manual", note: "", sort: 8 },
  { id: 10, bucket: "fixed", name: "Phone", amount: 40, source: "manual", note: "", sort: 9 },
  { id: 11, bucket: "fixed", name: "Subscriptions", amount: 0, source: "subscriptions", note: "", sort: 10 },
  { id: 12, bucket: "fixed", name: "Miscellaneous", amount: 200, source: "manual", note: "", sort: 11 },
  { id: 13, bucket: "investments", name: "Roth IRA", amount: 400, source: "manual", note: "", sort: 0 },
  { id: 14, bucket: "investments", name: "Brokerage", amount: 200, source: "manual", note: "", sort: 1 },
  { id: 15, bucket: "savings", name: "Vacations", amount: 200, source: "manual", note: "", sort: 0 },
  { id: 16, bucket: "savings", name: "Emergency Fund", amount: 150, source: "manual", note: "", sort: 1 },
  { id: 17, bucket: "savings", name: "House Down Payment", amount: 150, source: "manual", note: "", sort: 2 },
];

const netWorthItems: NetWorthItem[] = [
  { id: 1, category: "assets", name: "Car & other assets", value: 15000, sort: 0 },
  { id: 2, category: "investments", name: "Index funds", value: 150000, sort: 0 },
  { id: 3, category: "investments", name: "401k", value: 50000, sort: 1 },
  { id: 4, category: "savings", name: "Savings", value: 25000, sort: 0 },
  { id: 5, category: "debt", name: "Debt", value: 5000, sort: 0 },
];

describe("income", () => {
  it("converts biweekly paychecks to monthly (×26/12) and sums sources", () => {
    // 2000*26/12 + 100
    expect(netMonthlyIncome(sources)).toBeCloseTo(4433.333333, 4);
  });
});

describe("house split", () => {
  it("splits shares proportionally to income", () => {
    const split = computeSplit(people, bills);
    expect(split.myShare).toBeCloseTo(3 / 7, 10); // 90k / 210k
    expect(split.totalIncome).toBe(210000);
  });

  it("prorates bills, honoring round_share and flat add-ons", () => {
    const split = computeSplit(people, bills);
    const by = (name: string) => split.bills.find((b) => b.name === name)!.myAmount;
    expect(by("Rent")).toBeCloseTo(910, 6); // 2000 * 0.43 (rounded share) + 50 flat
    expect(by("Water / Garbage")).toBeCloseTo(34.4, 6); // 80 * 0.43
    expect(by("Electric")).toBeCloseTo(51.42857143, 6); // 120 * 3/7 (raw share)
    expect(by("Internet")).toBeCloseTo(25.71428571, 6);
    expect(by("Gas")).toBeCloseTo(17.14285714, 6);
  });
});

describe("conscious spending plan", () => {
  const split = computeSplit(people, bills);
  const resolved = resolveBudgetItems(budgetItems, subscriptions, split);
  const plan = computePlanSummary(sources, resolved, [{ id: 1, name: "401k", amount: 500 }]);

  it("computes bucket totals with linked rows resolved", () => {
    expect(plan.fixedTotal).toBeCloseTo(2108.655714, 4);
    expect(plan.investmentsTotal).toBeCloseTo(600, 6);
    expect(plan.savingsTotal).toBeCloseTo(500, 6);
    expect(plan.guiltFree).toBeCloseTo(1224.677619, 4); // net − the three buckets
    expect(plan.guiltFreeWeekly).toBeCloseTo(282.6179121, 4); // ×12/52
  });

  it("computes bucket percentages of take-home", () => {
    const pct = Object.fromEntries(plan.buckets.map((b) => [b.bucket, b.pctOfNet]));
    expect(pct.fixed).toBeCloseTo(0.4756366273, 6);
    expect(pct.investments).toBeCloseTo(0.1353383459, 6);
    expect(pct.savings).toBeCloseTo(0.1127819549, 6);
    expect(pct.guiltFree).toBeCloseTo(0.276243072, 6);
  });

  it("includes pre-tax 401k in retirement contributions but not in buckets", () => {
    expect(plan.retirementMonthlyContribution).toBeCloseTo(1100, 6); // 600 + 500
  });
});

describe("net worth", () => {
  it("sums assets + investments + savings − debt", () => {
    const nw = computeNetWorth(netWorthItems);
    expect(nw.total).toBe(235000);
    expect(nw.investments).toBe(200000);
  });
});

describe("retirement projection", () => {
  const proj = retirementProjection(200000, 1100, 0.07, new Date(2060, 0, 1), TEST_TODAY);

  it("counts years remaining in whole days / 365", () => {
    expect(proj.yearsToRetirement).toBeCloseTo(34.02191781, 6);
  });

  it("compounds monthly with contributions (annuity factor)", () => {
    expect(proj.atRetirementWith).toBeCloseTo(3987357.08, 1);
    expect(proj.atRetirementWithout).toBeCloseTo(2149374.97, 1);
  });

  it("derives withdrawal income at 3% and 4%", () => {
    expect(proj.incomeAt3).toBeCloseTo(119620.71, 1);
    expect(proj.incomeAt4).toBeCloseTo(159494.28, 1);
  });

  it("builds a row per year through retirement", () => {
    expect(proj.rows[0].year).toBe(2027);
    expect(proj.rows[proj.rows.length - 1].year).toBe(2060);
    expect(proj.rows[0].withContributions).toBeCloseTo(228089.86, 1);
    expect(proj.rows[0].incomeWith3).toBeCloseTo(228089.86 * 0.03, 1);
  });

  it("uses the standard FV exponent (12t), not the spreadsheet's 12t−1", () => {
    const t = 1;
    const offByOne = 200000 * Math.pow(1 + 0.07 / 12, 12 * t - 1);
    expect(futureValue(200000, 0, 0.07, t)).toBeCloseTo(offByOne * (1 + 0.07 / 12), 4);
  });
});
