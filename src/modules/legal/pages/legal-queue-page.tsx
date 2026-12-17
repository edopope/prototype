"use client";

/** Legal queues (PRD §6.5): document review, collateral documents, search & property documents, expired valuations, deferrals & waivers. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Alert, Button, DataTable, EmptyState, Field, Modal, Stack, StatusBadge, Text, TextLink, Textarea, type DataTableColumn } from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useCan } from "@/lib/auth/session";
import { useCollateral, useDocuments, useLookups } from "@/lib/data/hooks";
import { DEMO_NOW } from "@/lib/data/seed";
import type { Collateral, DocumentRecord } from "@/lib/data/types";
import { date } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import { useCollateralView } from "@/modules/collateral/store";
import { collateralDocumentsToVerify, documentsToReview, executedAwaitingHardCopy, expiredValuations, searchQueue } from "../logic";
import { confirmHardCopy, reviewDocument } from "../service";
import { useLegalStore } from "../store";

export type LegalQueue = "documents" | "collateral-documents" | "search" | "valuations" | "waivers";

const docTones = { Uploaded: "info", "Processing OCR": "info", Extracted: "warning", Verified: "success", Rejected: "danger" } as const;

const copy: Record<LegalQueue, { title: string; text: string }> = {
  documents: { title: "Document review", text: "Review uploaded documents and verify them. Executed documents are also listed below for the hard-copy check at the disbursement gate." },
  "collateral-documents": { title: "Collateral documents", text: "Collateral documents to verify or accept before the collateral is accepted, at any stage of the loan." },
  search: { title: "Search & property documents", text: "Legal searches and property documents still open. A clean search is recorded in Security review." },
  valuations: { title: "Expired valuation reports", text: "Collateral whose valuation report is out of date and needs a fresh valuation before it is relied on." },
  waivers: { title: "Deferrals & waivers", text: "Deferrals and waivers of legal documents are logged and approved through the Operations workflow in Credit Administration." },
};

export function LegalQueuePage({ queue }: { queue: LegalQueue }) {
  const canAct = useCan("legal", "edit");
  const documents = useDocuments();
  const collateral = useCollateral();
  const view = useCollateralView();
  const { obligor } = useLookups();
  const executedKinds = useRule<string[]>("legal.executedDocumentKinds");
  const minReason = useRule<number>("legal.minReasonLength");
  const hardCopy = useLegalStore((s) => s.hardCopy);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [rejecting, setRejecting] = useState<DocumentRecord | null>(null);
  const [reason, setReason] = useState("");

  const docs = useMemo(() => documentsToReview(documents), [documents]);
  const collDocs = useMemo(() => collateralDocumentsToVerify(documents), [documents]);
  const hardCopyDocs = useMemo(() => executedAwaitingHardCopy(documents, executedKinds, hardCopy), [documents, executedKinds, hardCopy]);
  const expired = useMemo(() => expiredValuations(collateral, DEMO_NOW), [collateral]);
  const searches = useMemo(() => searchQueue(view), [view]);

  const run = async (p: Promise<{ ok: true } | { ok: false; reason: string }> | { ok: true } | { ok: false; reason: string }, ok: string) => {
    const r = await p;
    setMessage(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.reason });
  };

  const docColumns = (withHardCopy = false): DataTableColumn<DocumentRecord>[] => [
    { id: "name", header: "Document", accessor: "name", sortable: true },
    { id: "kind", header: "Kind", accessor: "kind", sortable: true },
    { id: "owner", header: "Record", accessor: (d) => `${d.ownerType} ${d.ownerId}`, cell: (d) => <span className="font-mono">{d.ownerId}</span> },
    { id: "uploaded", header: "Uploaded", accessor: "uploadedAt", sortable: true, cell: (d) => date(d.uploadedAt) },
    { id: "status", header: "Status", accessor: "status", cell: (d) => <StatusBadge status={d.status} tones={docTones} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      exportable: false,
      cell: (d) =>
        !canAct ? null : withHardCopy ? (
          <Button size="small" variant="tertiary" onClick={() => run(confirmHardCopy(d.id), `Hard copy of ${d.name} confirmed.`)}>
            Confirm hard copy
          </Button>
        ) : (
          <Stack direction="horizontal" gap="small">
            <Button size="small" variant="tertiary" onClick={() => run(reviewDocument(d.id, "Verified"), `${d.name} verified.`)}>
              Verify
            </Button>
            <Button size="small" variant="text" onClick={() => { setReason(""); setRejecting(d); }}>
              Reject
            </Button>
          </Stack>
        ),
    },
  ];

  const valuationColumns: DataTableColumn<Collateral>[] = [
    { id: "id", header: "Collateral", accessor: "id", cell: (c) => <TextLink as={Link} href={`/collateral/item?id=${c.id}`}>{c.id}</TextLink> },
    { id: "obligor", header: "Obligor", accessor: (c) => obligor.get(c.obligorId)?.name ?? c.obligorId, sortable: true },
    { id: "type", header: "Type", accessor: "type" },
    { id: "valuer", header: "Valuer", accessor: "valuer" },
    { id: "valued", header: "Last valued", accessor: "valuedAt", cell: (c) => date(c.valuedAt) },
    { id: "due", header: "Revaluation was due", accessor: "nextRevaluation", sortable: true, cell: (c) => date(c.nextRevaluation) },
  ];

  const searchColumns: DataTableColumn<(typeof searches)[number]>[] = [
    { id: "id", header: "Collateral", accessor: "id", cell: (c) => <TextLink as={Link} href={`/collateral/item?id=${c.id}`}>{c.id}</TextLink> },
    { id: "obligor", header: "Obligor", accessor: (c) => obligor.get(c.obligorId)?.name ?? c.obligorId, sortable: true },
    { id: "type", header: "Type", accessor: "type" },
    { id: "search", header: "Search", accessor: (c) => c.legalRecord.searchStatus, cell: (c) => <StatusBadge status={c.legalRecord.searchStatus} tones={{ Clean: "success", "Encumbrance found": "danger", Requested: "info", "Not requested": "neutral" }} /> },
    { id: "registry", header: "Registry", accessor: (c) => c.legalRecord.registry ?? "" },
  ];

  const { title, text } = copy[queue];
  return (
    <ModulePage module="legal" description={text}>
      <Stack gap="large">
        {message && (
          <Alert tone={message.tone} title={message.tone === "danger" ? "Not completed" : "Done"}>
            {message.text}
          </Alert>
        )}
        {!canAct && queue !== "waivers" && (
          <Alert tone="info" title="View only">
            Legal actions are performed by the Legal Officer. Your role can view the queue.
          </Alert>
        )}
        {queue === "documents" && (
          <>
            <DataTable label="Documents to review" data={docs} columns={docColumns()} getRowId={(d) => d.id} searchable density="compact" filters={[{ id: "kind", label: "Kind", columnId: "kind" }]} exportFilename="legal-documents.csv" emptyState={<EmptyState title="No documents to review" />} />
            <Text variant="small" tone="muted">Executed documents awaiting the hard-copy check at the disbursement gate</Text>
            <DataTable label="Executed documents awaiting hard-copy check" data={hardCopyDocs} columns={docColumns(true)} getRowId={(d) => d.id} searchable density="compact" exportFilename="legal-hard-copy.csv" emptyState={<EmptyState title="No hard copies outstanding" />} />
          </>
        )}
        {queue === "collateral-documents" && <DataTable label="Collateral documents to verify" data={collDocs} columns={docColumns()} getRowId={(d) => d.id} searchable density="compact" exportFilename="collateral-documents.csv" emptyState={<EmptyState title="No collateral documents to verify" />} />}
        {queue === "search" && <DataTable label={title} data={searches} columns={searchColumns} getRowId={(c) => c.id} searchable density="compact" exportFilename="legal-search.csv" emptyState={<EmptyState title="No open searches" />} />}
        {queue === "valuations" && <DataTable label={title} data={expired} columns={valuationColumns} getRowId={(c) => c.id} searchable density="compact" exportFilename="expired-valuations.csv" emptyState={<EmptyState title="No expired valuation reports" />} />}
        {queue === "waivers" && (
          <Alert tone="info" title="Deferrals & waivers log">
            Legal deferrals and waivers are recorded and approved in <TextLink as={Link} href="/credit-admin/waivers">Credit Administration → Waivers &amp; deferrals</TextLink>.
          </Alert>
        )}
      </Stack>
      {rejecting && (
        <Modal
          open
          onOpenChange={(o) => !o && setRejecting(null)}
          title="Reject document"
          description={rejecting.name}
          footer={
            <>
              <Button variant="tertiary" onClick={() => setRejecting(null)}>
                Cancel
              </Button>
              <Button
                disabled={reason.trim().length < minReason}
                onClick={() => {
                  const d = rejecting;
                  setRejecting(null);
                  void run(reviewDocument(d.id, "Rejected", reason.trim()), `${d.name} rejected.`);
                }}
              >
                Reject
              </Button>
            </>
          }
        >
          <Field label="Reason" htmlFor="legal-reject-reason" required>
            <Textarea id="legal-reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </Modal>
      )}
    </ModulePage>
  );
}
