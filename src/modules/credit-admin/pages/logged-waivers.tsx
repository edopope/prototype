"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlarmClock, CheckCircle2, ClipboardPlus, Hourglass, ShieldCheck, TimerOff } from "lucide-react";
import { Alert, Button, Checkbox, DataTable, EmptyState, Field, Form, Grid, Input, Modal, Select, Stack, StatCard, StatusBadge, Textarea, type DataTableColumn } from "@credigit/web-ui";
import { DEMO_NOW } from "@/lib/data/seed";
import { date } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import { clearLogged, declineLogged, logWaiver, sweepExpiredLogged, type ActionResult } from "../actions";
import { addDaysIso } from "../common";
import { useFacilityRows } from "../logic";
import { useCreditAdminStore, type LoggedWaiver } from "../store";
import { isInForce, statusSlugs, trackingState, trackingTones, type TrackingState } from "../tracking";

type Row = LoggedWaiver & { state: TrackingState };

const tiles: Array<{ slug: string; label: string; icon: ReactNode; tone: "info" | "success" | "warning" | "danger" | "neutral"; states: TrackingState[] }> = [
  { slug: "pending", label: "Pending", icon: <Hourglass aria-hidden />, tone: "info", states: statusSlugs.pending },
  { slug: "in-force", label: "In force", icon: <ShieldCheck aria-hidden />, tone: "success", states: statusSlugs["in-force"] },
  { slug: "expiring-soon", label: "Expiring soon", icon: <AlarmClock aria-hidden />, tone: "warning", states: statusSlugs["expiring-soon"] },
  { slug: "expired", label: "Expired", icon: <TimerOff aria-hidden />, tone: "danger", states: statusSlugs.expired },
  { slug: "cleared", label: "Cleared", icon: <CheckCircle2 aria-hidden />, tone: "neutral", states: statusSlugs.cleared },
];

/** Logged deferrals and waivers: summary tiles that filter (`?status=`), the register, and the log / clear actions. */
export function LoggedWaivers({ canLog }: { canLog: boolean }) {
  const params = useSearchParams();
  const slug = params.get("status") ?? "";
  const logged = useCreditAdminStore((s) => s.logged);
  const soonDays = useRule<number>("credit-admin.waiverReminderDays");
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<ActionResult | null>(null);
  const facilities = useFacilityRows();

  useEffect(() => {
    sweepExpiredLogged(DEMO_NOW, soonDays);
  }, [logged, soonDays]);

  const rows: Row[] = useMemo(() => Object.values(logged).map((w) => ({ ...w, state: trackingState(w, DEMO_NOW, soonDays) })).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)), [logged, soonDays]);
  const wanted = statusSlugs[slug];
  const shown = wanted ? rows.filter((r) => wanted.includes(r.state)) : rows;
  const facName = (id: string) => facilities.find((f) => f.facility.id === id)?.obligor?.name ?? "";

  const columns: DataTableColumn<Row>[] = [
    { id: "id", header: "Entry", accessor: "id", sortable: true, cell: (r) => <span className="font-mono text-sm font-semibold whitespace-nowrap text-fg">{r.id}</span> },
    { id: "kind", header: "Type", accessor: "kind", sortable: true },
    { id: "facility", header: "Facility", accessor: (r) => `${r.facilityId} ${facName(r.facilityId)}`, cell: (r) => <span className="text-sm">{r.facilityId} · {facName(r.facilityId)}</span> },
    { id: "condition", header: "Condition", accessor: "conditionTitle" },
    { id: "ref", header: "Approval ref", accessor: (r) => (r.agreedAtApproval ? "Agreed at approval" : (r.approvalRef ?? "")), cell: (r) => <span className="text-sm">{r.agreedAtApproval ? "Agreed at approval" : (r.approvalRef ?? "—")}</span> },
    { id: "expiry", header: "Expiry", accessor: (r) => r.expiryDate ?? "", sortable: true, cell: (r) => <span className="font-mono text-sm">{r.expiryDate ? date(r.expiryDate) : "—"}</span> },
    { id: "status", header: "Status", accessor: "state", sortable: true, cell: (r) => <StatusBadge status={r.state} tones={trackingTones} /> },
    {
      id: "actions",
      header: "",
      accessor: () => "",
      cell: (r) =>
        canLog && (isInForce(r.state) || r.state === "Expired") ? (
          <Button size="small" variant="tertiary" onClick={() => setNotice(clearLogged(r))}>
            Clear
          </Button>
        ) : canLog && r.state === "Pending" ? (
          <Button size="small" variant="tertiary" onClick={() => setNotice(declineLogged(r))}>
            Decline
          </Button>
        ) : null,
    },
  ];

  return (
    <Stack gap="medium">
      <Grid columns={{ base: 2, sm: 3, xl: 6 }} gap="medium">
        {tiles.map((t) => (
          <Link key={t.slug} href={slug === t.slug ? "/credit-admin/waivers/" : `/credit-admin/waivers/?status=${t.slug}`} aria-label={`${t.label}: filter the log`} className="block rounded-lg focus-visible:outline-2">
            <StatCard label={t.label} value={String(rows.filter((r) => t.states.includes(r.state)).length)} icon={t.icon} tone={t.tone} hint={slug === t.slug ? "Filter on — select to clear" : "Select to filter"} />
          </Link>
        ))}
      </Grid>
      {notice ? (
        <Alert tone={notice.ok ? "success" : "danger"} title={notice.ok ? "Done" : "Not done"} action={<Button size="small" variant="text" onClick={() => setNotice(null)}>Dismiss</Button>}>
          {notice.ok ? notice.message : notice.reason}
        </Alert>
      ) : null}
      <DataTable
        label="Logged deferrals and waivers"
        columns={columns}
        data={shown}
        getRowId={(r) => r.id}
        searchable
        searchPlaceholder="Search entry, facility, condition…"
        toolbar={
          canLog ? (
            <Button iconBefore={<ClipboardPlus aria-hidden className="size-4" />} onClick={() => setOpen(true)}>
              Log deferral or waiver
            </Button>
          ) : undefined
        }
        exportFilename="logged-deferrals-waivers.csv"
        emptyState={<EmptyState icon={<ShieldCheck aria-hidden />} title="Nothing logged" description={wanted ? "No entries in this status." : canLog ? "Use the Log deferral or waiver button to record one." : "No deferrals or waivers have been logged."} />}
      />
      <LogDialog open={open} onOpenChange={setOpen} onDone={setNotice} />
    </Stack>
  );
}

function LogDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (r: ActionResult) => void }) {
  const rows = useFacilityRows();
  const minReason = useRule<number>("credit-admin.minReasonLength");
  const defaultDays = useRule<number>("credit-admin.defaultDeferralDays");
  const [kind, setKind] = useState<"Deferral" | "Waiver">("Deferral");
  const [facilityId, setFacilityId] = useState("");
  const [conditionId, setConditionId] = useState("");
  const [ref, setRef] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [expiry, setExpiry] = useState(addDaysIso(DEMO_NOW, defaultDays).slice(0, 10));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const eligible = useMemo(() => rows.filter((r) => r.cps.some((c) => c.status === "pending")).sort((a, b) => a.facility.id.localeCompare(b.facility.id)), [rows]);
  const fac = eligible.find((r) => r.facility.id === facilityId);
  const conditions = fac ? fac.cps.filter((c) => c.status === "pending") : [];
  const cp = conditions.find((c) => c.id === conditionId);

  const submit = async () => {
    if (!fac || !cp) return setError("Choose a facility and an open condition.");
    if (!agreed && !ref.trim()) return setError("Give the approval reference, or tick Agreed at approval.");
    if (!expiry || new Date(expiry) < DEMO_NOW) return setError("The expiry date must be in the future.");
    if (reason.trim().length < minReason) return setError(`Give a reason (at least ${minReason} characters).`);
    setBusy(true);
    const r = await logWaiver({ kind, facilityId: fac.facility.id, cpKey: fac.cpKey, conditionId: cp.id, conditionTitle: cp.title, approvalRef: ref.trim() || undefined, agreedAtApproval: agreed, expiryDate: new Date(`${expiry}T17:00:00+01:00`).toISOString(), reason: reason.trim() });
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    setError(null);
    setReason("");
    setRef("");
    setAgreed(false);
    setConditionId("");
    onOpenChange(false);
    onDone(r);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="large"
      title="Log deferral or waiver"
      description="Record a deferral or waiver granted for an open condition. It counts as in force once it has an approval reference or was agreed at approval."
      footer={
        <>
          <Button variant="tertiary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Log entry
          </Button>
        </>
      }
    >
      <Form onSubmit={(e) => e.preventDefault()}>
        <Field label="Type" htmlFor="lw-kind">
          <Select id="lw-kind" value={kind} onChange={(e) => setKind(e.target.value as "Deferral" | "Waiver")} options={[{ value: "Deferral", label: "Deferral" }, { value: "Waiver", label: "Waiver" }]} />
        </Field>
        <Field label="Facility" htmlFor="lw-fac">
          <Select
            id="lw-fac"
            value={facilityId}
            placeholder="Choose a facility"
            onChange={(e) => {
              setFacilityId(e.target.value);
              setConditionId("");
            }}
            options={eligible.map((r) => ({ value: r.facility.id, label: `${r.facility.id} — ${r.obligor?.name ?? ""}` }))}
          />
        </Field>
        <Field label="Open condition" htmlFor="lw-cp">
          <Select id="lw-cp" value={conditionId} placeholder="Choose a condition" disabled={!fac} onChange={(e) => setConditionId(e.target.value)} options={conditions.map((c) => ({ value: c.id, label: `${c.id} · ${c.title}` }))} />
        </Field>
        <Checkbox label="Agreed at approval" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <Field label="Approval reference" htmlFor="lw-ref" optional={agreed}>
          <Input id="lw-ref" value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
        <Field label={kind === "Deferral" ? "Deferred to" : "Waiver expiry"} htmlFor="lw-exp">
          <Input id="lw-exp" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </Field>
        <Field label="Reason" htmlFor="lw-reason" required>
          <Textarea id="lw-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error ? (
          <Alert tone="danger" title="Check the form">
            {error}
          </Alert>
        ) : null}
      </Form>
    </Modal>
  );
}
