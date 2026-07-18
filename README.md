# Finance Mission Control

A local-first personal finance dashboard built around the **Conscious Spending Plan**
(the four-bucket budgeting method from *I Will Teach You To Be Rich*): Fixed Costs,
Investments, Savings Goals, and Guilt-Free Spending, each measured against its target
band of your take-home pay.

Everything runs on your own machine. No accounts, no cloud, no bank connections —
your data lives in a single SQLite file (`data/finance.db`) that never leaves your computer.

## Features

- **Dashboard** — animated net-worth hero with history sparkline, bucket gauges vs.
  target bands, your guilt-free weekly allowance, retirement countdown.
- **Spending Plan** — the full CSP with inline editing; click any number to change it
  and watch every total, percentage, and the guilt-free remainder recalculate live.
- **Net Worth** — accounts grouped by category, snapshot history with a stacked trend
  chart, automatic monthly snapshots (and confetti when you're up).
- **Retirement** — year-by-year compound-growth projection to your retirement date,
  3%/4% safe-withdrawal income, milestone markers, and what-if sliders for return
  rate, retirement year, and monthly contribution.
- **House Split** — share bills with a partner proportionally to income, with per-bill
  rounding and flat add-ons, and a copyable summary.
- **Subscriptions** — monthly and annual costs; the total flows into Fixed Costs
  automatically, as do your house-split shares. No re-typing numbers between tabs.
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
