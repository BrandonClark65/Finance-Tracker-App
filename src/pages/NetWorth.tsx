import confetti from "canvas-confetti";
import { Area, AreaChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { NetWorthCategory } from "../../shared/finance";
import { api, fmtCompact, fmtMoney, fmtMoneyCents, ownerLabel, ownerOptions } from "../api";
import { Card, CountUp, EditableNumber, EditableText, OwnerSelect, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

const CATS: { key: NetWorthCategory; label: string; color: string; sign: 1 | -1 }[] = [
  { key: "assets", label: "Assets", color: "var(--color-assets)", sign: 1 },
  { key: "investments", label: "Investments", color: "var(--color-invest)", sign: 1 },
  { key: "savings", label: "Savings", color: "var(--color-save)", sign: 1 },
  { key: "debt", label: "Debt", color: "var(--color-debt)", sign: -1 },
];

// hex needed for recharts fills (CSS vars work, but gradients need literals)
const HEX: Record<string, string> = { assets: "#c98500", investments: "#9085e9", savings: "#199e70", debt: "#e66767" };

export default function NetWorth() {
  const { plan, refresh } = usePlan();
  if (!plan) return null;

  const { netWorthItems, netWorth, netWorthByOwner, snapshots, people } = plan;
  const owners = ownerOptions(people);
  const label = (o: string) => ownerLabel(o, people);

  const upd = (id: number, body: unknown) => api.put(`net-worth-items/${id}`, body).then(refresh);

  const takeSnapshot = async () => {
    const prev = snapshots.length ? snapshots[snapshots.length - 1].total : null;
    await api.post("snapshots", {});
    await refresh();
    if (prev === null || netWorth.total > prev) {
      confetti({ particleCount: 120, spread: 75, origin: { y: 0.3 }, colors: ["#3987e5", "#199e70", "#c98500", "#9085e9"] });
    }
  };

  const chartData = snapshots.map((s) => ({
    date: s.takenAt.slice(0, 10),
    assets: s.assets,
    investments: s.investments,
    savings: s.savings,
    debt: -s.debt,
    total: s.total,
  }));

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Net Worth</h1>
          <p className="text-sm text-muted">Assets + investments + savings − debt, for the whole household. Tag each account Joint or to a person.</p>
        </div>
        <button
          onClick={takeSnapshot}
          className="rounded-lg bg-accent/15 border border-accent/40 text-accent px-4 py-2 text-sm font-medium hover:bg-accent/25 transition-colors"
        >
          📸 Take snapshot
        </button>
      </header>

      <Card glow>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionTitle>Household total</SectionTitle>
            <div className="mt-1 text-5xl font-bold tracking-tight">
              <CountUp value={netWorth.total} format={(n) => fmtMoney(n)} />
            </div>
          </div>
          <div className="flex gap-8">
            {owners.map((o) => (
              <div key={o}>
                <div className="text-xs text-muted">{label(o)}</div>
                <div className="num text-lg font-semibold">{fmtMoney(netWorthByOwner[o]?.total ?? 0)}</div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {CATS.map((cat) => {
          const items = netWorthItems.filter((i) => i.category === cat.key);
          const total = items.reduce((a, i) => a + i.value, 0);
          return (
            <Card key={cat.key}>
              <div className="flex justify-between items-baseline">
                <SectionTitle color={cat.color}>{cat.label}</SectionTitle>
                <span className="num font-semibold" style={{ color: cat.color }}>
                  {cat.sign < 0 && total > 0 ? "−" : ""}
                  {fmtMoney(total)}
                </span>
              </div>
              <table className="mt-3 w-full text-sm">
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-t border-hairline group">
                      <td className="py-1.5">
                        <EditableText value={item.name} onCommit={(name) => upd(item.id, { name })} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        {cat.key === "investments" && (
                          <label className="mr-2 text-[10px] uppercase tracking-wide text-muted inline-flex items-center gap-1" title="Part of the retirement projection's starting balance">
                            <input
                              type="checkbox"
                              checked={item.countsTowardRetirement}
                              onChange={(e) => upd(item.id, { countsTowardRetirement: e.target.checked })}
                            />
                            retire
                          </label>
                        )}
                        <OwnerSelect value={item.owner} options={owners} label={label} onChange={(owner) => upd(item.id, { owner })} />
                      </td>
                      <td className="text-right">
                        <EditableNumber value={item.value} format={(n) => fmtMoney(n)} onCommit={(value) => upd(item.id, { value })} />
                      </td>
                      <td className="w-8 text-right">
                        <button
                          className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => api.del(`net-worth-items/${item.id}`).then(refresh)}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                className="mt-2 text-xs text-accent hover:underline"
                onClick={() => api.post("net-worth-items", { owner: "joint", category: cat.key, name: "New item", value: 0, sort: 99, countsTowardRetirement: cat.key === "investments" }).then(refresh)}
              >
                + Add item
              </button>
            </Card>
          );
        })}
      </div>

      {chartData.length > 1 ? (
        <Card>
          <SectionTitle>History</SectionTitle>
          <div className="mt-4 h-80">
            <ResponsiveContainer>
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-grid)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#898781", fontSize: 12 }} stroke="#383835" />
                <YAxis tickFormatter={(v) => fmtCompact(Number(v))} tick={{ fill: "#898781", fontSize: 12 }} stroke="#383835" width={70} />
                <Tooltip
                  contentStyle={{ background: "#222220", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }}
                  formatter={(v, name) => [fmtMoney(Number(v)), String(name)]}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: "#c3c2b7" }} />
                {(["assets", "investments", "savings"] as const).map((k) => (
                  <Area key={k} stackId="pos" type="monotone" dataKey={k} name={k[0].toUpperCase() + k.slice(1)} stroke={HEX[k]} strokeWidth={2} fill={HEX[k]} fillOpacity={0.25} />
                ))}
                <Area type="monotone" dataKey="debt" name="Debt" stroke={HEX.debt} strokeWidth={2} fill={HEX.debt} fillOpacity={0.25} />
                <Line type="monotone" dataKey="total" name="Net worth" stroke="#ffffff" strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : (
        <Card>
          <SectionTitle>History</SectionTitle>
          <p className="mt-2 text-sm text-muted">
            Take snapshots over time and a trend chart will appear here. One is taken automatically each month.
          </p>
        </Card>
      )}

      {snapshots.length > 0 && (
        <Card>
          <SectionTitle>Snapshot log</SectionTitle>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-xs text-muted text-left">
                <th className="font-normal pb-2">Taken</th>
                <th className="font-normal pb-2 text-right">Assets</th>
                <th className="font-normal pb-2 text-right">Investments</th>
                <th className="font-normal pb-2 text-right">Savings</th>
                <th className="font-normal pb-2 text-right">Debt</th>
                <th className="font-normal pb-2 text-right">Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...snapshots].reverse().map((s) => (
                <tr key={s.id} className="border-t border-hairline group">
                  <td className="py-1.5 num text-ink2">{s.takenAt.slice(0, 16).replace("T", " ")}</td>
                  <td className="text-right num">{fmtMoney(s.assets)}</td>
                  <td className="text-right num">{fmtMoney(s.investments)}</td>
                  <td className="text-right num">{fmtMoney(s.savings)}</td>
                  <td className="text-right num text-fixedc">−{fmtMoney(s.debt)}</td>
                  <td className="text-right num font-semibold">{fmtMoneyCents(s.total)}</td>
                  <td className="w-8 text-right">
                    <button
                      className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Delete snapshot"
                      onClick={() => api.del(`snapshots/${s.id}`).then(refresh)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
