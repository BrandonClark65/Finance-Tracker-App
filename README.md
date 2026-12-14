# Finance Mission Control

A local-first personal finance dashboard built around the **Conscious Spending Plan**
(the four-bucket budgeting method from *I Will Teach You To Be Rich*): Fixed Costs,
Investments, Savings Goals, and Guilt-Free Spending, each measured against its target
band of your take-home pay.

Everything runs on your own machine. No accounts, no cloud, no bank connections —
your data lives in a single SQLite file (`data/finance.db`) that never leaves your computer.

## Features

Built for a couple sharing finances: both paychecks land in a **joint** plan that pays
shared costs, and the joint guilt-free money is split by income into each person's
**individual** plan, which has its own four buckets.

- **Dashboard** — animated household net-worth hero with history sparkline, joint bucket
  gauges vs. target bands, each person's guilt-free weekly allowance, retirement countdown.
- **Spending Plan** — Joint / per-person tabs with inline editing; click any number to
  change it and watch every total, percentage, and guilt-free remainder recalculate live.
  Miscellaneous can be an auto row: an editable % of that plan's other fixed costs, with
  a per-row toggle to leave items out.
- **Guilt-Free Split** — annual incomes set each person's share of the joint guilt-free
  money; shows each monthly transfer, with a copyable summary.
- **Net Worth** — household accounts grouped by category, each tagged Joint or to a person
  with per-person subtotals, snapshot history with a stacked trend chart, automatic
  monthly snapshots (and confetti when you're up).
- **Retirement** — household year-by-year compound-growth projection, 3%/4%
  safe-withdrawal income, milestone markers, and what-if sliders. Tick which investment
  accounts and contribution rows count toward it.
- **Subscriptions** — joint and individual subscriptions, billed monthly or yearly; each
  group's total flows into that plan's Fixed Costs. No re-typing numbers between tabs.
- Every edit is journaled to a change log, so history is never silently lost.

## Quick start

Requires [Node.js](https://nodejs.org) 20+.

```bash
npm install
npm start        # builds the frontend, starts the server, opens your browser
```

The app seeds itself with **demo data** on first run — replace the numbers with your
own directly in the UI (click any value to edit).

### Windows: desktop launcher

To launch it like a normal app (no terminal):

```powershell
powershell -ExecutionPolicy Bypass -File launcher\create-shortcut.ps1
```

This puts a **Finance Tracker** shortcut on your Desktop. Double-clicking it starts
the server silently (building on first run) and opens the app; if it's already
running it just reopens the browser. The sidebar has a "Shut down server" button.

### Development

```bash
npm run dev      # Vite dev server (:5173) + API (:5177) with hot reload
npm test         # unit tests for the money math
```

## Architecture

| Piece | Tech |
|---|---|
| Frontend | Vite + React + TypeScript + Tailwind, Recharts, Framer Motion |
| Backend | Express + better-sqlite3 (`server/`), one computed `GET /api/plan` |
| Money math | `shared/finance.ts` — pure, unit-tested functions shared by server and UI, so numbers can never disagree between pages |
| Data | SQLite at `data/finance.db` (gitignored), seeded with demo values by `server/seed.ts` |
| Launcher | `launcher/launcher.vbs` → hidden `launcher.cmd` → desktop shortcut |
