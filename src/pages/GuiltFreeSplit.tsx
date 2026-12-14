import { useState } from "react";
import { Link } from "react-router-dom";
import { api, fmtMoneyCents, fmtPct } from "../api";
import { BUCKET_COLORS, Card, EditableNumber, EditableText, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

export default function GuiltFreeSplit() {
  const { plan, refresh } = usePlan();
  const [copied, setCopied] = useState(false);
  if (!plan) return null;

  const { household } = plan;
  const upd = (id: number, body: unknown) => api.put(`people/${id}`, body).then(refresh);

  const copySummary = async () => {
    const lines = [
      `Joint guilt-free: ${fmtMoneyCents(household.joint.guiltFree)}/mo, split by income`,
      ...household.individuals.map(
        (i) => `• ${i.name} (${fmtPct(i.share, 2)}): ${fmtMoneyCents(i.summary.netMonthly)}/mo to their account`
      ),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Guilt-Free Split</h1>
          <p className="text-sm text-muted">
            What's left in the joint plan flows to each individual account, in proportion to annual income.
          </p>
        </div>
        <button
          onClick={copySummary}
          className="rounded-lg bg-accent/15 border border-accent/40 text-accent px-4 py-2 text-sm font-medium hover:bg-accent/25 transition-colors"
        >
          {copied ? "✓ Copied!" : "📋 Copy summary"}
        </button>
      </header>

      <Card glow>
        <SectionTitle color={BUCKET_COLORS.guiltFree}>Joint guilt-free to split</SectionTitle>
        <div className="mt-1 text-4xl font-bold num" style={{ color: BUCKET_COLORS.guiltFree }}>
          {fmtMoneyCents(household.joint.guiltFree)}
          <span className="text-sm text-muted font-normal">/mo</span>
        </div>
        <Link to="/plan" className="mt-2 inline-block text-xs text-accent hover:underline">
          Joint take-home − joint fixed, investments and savings →
        </Link>
      </Card>

      <Card>
        <SectionTitle>Split by income</SectionTitle>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-xs text-muted text-left">
              <th className="font-normal pb-2">Person</th>
              <th className="font-normal pb-2 text-right">Annual income</th>
              <th className="font-normal pb-2 text-right">Share</th>
              <th className="font-normal pb-2 text-right">Monthly transfer</th>
              <th className="font-normal pb-2 text-right">Their guilt-free / week</th>
            </tr>
          </thead>
          <tbody>
            {household.individuals.map((i) => (
              <tr key={i.personId} className="border-t border-hairline">
                <td className="py-1.5">
                  <EditableText value={i.name} onCommit={(name) => upd(i.personId, { name })} />
                  {i.isMe && <span className="ml-2 text-[10px] uppercase bg-accent/15 text-accent rounded-full px-2 py-0.5">me</span>}
                </td>
                <td className="text-right">
                  <EditableNumber value={i.annualIncome} format={fmtMoneyCents} onCommit={(annualIncome) => upd(i.personId, { annualIncome })} />
                </td>
                <td className="text-right num">{fmtPct(i.share, 2)}</td>
                <td className="text-right num font-semibold">{fmtMoneyCents(i.summary.netMonthly)}</td>
                <td className="text-right num text-ink2">
                  <Link to={`/plan?plan=${i.personId}`} className="hover:text-accent">
                    {fmtMoneyCents(i.summary.guiltFreeWeekly)}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">
          The weekly figure is what's left after each person's own fixed costs, investments and savings.
        </p>
      </Card>
    </div>
  );
}
