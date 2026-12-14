import express from "express";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeHousehold,
  computeNetWorth,
  netWorthByOwner,
  resolveBudgetItems,
  retirementProjection,
  type BudgetItem,
  type IncomeSource,
  type NetWorthItem,
  type Person,
  type PretaxContribution,
  type Subscription,
} from "../shared/finance.js";
import { db, ensureMiscRows, getSetting, logChange, setSetting } from "./db.js";
import { seedIfEmpty } from "./seed.js";

const PORT = 5177;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

seedIfEmpty();
ensureMiscRows();

// ---------- row mappers (snake_case DB → camelCase API) ----------

const getIncomeSources = (): IncomeSource[] =>
  (db.prepare("SELECT * FROM income_sources ORDER BY id").all() as any[]).map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    amount: r.amount,
    grossMonthly: r.gross_monthly,
  }));

const getBudgetItems = (): BudgetItem[] =>
  (db.prepare("SELECT * FROM budget_items ORDER BY owner, bucket, sort, id").all() as any[]).map((r) => ({
    id: r.id,
    owner: r.owner,
    bucket: r.bucket,
    name: r.name,
    amount: r.amount,
    source: r.source,
    note: r.note,
    sort: r.sort,
    countsTowardRetirement: !!r.counts_retirement,
  }));

const getSubscriptions = (): Subscription[] =>
  (db.prepare("SELECT * FROM subscriptions ORDER BY name").all() as any[]).map((r) => ({
    id: r.id,
    owner: r.owner,
    name: r.name,
    cost: r.cost,
    cycle: r.cycle,
    active: !!r.active,
  }));

const getPeople = (): Person[] =>
  (db.prepare("SELECT * FROM split_people ORDER BY is_me DESC, id").all() as any[]).map((r) => ({
    id: r.id,
    name: r.name,
    annualIncome: r.annual_income,
    isMe: !!r.is_me,
  }));

const getNetWorthItems = (): NetWorthItem[] =>
  (db.prepare("SELECT * FROM net_worth_items ORDER BY category, sort, id").all() as any[]).map((r) => ({
    id: r.id,
    owner: r.owner,
    category: r.category,
    name: r.name,
    value: r.value,
    sort: r.sort,
    countsTowardRetirement: !!r.counts_retirement,
  }));

const getPretax = (): PretaxContribution[] =>
  (db.prepare("SELECT * FROM pretax_contributions ORDER BY id").all() as any[]).map((r) => ({
    id: r.id,
    owner: r.owner,
    name: r.name,
    amount: r.amount,
  }));

// ---------- snapshots ----------

function takeSnapshot(): number {
  const items = getNetWorthItems();
  const id = db.prepare("INSERT INTO snapshots DEFAULT VALUES").run().lastInsertRowid as number;
  const ins = db.prepare(
    "INSERT INTO snapshot_values (snapshot_id, item_id, name, category, value, owner) VALUES (?, ?, ?, ?, ?, ?)"
  );
  for (const item of items) ins.run(id, item.id, item.name, item.category, item.value, item.owner);
  return id;
}

function autoSnapshotIfNewMonth() {
  const latest = db
    .prepare("SELECT taken_at FROM snapshots ORDER BY taken_at DESC LIMIT 1")
    .get() as { taken_at: string } | undefined;
  const thisMonth = new Date().toISOString().slice(0, 7);
  if (!latest || latest.taken_at.slice(0, 7) < thisMonth) takeSnapshot();
}

autoSnapshotIfNewMonth();

function getSnapshots() {
  const snaps = db.prepare("SELECT * FROM snapshots ORDER BY taken_at").all() as any[];
  const values = db.prepare("SELECT * FROM snapshot_values").all() as any[];
  return snaps.map((s) => {
    const vals = values.filter((v) => v.snapshot_id === s.id);
    const sum = (c: string) => vals.filter((v) => v.category === c).reduce((a, v) => a + v.value, 0);
    const assets = sum("assets");
    const investments = sum("investments");
    const savings = sum("savings");
    const debt = sum("debt");
    return {
      id: s.id,
      takenAt: s.taken_at,
      assets,
      investments,
      savings,
      debt,
      total: assets + investments + savings - debt,
      values: vals.map((v) => ({ name: v.name, category: v.category, value: v.value })),
    };
  });
}

// ---------- the one computed endpoint the UI renders from ----------

function buildPlan() {
  const sources = getIncomeSources();
  const people = getPeople();
  const subscriptions = getSubscriptions();
  const pretax = getPretax();
  const netWorthItems = getNetWorthItems();

  const budgetItems = resolveBudgetItems(getBudgetItems(), subscriptions);
  const household = computeHousehold(sources, people, budgetItems, pretax);
  const netWorth = computeNetWorth(netWorthItems);

  const retirementDate = new Date(getSetting("retirement_date", "2063-04-27") + "T00:00:00");
  const expectedReturn = Number(getSetting("expected_return", "0.07"));
  const retirement = retirementProjection(
    netWorth.retirementBalance,
    household.retirementMonthlyContribution,
    expectedReturn,
    retirementDate
  );

  return {
    settings: {
      retirementDate: getSetting("retirement_date", "2063-04-27"),
      expectedReturn,
    },
    people,
    incomeSources: sources,
    budgetItems,
    pretaxContributions: pretax,
    subscriptions,
    household,
    netWorthItems,
    netWorth,
    netWorthByOwner: netWorthByOwner(netWorthItems),
    retirement,
    snapshots: getSnapshots(),
  };
}

// ---------- express app ----------

const app = express();
app.use(express.json());

app.get("/api/plan", (_req, res) => res.json(buildPlan()));

// Generic CRUD for the simple tables. Each entry: [urlName, table, columns (api→db)]
const crudTables: [string, string, Record<string, string>][] = [
  ["income-sources", "income_sources", { name: "name", kind: "kind", amount: "amount", grossMonthly: "gross_monthly" }],
  ["budget-items", "budget_items", { owner: "owner", bucket: "bucket", name: "name", amount: "amount", source: "source", note: "note", sort: "sort", countsTowardRetirement: "counts_retirement" }],
  ["subscriptions", "subscriptions", { owner: "owner", name: "name", cost: "cost", cycle: "cycle", active: "active" }],
  ["people", "split_people", { name: "name", annualIncome: "annual_income" }],
  ["net-worth-items", "net_worth_items", { owner: "owner", category: "category", name: "name", value: "value", sort: "sort", countsTowardRetirement: "counts_retirement" }],
  ["pretax-contributions", "pretax_contributions", { owner: "owner", name: "name", amount: "amount" }],
];

const toDbValue = (v: unknown) => (typeof v === "boolean" ? (v ? 1 : 0) : v);

for (const [url, table, cols] of crudTables) {
  app.post(`/api/${url}`, (req, res) => {
    const keys = Object.keys(cols).filter((k) => req.body[k] !== undefined);
    if (keys.length === 0) return res.status(400).json({ error: "empty body" });
    const sql = `INSERT INTO ${table} (${keys.map((k) => cols[k]).join(",")}) VALUES (${keys.map(() => "?").join(",")})`;
    const result = db.prepare(sql).run(...keys.map((k) => toDbValue(req.body[k])));
    logChange(table, result.lastInsertRowid as number, "created", "", req.body.name ?? "");
    res.json({ id: result.lastInsertRowid });
  });

  app.put(`/api/${url}/:id`, (req, res) => {
    const id = Number(req.params.id);
    const before = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as any;
    if (!before) return res.status(404).json({ error: "not found" });
    const keys = Object.keys(cols).filter((k) => req.body[k] !== undefined);
    if (keys.length === 0) return res.status(400).json({ error: "empty body" });
    const sql = `UPDATE ${table} SET ${keys.map((k) => `${cols[k]} = ?`).join(", ")} WHERE id = ?`;
    db.prepare(sql).run(...keys.map((k) => toDbValue(req.body[k])), id);
    for (const k of keys) {
      const oldV = before[cols[k]];
      const newV = toDbValue(req.body[k]);
      if (String(oldV) !== String(newV)) logChange(table, id, cols[k], oldV, newV);
    }
    res.json({ ok: true });
  });

  app.delete(`/api/${url}/:id`, (req, res) => {
    const id = Number(req.params.id);
    const before = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as any;
    if (!before) return res.status(404).json({ error: "not found" });
    if (table === "budget_items" && before.source === "misc")
      return res.status(400).json({ error: "every plan keeps its Miscellaneous row" });
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    logChange(table, id, "deleted", before.name ?? "", "");
    res.json({ ok: true });
  });
}

app.put("/api/settings", (req, res) => {
  for (const [key, value] of Object.entries(req.body as Record<string, string>)) {
    if (["retirement_date", "expected_return"].includes(key)) setSetting(key, String(value));
  }
  res.json({ ok: true });
});

app.post("/api/snapshots", (_req, res) => res.json({ id: takeSnapshot() }));

app.delete("/api/snapshots/:id", (req, res) => {
  db.prepare("DELETE FROM snapshots WHERE id = ?").run(Number(req.params.id));
  res.json({ ok: true });
});

app.get("/api/change-log", (_req, res) =>
  res.json(db.prepare("SELECT * FROM change_log ORDER BY id DESC LIMIT 200").all())
);

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Lets the dashboard's "shut down" button fully stop the local server.
app.post("/api/shutdown", (_req, res) => {
  res.json({ ok: true });
  setTimeout(() => process.exit(0), 300);
});

// Serve the built frontend when it exists (production / launcher mode)
const dist = join(root, "dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(join(dist, "index.html")));
}

app.listen(PORT, () => {
  console.log(`Finance Mission Control API on http://localhost:${PORT}`);
  if (process.argv.includes("--open")) {
    // Windows: open default browser
    execFile("cmd", ["/c", "start", "", `http://localhost:${PORT}`]);
  }
});
