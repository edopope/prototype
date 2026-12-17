"use client";

import { useMemo } from "react";
import Link from "next/link";
import { DataTable, EmptyState, Grid, Stack, StatCard, StatusBadge, Text, type DataTableColumn } from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useFacilities, useLookups } from "@/lib/data/hooks";
import { moneyShort, number, pct } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import { coverage } from "../cover";
import { useCollateralView } from "../store";

type Row = { id: string; obligorName: string; product: string; facility: number; items: number; value: number; ineligible: number; coveragePct: number; shortfall: number; status: string };
const tones = { Covered: "success", Shortfall: "danger", Unsecured: "neutral" } as const;

/** Exposure and coverage per credit request (facility): haircut-adjusted perfected collateral vs the facility amount. */
export function CoveragePage() {
  const view = useCollateralView();
  const facilities = useFacilities();
  const { obligor } = useLookups();
  const minCover = useRule<number>("collateral.coverage.minCoverPct");

  const rows: Row[] = useMemo(() => {
    const byFacility = new Map<string, typeof view>();
    for (const c of view) for (const id of c.facilityIds) byFacility.set(id, [...(byFacility.get(id) ?? []), c]);
    return facilities
      .filter((f) => f.status === "Active" || f.status === "Pending disbursement")
      .map((f) => {
        const items = byFacility.get(f.id) ?? [];
        const r = coverage(items, f.approvedAmount, minCover);
        return {
          id: f.id,
          obligorName: obligor.get(f.obligorId)?.name ?? f.obligorId,
          product: f.product,
          facility: f.approvedAmount,
          items: items.length,
          value: r.collateralValue,
          ineligible: r.ineligibleValue,
          coveragePct: r.coveragePct,
          shortfall: r.shortfall,
          status: r.status === "covered" ? "Covered" : r.status === "shortfall" ? "Shortfall" : "Unsecured",
        };
      });
  }, [view, facilities, obligor, minCover]);

  const total = rows.reduce((a, r) => a + r.facility, 0);
  const secured = rows.reduce((a, r) => a + r.value, 0);
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const columns: DataTableColumn<Row>[] = [
    { id: "id", header: "Credit request / facility", accessor: "id", sortable: true, cell: (r) => <span className="font-mono">{r.id}</span> },
    {
      id: "obligor",
      header: "Obligor",
      accessor: "obligorName",
      sortable: true,
      cell: (r) => (
        <Stack gap="none">
          <span className="font-medium text-fg">{r.obligorName}</span>
          <Text variant="caption" tone="subtle">
            {r.product}
          </Text>
        </Stack>
      ),
    },
    { id: "facility", header: "Facility", accessor: "facility", numeric: true, sortable: true, cell: (r) => moneyShort(r.facility) },
    { id: "items", header: "Items", accessor: "items", numeric: true, sortable: true },
    { id: "value", header: "Collateral after haircut", accessor: "value", numeric: true, sortable: true, cell: (r) => moneyShort(r.value) },
    { id: "ineligible", header: "Not yet perfected", accessor: "ineligible", numeric: true, sortable: true, cell: (r) => (r.ineligible ? moneyShort(r.ineligible) : "—") },
    { id: "cover", header: "Coverage", accessor: "coveragePct", numeric: true, sortable: true, cell: (r) => pct(r.coveragePct, 0) },
    { id: "shortfall", header: "Shortfall", accessor: "shortfall", numeric: true, sortable: true, cell: (r) => (r.shortfall ? moneyShort(r.shortfall) : "—") },
    { id: "status", header: "Status", accessor: "status", sortable: true, cell: (r) => <StatusBadge status={r.status} tones={tones} /> },
  ];

  return (
    <ModulePage
      module="collateral"
      description={`Exposure and collateral coverage per credit request. Coverage is the haircut-adjusted value of perfected collateral over the facility amount; minimum cover ${minCover}% is a business rule (demo default).`}
    >
      <Stack gap="large">
        <Grid columns={{ base: 2, lg: 4 }} gap="medium">
          <StatCard label="Facilities" value={number(rows.length)} />
          <StatCard label="Portfolio coverage" value={pct(total > 0 ? (secured / total) * 100 : 0, 0)} hint={`${moneyShort(secured)} vs ${moneyShort(total)}`} tone={secured >= (total * minCover) / 100 ? "success" : "warning"} />
          <StatCard label="Below minimum" value={number(count("Shortfall"))} tone="danger" />
          <StatCard label="Unsecured" value={number(count("Unsecured"))} tone="warning" />
        </Grid>
        <DataTable
          label="Collateral coverage by credit request"
          data={rows}
          columns={columns}
          getRowId={(r) => r.id}
          linkComponent={Link}
          searchable
          searchPlaceholder="Search facility or obligor"
          density="compact"
          filters={[{ id: "status", label: "Status", columnId: "status" }]}
          exportFilename="collateral-coverage.csv"
          emptyState={<EmptyState title="No facilities" description="No live facilities to report on." />}
        />
      </Stack>
    </ModulePage>
  );
}
