"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { Alert, Button, DataTable, EmptyState, Grid, Stack, StatCard, StatusBadge, Text, type DataTableColumn } from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useRole } from "@/lib/auth/session";
import { useFacilities, useLookups } from "@/lib/data/hooks";
import { DEMO_NOW } from "@/lib/data/seed";
import { date, number } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import { daysTo, insuranceStatus, type InsuranceState } from "../cover";
import { buildCollateralAlerts, collateralAbilities } from "../logic";
import { sendReminders } from "../service";
import { useCollateralStore, useCollateralView } from "../store";

export const insuranceTones: Record<string, "success" | "warning" | "danger" | "neutral"> = { Valid: "success", "Expiring soon": "warning", Expired: "danger", "No policy": "neutral" };
export const insuranceLabel: Record<InsuranceState, string> = { valid: "Valid", expiring: "Expiring soon", expired: "Expired", none: "No policy" };

type Row = { id: string; obligorName: string; description: string; expiry?: string; days?: number; status: string; reminder: string };

export function InsurancePage() {
  const view = useCollateralView();
  const facilities = useFacilities();
  const { obligor } = useLookups();
  const warn = useRule<number>("collateral.insurance.warningDays");
  const reminders = useCollateralStore((s) => s.reminders);
  const can = collateralAbilities(useRole()?.id);
  const [message, setMessage] = useState<string | null>(null);

  const rows: Row[] = useMemo(
    () =>
      view
        .filter((c) => c.insuranceExpiryEffective)
        .map((c) => {
          const st = insuranceStatus(c.insuranceExpiryEffective, DEMO_NOW, warn);
          const sent = !!(reminders[`${c.id}-ie`] || reminders[`${c.id}-ix`]);
          return {
            id: c.id,
            obligorName: obligor.get(c.obligorId)?.name ?? c.obligorId,
            description: c.description,
            expiry: c.insuranceExpiryEffective,
            days: c.insuranceExpiryEffective ? daysTo(c.insuranceExpiryEffective, DEMO_NOW) : undefined,
            status: insuranceLabel[st],
            reminder: sent ? "Sent" : st === "valid" ? "Not due" : "Pending",
          };
        })
        .sort((a, b) => (a.days ?? 0) - (b.days ?? 0)),
    [view, obligor, warn, reminders],
  );

  const remind = () => {
    const alerts = buildCollateralAlerts(view, facilities, (c) => (c as (typeof view)[number]).mtm).filter((a) => a.kind.startsWith("Insurance"));
    const n = sendReminders(alerts, view);
    setMessage(n ? `${n} insurance reminder${n === 1 ? "" : "s"} sent.` : "No new insurance reminders. Every open expiry alert has already been notified.");
  };

  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const columns: DataTableColumn<Row>[] = [
    { id: "id", header: "Collateral", accessor: "id", sortable: true, cell: (r) => <span className="font-mono">{r.id}</span> },
    {
      id: "obligor",
      header: "Obligor / asset",
      accessor: "obligorName",
      sortable: true,
      cell: (r) => (
        <Stack gap="none">
          <span className="font-medium text-fg">{r.obligorName}</span>
          <Text variant="caption" tone="subtle">
            {r.description}
          </Text>
        </Stack>
      ),
    },
    { id: "expiry", header: "Policy expiry", accessor: "expiry", sortable: true, cell: (r) => (r.expiry ? date(r.expiry) : "—") },
    { id: "days", header: "Days to expiry", accessor: "days", numeric: true, sortable: true, cell: (r) => (r.days === undefined ? "—" : r.days < 0 ? `${number(-r.days)} overdue` : number(r.days)) },
    { id: "status", header: "Status", accessor: "status", sortable: true, cell: (r) => <StatusBadge status={r.status} tones={insuranceTones} /> },
    { id: "reminder", header: "Reminder", accessor: "reminder", sortable: true },
  ];

  return (
    <ModulePage
      module="collateral"
      description="Insurance policies on collateral: expiry, status and expiry reminders. Reminders are sent once per policy alert to the collateral and credit administration officers."
      actions={
        can.manage ? (
          <Button variant="secondary" iconBefore={<BellRing aria-hidden className="size-4" />} onClick={remind}>
            Send expiry reminders
          </Button>
        ) : undefined
      }
    >
      <Stack gap="large">
        {message && <Alert tone="info">{message}</Alert>}
        <Grid columns={{ base: 2, lg: 4 }} gap="medium">
          <StatCard label="Policies" value={number(rows.length)} />
          <StatCard label="Valid" value={number(count("Valid"))} tone="success" />
          <StatCard label="Expiring soon" value={number(count("Expiring soon"))} hint={`Within ${warn} days`} tone="warning" />
          <StatCard label="Expired" value={number(count("Expired"))} tone="danger" />
        </Grid>
        <DataTable
          label="Insurance policies"
          data={rows}
          columns={columns}
          getRowId={(r) => r.id}
          getRowHref={(r) => `/collateral/item?id=${r.id}&tab=perfection`}
          linkComponent={Link}
          searchable
          searchPlaceholder="Search obligor or collateral"
          density="compact"
          filters={[{ id: "status", label: "Status", columnId: "status" }]}
          exportFilename="collateral-insurance.csv"
          emptyState={<EmptyState title="No insured collateral" description="No collateral on the register carries an insurance policy." />}
        />
      </Stack>
    </ModulePage>
  );
}
