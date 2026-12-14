// Engine tests over the demo-seed fixtures. Expected values were computed
// independently (Python mirror of the formulas), so these catch regressions
// in the TS implementation rather than restating it.
import { describe, expect, it } from "vitest";
import {
  computeHousehold,
  computeNetWorth,
  futureValue,
  incomeShares,
  netMonthlyIncome,
  netWorthByOwner,
  resolveBudgetItems,
  retirementProjection,
  subscriptionMonthly,
  subscriptionsTotal,
  type BudgetItem,
  type IncomeSource,
  type NetWorthItem,
  type Person,
  type Subscription,
} from "../shared/finance";

const TEST_TODAY = new Date(2026, 0, 1); // fixed date so projections are deterministic

const sources: IncomeSource[] = [
  { id: 1, name: "Paycheck", kind: "biweekly", amount: 2000, grossMonthly: 6000 },
  { id: 2, name: "Side hustle", kind: "monthly", amount: 100, grossMonthly: 0 },
];

const people: Person[] = [
  { id: 1, name: "Me", annualIncome: 90000, isMe: true },
  { id: 2, name: "Partner", annualIncome: 120000, isMe: false },
];

const subscriptions: Subscription[] = [
  { id: 1, owner: "joint", name: "Streaming", cost: 15.99, cycle: "monthly", active: true },
  { id: 2, owner: "joint", name: "Music", cost: 10.99, cycle: "monthly", active: true },
  { id: 3, owner: "joint", name: "Cancelled", cost: 99, cycle: "monthly", active: false },
  { id: 4, owner: "1", name: "Cloud storage", cost: 2.99, cycle: "monthly", active: true },
  { id: 5, owner: "2", name: "Puzzle app", cost: 48, cycle: "yearly", active: true },
];

let nextId = 1;
const row = (
  owner: string,
  bucket: BudgetItem["bucket"],
  name: string,
  amount: number,
  extra: Partial<BudgetItem> = {}
): BudgetItem => ({
  id: nextId++,
  owner,
  bucket,
  name,
  amount,
  source: "manual",
  note: "",
  sort: 0,
  excludeFromMisc: false,
  countsTowardRetirement: false,
  ...extra,
});

const budgetItems: BudgetItem[] = [
  // joint
  row("joint", "fixed", "Rent", 2000),
  row("joint", "fixed", "Groceries", 400),
  row("joint", "fixed", "Grooming", 50, { excludeFromMisc: true }),
  row("joint", "fixed", "Subscriptions", 0, { source: "subscriptions" }),
  row("joint", "fixed", "Misc", 0.1, { source: "misc" }),
  row("joint", "investments", "Post-tax retirement", 500, { countsTowardRetirement: true }),
  row("joint", "investments", "House fund", 100),
  row("joint", "savings", "Vacations", 200),
  // me
  row("1", "fixed", "Phone", 40),
  row("1", "fixed", "Subscriptions", 0, { source: "subscriptions" }),
  row("1", "fixed", "Misc", 0, { source: "misc" }),
  row("1", "investments", "Roth IRA", 100, { countsTowardRetirement: true }),
  // partner
  row("2", "fixed", "Car", 30),
  row("2", "fixed", "Subscriptions", 0, { source: "subscriptions" }),
  row("2", "fixed", "Misc", 0.15, { source: "misc" }),
  row("2", "investments", "ESPP", 200),
];

const netWorthItems: NetWorthItem[] = [
  { id: 1, owner: "1", category: "assets", name: "Car", value: 15000, sort: 0, countsTowardRetirement: false },
  { id: 2, owner: "1", category: "investments", name: "Index funds", value: 150000, sort: 0, countsTowardRetirement: true },
  { id: 3, owner: "2", category: "investments", name: "401k", value: 50000, sort: 1, countsTowardRetirement: true },
  { id: 4, owner: "joint", category: "investments", name: "House fund", value: 10000, sort: 2, countsTowardRetirement: false },
  { id: 5, owner: "joint", category: "savings", name: "Savings", value: 25000, sort: 0, countsTowardRetirement: false },
  { id: 6, owner: "2", category: "debt", name: "Debt", value: 5000, sort: 0, countsTowardRetirement: false },
];

describe("income", () => {
  it("converts biweekly paychecks to monthly (×26/12) and sums sources", () => {
    // 2000*26/12 + 100
    expect(netMonthlyIncome(sources)).toBeCloseTo(4433.333333, 4);
  });
});

describe("subscriptions", () => {
  it("converts yearly prices to monthly", () => {
    expect(subscriptionMonthly({ cost: 48, cycle: "yearly" })).toBe(4);
    expect(subscriptionMonthly({ cost: 9.5, cycle: "monthly" })).toBe(9.5);
  });

  it("totals active subscriptions per owner", () => {
    expect(subscriptionsTotal(subscriptions, "joint")).toBeCloseTo(26.98, 6); // inactive one ignored
    expect(subscriptionsTotal(subscriptions, "1")).toBeCloseTo(2.99, 6);
    expect(subscriptionsTotal(subscriptions, "2")).toBeCloseTo(4, 6);
    expect(subscriptionsTotal(subscriptions)).toBeCloseTo(33.97, 6);
  });
});

describe("guilt-free split", () => {
  it("shares proportionally to annual income", () => {
    const shares = incomeShares(people);
    expect(shares[0].share).toBeCloseTo(3 / 7, 10); // 90k / 210k
    expect(shares[1].share).toBeCloseTo(4 / 7, 10);
  });
});

describe("conscious spending plan", () => {
  const resolved = resolveBudgetItems(budgetItems, subscriptions);
  const household = computeHousehold(sources, people, resolved, [{ id: 1, owner: "1", name: "401k", amount: 500 }]);
  const get = (owner: string, name: string) => resolved.find((r) => r.owner === owner && r.name === name)!;

  it("resolves each plan's subscription row from its own subscriptions", () => {
    expect(get("joint", "Subscriptions").resolvedAmount).toBeCloseTo(26.98, 6);
    expect(get("1", "Subscriptions").resolvedAmount).toBeCloseTo(2.99, 6);
    expect(get("2", "Subscriptions").resolvedAmount).toBeCloseTo(4, 6);
  });

  it("computes Misc as a % of the plan's other fixed rows, skipping excluded ones", () => {
    expect(get("joint", "Misc").resolvedAmount).toBeCloseTo(242.698, 6); // 10% × (2000+400+26.98)
    expect(get("1", "Misc").resolvedAmount).toBe(0);
    expect(get("2", "Misc").resolvedAmount).toBeCloseTo(5.1, 6); // 15% × (30+4)
  });

  it("computes the joint plan's buckets", () => {
    const j = household.joint;
    expect(j.netMonthly).toBeCloseTo(4433.333333, 4);
    expect(j.grossMonthly).toBe(6000);
    expect(j.fixedTotal).toBeCloseTo(2719.678, 6);
    expect(j.investmentsTotal).toBeCloseTo(600, 6);
    expect(j.savingsTotal).toBeCloseTo(200, 6);
    expect(j.guiltFree).toBeCloseTo(913.6553333, 6);
  });

  it("splits joint guilt-free into each person's take-home by income share", () => {
    const [me, partner] = household.individuals;
    expect(me.summary.netMonthly).toBeCloseTo(391.5665714, 6);
    expect(partner.summary.netMonthly).toBeCloseTo(522.0887619, 6);
    expect(me.summary.netMonthly + partner.summary.netMonthly).toBeCloseTo(household.joint.guiltFree, 8);
  });

  it("computes each individual plan's guilt-free", () => {
    const [me, partner] = household.individuals;
    expect(me.summary.fixedTotal).toBeCloseTo(42.99, 6);
    expect(me.summary.guiltFree).toBeCloseTo(248.5765714, 6);
    expect(me.summary.guiltFreeWeekly).toBeCloseTo(57.36382418, 6); // ×12/52
    expect(partner.summary.fixedTotal).toBeCloseTo(39.1, 6);
    expect(partner.summary.guiltFree).toBeCloseTo(282.9887619, 6);
  });

  it("counts only ticked investment rows (all plans) plus pre-tax toward retirement", () => {
    expect(household.pretaxMonthly).toBe(500);
    expect(household.retirementMonthlyContribution).toBeCloseTo(1100, 6); // 500 joint + 100 Roth + 500 401k
  });
});

describe("net worth", () => {
  it("sums assets + investments + savings − debt", () => {
    const nw = computeNetWorth(netWorthItems);
    expect(nw.total).toBe(245000);
    expect(nw.investments).toBe(210000);
    expect(nw.retirementBalance).toBe(200000); // house fund not ticked
  });

  it("subtotals by owner", () => {
    const by = netWorthByOwner(netWorthItems);
    expect(by["1"].total).toBe(165000);
    expect(by["2"].total).toBe(45000);
    expect(by.joint.total).toBe(35000);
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
