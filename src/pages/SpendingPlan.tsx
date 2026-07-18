import { Link } from "react-router-dom";
import type { ResolvedBudgetItem } from "../../shared/finance";
import { api, fmtMoneyCents, fmtPct } from "../api";
import { BUCKET_COLORS, BucketBar, Card, EditableNumber, EditableText, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

const BUCKET_ORDER = ["fixed", "investments", "savings"] as const;

export default function SpendingPlan() {
  const { plan, refresh } = usePlan();
  if (!plan) return null;

  const { incomeSources, budgetItems, pretaxContributions, summary } = plan;

  const upd = (url: string, body: unknown) => api.put(url, body).then(refresh);
  const del = (url: string) => api.del(url).then(refresh);

  const addItem = (bucket: string) =>
    api
      .post("budget-items", { bucket, name: "New item", amount: 0, source: "manual", note: "", sort: 99 })
      .then(refresh);

  const bucketSummaryFor = (b: string) => summary.buckets.find((x) => x.bucket === b)!;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Conscious Spending Plan</h1>
        <p className="text-sm text-muted">Click any number or name to edit. Auto rows update themselves.</p>
      </header>

      {/* Income */}
      <Card>
        <SectionTitle>Income</SectionTitle>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-xs text-muted text-left">
              <th className="font-normal pb-2">Source</th>
              <th className="font-normal pb-2">Type</th>
              <th className="font-normal pb-2 text-right">Amount</th>
              <th className="font-normal pb-2 text-right">Gross / mo</th>
              <th className="font-normal pb-2 text-right">Net / mo</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {incomeSources.map((s) => (
              <tr key={s.id} className="border-t border-hairline">
                <td className="py-1.5">
                  <EditableText value={s.name} onCommit={(name) => upd(`income-sources/${s.id}`, { name })} />
                </td>
                <td>
                  <select
                    className="bg-card2 border border-hairline rounded px-2 py-1 text-xs"
                    value={s.kind}
                    onChange={(e) => upd(`income-sources/${s.id}`, { kind: e.target.value })}
                  >
                    <option value="biweekly">biweekly paycheck</option>
                    <option value="monthly">monthly</option>
                  </select>
                </td>
                <td className="text-right">
                  <EditableNumber value={s.amount} format={fmtMoneyCents} onCommit={(amount) => upd(`income-sources/${s.id}`, { amount })} />
                </td>
                <td className="text-right">
                  <EditableNumber value={s.grossMonthly} format={fmtMoneyCents} onCommit={(grossMonthly) => upd(`income-sources/${s.id}`, { grossMonthly })} />
                </td>
                <td className="text-right num text-ink2">
                  {fmtMoneyCents(s.kind === "biweekly" ? (s.amount * 26) / 12 : s.amount)}
                </td>
                <td className="text-right">
                  <button className="text-muted hover:text-bad px-1" title="Delete" onClick={() => del(`income-sources/${s.id}`)}>✕</button>
                </td>
              </tr>
            ))}
            <tr className="border-t border-hairline font-semibold">
              <td className="py-2" colSpan={4}>Net monthly take-home</td>
              <td className="text-right num">{fmtMoneyCents(summary.netMonthly)}</td>
              <td />
            </tr>
          </tbody>
        </table>
        <button className="mt-2 text-xs text-accent hover:underline" onClick={() => api.post("income-sources", { name: "New income", kind: "monthly", amount: 0, grossMonthly: 0 }).then(refresh)}>
          + Add income source
        </button>
      </Card>

      {/* Buckets */}
      {BUCKET_ORDER.map((bucket) => {
        const items = budgetItems.filter((i) => i.bucket === bucket);
        const bs = bucketSummaryFor(bucket);
        return (
          <Card key={bucket}>
            <div className="flex items-baseline justify-between gap-6">
              <SectionTitle color={BUCKET_COLORS[bucket]}>
                {bs.label} · {fmtMoneyCents(bs.total)}
              </SectionTitle>
              <span className="num text-sm" style={{ color: BUCKET_COLORS[bucket] }}>
                {fmtPct(bs.pctOfNet)} of take-home (target {fmtPct(bs.targetLow, 0)}–{fmtPct(bs.targetHigh, 0)})
              </span>
            </div>
            <div className="mt-3 mb-4">
              <BucketBar pct={bs.pctOfNet} targetLow={bs.targetLow} targetHigh={bs.targetHigh} color={BUCKET_COLORS[bucket]} />
            </div>
            <table className="w-full text-sm">
              <tbody>
                {items.map((item) => (
                  <BudgetRow key={item.id} item={item} onUpdate={upd} onDelete={del} />
                ))}
              </tbody>
            </table>
            <button className="mt-2 text-xs text-accent hover:underline" onClick={() => addItem(bucket)}>
              + Add line
            </button>
            {bucket === "investments" && (
              <div className="mt-4 pt-3 border-t border-hairline">
                {pretaxContributions.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span className="text-ink2">
                      {p.name} <span className="text-xs text-muted">(pre-tax — not part of take-home, counts toward retirement)</span>
                    </span>
                    <EditableNumber value={p.amount} format={fmtMoneyCents} onCommit={(amount) => upd(`pretax-contributions/${p.id}`, { amount })} />
                  </div>
                ))}
                <div className="mt-1 text-xs text-muted num">
                  Total invested monthly (incl. pre-tax): {fmtMoneyCents(summary.retirementMonthlyContribution)}
                </div>
              </div>
            )}
          </Card>
        );
      })}

      {/* Guilt-free */}
      <Card>
        <div className="flex items-baseline justify-between gap-6">
          <SectionTitle color={BUCKET_COLORS.guiltFree}>
            Guilt-Free Spending · {fmtMoneyCents(summary.guiltFree)}
          </SectionTitle>
          <span className="num text-sm" style={{ color: BUCKET_COLORS.guiltFree }}>
            {fmtPct(bucketSummaryFor("guiltFree").pctOfNet)} of take-home (target 20–35%)
          </span>
        </div>
        <div className="mt-3">
          <BucketBar pct={bucketSummaryFor("guiltFree").pctOfNet} targetLow={0.2} targetHigh={0.35} color={BUCKET_COLORS.guiltFree} />
        </div>
        <p className="mt-3 text-sm text-ink2">
          Whatever's left after the other buckets — dining out, movies, anything you want.{" "}
          <span className="num font-semibold" style={{ color: BUCKET_COLORS.guiltFree }}>
            {fmtMoneyCents(summary.guiltFreeWeekly)}/week
          </span>
        </p>
      </Card>
    </div>
  );
}

function BudgetRow({
  item,
  onUpdate,
  onDelete,
}: {
  item: ResolvedBudgetItem;
  onUpdate: (url: string, body: unknown) => Promise<void>;
  onDelete: (url: string) => Promise<void>;
}) {
  const linked = item.source !== "manual";
  const linkTarget = item.source === "subscriptions" ? "/subscriptions" : item.source.startsWith("split:") ? "/split" : null;
  return (
    <tr className="border-t border-hairline group">
      <td className="py-1.5">
        <EditableText value={item.name} onCommit={(name) => onUpdate(`budget-items/${item.id}`, { name })} />
        {item.note && <span className="ml-2 text-xs text-muted">{item.note}</span>}
      </td>
      <td className="text-right whitespace-nowrap">
        {linked ? (
          <span className="inline-flex items-center gap-2">
            <Link
              to={linkTarget ?? "#"}
              className="text-[10px] uppercase tracking-wide bg-accent/15 text-accent rounded-full px-2 py-0.5 hover:bg-accent/25"
              title={item.linkedLabel ?? undefined}
            >
              auto · {item.linkedLabel}
            </Link>
            <span className="num">{fmtMoneyCents(item.resolvedAmount)}</span>
          </span>
        ) : (
          <EditableNumber value={item.amount} format={fmtMoneyCents} onCommit={(amount) => onUpdate(`budget-items/${item.id}`, { amount })} />
        )}
      </td>
      <td className="w-8 text-right">
        <button
          className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Delete line"
          onClick={() => onDelete(`budget-items/${item.id}`)}
        >
          ✕
        </button>
      </td>
    </tr>
  );
}
