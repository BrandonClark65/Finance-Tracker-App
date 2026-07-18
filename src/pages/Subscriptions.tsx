import { api, fmtMoney, fmtMoneyCents } from "../api";
import { Card, EditableNumber, EditableText, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

export default function Subscriptions() {
  const { plan, refresh } = usePlan();
  if (!plan) return null;

  const { subscriptions } = plan;
  const upd = (id: number, body: unknown) => api.put(`subscriptions/${id}`, body).then(refresh);

  const active = subscriptions.filter((s) => s.active);
  const total = active.reduce((a, s) => a + s.monthlyCost, 0);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Subscriptions</h1>
        <p className="text-sm text-muted">
          The total flows automatically into Fixed Costs — no more re-typing it.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card glow>
          <SectionTitle>Monthly total</SectionTitle>
          <div className="mt-1 text-4xl font-bold num">{fmtMoneyCents(total)}</div>
          <div className="text-sm text-ink2 mt-1 num">{active.length} active</div>
        </Card>
        <Card>
          <SectionTitle>Per year</SectionTitle>
          <div className="mt-1 text-4xl font-bold num text-fun">{fmtMoney(total * 12)}</div>
          <p className="text-sm text-ink2 mt-1">what these cost you annually</p>
        </Card>
        <Card>
          <SectionTitle>Per week</SectionTitle>
          <div className="mt-1 text-4xl font-bold num">{fmtMoneyCents((total * 12) / 52)}</div>
          <p className="text-sm text-ink2 mt-1">a coffee-math sanity check</p>
        </Card>
      </div>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted text-left">
              <th className="font-normal pb-2">Active</th>
              <th className="font-normal pb-2">Subscription</th>
              <th className="font-normal pb-2 text-right">Cost / mo</th>
              <th className="font-normal pb-2 text-right">Cost / yr</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {subscriptions.map((s) => (
              <tr key={s.id} className={`border-t border-hairline group ${s.active ? "" : "opacity-45"}`}>
                <td className="py-1.5">
                  <input type="checkbox" checked={s.active} onChange={(e) => upd(s.id, { active: e.target.checked })} title="Counts toward Fixed Costs when checked" />
                </td>
                <td>
                  <EditableText value={s.name} onCommit={(name) => upd(s.id, { name })} />
                </td>
                <td className="text-right">
                  <EditableNumber value={s.monthlyCost} format={fmtMoneyCents} onCommit={(monthlyCost) => upd(s.id, { monthlyCost })} />
                </td>
                <td className="text-right num text-ink2">{fmtMoney(s.monthlyCost * 12)}</td>
                <td className="w-8 text-right">
                  <button
                    className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => api.del(`subscriptions/${s.id}`).then(refresh)}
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
          onClick={() => api.post("subscriptions", { name: "New subscription", monthlyCost: 0, active: true }).then(refresh)}
        >
          + Add subscription
        </button>
      </Card>
    </div>
  );
}
