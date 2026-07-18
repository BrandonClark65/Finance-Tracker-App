import { useState } from "react";
import { api, fmtMoneyCents, fmtPct } from "../api";
import { Card, EditableNumber, EditableText, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

export default function HouseSplit() {
  const { plan, refresh } = usePlan();
  const [copied, setCopied] = useState(false);
  if (!plan) return null;

  const { splitPeople, splitBills, split } = plan;
  const upd = (url: string, body: unknown) => api.put(url, body).then(refresh);

  const me = split.shares.find((s) => s.isMe);
  const partner = split.shares.find((s) => !s.isMe);

  const copySummary = async () => {
    const lines = [
      `House split (by income: ${me?.name} ${fmtPct(me?.share ?? 0)} / ${partner?.name} ${fmtPct(partner?.share ?? 0)})`,
      ...split.bills.map(
        (b) =>
          `• ${b.name}: total ${fmtMoneyCents(b.totalMonthly)} → ${me?.name} pays ${fmtMoneyCents(b.myAmount)}${
            b.flatAddonMine ? ` (incl. ${fmtMoneyCents(b.flatAddonMine)} flat)` : ""
          }, ${partner?.name} pays ${fmtMoneyCents(b.partnerAmount)}`
      ),
      `Total ${me?.name}: ${fmtMoneyCents(split.myTotal)}/mo`,
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">House Split</h1>
          <p className="text-sm text-muted">Shared bills, split proportionally to income.</p>
        </div>
        <button
          onClick={copySummary}
          className="rounded-lg bg-accent/15 border border-accent/40 text-accent px-4 py-2 text-sm font-medium hover:bg-accent/25 transition-colors"
        >
          {copied ? "✓ Copied!" : "📋 Copy summary"}
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <SectionTitle>Who</SectionTitle>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-xs text-muted text-left">
                <th className="font-normal pb-2">Person</th>
                <th className="font-normal pb-2 text-right">Annual income</th>
                <th className="font-normal pb-2 text-right">Share</th>
              </tr>
            </thead>
            <tbody>
              {splitPeople.map((p) => {
                const share = split.shares.find((s) => s.personId === p.id)?.share ?? 0;
                return (
                  <tr key={p.id} className="border-t border-hairline">
                    <td className="py-1.5">
                      <EditableText value={p.name} onCommit={(name) => upd(`split-people/${p.id}`, { name })} />
                      {p.isMe && <span className="ml-2 text-[10px] uppercase bg-accent/15 text-accent rounded-full px-2 py-0.5">me</span>}
                    </td>
                    <td className="text-right">
                      <EditableNumber value={p.annualIncome} format={fmtMoneyCents} onCommit={(annualIncome) => upd(`split-people/${p.id}`, { annualIncome })} />
                    </td>
                    <td className="text-right num font-semibold">{fmtPct(share, 2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <Card glow>
          <SectionTitle>Your monthly total</SectionTitle>
          <div className="mt-1 text-4xl font-bold num">{fmtMoneyCents(split.myTotal)}</div>
          <p className="mt-2 text-sm text-ink2">
            These amounts flow straight into your Fixed Costs — change a bill here and the Spending Plan updates instantly.
          </p>
        </Card>
      </div>

      <Card>
        <SectionTitle>Shared bills</SectionTitle>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-xs text-muted text-left">
              <th className="font-normal pb-2">Bill</th>
              <th className="font-normal pb-2 text-right">Total / mo</th>
              <th className="font-normal pb-2 text-right">My flat add-on</th>
              <th className="font-normal pb-2 text-center">Round share %</th>
              <th className="font-normal pb-2 text-right">I pay</th>
              <th className="font-normal pb-2 text-right">{partner?.name ?? "Partner"} pays</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {splitBills.map((bill) => {
              const row = split.bills.find((b) => b.billId === bill.id)!;
              return (
                <tr key={bill.id} className="border-t border-hairline group">
                  <td className="py-1.5">
                    <EditableText value={bill.name} onCommit={(name) => upd(`split-bills/${bill.id}`, { name })} />
                  </td>
                  <td className="text-right">
                    <EditableNumber value={bill.totalMonthly} format={fmtMoneyCents} onCommit={(totalMonthly) => upd(`split-bills/${bill.id}`, { totalMonthly })} />
                  </td>
                  <td className="text-right">
                    <EditableNumber value={bill.flatAddonMine} format={fmtMoneyCents} onCommit={(flatAddonMine) => upd(`split-bills/${bill.id}`, { flatAddonMine })} />
                  </td>
                  <td className="text-center">
                    <input
                      type="checkbox"
                      checked={bill.roundShare}
                      onChange={(e) => upd(`split-bills/${bill.id}`, { roundShare: e.target.checked })}
                      title="Round my share % to 2 decimals (like the spreadsheet did for rent)"
                    />
                  </td>
                  <td className="text-right num font-semibold">{fmtMoneyCents(row.myAmount)}</td>
                  <td className="text-right num text-ink2">{fmtMoneyCents(row.partnerAmount)}</td>
                  <td className="w-8 text-right">
                    <button
                      className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => api.del(`split-bills/${bill.id}`).then(refresh)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
            <tr className="border-t border-hairline font-semibold">
              <td className="py-2">Total</td>
              <td className="text-right num">{fmtMoneyCents(split.bills.reduce((a, b) => a + b.totalMonthly, 0))}</td>
              <td />
              <td />
              <td className="text-right num">{fmtMoneyCents(split.myTotal)}</td>
              <td className="text-right num text-ink2">{fmtMoneyCents(split.bills.reduce((a, b) => a + b.partnerAmount, 0))}</td>
              <td />
            </tr>
          </tbody>
        </table>
        <button
          className="mt-2 text-xs text-accent hover:underline"
          onClick={async () => {
            const { id } = await api.post("split-bills", { name: "New bill", totalMonthly: 0, flatAddonMine: 0, roundShare: false });
            await api.post("budget-items", { bucket: "fixed", name: "New bill", amount: 0, source: `split:${id}`, note: "", sort: 99 });
            await refresh();
          }}
        >
          + Add bill (auto-links into Fixed Costs)
        </button>
      </Card>
    </div>
  );
}
