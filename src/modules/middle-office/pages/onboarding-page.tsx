"use client";

/** Onboarding of market traders and IDF / PO-finance companies (review MOO-1): submitted → KYC verified → approved. */
import { useState } from "react";
import { Alert, Button, DataTable, EmptyState, Field, Grid, Input, Modal, Select, Stack, StatCard, StatusBadge, Text, Textarea, type DataTableColumn } from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useCan } from "@/lib/auth/session";
import { dateTime, number } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import { nextOnboardingStatus, onboardingKinds, onboardingTones, type OnboardingKind } from "../logic";
import { advanceOnboarding, submitOnboarding } from "../service";
import { useMiddleOfficeStore, type OnboardingRecord } from "../store";

export function OnboardingPage() {
  const records = useMiddleOfficeStore((s) => s.onboarding);
  const canEdit = useCan("middle-office", "edit");
  const [adding, setAdding] = useState(false);
  const [rejecting, setRejecting] = useState<OnboardingRecord | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const report = (r: { ok: true } | { ok: false; reason: string }, ok: string) => setMessage(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.reason });

  const columns: DataTableColumn<OnboardingRecord>[] = [
    { id: "id", header: "Reference", accessor: "id", sortable: true, cell: (r) => <span className="font-mono">{r.id}</span> },
    {
      id: "name",
      header: "Counterparty",
      accessor: "name",
      sortable: true,
      cell: (r) => (
        <Stack gap="none">
          <span className="font-medium text-fg">{r.name}</span>
          <Text variant="caption" tone="subtle">
            {r.kind} · {r.rcNumber || "no RC number"}
          </Text>
        </Stack>
      ),
    },
    { id: "status", header: "Status", accessor: "status", sortable: true, cell: (r) => <StatusBadge status={r.status} tones={onboardingTones} /> },
    { id: "by", header: "Last update", accessor: (r) => r.history[r.history.length - 1]!.at, sortable: true, cell: (r) => <Stack gap="none"><span>{r.history[r.history.length - 1]!.by}</span><Text variant="caption" tone="subtle">{dateTime(r.history[r.history.length - 1]!.at)}</Text></Stack> },
    {
      id: "actions",
      header: "",
      accessor: () => "",
      cell: (r) => {
        const next = nextOnboardingStatus(r.status);
        return canEdit && next ? (
          <Stack direction="horizontal" gap="xsmall">
            <Button size="small" variant="tertiary" onClick={async () => report(await advanceOnboarding(r.id, "next"), `${r.id} is now ${next}.`)}>
              {next === "KYC verified" ? "Verify KYC" : "Approve"}
            </Button>
            <Button size="small" variant="text" onClick={() => setRejecting(r)}>
              Reject
            </Button>
          </Stack>
        ) : null;
      },
    },
  ];

  return (
    <ModulePage
      module="middle-office"
      description="Register of market traders and IDF / PO-finance companies being onboarded. Each submission moves through KYC verification to approval; every step is audited and notified."
      actions={canEdit ? <Button onClick={() => setAdding(true)}>New onboarding</Button> : undefined}
    >
      <Stack gap="large">
        {message && <Alert tone={message.tone} title={message.text} />}
        <Grid columns={{ base: 2, lg: 4 }} gap="medium">
          <StatCard label="Submitted" value={number(records.filter((r) => r.status === "Submitted").length)} tone="info" />
          <StatCard label="KYC verified" value={number(records.filter((r) => r.status === "KYC verified").length)} tone="accent" />
          <StatCard label="Approved" value={number(records.filter((r) => r.status === "Approved").length)} tone="success" />
          <StatCard label="Rejected" value={number(records.filter((r) => r.status === "Rejected").length)} tone="danger" />
        </Grid>
        <DataTable
          label="Onboarding register"
          data={records}
          columns={columns}
          getRowId={(r) => r.id}
          searchable
          density="compact"
          filters={[{ id: "status", label: "Status", columnId: "status" }]}
          exportFilename="onboarding-register.csv"
          emptyState={<EmptyState title="No onboarding submissions" description="Submit a market trader or IDF / PO-finance company to start." />}
        />
      </Stack>
      {adding && <AddModal onClose={() => setAdding(false)} onDone={(r) => report(r, "Onboarding submitted.")} />}
      {rejecting && <RejectModal record={rejecting} onClose={() => setRejecting(null)} onDone={(r) => report(r, `${rejecting.id} rejected.`)} />}
    </ModulePage>
  );
}

function AddModal({ onClose, onDone }: { onClose: () => void; onDone: (r: { ok: true } | { ok: false; reason: string }) => void }) {
  const [name, setName] = useState("");
  const [rc, setRc] = useState("");
  const [kind, setKind] = useState<OnboardingKind>(onboardingKinds[0]!);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="New onboarding"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim()}
            onClick={() => {
              onDone(submitOnboarding({ name, kind, rcNumber: rc }));
              onClose();
            }}
          >
            Submit
          </Button>
        </>
      }
    >
      <Stack gap="medium">
        <Field label="Counterparty kind" htmlFor="mo-onb-kind">
          <Select id="mo-onb-kind" value={kind} onChange={(e) => setKind(e.target.value as OnboardingKind)} options={onboardingKinds.map((k) => ({ value: k, label: k }))} />
        </Field>
        <Field label="Name" htmlFor="mo-onb-name" required>
          <Input id="mo-onb-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="RC number" htmlFor="mo-onb-rc">
          <Input id="mo-onb-rc" value={rc} onChange={(e) => setRc(e.target.value)} />
        </Field>
      </Stack>
    </Modal>
  );
}

function RejectModal({ record, onClose, onDone }: { record: OnboardingRecord; onClose: () => void; onDone: (r: { ok: true } | { ok: false; reason: string }) => void }) {
  const [note, setNote] = useState("");
  const min = useRule<number>("middle-office.onboarding.minReasonLength");
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Reject onboarding"
      description={`${record.id} · ${record.name}`}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={note.trim().length < min}
            onClick={async () => {
              onDone(await advanceOnboarding(record.id, "Rejected", note));
              onClose();
            }}
          >
            Reject
          </Button>
        </>
      }
    >
      <Field label="Reason" htmlFor="mo-onb-reason" required>
        <Textarea id="mo-onb-reason" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}
