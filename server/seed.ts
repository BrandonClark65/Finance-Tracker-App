// First-run seed: loads a realistic demo plan so the app opens with something
// to look at. Every value here is editable in the UI — replace them with your
// own numbers. Safe to re-run: it only seeds when the database is empty.
import { db, setSetting } from "./db.js";

export function seedIfEmpty(): boolean {
  const count = (db.prepare("SELECT COUNT(*) AS n FROM net_worth_items").get() as { n: number }).n;
  if (count > 0) return false;

  const seed = db.transaction(() => {
    // Settings
    setSetting("retirement_date", "2060-01-01");
    setSetting("expected_return", "0.07");

    // Household: annual incomes set each person's share of the joint guilt-free money
    const person = db.prepare("INSERT INTO split_people (name, annual_income, is_me) VALUES (?, ?, ?)");
    const me = String(person.run("Me", 90000, 1).lastInsertRowid);
    const partner = String(person.run("Partner", 120000, 0).lastInsertRowid);

    // Net worth (each account tagged joint or to a person)
    const nw = db.prepare(
      "INSERT INTO net_worth_items (owner, category, name, value, sort, counts_retirement) VALUES (?, ?, ?, ?, ?, ?)"
    );
    nw.run(me, "assets", "Car", 15000, 0, 0);
    nw.run(me, "investments", "Index funds", 150000, 0, 1);
    nw.run(me, "investments", "401k", 50000, 1, 1);
    nw.run(partner, "investments", "Partner 401k", 60000, 2, 1);
    nw.run("joint", "investments", "House fund (brokerage)", 20000, 3, 0);
    nw.run("joint", "savings", "Joint savings", 25000, 0, 0);
    nw.run(partner, "debt", "Student loans", 5000, 0, 0);

    // Joint income: both paychecks land in the joint account
    const inc = db.prepare(
      "INSERT INTO income_sources (name, kind, amount, gross_monthly) VALUES (?, ?, ?, ?)"
    );
    inc.run("My paycheck", "biweekly", 2000, 6000);
    inc.run("Partner paycheck", "biweekly", 2600, 8000);

    // Subscriptions (yearly ones are converted to monthly)
    const sub = db.prepare("INSERT INTO subscriptions (owner, name, cost, cycle, active) VALUES (?, ?, ?, ?, 1)");
    sub.run("joint", "Streaming", 15.99, "monthly");
    sub.run("joint", "Music", 10.99, "monthly");
    sub.run(me, "Cloud storage", 2.99, "monthly");
    sub.run(partner, "Puzzle app", 48, "yearly");

    const item = db.prepare(
      `INSERT INTO budget_items (owner, bucket, name, amount, source, note, sort, exclude_from_misc, counts_retirement)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const fixed = (owner: string, name: string, amount: number, sort: number, note = "", excl = 0) =>
      item.run(owner, "fixed", name, amount, "manual", note, sort, excl, 0);

    // Joint plan
    fixed("joint", "Rent", 2400, 0);
    fixed("joint", "Utilities", 200, 1);
    fixed("joint", "Insurance", 60, 2, "Renters + pet");
    fixed("joint", "Groceries", 600, 3);
    fixed("joint", "Pet grooming", 50, 4, "Left out of Misc", 1);
    item.run("joint", "fixed", "Subscriptions", 0, "subscriptions", "", 5, 0, 0);
    item.run("joint", "fixed", "Miscellaneous", 0.1, "misc", "", 6, 0, 0);
    item.run("joint", "investments", "Post-tax retirement", 1000, "manual", "", 0, 0, 1);
    item.run("joint", "savings", "Vacations", 300, "manual", "", 0, 0, 0);
    item.run("joint", "savings", "Emergency fund", 200, "manual", "", 1, 0, 0);

    // Individual plans
    for (const [owner, label] of [[me, "My"], [partner, "Partner"]] as const) {
      fixed(owner, "Car / transportation", 150, 0);
      fixed(owner, "Phone", 40, 1);
      item.run(owner, "fixed", "Subscriptions", 0, "subscriptions", "", 2, 0, 0);
      item.run(owner, "fixed", "Miscellaneous", owner === me ? 0 : 0.15, "misc", "", 3, 0, 0);
      item.run(owner, "investments", `${label} Roth IRA`, 300, "manual", "", 0, 0, 1);
      item.run(owner, "savings", "Gifts", 50, "manual", "", 0, 0, 0);
    }

    // Pre-tax 401k (not part of take-home, but counts toward retirement)
    const pre = db.prepare("INSERT INTO pretax_contributions (owner, name, amount) VALUES (?, ?, ?)");
    pre.run(me, "401k", 500);
    pre.run(partner, "401k", 600);
  });

  seed();
  return true;
}

// Run directly: `npm run seed`
if (process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1])) {
  const did = seedIfEmpty();
  console.log(did ? "Database seeded with demo data." : "Database already has data — skipped.");
}
