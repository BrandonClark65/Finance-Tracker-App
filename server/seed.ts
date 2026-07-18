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
    setSetting("my_name", "Me");

    // Net worth
    const nw = db.prepare(
      "INSERT INTO net_worth_items (category, name, value, sort) VALUES (?, ?, ?, ?)"
    );
    nw.run("assets", "Car & other assets", 15000, 0);
    nw.run("investments", "Index funds", 150000, 0);
    nw.run("investments", "401k", 50000, 1);
    nw.run("savings", "Savings", 25000, 0);
    nw.run("debt", "Debt (loans, credit cards)", 5000, 0);

    // Income
    const inc = db.prepare(
      "INSERT INTO income_sources (name, kind, amount, gross_monthly) VALUES (?, ?, ?, ?)"
    );
    inc.run("Paycheck", "biweekly", 2000, 6000);
    inc.run("Side hustle", "monthly", 100, 0);

    // House split (bills shared proportionally to income)
    const person = db.prepare(
      "INSERT INTO split_people (name, annual_income, is_me) VALUES (?, ?, ?)"
    );
    person.run("Me", 90000, 1);
    person.run("Partner", 120000, 0);

    const bill = db.prepare(
      "INSERT INTO split_bills (name, total_monthly, flat_addon_mine, round_share) VALUES (?, ?, ?, ?)"
    );
    // round_share: use a share % rounded to 2 decimals for that bill (handy for
    // clean rent transfers); flat_addon_mine: a flat amount only you owe (e.g. pet rent)
    const rentId = bill.run("Rent", 2000, 50, 1).lastInsertRowid as number;
    const waterId = bill.run("Water / Garbage", 80, 0, 1).lastInsertRowid as number;
    const electricId = bill.run("Electric", 120, 0, 0).lastInsertRowid as number;
    const internetId = bill.run("Internet", 60, 0, 0).lastInsertRowid as number;
    const gasId = bill.run("Gas", 40, 0, 0).lastInsertRowid as number;

    // Subscriptions
    const sub = db.prepare("INSERT INTO subscriptions (name, monthly_cost, active) VALUES (?, ?, 1)");
    sub.run("Streaming", 15.99);
    sub.run("Music", 10.99);
    sub.run("Cloud storage", 2.99);

    // Budget — Fixed Costs (50–60% of take-home)
    const item = db.prepare(
      "INSERT INTO budget_items (bucket, name, amount, source, note, sort) VALUES (?, ?, ?, ?, ?, ?)"
    );
    item.run("fixed", "Rent (my share + pet rent)", 0, `split:${rentId}`, "", 0);
    item.run("fixed", "Water / Garbage", 0, `split:${waterId}`, "", 1);
    item.run("fixed", "Electric", 0, `split:${electricId}`, "", 2);
    item.run("fixed", "Internet", 0, `split:${internetId}`, "", 3);
    item.run("fixed", "Gas (utility)", 0, `split:${gasId}`, "", 4);
    item.run("fixed", "Insurance", 150, "manual", "Renters + car + pet", 5);
    item.run("fixed", "Car Payment / Transportation / Gas", 200, "manual", "", 6);
    item.run("fixed", "Debt Payments", 50, "manual", "", 7);
    item.run("fixed", "Groceries", 400, "manual", "", 8);
    item.run("fixed", "Phone", 40, "manual", "", 9);
    item.run("fixed", "Subscriptions", 0, "subscriptions", "Auto-total from Subscriptions page", 10);
    item.run("fixed", "Miscellaneous", 200, "manual", "Buffer for things you forgot", 11);

    // Investments (10%+ of take-home; 401k is pre-tax, tracked separately)
    item.run("investments", "Roth IRA", 400, "manual", "", 0);
    item.run("investments", "Brokerage Investments", 200, "manual", "", 1);
    db.prepare("INSERT INTO pretax_contributions (name, amount) VALUES (?, ?)").run("401k", 500);

    // Savings goals (5–10%)
    item.run("savings", "Vacations", 200, "manual", "", 0);
    item.run("savings", "Emergency Fund", 150, "manual", "", 1);
    item.run("savings", "House Down Payment", 150, "manual", "", 2);
  });

  seed();
  return true;
}

// Run directly: `npm run seed`
if (process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1])) {
  const did = seedIfEmpty();
  console.log(did ? "Database seeded with demo data." : "Database already has data — skipped.");
}
