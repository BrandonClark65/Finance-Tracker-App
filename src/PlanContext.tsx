import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchPlan, type Plan } from "./api";

interface PlanCtx {
  plan: Plan | null;
  error: string | null;
  refresh: () => Promise<void>;
}

const Ctx = createContext<PlanCtx>({ plan: null, error: null, refresh: async () => {} });

export function PlanProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setPlan(await fetchPlan());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return <Ctx.Provider value={{ plan, error, refresh }}>{children}</Ctx.Provider>;
}

export const usePlan = () => useContext(Ctx);
