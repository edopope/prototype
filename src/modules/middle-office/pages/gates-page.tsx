"use client";

/** CMO / MOO gates (review AO-2): per open credit request, Collateral management and Middle office statuses and who it sits with. */
import { useMemo } from "react";
import Link from "next/link";
import { DataTable, EmptyState, Grid, Stack, StatCard, StatusBadge, Text, TextLink, type DataTableColumn } from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useScope } from "@/lib/platform/scope";
import { moneyShort, number } from "@/lib/format";
import { appHref } from "@/modules/origination/actions";
import { useGateRows } from "../hooks";
import { gateScope, type GateRow } from "../logic";

const cmoTones = { "Not required": "neutral", "In progress": "info", Defect: "danger", Cleared: "success" } as const;
const mooTones = { Pending: "info", Queried: "warning", Cleared: "success" } as const;
const sitsTones = { Analyst: "neutral", "Middle office": "accent", "Collateral management": "info", Legal: "warning" } as const;

export function GatesPage() {
  const all = useGateRows();
  const { actor } = useScope();
  const rows = useMemo(() => gateScope(all, actor.roleId, actor.id), [all, actor.roleId, actor.id]);
  const own = actor.roleId === "account-officer" || actor.roleId === "bdm";
  const cmoOpen = rows.filter((r) => r.gate.cmo === "In progress" || r.gate.cmo === "Defect").length;
  const mooOpen = rows.filter((r) => r.gate.moo !== "Cleared").length;
  const clear = rows.filter((r) => r.gate.sitsWith === "Analyst").length;

  const columns: DataTableColumn<GateRow>[] = [
    {
      id: "request",
      header: "Credit request",
      accessor: (r) => r.app.id,
      sortable: true,
      cell: (r) => (
        <Stack gap="none">
          <TextLink as={Link} href={appHref(r.app.id)}>
            {r.app.id}
          </TextLink>
          <Text variant="caption" tone="subtle">
            {r.obligorName} · {r.app.stage}
          </Text>
        </Stack>
      ),
    },
    { id: "amount", header: "Amount", accessor: (r) => r.app.amount, numeric: true, sortable: true, cell: (r) => moneyShort(r.app.amount) },
    { id: "cmo", header: "Collateral management (CMO)", accessor: (r) => r.gate.cmo, sortable: true, cell: (r) => <StatusBadge status={r.gate.cmo} tones={cmoTones} /> },
    { id: "moo", header: "Middle office (MOO)", accessor: (r) => r.gate.moo, sortable: true, cell: (r) => <StatusBadge status={r.gate.moo} tones={mooTones} /> },
    { id: "sits", header: "Sits with", accessor: (r) => r.gate.sitsWith, sortable: true, cell: (r) => <StatusBadge status={r.gate.sitsWith} tones={sitsTones} /> },
    { id: "why", header: "Open items", accessor: (r) => r.gate.reasons.join("; "), cell: (r) => (r.gate.reasons.length ? <Text variant="small">{r.gate.reasons.join("; ")}</Text> : <Text variant="small" tone="subtle">None — gates clear</Text>) },
  ];

  return (
    <ModulePage
      module="middle-office"
      description={own ? "Where your open credit requests sit: Collateral management (CMO) and Middle office (MOO) status for each." : "Open credit requests with separate Collateral management (CMO) and Middle office (MOO) gate statuses, derived from perfection, valuation verification and exposure verification."}
    >
      <Stack gap="large">
        <Grid columns={{ base: 2, lg: 4 }} gap="medium">
          <StatCard label="Open requests" value={number(rows.length)} hint={own ? "Created by you" : "In your scope"} tone="info" />
          <StatCard label="CMO gate open" value={number(cmoOpen)} hint="Perfection incomplete or defect" tone="warning" />
          <StatCard label="MOO gate open" value={number(mooOpen)} hint="Valuation or exposure not verified" tone="warning" />
          <StatCard label="Gates clear" value={number(clear)} hint="Back with the analyst" tone="success" />
        </Grid>
        <DataTable
          label="CMO and MOO gates"
          data={rows}
          columns={columns}
          getRowId={(r) => r.app.id}
          searchable
          density="compact"
          filters={[
            { id: "cmo", label: "CMO", columnId: "cmo" },
            { id: "moo", label: "MOO", columnId: "moo" },
            { id: "sits", label: "Sits with", columnId: "sits" },
          ]}
          exportFilename="cmo-moo-gates.csv"
          emptyState={<EmptyState title="No open gates" description="No open credit requests are waiting on Collateral management or the Middle office." />}
        />
      </Stack>
    </ModulePage>
  );
}
