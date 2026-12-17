"use client";

/** Derived views for the Middle office pages: open credit requests with exposure state and CMO / MOO gates. */
import { useMemo } from "react";
import { useApplications, useCollateral, useFacilities, useLookups } from "@/lib/data/hooks";
import { DEMO_NOW } from "@/lib/data/seed";
import { useRulesStore, getRule } from "@/lib/platform/rules";
import { useCollateralView } from "@/modules/collateral/store";
import { exposureRow, gateFor, itemsOf, type GateRow } from "./logic";
import "./platform";
import { useMiddleOfficeStore } from "./store";

/** One row per open credit request (stage in `middle-office.gates.openStages`). */
export function useGateRows(): GateRow[] {
  const applications = useApplications();
  const facilities = useFacilities();
  const collateral = useCollateral();
  const view = useCollateralView();
  const { obligor } = useLookups();
  const stamps = useMiddleOfficeStore((s) => s.stamps);
  const ruleValues = useRulesStore((s) => s.values);
  return useMemo(() => {
    const open = getRule<string[]>("middle-office.gates.openStages");
    const limitNgn = (getRule<number>("platform.shareholdersFundsNgn") * getRule<number>("origination.singleObligorPct")) / 100;
    const rules = { warnPct: getRule<number>("middle-office.exposure.warnPct"), breachPct: getRule<number>("middle-office.exposure.breachPct"), staleDays: getRule<number>("middle-office.exposure.staleDays") };
    const status = new Map(view.map((c) => [c.id, c.verification.status]));
    return applications
      .filter((a) => open.includes(a.stage))
      .map((app) => {
        const exposure = exposureRow(app, facilities, limitNgn, stamps[app.id] ?? null, rules, DEMO_NOW);
        const gate = gateFor(itemsOf(app, collateral, (id) => status.get(id) ?? "Pending"), exposure.state);
        return { app, obligorName: obligor.get(app.obligorId)?.name ?? app.obligorId, gate, exposure };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applications, facilities, collateral, view, obligor, stamps, ruleValues]);
}
