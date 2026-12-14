import { Link, useSearchParams } from "react-router-dom";
import type { Owner, PlanSummary, ResolvedBudgetItem } from "../../shared/finance";
import { api, fmtMoneyCents, fmtPct, ownerLabel } from "../api";
import { BUCKET_COLORS, BucketBar, Card, EditableNumber, EditableText, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

const BUCKET_ORDER = ["fixed", "investments", "savings"] as const;

export default function SpendingPlan() {
  const { plan, refresh } = usePlan();
  const [params, setParams] = useSearchParams();
  if (!plan) return null;

  const { incomeSources, budgetItems, pretaxContributions, household, people } = plan;
  const owner: Owner = params.get("plan") ?? "joint";
  const isJoint = owner === "joint";
  const individual = household.individuals.find((i) => String(i.personId) === owner);
  const summary: PlanSummary | undefined = isJoint ? household.joint : individual?.summary;
  if (!summary) return null;

  const items = budgetItems.filter((i) => i.owner === owner);
  const hasMisc = items.some((i) => i.source === "misc");
  const hasSubs = items.some((i) => i.source === "subscriptions");

  const upd = (url: string, body: unknown) => api.put(url, body).then(refresh);
  const del = (url: string) => api.del(url).then(refresh);

  const addItem = (bucket: string, extra: Record<string, unknown> = {}) =>
    api
      .post("budget-items", {
        owner,
        bucket,
        name: "New item",
        amount: 0,
        source: "manual",
        note: "",
        sort: 99,
        countsTowardRetirement: bucket === "investments",
        ...extra,
      })
      .then(refresh);

  const bucketSummaryFor = (b: string) => summary.buckets.find((x) => x.bucket === b)!;
  const tabs: { owner: Owner; label: string; sub: string }[] = [
    { owner: "joint", label: "Joint", sub: `${fmtMoneyCents(household.joint.netMonthly)} in` },
    ...household.individuals.map((i) => ({
      owner: String(i.personId),
      label: i.name,
      sub: `${fmtPct(i.share)} share`,
    })),
  ];
  const myPretax = pretaxContributions.filter((p) => p.owner === owner);

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Conscious Spending Plan</h1>
          <p className="text-sm text-muted">
            Joint pays shared costs; its guilt-free money is split into each person's own plan.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-hairline bg-card p-1" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.owner}
              role="tab"
              aria-selected={t.owner === owner}
              onClick={() => setParams(t.owner === "joint" ? {} : { plan: t.owner })}
              className={`px-4 py-1.5 rounded-md text-sm transition-colors text-left ${
                t.owner === owner ? "bg-card2 text-ink border border-hairline" : "text-ink2 hover:text-ink border border-transparent"
              }`}
            >
              <div className="font-medium">{t.label}</div>
              <div className="text-[10px] text-muted num">{t.sub}</div>
            </button>
          ))}
        </div>
      </header>

      {/* Income */}
      {isJoint ? (
        <Card>
          <SectionTitle>Joint income</SectionTitle>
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
                <td className="py-2" colSpan={3}>Household take-home</td>
                <td className="text-right num text-ink2 font-normal">{fmtMoneyCents(summary.grossMonthly)}</td>
                <td className="text-right num">{fmtMoneyCents(summary.netMonthly)}</td>
                <td />
              </tr>
            </tbody>
          </table>
          <button className="mt-2 text-xs text-accent hover:underline" onClick={() => api.post("income-sources", { name: "New income", kind: "monthly", amount: 0, grossMonthly: 0 }).then(refresh)}>
            + Add income source
          </button>
        </Card>
      ) : (
        individual && (
          <Card>
            <SectionTitle>{individual.name}'s take-home</SectionTitle>
            <div className="mt-2 flex items-baseline gap-4">
              <span className="text-3xl font-bold num">{fmtMoneyCents(summary.netMonthly)}</span>
              <span className="text-sm text-ink2">
                = {fmtPct(individual.share, 2)} of the joint guilt-free {fmtMoneyCents(household.joint.guiltFree)}
              </span>
            </div>
            <Link to="/split" className="mt-2 inline-block text-xs text-accent hover:underline">
              Share is set by annual income on the Guilt-Free Split page →
            </Link>
          </Card>
        )
      )}

      {/* Buckets */}
      {BUCKET_ORDER.map((bucket) => {
        const rows = items.filter((i) => i.bucket === bucket);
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
              {bucket !== "savings" && rows.length > 0 && (
                <thead>
                  <tr className="text-[10px] uppercase tracking-wide text-muted">
                    <th />
                    <th className="font-normal pb-1 text-center w-20">
                      {bucket === "fixed" ? (hasMisc ? "In Misc" : "") : "Retirement"}
                    </th>
                    <th />
                    <th />
                  </tr>
                </thead>
              )}
              <tbody>
                {rows.map((item) => (
                  <BudgetRow key={item.id} item={item} showMiscToggle={hasMisc} onUpdate={upd} onDelete={del} />
                ))}
              </tbody>
            </table>
            <div className="mt-2 flex gap-4 text-xs">
              <button className="text-accent hover:underline" onClick={() => addItem(bucket)}>
                + Add line
              </button>
              {bucket === "fixed" && !hasSubs && (
                <button className="text-accent hover:underline" onClick={() => addItem("fixed", { name: "Subscriptions", source: "subscriptions" })}>
                  + Add subscriptions row
                </button>
              )}
              {bucket === "fixed" && !hasMisc && (
                <button className="text-accent hover:underline" onClick={() => addItem("fixed", { name: "Miscellaneous", source: "misc", amount: 0.1 })}>
                  + Add Misc % row
                </button>
              )}
            </div>
            {bucket === "investments" && (
              <div className="mt-4 pt-3 border-t border-hairline space-y-1">
                {isJoint ? (
                  <div className="text-xs text-muted num">
                    Household retirement contributions (rows ticked "Retirement" in all plans + pre-tax 401ks):{" "}
                    <span className="text-ink2">{fmtMoneyCents(household.retirementMonthlyContribution)}/mo</span>
                  </div>
                ) : (
                  <>
                    {myPretax.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-sm group">
                        <span className="text-ink2">
                          <EditableText value={p.name} onCommit={(name) => upd(`pretax-contributions/${p.id}`, { name })} />
                          <span className="text-xs text-muted">(pre-tax — not part of take-home, counts toward retirement)</span>
                        </span>
                        <span className="flex items-center">
                          <EditableNumber value={p.amount} format={fmtMoneyCents} onCommit={(amount) => upd(`pretax-contributions/${p.id}`, { amount })} />
                          <button
                            className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            title="Delete"
                            onClick={() => del(`pretax-contributions/${p.id}`)}
                          >
                            ✕
                          </button>
                        </span>
                      </div>
                    ))}
                    <button
                      className="text-xs text-accent hover:underline"
                      onClick={() => api.post("pretax-contributions", { owner, name: "401k", amount: 0 }).then(refresh)}
                    >
                      + Add pre-tax contribution (401k)
                    </button>
                  </>
                )}
              </div>
            )}
          </Card>
        );
      })}

      {/* Guilt-free */}
      <Card>
        <div className="flex items-baseline justify-between gap-6">
          <SectionTitle color={BUCKET_COLORS.guiltFree}>
            {isJoint ? "Guilt-Free → individual accounts" : "Guilt-Free Spending"} · {fmtMoneyCents(summary.guiltFree)}
          </SectionTitle>
          <span className="num text-sm" style={{ color: BUCKET_COLORS.guiltFree }}>
            {fmtPct(bucketSummaryFor("guiltFree").pctOfNet)} of take-home (target 20–35%)
          </span>
        </div>
        <div className="mt-3">
          <BucketBar pct={bucketSummaryFor("guiltFree").pctOfNet} targetLow={0.2} targetHigh={0.35} color={BUCKET_COLORS.guiltFree} />
        </div>
        {isJoint ? (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            {household.individuals.map((i) => (
              <button
                key={i.personId}
                onClick={() => setParams({ plan: String(i.personId) })}
                className="text-left rounded-lg border border-hairline bg-card2/50 px-4 py-2 hover:border-accent/50 transition-colors"
              >
                <div className="text-sm text-ink2">
                  To {i.name} <span className="text-xs text-muted num">({fmtPct(i.share, 2)})</span>
                </div>
                <div className="num font-semibold" style={{ color: BUCKET_COLORS.guiltFree }}>
                  {fmtMoneyCents(i.summary.netMonthly)}/mo
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink2">
            Whatever's left after the other buckets — dining out, movies, anything {ownerLabel(owner, people)} wants.{" "}
            <span className="num font-semibold" style={{ color: BUCKET_COLORS.guiltFree }}>
              {fmtMoneyCents(summary.guiltFreeWeekly)}/week
            </span>
          </p>
        )}
      </Card>
    </div>
  );
}

function BudgetRow({
  item,
  showMiscToggle,
  onUpdate,
  onDelete,
}: {
  item: ResolvedBudgetItem;
  showMiscToggle: boolean;
  onUpdate: (url: string, body: unknown) => Promise<void>;
  onDelete: (url: string) => Promise<void>;
}) {
  const url = `budget-items/${item.id}`;
  let toggle = null;
  if (item.bucket === "fixed" && showMiscToggle && item.source !== "misc") {
    toggle = (
      <input
        type="checkbox"
        checked={!item.excludeFromMisc}
        onChange={(e) => onUpdate(url, { excludeFromMisc: !e.target.checked })}
        title="Include this row in the Miscellaneous % base"
      />
    );
  } else if (item.bucket === "investments") {
    toggle = (
      <input
        type="checkbox"
        checked={item.countsTowardRetirement}
        onChange={(e) => onUpdate(url, { countsTowardRetirement: e.target.checked })}
        title="Count this contribution in the retirement projection"
      />
    );
  }

  return (
    <tr className="border-t border-hairline group">
      <td className="py-1.5">
        <EditableText value={item.name} onCommit={(name) => onUpdate(url, { name })} />
        {item.note && <span className="ml-2 text-xs text-muted">{item.note}</span>}
      </td>
      <td className="text-center w-20">{toggle}</td>
      <td className="text-right whitespace-nowrap">
        {item.source === "subscriptions" ? (
          <span className="inline-flex items-center gap-2">
            <Link
              to="/subscriptions"
              className="text-[10px] uppercase tracking-wide bg-accent/15 text-accent rounded-full px-2 py-0.5 hover:bg-accent/25"
            >
              auto · subscriptions
            </Link>
            <span className="num">{fmtMoneyCents(item.resolvedAmount)}</span>
          </span>
        ) : item.source === "misc" ? (
          <span className="inline-flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-wide bg-accent/15 text-accent rounded-full px-1 py-0.5 inline-flex items-center">
              auto ·
              <EditableNumber
                value={+(item.amount * 100).toFixed(4)}
                format={(n) => `${n}%`}
                onCommit={(pct) => onUpdate(url, { amount: pct / 100 })}
                className="text-[10px]"
                step={0.5}
              />
              of fixed
            </span>
            <span className="num">{fmtMoneyCents(item.resolvedAmount)}</span>
          </span>
        ) : (
          <EditableNumber value={item.amount} format={fmtMoneyCents} onCommit={(amount) => onUpdate(url, { amount })} />
        )}
      </td>
      <td className="w-8 text-right">
        <button
          className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Delete line"
          onClick={() => onDelete(url)}
        >
          ✕
        </button>
      </td>
    </tr>
  );
}
