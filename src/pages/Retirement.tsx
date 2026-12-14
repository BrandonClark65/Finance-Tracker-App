import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CartesianGrid, Legend, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { milestonesCrossed, retirementProjection } from "../../shared/finance";
import { api, fmtCompact, fmtMoney, fmtMoneyCents, fmtPct, ownerLabel } from "../api";
import { Card, CountUp, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

const MILESTONES = [1_000_000, 2_000_000, 4_000_000, 8_000_000];

export default function Retirement() {
  const { plan, refresh } = usePlan();

  // What-if overrides (null = live value from the plan)
  const [retYear, setRetYear] = useState<number | null>(null);
  const [returnPct, setReturnPct] = useState<number | null>(null);
  const [contrib, setContrib] = useState<number | null>(null);

  const live = useMemo(() => {
    if (!plan) return null;
    const liveYear = Number(plan.settings.retirementDate.slice(0, 4));
    const year = retYear ?? liveYear;
    const rate = returnPct ?? plan.settings.expectedReturn;
    const monthly = contrib ?? plan.household.retirementMonthlyContribution;
    const date =
      year === liveYear
        ? new Date(plan.settings.retirementDate + "T00:00:00")
        : new Date(year, 3, 27);
    const proj = retirementProjection(plan.netWorth.retirementBalance, monthly, rate, date);
    return { proj, year, rate, monthly, liveYear };
  }, [plan, retYear, returnPct, contrib]);

  if (!plan || !live) return null;
  const { proj, year, rate, monthly, liveYear } = live;
  const isWhatIf = retYear !== null || returnPct !== null || contrib !== null;

  const milestones = milestonesCrossed(proj.rows, MILESTONES);
  const chartData = proj.rows.map((r) => ({
    year: r.year,
    with: r.withContributions,
    without: r.withoutContributions,
  }));

  const saveAsPlan = async () => {
    await api.put("settings", {
      retirement_date: year === liveYear ? plan.settings.retirementDate : `${year}-04-27`,
      expected_return: String(rate),
    });
    await refresh();
    setRetYear(null);
    setReturnPct(null);
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Retirement</h1>
        <p className="text-sm text-muted">
          Household, from your live numbers: {fmtMoney(plan.netWorth.retirementBalance)} invested,{" "}
          {fmtMoney(plan.household.retirementMonthlyContribution)}/mo going in.
        </p>
      </header>

      <CountedCard />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <Card glow className="lg:col-span-2">
          <SectionTitle color="var(--color-invest)">Projected at retirement ({year})</SectionTitle>
          <div className="mt-1 text-4xl font-bold text-invest">
            <CountUp value={proj.atRetirementWith} format={fmtCompact} />
          </div>
          <div className="text-sm text-ink2 mt-1 num">
            {fmtMoney(proj.atRetirementWith)} · {proj.yearsToRetirement.toFixed(1)} years away
          </div>
        </Card>
        <Card>
          <SectionTitle>Yearly income · 3% rule</SectionTitle>
          <div className="mt-1 text-2xl font-bold num">{fmtMoney(proj.incomeAt3)}</div>
          <div className="text-xs text-muted mt-1 num">{fmtMoney(proj.incomeAt3 / 12)}/month</div>
        </Card>
        <Card>
          <SectionTitle>Yearly income · 4% rule</SectionTitle>
          <div className="mt-1 text-2xl font-bold num">{fmtMoney(proj.incomeAt4)}</div>
          <div className="text-xs text-muted mt-1 num">{fmtMoney(proj.incomeAt4 / 12)}/month</div>
        </Card>
      </div>

      {/* What-if controls */}
      <Card>
        <div className="flex items-baseline justify-between">
          <SectionTitle>What-if machine</SectionTitle>
          {isWhatIf && (
            <div className="flex gap-3 text-xs">
              <button className="text-muted hover:text-ink" onClick={() => { setRetYear(null); setReturnPct(null); setContrib(null); }}>
                Reset to plan
              </button>
              {contrib === null && (
                <button className="text-accent hover:underline" onClick={saveAsPlan}>
                  Save as my plan
                </button>
              )}
            </div>
          )}
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-8">
          <label className="block">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-ink2">Retirement year</span>
              <span className="num font-semibold">{year}</span>
            </div>
            <input type="range" min={new Date().getFullYear() + 1} max={2070} step={1} value={year}
              onChange={(e) => setRetYear(Number(e.target.value))} className="w-full" />
          </label>
          <label className="block">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-ink2">Annual return</span>
              <span className="num font-semibold">{fmtPct(rate, 1)}</span>
            </div>
            <input type="range" min={0.01} max={0.12} step={0.005} value={rate}
              onChange={(e) => setReturnPct(Number(e.target.value))} className="w-full" />
          </label>
          <label className="block">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-ink2">Monthly contribution</span>
              <span className="num font-semibold">{fmtMoney(monthly)}</span>
            </div>
            <input type="range" min={0} max={6000} step={50} value={monthly}
              onChange={(e) => setContrib(Number(e.target.value))} className="w-full" />
          </label>
        </div>
        {isWhatIf && (
          <p className="mt-3 text-xs text-fun">
            ⚡ What-if mode — the chart below is exploring, not your saved plan.
          </p>
        )}
      </Card>

      {/* Chart */}
      <Card>
        <SectionTitle>Growth trajectory</SectionTitle>
        <div className="mt-4 h-96">
          <ResponsiveContainer>
            <LineChart data={chartData} margin={{ top: 12, right: 16, left: 12, bottom: 0 }}>
              <CartesianGrid stroke="var(--color-grid)" vertical={false} />
              <XAxis dataKey="year" tick={{ fill: "#898781", fontSize: 12 }} stroke="#383835" />
              <YAxis tickFormatter={(v) => fmtCompact(Number(v))} tick={{ fill: "#898781", fontSize: 12 }} stroke="#383835" width={70} />
              <Tooltip
                contentStyle={{ background: "#222220", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }}
                formatter={(v, name) => [fmtMoney(Number(v)), String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: 12, color: "#c3c2b7" }} />
              <Line type="monotone" dataKey="with" name="With contributions" stroke="#9085e9" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="without" name="Coasting (no new money)" stroke="#3987e5" strokeWidth={2} strokeDasharray="6 4" dot={false} />
              {milestones.map((m) => (
                <ReferenceDot
                  key={m.amount}
                  x={m.year}
                  y={m.amount}
                  r={5}
                  fill="#c98500"
                  stroke="#1a1a19"
                  strokeWidth={2}
                  label={{ value: fmtCompact(m.amount), position: "top", fill: "#c98500", fontSize: 11 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        {milestones.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {milestones.map((m) => (
              <span key={m.amount} className="text-xs bg-fun/15 text-fun rounded-full px-3 py-1 num">
                {fmtCompact(m.amount)} in {m.year} ({m.year - new Date().getFullYear()} yrs away)
              </span>
            ))}
          </div>
        )}
      </Card>

      {/* Full table (the sheet's Retirement Tracker tab) */}
      <Card>
        <SectionTitle>Year-by-year</SectionTitle>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead>
              <tr className="text-xs text-muted text-left">
                <th className="font-normal pb-2 pr-4">Year</th>
                <th className="font-normal pb-2 pr-4 text-right">Yrs left</th>
                <th className="font-normal pb-2 pr-4 text-right">With contributions</th>
                <th className="font-normal pb-2 pr-4 text-right">Without</th>
                <th className="font-normal pb-2 pr-4 text-right">Income 3%</th>
                <th className="font-normal pb-2 pr-4 text-right">Income 4%</th>
                <th className="font-normal pb-2 pr-4 text-right">Income 3% (w/o)</th>
                <th className="font-normal pb-2 text-right">Income 4% (w/o)</th>
              </tr>
            </thead>
            <tbody>
              {proj.rows.map((r) => (
                <tr key={r.year} className="border-t border-hairline">
                  <td className="py-1 pr-4 num">{r.year}</td>
                  <td className="pr-4 text-right num text-muted">{r.yearsRemaining.toFixed(1)}</td>
                  <td className="pr-4 text-right num text-invest">{fmtMoney(r.withContributions)}</td>
                  <td className="pr-4 text-right num">{fmtMoney(r.withoutContributions)}</td>
                  <td className="pr-4 text-right num">{fmtMoney(r.incomeWith3)}</td>
                  <td className="pr-4 text-right num">{fmtMoney(r.incomeWith4)}</td>
                  <td className="pr-4 text-right num text-muted">{fmtMoney(r.incomeWithout3)}</td>
                  <td className="text-right num text-muted">{fmtMoney(r.incomeWithout4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// Which balances and contributions feed the projection (ticked on Net Worth / Spending Plan).
function CountedCard() {
  const { plan } = usePlan();
  if (!plan) return null;
  const who = (o: string) => ownerLabel(o, plan.people);
  const balances = plan.netWorthItems.filter((i) => i.category === "investments");
  const contribs = plan.budgetItems.filter((i) => i.bucket === "investments");
  const Row = ({ on, name, owner, value }: { on: boolean; name: string; owner: string; value: string }) => (
    <li className={`flex justify-between gap-4 ${on ? "" : "text-muted line-through decoration-muted/60"}`}>
      <span>
        {name} <span className="text-xs text-muted">· {who(owner)}</span>
      </span>
      <span className="num">{value}</span>
    </li>
  );
  return (
    <Card>
      <SectionTitle>What's counted</SectionTitle>
      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
        <div>
          <div className="text-xs text-muted mb-1">
            Starting balance · <Link to="/net-worth" className="text-accent hover:underline">tick on Net Worth</Link>
          </div>
          <ul className="space-y-0.5">
            {balances.map((b) => (
              <Row key={b.id} on={b.countsTowardRetirement} name={b.name} owner={b.owner} value={fmtMoney(b.value)} />
            ))}
          </ul>
        </div>
        <div>
          <div className="text-xs text-muted mb-1">
            Monthly contributions · <Link to="/plan" className="text-accent hover:underline">tick on Spending Plan</Link>
          </div>
          <ul className="space-y-0.5">
            {contribs.map((c) => (
              <Row key={c.id} on={c.countsTowardRetirement} name={c.name} owner={c.owner} value={fmtMoneyCents(c.resolvedAmount)} />
            ))}
            {plan.pretaxContributions.map((p) => (
              <Row key={`p${p.id}`} on name={`${p.name} (pre-tax)`} owner={p.owner} value={fmtMoneyCents(p.amount)} />
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
