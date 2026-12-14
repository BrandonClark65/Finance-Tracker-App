import Database from "better-sqlite3";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "data");
if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });

// FINANCE_DB lets you point at another file (e.g. a scratch copy for testing).
export const DB_PATH = process.env.FINANCE_DB ?? join(dataDir, "finance.db");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS net_worth_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL CHECK (category IN ('assets','investments','savings','debt')),
  name TEXT NOT NULL,
  value REAL NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taken_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS snapshot_values (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  snapshot_id INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
  item_id INTEGER,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  value REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS income_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('biweekly','monthly')),
  amount REAL NOT NULL DEFAULT 0,
  gross_monthly REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS budget_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bucket TEXT NOT NULL CHECK (bucket IN ('fixed','investments','savings')),
  name TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pretax_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS split_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  annual_income REAL NOT NULL DEFAULT 0,
  is_me INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS split_bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  total_monthly REAL NOT NULL DEFAULT 0,
  flat_addon_mine REAL NOT NULL DEFAULT 0,
  round_share INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  monthly_cost REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  entity TEXT NOT NULL,
  entity_id INTEGER,
  field TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT
);
`);

// ---------- migrations (tracked with PRAGMA user_version) ----------

const hasColumn = (table: string, col: string) =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);

const addColumn = (table: string, col: string, def: string) => {
  if (!hasColumn(table, col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
};

// v1: joint + individual plans. Rows gain an owner ("joint" or a person id);
// bill splitting is replaced by splitting the joint guilt-free money by income.
function migrateToV1() {
  addColumn("budget_items", "owner", "TEXT NOT NULL DEFAULT 'joint'");
  addColumn("budget_items", "exclude_from_misc", "INTEGER NOT NULL DEFAULT 0");
  addColumn("budget_items", "counts_retirement", "INTEGER NOT NULL DEFAULT 0");
  addColumn("subscriptions", "owner", "TEXT NOT NULL DEFAULT 'joint'");
  addColumn("subscriptions", "cost", "REAL NOT NULL DEFAULT 0");
  addColumn("subscriptions", "cycle", "TEXT NOT NULL DEFAULT 'monthly'");
  addColumn("net_worth_items", "owner", "TEXT NOT NULL DEFAULT 'joint'");
  addColumn("net_worth_items", "counts_retirement", "INTEGER NOT NULL DEFAULT 1");
  addColumn("pretax_contributions", "owner", "TEXT NOT NULL DEFAULT 'joint'");
  addColumn("snapshot_values", "owner", "TEXT");

  // Everything used to count toward retirement; keep that until the user unticks rows.
  db.exec("UPDATE budget_items SET counts_retirement = 1 WHERE bucket = 'investments'");
  db.exec("UPDATE net_worth_items SET counts_retirement = 0 WHERE category <> 'investments'");
  db.exec("UPDATE subscriptions SET cost = monthly_cost");

  // Before v1 the whole app was one person's plan: their accounts and 401k are theirs.
  const me = db.prepare("SELECT id FROM split_people WHERE is_me = 1 LIMIT 1").get() as { id: number } | undefined;
  if (me) {
    db.prepare("UPDATE net_worth_items SET owner = ?").run(String(me.id));
    db.prepare("UPDATE pretax_contributions SET owner = ?").run(String(me.id));
  }

  // Rows linked to a split bill become manual rows holding the amount they showed.
  const people = db.prepare("SELECT annual_income, is_me FROM split_people").all() as {
    annual_income: number;
    is_me: number;
  }[];
  const total = people.reduce((s, p) => s + p.annual_income, 0);
  const myShare = total > 0 ? (people.find((p) => p.is_me)?.annual_income ?? 0) / total : 0;
  const linked = db.prepare("SELECT id, source FROM budget_items WHERE source LIKE 'split:%'").all() as {
    id: number;
    source: string;
  }[];
  for (const row of linked) {
    const bill = db
      .prepare("SELECT * FROM split_bills WHERE id = ?")
      .get(Number(row.source.slice("split:".length))) as any;
    const share = bill?.round_share ? Math.round(myShare * 100) / 100 : myShare;
    const amount = bill ? bill.total_monthly * share + bill.flat_addon_mine : 0;
    db.prepare("UPDATE budget_items SET source = 'manual', amount = ? WHERE id = ?").run(amount, row.id);
  }
}

// v2: Misc is always a % of all of a plan's fixed costs — no per-row exclusions.
function migrateToV2() {
  if (hasColumn("budget_items", "exclude_from_misc")) db.exec("ALTER TABLE budget_items DROP COLUMN exclude_from_misc");
}

const MIGRATIONS = [migrateToV1, migrateToV2];

{
  const version = db.pragma("user_version", { simple: true }) as number;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      MIGRATIONS[v]();
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}

/** Every plan (joint + each person) has exactly one Miscellaneous row; add any that are missing. */
export function ensureMiscRows() {
  const people = db.prepare("SELECT id FROM split_people").all() as { id: number }[];
  const has = db.prepare("SELECT 1 FROM budget_items WHERE owner = ? AND source = 'misc'");
  const add = db.prepare(
    "INSERT INTO budget_items (owner, bucket, name, amount, source, note, sort) VALUES (?, 'fixed', 'Miscellaneous', 0, 'misc', '', 999)"
  );
  for (const owner of ["joint", ...people.map((p) => String(p.id))]) if (!has.get(owner)) add.run(owner);
}

export function logChange(
  entity: string,
  entityId: number | null,
  field: string,
  oldValue: unknown,
  newValue: unknown
) {
  db.prepare(
    "INSERT INTO change_log (entity, entity_id, field, old_value, new_value) VALUES (?, ?, ?, ?, ?)"
  ).run(entity, entityId, field, String(oldValue ?? ""), String(newValue ?? ""));
}

export function getSetting(key: string, fallback: string): string {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string) {
  const old = getSetting(key, "");
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, value);
  if (old !== value) logChange("settings", null, key, old, value);
}
