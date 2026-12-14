import { Link } from "react-router-dom";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { subscriptionsTotal } from "../../shared/finance";
import { fmtCompact, fmtMoney, fmtMoneyCents, fmtPct } from "../api";
import { BUCKET_COLORS, BucketBar, Card, CountUp, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

export default function Dashboard() {
  const { plan } = usePlan();
  if (!plan) return null;

  const { netWorth, household, retirement, snapshots, subscriptions } = plan;
  const summary = household.joint;
  const subsTotal = subscriptionsTotal(subscriptions);
  const sparkData = snapshots.map((s) => ({ date: s.takenAt.slice(0, 10), total: s.total }));
  const lastSnap = snapshots.length > 1 ? snapshots[snapshots.length - 2] : null;
  const delta = lastSnap ? netWorth.total - lastSnap.total : null;

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted">Your money, at a glance.</p>
        </div>
        <div className="text-xs text-muted num">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Net worth hero */}
        <Card glow className="lg:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <SectionTitle>Household Net Worth</SectionTitle>
              <div className="mt-2 text-5xl font-bold tracking-tight">
                <CountUp value={netWorth.total} format={(n) => fmtMoney(n)} />
              </div>
              {delta !== null && (
                <div className={`mt-1 text-sm num ${delta >= 0 ? "text-good" : "text-bad"}`}>
                  {delta >= 0 ? "▲" : "▼"} {fmtMoney(Math.abs(delta))} since last snapshot
                </div>
              )}
              <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
                <div className="flex justify-between gap-6"><span className="text-ink2">Assets</span><span className="num">{fmtMoney(netWorth.assets)}</span></div>
                <div className="flex justify-between gap-6"><span className="text-ink2">Investments</span><span className="num">{fmtMoney(netWorth.investments)}</span></div>
                <div className="flex justify-between gap-6"><span className="text-ink2">Savings</span><span className="num">{fmtMoney(netWorth.savings)}</span></div>
                <div className="flex justify-between gap-6"><span className="text-ink2">Debt</span><span className="num text-fixedc">−{fmtMoney(netWorth.debt)}</span></div>
              </div>
            </div>
            {sparkData.length > 1 && (
              <div className="w-48 h-24 self-center" aria-label="Net worth history sparkline">
                <ResponsiveContainer>
                  <AreaChart data={sparkData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="nwspark" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3987e5" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#3987e5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" hide />
                    <YAxis hide domain={["auto", "auto"]} />
                    <Tooltip
                      contentStyle={{ background: "#222220", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }}
                      formatter={(v) => [fmtMoney(Number(v)), "Net worth"]}
                    />
                    <Area type="monotone" dataKey="total" stroke="#3987e5" strokeWidth={2} fill="url(#nwspark)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          <Link to="/net-worth" className="mt-4 inline-block text-xs text-accent hover:underline">
            Full history →
          </Link>
        </Card>

        {/* Guilt-free */}
        <Card>
          <SectionTitle color={BUCKET_COLORS.guiltFree}>Guilt-Free This Week</SectionTitle>
          <div className="mt-3 space-y-4">
            {household.individuals.map((i) => (
              <Link key={i.personId} to={`/plan?plan=${i.personId}`} className="block group">
                <div className="text-sm text-ink2 group-hover:text-ink">{i.name}</div>
                <div className="text-3xl font-bold" style={{ color: BUCKET_COLORS.guiltFree }}>
                  <CountUp value={i.summary.guiltFreeWeekly} format={fmtMoneyCents} />
                </div>
                <div className="text-xs text-muted num">
                  {fmtMoneyCents(i.summary.guiltFree)}/mo after their own plan
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Bucket gauges */}
      <Card>
        <div className="flex items-baseline justify-between">
          <SectionTitle>Joint Spending Buckets</SectionTitle>
          <div className="text-xs text-muted">
            of {fmtMoneyCents(summary.netMonthly)} household take-home / month · marks show target band
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
          {summary.buckets.map((b) => (
            <div key={b.bucket}>
              <div className="flex justify-between items-baseline mb-1.5">
                <span className="text-sm text-ink2">{b.bucket === "guiltFree" ? "Guilt-Free (split)" : b.label}</span>
                <span className="num text-sm font-semibold" style={{ color: BUCKET_COLORS[b.bucket] }}>
                  {fmtPct(b.pctOfNet)}
                </span>
              </div>
              <BucketBar pct={b.pctOfNet} targetLow={b.targetLow} targetHigh={b.targetHigh} color={BUCKET_COLORS[b.bucket]} />
              <div className="flex justify-between mt-1.5 text-xs text-muted num">
                <span>{fmtMoneyCents(b.total)}</span>
                <span>
                  target {fmtPct(b.targetLow, 0)}–{fmtPct(b.targetHigh, 0)}
                </span>
              </div>
            </div>
          ))}
        </div>
        <Link to="/plan" className="mt-4 inline-block text-xs text-accent hover:underline">
          Edit the plan →
        </Link>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <SectionTitle color="var(--color-invest)">Retirement Trajectory</SectionTitle>
          <div className="mt-3 flex items-end gap-10">
            <div>
              <div className="text-xs text-muted">Retirement date</div>
              <div className="num text-lg font-semibold">{plan.settings.retirementDate}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Years remaining</div>
              <div className="num text-lg font-semibold">{retirement.yearsToRetirement.toFixed(1)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Projected portfolio</div>
              <div className="num text-lg font-semibold text-invest">{fmtCompact(retirement.atRetirementWith)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Income at 4% rule</div>
              <div className="num text-lg font-semibold">{fmtMoney(retirement.incomeAt4)}/yr</div>
            </div>
          </div>
          <Link to="/retirement" className="mt-4 inline-block text-xs text-accent hover:underline">
            Run what-ifs →
          </Link>
        </Card>

        <Card>
          <SectionTitle>Subscriptions</SectionTitle>
          <div className="mt-2 text-3xl font-bold num">{fmtMoneyCents(subsTotal)}<span className="text-sm text-muted font-normal">/mo</span></div>
          <p className="mt-1 text-sm text-ink2">
            {subscriptions.filter((s) => s.active).length} active · {fmtMoney(subsTotal * 12)}/year
          </p>
          <Link to="/subscriptions" className="mt-3 inline-block text-xs text-accent hover:underline">
            Manage →
          </Link>
        </Card>
      </div>
    </div>
  );
}
