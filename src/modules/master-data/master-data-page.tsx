"use client";

/**
 * Admin → Master data (backend ADR-0021): the tenant's code lists — the CBN CRMS code book and the State / LGA codes — in tabs. Every
 * change (add, edit, retire, reactivate, delete) is an Operations request ("master-data.value.change"); codes are unique per list.
 */
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import {
  ActivityFeed,
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  DescriptionList,
  Drawer,
  Field,
  Input,
  Modal,
  Select,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  type DataTableColumn,
} from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useCan } from "@/lib/auth/session";
import { dateTime } from "@/lib/format";
import { submitOperation, type SubmitResult } from "@/lib/platform/operations";
import { useRule } from "@/lib/platform/rules";
import { ConfigNotice } from "@/modules/admin/config-notice";
import { PendingBadge, submitWithHooks, SubmitOutcome } from "@/modules/admin/operation-ui";
import { MASTER_DATA_CHANGE, MASTER_DATA_HREF } from "./platform";
import { checkChange, masterLists, useListCounts, useMasterValues, type AttributeDefinition, type ChangeAction, type MasterList, type MasterValue, type Snapshot, type ValueChange } from "./store";

/** Tab names of the owning modules of the lists. */
const moduleNames: Record<string, string> = { crms: "CRMS code book", kyc: "States & LGAs" };

export function MasterDataPage() {
  return (
    <Suspense>
      <MasterData />
    </Suspense>
  );
}

function MasterData() {
  const canEdit = useCan("admin", "edit");
  const params = useSearchParams();
  const router = useRouter();
  const counts = useListCounts();
  const list = masterLists.find((l) => l.code === params.get("list")) ?? masterLists.find((l) => l.module === "crms") ?? masterLists[0]!;
  const [showRetired, setShowRetired] = useState(false);
  const values = useMasterValues(list.code, { includeRetired: showRetired });
  const parentValues = useMasterValues(list.parentList);
  const parentLabel = useMemo(() => new Map(parentValues.map((v) => [v.code, v.label])), [parentValues]);
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [change, setChange] = useState<{ action: ChangeAction; value?: MasterValue } | null>(null);
  const open = values.find((v) => v.code === openCode);

  const groups = useMemo(() => {
    const byModule = new Map<string, MasterList[]>();
    for (const l of masterLists) byModule.set(l.module, [...(byModule.get(l.module) ?? []), l]);
    return [...byModule.entries()].sort(([a], [b]) => (a === "crms" ? -1 : b === "crms" ? 1 : 0));
  }, []);
  const groupLists = groups.find(([m]) => m === list.module)?.[1] ?? [];
  const showList = (code: string) => {
    setOpenCode(null);
    router.replace(`${MASTER_DATA_HREF}?list=${encodeURIComponent(code)}`, { scroll: false });
  };

  const columns: DataTableColumn<MasterValue>[] = [
    { id: "code", header: "Code", accessor: "code", sortable: true, cell: (v) => <span className="font-mono text-xs">{v.code}</span> },
    { id: "label", header: "Label", accessor: "label", sortable: true, cell: (v) => <span className="font-semibold">{v.label}</span> },
    ...(list.parentList ? [{ id: "parent", header: "Parent", accessor: (v: MasterValue) => (v.parent ? (parentLabel.get(v.parent) ?? v.parent) : "") } as DataTableColumn<MasterValue>] : []),
    ...list.attributes.map((a): DataTableColumn<MasterValue> => ({ id: `attr-${a.key}`, header: a.label, accessor: (v) => v.attributes[a.key] ?? "", cell: (v) => <span className="text-sm">{v.attributes[a.key] || "—"}</span> })),
    { id: "sort", header: "Order", accessor: "sortOrder", numeric: true, sortable: true },
    { id: "status", header: "Status", accessor: (v) => (v.active ? "Active" : "Retired"), cell: (v) => <Badge tone={v.active ? "success" : "neutral"}>{v.active ? "Active" : "Retired"}</Badge> },
  ];

  return (
    <ModulePage
      module="admin"
      title="Master data"
      description="Tenant code lists — the CBN CRMS code book (CRMS and NIB books merged, no duplicates) and the State / LGA codes. Codes are unique per list. Used by Loan origination (CRMS classification of the facility and the obligor)."
    >
      <Stack gap="large">
        <ConfigNotice canEdit={canEdit} />
        <Card>
          <CardHeader>
            <Stack gap="small" className="min-w-0">
              <Tabs
                label="Master-data areas"
                value={list.module}
                onValueChange={(m) => {
                  const first = groups.find(([g]) => g === m)?.[1][0];
                  if (first) showList(first.code);
                }}
                panelClassName="pt-3"
                items={groups.map(([m, ls]) => ({ id: m, label: moduleNames[m] ?? m, badge: ls.length, content: null }))}
              />
              <Tabs variant="pill" label="Lists" value={list.code} onValueChange={showList} panelClassName="pt-0" items={groupLists.map((l) => ({ id: l.code, label: l.name, badge: counts[l.code]?.active ?? 0, content: null }))} />
            </Stack>
          </CardHeader>
          <CardContent>
            <Stack gap="medium">
              <Stack direction="horizontal" gap="small" align="center" justify="between" wrap>
                <Text variant="small" tone="muted">
                  {list.description} {counts[list.code]?.active ?? 0} active, {counts[list.code]?.retired ?? 0} retired.
                </Text>
                <Stack direction="horizontal" gap="small" align="center" wrap>
                  <Switch label="Show retired" checked={showRetired} onCheckedChange={setShowRetired} />
                  {canEdit ? (
                    <Button iconBefore={<Plus aria-hidden />} onClick={() => setChange({ action: "Add" })}>
                      Add value
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
              <DataTable columns={columns} data={values} getRowId={(v) => v.code} label={`${list.name} values`} searchable searchPlaceholder="Search code or label" onRowClick={(v) => setOpenCode(v.code)} />
            </Stack>
          </CardContent>
        </Card>
      </Stack>
      {open ? <ValueDrawer list={list} value={open} parentLabel={parentLabel} canEdit={canEdit} onClose={() => setOpenCode(null)} onChange={(action) => setChange({ action, value: open })} /> : null}
      {change ? <ChangeDialog list={list} action={change.action} value={change.value} parents={parentValues} onClose={() => setChange(null)} /> : null}
    </ModulePage>
  );
}

function snapshotText(s: Snapshot | undefined, field: string): string | undefined {
  if (!s) return undefined;
  if (field === "label") return s.label;
  if (field === "description") return s.description ?? "";
  if (field === "sortOrder") return String(s.sortOrder);
  if (field === "status") return s.deleted ? "Deleted" : s.active ? "Active" : "Retired";
  if (field === "parent") return s.parent ?? "";
  return s.attributes[field] ?? "";
}

const actionText: Record<ChangeAction, string> = { Add: "added the value", Update: "updated the value", Retire: "retired the value", Reactivate: "reactivated the value", Delete: "deleted the value" };

function ValueDrawer({ list, value, parentLabel, canEdit, onClose, onChange }: { list: MasterList; value: MasterValue; parentLabel: Map<string, string>; canEdit: boolean; onClose: () => void; onChange: (action: ChangeAction) => void }) {
  const fields = ["label", "description", "sortOrder", "status", "parent", ...list.attributes.map((a) => a.key)];
  const fieldLabel = (f: string) => list.attributes.find((a) => a.key === f)?.label ?? { label: "Label", description: "Description", sortOrder: "Order", status: "Status", parent: "Parent" }[f] ?? f;
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      side="end"
      title={value.label}
      description={`${list.name} · ${value.code}`}
      footer={
        canEdit ? (
          <>
            <Button variant="tertiary" iconBefore={<Trash2 aria-hidden />} onClick={() => onChange("Delete")}>
              Delete
            </Button>
            <Button variant="tertiary" onClick={() => onChange(value.active ? "Retire" : "Reactivate")}>
              {value.active ? "Retire" : "Reactivate"}
            </Button>
            {value.active ? <Button onClick={() => onChange("Update")}>Edit</Button> : null}
          </>
        ) : undefined
      }
    >
      <Stack gap="large">
        <PendingBadge subjectType="MasterDataValue" subjectId={`${list.code}:${value.code}`} />
        <DescriptionList
          columns={1}
          items={[
            { label: "Code", value: value.code, mono: true, copyValue: value.code },
            { label: "Label", value: value.label },
            { label: "Description", value: value.description },
            { label: "Order", value: String(value.sortOrder), mono: true },
            { label: "Status", value: value.active ? "Active" : "Retired" },
            ...(list.parentList ? [{ label: "Parent", value: value.parent ? (parentLabel.get(value.parent) ?? value.parent) : undefined }] : []),
            ...list.attributes.map((a) => ({ label: a.label, value: value.attributes[a.key] || undefined, hint: a.description ?? undefined })),
            { label: "Last changed", value: value.changed ? dateTime(value.history.at(-1)?.at ?? "") : "Shipped value (code book), never changed" },
          ]}
        />
        <ActivityFeed
          label="History"
          emptyMessage="No changes yet."
          items={[...value.history].reverse().map((h, i) => ({
            id: `${h.at}-${i}`,
            actor: h.byName,
            action: actionText[h.action],
            timestamp: h.at,
            note: h.operationId ? `${h.reason} (request ${h.operationId})` : h.reason,
            changes: fields.map((f) => ({ field: fieldLabel(f), before: snapshotText(h.before, f), after: snapshotText(h.after, f) })).filter((c) => c.before !== c.after),
          }))}
        />
      </Stack>
    </Drawer>
  );
}

const actionTitle: Record<ChangeAction, string> = { Add: "Add value", Update: "Edit value", Retire: "Retire value", Reactivate: "Reactivate value", Delete: "Delete value" };
const actionNote: Partial<Record<ChangeAction, string>> = {
  Retire: "Retired values stay readable on existing records but are no longer offered.",
  Delete: "The value leaves the list: it is no longer offered or listed. Its code stays reserved and can't be given to another value; records that hold it keep it and the history is kept.",
};

function AttributeInput({ def, value, onChange }: { def: AttributeDefinition; value: string; onChange: (v: string) => void }) {
  const id = `md-attr-${def.key}`;
  return (
    <Field label={def.label} htmlFor={id} description={def.description ?? (def.type === "List" ? "Comma-separated" : undefined)} required={def.required}>
      {def.type === "Boolean" ? (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Not set" options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]} />
      ) : (
        <Input id={id} inputMode={def.type === "Number" ? "decimal" : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

function ChangeDialog({ list, action, value, parents, onClose }: { list: MasterList; action: ChangeAction; value?: MasterValue; parents: MasterValue[]; onClose: () => void }) {
  const minReason = useRule<number>("operations.minCommentLength");
  const editing = action === "Add" || action === "Update";
  const [code, setCode] = useState(value?.code ?? "");
  const [label, setLabel] = useState(value?.label ?? "");
  const [description, setDescription] = useState(value?.description ?? "");
  const [sortOrder, setSortOrder] = useState(value ? String(value.sortOrder) : "");
  const [parent, setParent] = useState(value?.parent ?? "");
  const [attributes, setAttributes] = useState<Record<string, string>>(value?.attributes ?? {});
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (reason.trim().length < (minReason ?? 1)) return setError(`Give a reason of at least ${minReason} characters.`);
    if (editing && sortOrder.trim() !== "" && !Number.isInteger(Number(sortOrder))) return setError("Order must be a whole number.");
    const change: ValueChange = {
      list: list.code,
      action,
      code: code.trim().toUpperCase(),
      reason: reason.trim(),
      ...(editing
        ? { label: label.trim(), description: description.trim(), sortOrder: sortOrder.trim() === "" ? undefined : Number(sortOrder), parent: parent || undefined, attributes }
        : {}),
    };
    const problem = checkChange(change);
    if (problem) return setError(problem);
    setBusy(true);
    const res = await submitWithHooks("master-data.value.change", change, (c) =>
      submitOperation<ValueChange>(MASTER_DATA_CHANGE, {
        title: `${actionTitle[c.action].replace(" value", "")} ${list.name}: ${c.label || value?.label || c.code} (${c.code})`,
        subject: { type: "MasterDataValue", id: `${list.code}:${c.code}`, title: `${list.name} · ${c.label || value?.label || c.code}`, href: `${MASTER_DATA_HREF}?list=${encodeURIComponent(list.code)}` },
        payload: c,
        summary: [
          { label: "List", value: list.name },
          { label: "Code", value: c.code },
          { label: "Action", value: c.action },
          ...(c.label && c.label !== value?.label ? [{ label: "Label", value: value ? `${value.label} → ${c.label}` : c.label }] : []),
          { label: "Reason", value: c.reason },
        ],
      }),
    );
    setBusy(false);
    setResult(res);
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${actionTitle[action]} — ${list.name}`}
      description={actionNote[action]}
      footer={
        result?.ok ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button variant="tertiary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={busy} disabled={busy} onClick={() => void submit()}>
              Request change
            </Button>
          </>
        )
      }
    >
      <Stack gap="medium">
        {editing ? (
          <>
            <Field label="Code" htmlFor="md-code" description="Upper-case letters, digits, - or _. Unique in the list; stored on records; can't change later." required>
              <Input id="md-code" value={code} disabled={action !== "Add"} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono" />
            </Field>
            <Field label="Label" htmlFor="md-label" required>
              <Input id="md-label" value={label} onChange={(e) => setLabel(e.target.value)} />
            </Field>
            <Field label="Description" htmlFor="md-description">
              <Textarea id="md-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <Field label="Order" htmlFor="md-sort" description="Lower numbers come first.">
              <Input id="md-sort" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </Field>
            {list.parentList ? (
              <Field label="Parent" htmlFor="md-parent" required>
                <Select id="md-parent" value={parent} onChange={(e) => setParent(e.target.value)} placeholder="Choose" options={parents.map((p) => ({ value: p.code, label: `${p.label} (${p.code})` }))} />
              </Field>
            ) : null}
            {list.attributes.map((a) => (
              <AttributeInput key={a.key} def={a} value={attributes[a.key] ?? ""} onChange={(v) => setAttributes((s) => ({ ...s, [a.key]: v }))} />
            ))}
          </>
        ) : (
          <Text>
            {value?.label} <span className="font-mono text-xs">({value?.code})</span>
          </Text>
        )}
        <Field label="Reason for the change" htmlFor="md-reason" required>
          <Textarea id="md-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <SubmitOutcome result={result} />
      </Stack>
    </Modal>
  );
}
