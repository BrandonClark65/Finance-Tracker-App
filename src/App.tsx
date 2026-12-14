import { NavLink, Route, Routes } from "react-router-dom";
import { PlanProvider, usePlan } from "./PlanContext";
import Dashboard from "./pages/Dashboard";
import SpendingPlan from "./pages/SpendingPlan";
import NetWorth from "./pages/NetWorth";
import GuiltFreeSplit from "./pages/GuiltFreeSplit";
import Subscriptions from "./pages/Subscriptions";
import Retirement from "./pages/Retirement";

const NAV = [
  { to: "/", label: "Dashboard", icon: "🛰️" },
  { to: "/plan", label: "Spending Plan", icon: "🎯" },
  { to: "/net-worth", label: "Net Worth", icon: "📈" },
  { to: "/retirement", label: "Retirement", icon: "🌅" },
  { to: "/split", label: "Guilt-Free Split", icon: "💸" },
  { to: "/subscriptions", label: "Subscriptions", icon: "🔁" },
];

function Shell() {
  const { plan, error } = usePlan();

  const shutdown = async () => {
    if (!confirm("Shut down the Finance Tracker server? The page will stop working until you relaunch.")) return;
    try {
      await fetch("/api/shutdown", { method: "POST" });
    } catch {
      /* server exits before responding sometimes */
    }
    document.body.innerHTML =
      '<div style="display:grid;place-items:center;height:100vh;background:#0d0d0d;color:#c3c2b7;font-family:system-ui">Server stopped. You can close this tab — double-click the desktop icon to relaunch.</div>';
  };

  return (
    <div className="min-h-screen flex">
      <aside className="w-56 shrink-0 border-r border-hairline bg-card/60 backdrop-blur flex flex-col sticky top-0 h-screen">
        <div className="px-5 py-6">
          <div className="text-lg font-bold tracking-tight">
            Mission<span className="text-accent"> Control</span>
          </div>
          <div className="text-xs text-muted mt-0.5">Conscious Spending Plan</div>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  isActive ? "bg-card2 text-ink border border-hairline" : "text-ink2 hover:text-ink hover:bg-card2/60"
                }`
              }
            >
              <span aria-hidden>{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-hairline">
          <button
            onClick={shutdown}
            className="w-full text-xs text-muted hover:text-bad px-3 py-2 rounded-lg hover:bg-card2/60 transition-colors text-left"
          >
            ⏻ Shut down server
          </button>
        </div>
      </aside>

      <main className="flex-1 p-8 max-w-7xl">
        {error && (
          <div className="mb-4 rounded-lg border border-bad/50 bg-bad/10 px-4 py-3 text-sm">
            Can't reach the server: {error}
          </div>
        )}
        {plan ? (
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/plan" element={<SpendingPlan />} />
            <Route path="/net-worth" element={<NetWorth />} />
            <Route path="/retirement" element={<Retirement />} />
            <Route path="/split" element={<GuiltFreeSplit />} />
            <Route path="/subscriptions" element={<Subscriptions />} />
          </Routes>
        ) : (
          !error && <div className="text-muted animate-pulse">Loading mission data…</div>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <PlanProvider>
      <Shell />
    </PlanProvider>
  );
}
