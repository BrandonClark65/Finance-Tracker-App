import { subscriptionMonthly, subscriptionsTotal, type Owner } from "../../shared/finance";
import { api, fmtMoney, fmtMoneyCents, ownerLabel, ownerOptions } from "../api";
import { Card, EditableNumber, EditableText, OwnerSelect, SectionTitle } from "../components/ui";
import { usePlan } from "../PlanContext";

export default function Subscriptions() {
  const { plan, refresh } = usePlan();
  if (!plan) return null;

  const { subscriptions, people } = plan;
  const upd = (id: number, body: unknown) => api.put(`subscriptions/${id}`, body).then(refresh);
  const owners = ownerOptions(people);
  const label = (o: Owner) => ownerLabel(o, people);

  const total = subscriptionsTotal(subscriptions);
  const activeCount = subscriptions.filter((s) => s.active).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Subscriptions</h1>
        <p className="text-sm text-muted">
          Each group's total flows automatically into that plan's Fixed Costs. Yearly prices are converted to monthly.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <Card glow>
          <SectionTitle>Household / month</SectionTitle>
          <div className="mt-1 text-3xl font-bold num">{fmtMoneyCents(total)}</div>
          <div className="text-sm text-ink2 mt-1 num">
            {activeCount} active · {fmtMoney(total * 12)}/yr
          </div>
        </Card>
        {owners.map((o) => {
          const t = subscriptionsTotal(subscriptions, o);
          return (
            <Card key={o}>
              <SectionTitle>{label(o)}</SectionTitle>
              <div className="mt-1 text-3xl font-bold num">{fmtMoneyCents(t)}</div>
              <div className="text-sm text-ink2 mt-1 num">{fmtMoney(t * 12)}/yr</div>
            </Card>
          );
        })}
      </div>

      {owners.map((o) => {
        const rows = subscriptions.filter((s) => s.owner === o);
        return (
          <Card key={o}>
            <SectionTitle>{label(o)} subscriptions</SectionTitle>
            <table className="mt-3 w-full text-sm table-fixed">
              <thead>
                <tr className="text-xs text-muted text-left">
                  <th className="font-normal pb-2 w-12">Active</th>
                  <th className="font-normal pb-2">Subscription</th>
                  <th className="font-normal pb-2 w-28">Paid by</th>
                  <th className="font-normal pb-2 w-24">Billed</th>
                  <th className="font-normal pb-2 text-right w-24" title="What you're charged each billing cycle">Charged</th>
                  <th className="font-normal pb-2 text-right w-24" title="Yearly charges spread per month; this is what counts toward Fixed Costs">Per month</th>
                  <th className="font-normal pb-2 text-right w-20">Per year</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const monthly = subscriptionMonthly(s);
                  return (
                    <tr key={s.id} className={`border-t border-hairline group ${s.active ? "" : "opacity-45"}`}>
                      <td className="py-1.5">
                        <input type="checkbox" checked={s.active} onChange={(e) => upd(s.id, { active: e.target.checked })} title="Counts toward Fixed Costs when checked" />
                      </td>
                      <td>
                        <EditableText value={s.name} onCommit={(name) => upd(s.id, { name })} />
                      </td>
                      <td>
                        <OwnerSelect value={s.owner} options={owners} label={label} onChange={(owner) => upd(s.id, { owner })} />
                      </td>
                      <td>
                        <select
                          className="bg-card2 border border-hairline rounded px-2 py-0.5 text-xs text-ink2"
                          value={s.cycle}
                          onChange={(e) => upd(s.id, { cycle: e.target.value })}
                          aria-label="Billing cycle"
                        >
                          <option value="monthly">monthly</option>
                          <option value="yearly">yearly</option>
                        </select>
                      </td>
                      <td className="text-right">
                        <EditableNumber value={s.cost} format={fmtMoneyCents} onCommit={(cost) => upd(s.id, { cost })} />
                      </td>
                      <td className="text-right num">{s.cycle === "yearly" ? fmtMoneyCents(monthly) : ""}</td>
                      <td className="text-right num text-ink2">{fmtMoney(monthly * 12)}</td>
                      <td className="w-8 text-right">
                        <button
                          className="text-muted hover:text-bad px-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => api.del(`subscriptions/${s.id}`).then(refresh)}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button
              className="mt-2 text-xs text-accent hover:underline"
              onClick={() => api.post("subscriptions", { owner: o, name: "New subscription", cost: 0, cycle: "monthly", active: true }).then(refresh)}
            >
              + Add subscription
            </button>
          </Card>
        );
      })}
    </div>
  );
}
