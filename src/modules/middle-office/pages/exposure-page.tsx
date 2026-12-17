"use client";

/** Exposure & limit utilisation verification per credit request (review MOO-1; PRD §4.1). Verify or query, with a reason. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Alert, Button, DataTable, EmptyState, Field, Grid, Modal, Stack, StatCard, StatusBadge, Text, TextLink, Textarea, type DataTableColumn } from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useCan } from "@/lib/auth/session";
import { moneyShort, number, pct } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import { appHref } from "@/modules/origination/actions";
import { useGateRows } from "../hooks";
import type { GateRow } from "../logic";
import { recordExposureCheck } from "../service";

const stateTones = { Verified: "success", Queried: "warning", Stale: "warning", "Not verified": "neutral" } as const;
const levelTones = { "Within limit": "success", "Near limit": "warning", "Over limit": "danger" } as const;

export function ExposurePage() {
  const rows = useGateRows();
  const canEdit = useCan("middle-office", "edit");
  const [target, setTarget] = useState<{ row: GateRow; outcome: "Verified" | "Queried" } | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const todo = useMemo(() => rows.filter((r) => r.exposure.state !== "Verified").length, [rows]);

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
            {r.obligorName}
          </Text>
        </Stack>
      ),
    },
    { id: "existing", header: "Existing exposure", accessor: (r) => r.exposure.existingNgn, numeric: true, sortable: true, cell: (r) => moneyShort(r.exposure.existingNgn) },
    { id: "request-amt", header: "This request", accessor: (r) => r.exposure.requestAmount, numeric: true, sortable: true, cell: (r) => moneyShort(r.exposure.requestAmount) },
    { id: "total", header: "Exposure incl. request", accessor: (r) => r.exposure.exposureNgn, numeric: true, sortable: true, cell: (r) => moneyShort(r.exposure.exposureNgn) },
    { id: "limit", header: "Single-obligor limit", accessor: (r) => r.exposure.limitNgn, numeric: true, cell: (r) => moneyShort(r.exposure.limitNgn) },
    {
      id: "util",
      header: "Utilisation",
      accessor: (r) => r.exposure.utilisationPct,
      numeric: true,
      sortable: true,
      cell: (r) => (
        <Stack gap="xsmall">
          <span className="font-mono">{pct(r.exposure.utilisationPct)}</span>
          <StatusBadge status={r.exposure.level} tones={levelTones} />
        </Stack>
      ),
    },
    {
      id: "state",
      header: "Verification",
      accessor: (r) => r.exposure.state,
      sortable: true,
      cell: (r) => (
        <Stack gap="xsmall">
          <StatusBadge status={r.exposure.state} tones={stateTones} />
          {r.exposure.stamp && (
            <Text variant="caption" tone="subtle">
              {r.exposure.stamp.by}
            </Text>
          )}
        </Stack>
      ),
    },
    {
      id: "actions",
      header: "",
      accessor: () => "",
      cell: (r) =>
        canEdit ? (
          <Stack direction="horizontal" gap="xsmall">
            <Button size="small" variant="tertiary" onClick={() => setTarget({ row: r, outcome: "Verified" })}>
              Verify
            </Button>
            <Button size="small" variant="text" onClick={() => setTarget({ row: r, outcome: "Queried" })}>
              Query
            </Button>
          </Stack>
        ) : null,
    },
  ];

  return (
    <ModulePage module="middle-office" description="Independently verify, per credit request, that the exposure and limit utilisation agree with the portfolio data. A query needs a reason and returns to the account officer.">
      <Stack gap="large">
        {message && (
          <Alert tone={message.tone} title={message.text} />
        )}
        <Grid columns={{ base: 2, lg: 4 }} gap="medium">
          <StatCard label="Open requests" value={number(rows.length)} tone="info" />
          <StatCard label="To verify" value={number(todo)} hint="Not verified, stale or queried" tone="warning" />
          <StatCard label="Near / over limit" value={number(rows.filter((r) => r.exposure.level !== "Within limit").length)} tone="danger" />
          <StatCard label="Verified" value={number(rows.filter((r) => r.exposure.state === "Verified").length)} tone="success" />
        </Grid>
        <DataTable
          label="Exposure and limit utilisation verification"
          data={rows}
          columns={columns}
          getRowId={(r) => r.app.id}
          searchable
          density="compact"
          defaultSort={{ id: "state", direction: "asc" }}
          filters={[
            { id: "state", label: "Verification", columnId: "state" },
            { id: "util", label: "Utilisation", columnId: "util", options: [{ value: "Near limit", label: "Near limit" }, { value: "Over limit", label: "Over limit" }], filterFn: (r, v) => !v || r.exposure.level === v },
          ]}
          exportFilename="exposure-verification.csv"
          emptyState={<EmptyState title="No open credit requests" description="Nothing to verify right now." />}
        />
      </Stack>
      {target && (
        <CheckModal
          target={target}
          onClose={() => setTarget(null)}
          onDone={(r) => setMessage(r.ok ? { tone: "success", text: `${target.row.app.id} exposure ${target.outcome === "Verified" ? "verified" : "queried"}.` } : { tone: "danger", text: r.reason })}
        />
      )}
    </ModulePage>
  );
}

function CheckModal({ target, onClose, onDone }: { target: { row: GateRow; outcome: "Verified" | "Queried" }; onClose: () => void; onDone: (r: { ok: true } | { ok: false; reason: string }) => void }) {
  const [note, setNote] = useState("");
  const min = useRule<number>("middle-office.exposure.minReasonLength");
  const query = target.outcome === "Queried";
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={query ? "Query exposure" : "Verify exposure"}
      description={`${target.row.app.id} · ${target.row.obligorName} · ${moneyShort(target.row.exposure.exposureNgn)} of ${moneyShort(target.row.exposure.limitNgn)} (${pct(target.row.exposure.utilisationPct)})`}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={query && note.trim().length < min}
            onClick={async () => {
              onDone(await recordExposureCheck(target.row.exposure, target.row.obligorName, target.outcome, note));
              onClose();
            }}
          >
            {query ? "Send query" : "Verify"}
          </Button>
        </>
      }
    >
      <Field label={query ? "Query reason" : "Note (optional)"} htmlFor="mo-exposure-note" required={query}>
        <Textarea id="mo-exposure-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}
