"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Inbox, MailCheck } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  Field,
  Form,
  FormActions,
  Grid,
  Input,
  Select,
  Stack,
  StatCard,
  StatusBadge,
  Text,
  Textarea,
  TextLink,
  type DataTableColumn,
} from "@credigit/web-ui";
import { ModulePage } from "@/components/module-page";
import { useCan, useRole } from "@/lib/auth/session";
import { useApplications, useObligors } from "@/lib/data/hooks";
import { date, money } from "@/lib/format";
import { useRule } from "@/lib/platform/rules";
import {
  addCondition,
  committeeFor,
  committeeOfRole,
  decideProposal,
  markConditionMet,
  openCirculation,
  scheduleMeeting,
  sendNotice,
  sequenceAgenda,
  uploadMinutes,
  type ActionResult,
} from "../actions";
import { useCommitteeStore, type Circulation, type CommitteeId, type Condition, type Meeting } from "../store";

const tones = { Scheduled: "info", "Notice sent": "warning", Held: "success", Open: "info", Closed: "success", Met: "success" } as const;

/** Which committee this user works with, and whether they may edit. System Admin and others without a committee see both. */
function useScope() {
  const role = useRole();
  const canEdit = useCan("committee", "edit");
  const own = role ? committeeOfRole(role.id) : null;
  const [picked, setPicked] = useState<CommitteeId>("MCC");
  const committee = own ?? picked;
  const filter = <T extends { committee: CommitteeId }>(rows: T[]) => (own ? rows.filter((r) => r.committee === own) : rows);
  return { own, committee, setPicked, canEdit, filter };
}

function CommitteePicker({ scope }: { scope: ReturnType<typeof useScope> }) {
  if (scope.own) return <Badge tone="info">{scope.own} secretariat</Badge>;
  return (
    <Field label="Committee">
      <Select id="committee-pick" value={scope.committee} options={[{ value: "MCC", label: "MCC" }, { value: "BCC", label: "BCC" }]} onChange={(e) => scope.setPicked(e.target.value as CommitteeId)} />
    </Field>
  );
}

function Result({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return <Alert tone={result.ok ? "success" : "danger"} title={result.ok ? "Done" : "Not done"}>{result.ok ? result.message : result.reason}</Alert>;
}

function Frame({ description, scope, children }: { description: string; scope: ReturnType<typeof useScope>; children: ReactNode }) {
  return (
    <ModulePage module="committee" description={description}>
      <Stack gap="large">
        {!scope.canEdit ? (
          <Alert tone="info" title="Read-only view">
            Only the committee secretariat can schedule, circulate, file minutes and track conditions. Members vote at the meeting or through their circulation link.
          </Alert>
        ) : null}
        {children}
      </Stack>
    </ModulePage>
  );
}

// ---------------------------------------------------------------- queue
export function CommitteeQueuePage() {
  const scope = useScope();
  const apps = useApplications();
  const obligors = useObligors();
  const ceiling = useRule<number>("committee.mccThresholdNgn");
  const rows = useMemo(
    () => apps.filter((a) => a.stage === "Approval").map((a) => ({ app: a, committee: committeeFor(a.amount), obligor: obligors.find((o) => o.id === a.obligorId)?.name ?? a.obligorId })).filter((r) => (scope.own ? r.committee === scope.own : true)),
    [apps, obligors, scope.own],
  );
  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { id: "app", header: "Application", accessor: (r) => r.app.id, cell: (r) => <TextLink as={Link} href={`/origination/application/?id=${r.app.id}`} className="font-mono">{r.app.id}</TextLink>, sortable: true },
    { id: "obligor", header: "Obligor", accessor: "obligor", sortable: true },
    { id: "product", header: "Product", accessor: (r) => r.app.product },
    { id: "amount", header: "Amount", accessor: (r) => r.app.amount, cell: (r) => money(r.app.amount), numeric: true, sortable: true },
    { id: "committee", header: "Routed to", accessor: "committee", cell: (r) => <Badge tone={r.committee === "BCC" ? "warning" : "info"}>{r.committee}</Badge>, sortable: true },
    { id: "request", header: "Request", accessor: (r) => r.app.requestType },
  ];
  return (
    <Frame scope={scope} description="Credits awaiting committee approval. Amounts above the MCC ceiling are routed to the Board Credit Committee.">
      <Grid columns={{ base: 1, sm: 3 }} gap="medium">
        <StatCard label="In the queue" value={String(rows.length)} icon={<Inbox aria-hidden />} />
        <StatCard label="MCC ceiling" value={money(ceiling)} hint="Business rule committee.mccThresholdNgn" icon={<CheckCircle2 aria-hidden />} tone="accent" />
        <StatCard label="Routed to BCC" value={String(rows.filter((r) => r.committee === "BCC").length)} icon={<CalendarClock aria-hidden />} tone="warning" />
      </Grid>
      <DataTable label="Committee queue" columns={columns} data={rows} getRowId={(r) => r.app.id} searchable searchPlaceholder="Search application or obligor" emptyState={<EmptyState icon={<Inbox aria-hidden />} title="Nothing awaiting this committee" description="Credits reach the committee after the tiers below it have approved." />} />
    </Frame>
  );
}

// ---------------------------------------------------------------- meetings
export function MeetingsPage() {
  const scope = useScope();
  const meetings = scope.filter(useCommitteeStore((s) => s.meetings));
  const apps = useApplications();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [form, setForm] = useState({ title: "", date: "", venue: "", emails: "" });
  const submit = () => {
    const r = scheduleMeeting({ committee: scope.committee, title: form.title, date: form.date, venue: form.venue, memberEmails: form.emails.split(/[,;\s]+/).filter(Boolean) });
    setResult(r);
    if (r.ok) setForm({ title: "", date: "", venue: "", emails: "" });
  };
  const candidates = apps.filter((a) => a.stage === "Approval" && committeeFor(a.amount) === scope.committee);
  return (
    <Frame scope={scope} description="Schedule meetings, sequence the agenda, collate the memo pack of each case and send the notice to the members.">
      <Result result={result} />
      {scope.canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>Schedule a meeting</CardTitle>
            <CardDescription>Members without a platform account are reached by e-mail.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <Stack gap="medium">
                <Grid columns={{ base: 1, md: 2 }} gap="medium">
                  <CommitteePicker scope={scope} />
                  <Field label="Title" required><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
                  <Field label="Date" required><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
                  <Field label="Venue"><Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} /></Field>
                </Grid>
                <Field label="Member e-mails" description="Separate with commas"><Input value={form.emails} onChange={(e) => setForm({ ...form, emails: e.target.value })} /></Field>
                <FormActions><Button type="submit">Schedule meeting</Button></FormActions>
              </Stack>
            </Form>
          </CardContent>
        </Card>
      ) : null}
      {meetings.length === 0 ? <EmptyState icon={<CalendarClock aria-hidden />} title="No meetings yet" description="Scheduled meetings appear here." /> : null}
      {meetings.map((m) => (
        <MeetingCard key={m.id} meeting={m} candidates={candidates.map((a) => a.id)} canEdit={scope.canEdit} onResult={setResult} />
      ))}
    </Frame>
  );
}

function MeetingCard({ meeting, candidates, canEdit, onResult }: { meeting: Meeting; candidates: string[]; canEdit: boolean; onResult: (r: ActionResult) => void }) {
  const [draft, setDraft] = useState<string[]>(meeting.agenda.map((a) => a.applicationId));
  const [add, setAdd] = useState("");
  const move = (i: number, d: number) => setDraft((cur) => { const n = [...cur]; const j = i + d; if (j < 0 || j >= n.length) return cur; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  const options = [{ value: "", label: "Add an application…" }, ...candidates.filter((c) => !draft.includes(c)).map((c) => ({ value: c, label: c }))];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{meeting.title} <StatusBadge status={meeting.status} tones={tones} /></CardTitle>
        <CardDescription>{meeting.committee} · {date(meeting.date)}{meeting.venue ? ` · ${meeting.venue}` : ""} · {meeting.id}</CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="medium">
          <Text variant="small" tone="subtle">Agenda and memo pack</Text>
          {draft.length === 0 ? <Text variant="small">No items yet.</Text> : null}
          {draft.map((id, i) => (
            <div key={id} className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Text className="font-medium text-fg">{i + 1}. {id}</Text>
                <Text variant="small" tone="subtle">{meeting.agenda.find((a) => a.applicationId === id)?.memoPack.join(" · ") ?? "Memo pack collated on save"}</Text>
              </div>
              {canEdit && meeting.status !== "Held" ? (
                <div className="flex gap-2">
                  <Button size="small" variant="secondary" onClick={() => move(i, -1)}>Up</Button>
                  <Button size="small" variant="secondary" onClick={() => move(i, 1)}>Down</Button>
                  <Button size="small" variant="secondary" onClick={() => setDraft(draft.filter((d) => d !== id))}>Remove</Button>
                </div>
              ) : null}
            </div>
          ))}
          {canEdit && meeting.status !== "Held" ? (
            <div className="flex flex-wrap items-end gap-2">
              <Select id={`add-${meeting.id}`} value={add} options={options} onChange={(e) => { if (e.target.value) { setDraft([...draft, e.target.value]); } setAdd(""); }} />
              <Button onClick={() => onResult(sequenceAgenda(meeting.id, draft))}>Save agenda and collate memo packs</Button>
              <Button variant="secondary" disabled={!meeting.agenda.length} onClick={async () => onResult(await sendNotice(meeting.id))}>
                <MailCheck aria-hidden /> Send notice to members
              </Button>
            </div>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- circulation
export function CirculationPage() {
  const scope = useScope();
  const circulations = scope.filter(useCommitteeStore((s) => s.circulations));
  const apps = useApplications();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [form, setForm] = useState({ applicationId: "", subject: "", emails: "" });
  const candidates = apps.filter((a) => a.stage === "Approval" && committeeFor(a.amount) === scope.committee);
  const send = async () => {
    const r = await openCirculation({ committee: scope.committee, applicationId: form.applicationId, subject: form.subject, members: form.emails.split(/[,;\s]+/).filter(Boolean).map((email) => ({ email })) });
    setResult(r);
    if (r.ok) setForm({ applicationId: "", subject: "", emails: "" });
  };
  return (
    <Frame scope={scope} description="Approval by circulation. Members need no platform account: each gets a one-member link by e-mail.">
      <Result result={result} />
      {scope.canEdit ? (
        <Card>
          <CardHeader><CardTitle>Circulate a credit</CardTitle></CardHeader>
          <CardContent>
            <Form onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <Stack gap="medium">
                <Grid columns={{ base: 1, md: 2 }} gap="medium">
                  <CommitteePicker scope={scope} />
                  <Field label="Application" required><Select id="circ-app" value={form.applicationId} options={[{ value: "", label: "Select…" }, ...candidates.map((a) => ({ value: a.id, label: `${a.id} · ${money(a.amount)}` }))]} onChange={(e) => setForm({ ...form, applicationId: e.target.value })} /></Field>
                </Grid>
                <Field label="Subject"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
                <Field label="Member e-mails" required description="Separate with commas"><Input value={form.emails} onChange={(e) => setForm({ ...form, emails: e.target.value })} /></Field>
                <FormActions><Button type="submit" disabled={!form.applicationId}>Send circulation</Button></FormActions>
              </Stack>
            </Form>
          </CardContent>
        </Card>
      ) : null}
      {circulations.length === 0 ? <EmptyState icon={<MailCheck aria-hidden />} title="No circulations yet" description="Circulations you send are tracked here per member." /> : null}
      {circulations.map((c) => <CirculationCard key={c.id} circulation={c} />)}
    </Frame>
  );
}

function CirculationCard({ circulation: c }: { circulation: Circulation }) {
  const columns: DataTableColumn<Circulation["members"][number]>[] = [
    { id: "member", header: "Member", accessor: (m) => `${m.name} <${m.email}>` },
    { id: "sent", header: "Sent", accessor: (m) => m.sentAt ?? "", cell: (m) => (m.sentAt ? <Badge tone="success">Sent</Badge> : <Badge tone="neutral">Not sent</Badge>) },
    { id: "opened", header: "Opened", accessor: (m) => m.openedAt ?? "", cell: (m) => (m.openedAt ? <Badge tone="success">Opened</Badge> : <Badge tone="neutral">Not opened</Badge>) },
    { id: "response", header: "Response", accessor: (m) => m.response ?? "", cell: (m) => m.response ?? "Awaiting" },
    { id: "link", header: "Demo link", accessor: (m) => m.token, cell: (m) => <TextLink as={Link} href={`/committee-response/?token=${encodeURIComponent(m.token)}`}>Open as member</TextLink> },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{c.subject} <StatusBadge status={c.status} tones={tones} /></CardTitle>
        <CardDescription>{c.committee} · {c.applicationId} · {c.id}{c.outcome ? ` · ${c.outcome}` : ""}</CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable label={`Members of ${c.id}`} columns={columns} data={c.members} getRowId={(m) => m.id} />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- minutes
export function MinutesPage() {
  const scope = useScope();
  const meetings = scope.filter(useCommitteeStore((s) => s.meetings));
  const minutes = scope.filter(useCommitteeStore((s) => s.minutes));
  const repeats = useRule<string[]>("committee.conditionRepeats");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [form, setForm] = useState({ meetingId: "", fileName: "", text: "" });
  const [terms, setTerms] = useState<Record<string, { owner: string; dueDate: string; repeat: string }>>({});
  const term = (id: string) => terms[id] ?? { owner: "", dueDate: "", repeat: "" };
  const setTerm = (id: string, patch: Partial<{ owner: string; dueDate: string; repeat: string }>) => setTerms({ ...terms, [id]: { ...term(id), ...patch } });
  return (
    <Frame scope={scope} description="Upload the minutes of a meeting. The reader proposes approval conditions; the secretariat confirms or rejects each one.">
      <Result result={result} />
      {scope.canEdit ? (
        <Card>
          <CardHeader><CardTitle>Upload minutes</CardTitle><CardDescription>Prototype: the OCR reader works on the text you paste or attach.</CardDescription></CardHeader>
          <CardContent>
            <Form onSubmit={(e) => { e.preventDefault(); const r = uploadMinutes(form.meetingId, form.fileName || "minutes.pdf", form.text); setResult(r); if (r.ok) setForm({ meetingId: "", fileName: "", text: "" }); }}>
              <Stack gap="medium">
                <Field label="Meeting" required><Select id="min-meeting" value={form.meetingId} options={[{ value: "", label: "Select…" }, ...meetings.map((m) => ({ value: m.id, label: `${m.title} · ${date(m.date)}` }))]} onChange={(e) => setForm({ ...form, meetingId: e.target.value })} /></Field>
                <Field label="File">
                  <Input type="file" accept=".txt,.pdf,.doc,.docx" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setForm({ ...form, fileName: f.name, text: form.text || (f.type.startsWith("text") ? await f.text() : form.text) }); }} />
                </Field>
                <Field label="Minutes text" required><Textarea rows={6} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></Field>
                <FormActions><Button type="submit" disabled={!form.meetingId}>Upload and read</Button></FormActions>
              </Stack>
            </Form>
          </CardContent>
        </Card>
      ) : null}
      {minutes.length === 0 ? <EmptyState icon={<Inbox aria-hidden />} title="No minutes yet" description="Uploaded minutes and their proposed conditions appear here." /> : null}
      {minutes.map((m) => (
        <Card key={m.id}>
          <CardHeader><CardTitle>{m.fileName}</CardTitle><CardDescription>{m.committee} · {m.meetingId} · filed {date(m.uploadedAt)}</CardDescription></CardHeader>
          <CardContent>
            <Stack gap="medium">
              {m.proposals.length === 0 ? <Text variant="small">The reader found no conditions.</Text> : null}
              {m.proposals.map((p) => (
                <div key={p.id} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2"><Text>{p.text}</Text><Badge tone={p.status === "Confirmed" ? "success" : p.status === "Rejected" ? "danger" : "info"}>{p.status}</Badge></div>
                  {p.status === "Proposed" && scope.canEdit ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <Field label="Owner"><Input value={term(p.id).owner} onChange={(e) => setTerm(p.id, { owner: e.target.value })} /></Field>
                      <Field label="Due date"><Input type="date" value={term(p.id).dueDate} onChange={(e) => setTerm(p.id, { dueDate: e.target.value })} /></Field>
                      <Field label="Or repeat"><Select id={`rep-${p.id}`} value={term(p.id).repeat} options={[{ value: "", label: "None" }, ...repeats.map((r) => ({ value: r, label: r }))]} onChange={(e) => setTerm(p.id, { repeat: e.target.value })} /></Field>
                      <Button onClick={() => setResult(decideProposal(m.id, p.id, "Confirmed", { owner: term(p.id).owner, dueDate: term(p.id).dueDate || undefined, repeat: term(p.id).repeat || undefined }))}>Confirm</Button>
                      <Button variant="secondary" onClick={() => setResult(decideProposal(m.id, p.id, "Rejected"))}>Reject</Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Frame>
  );
}

// ---------------------------------------------------------------- conditions
export function ConditionsPage() {
  const scope = useScope();
  const conditions = scope.filter(useCommitteeStore((s) => s.conditions));
  const repeats = useRule<string[]>("committee.conditionRepeats");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [form, setForm] = useState({ text: "", owner: "", dueDate: "", repeat: "", applicationId: "" });
  const columns: DataTableColumn<Condition>[] = [
    { id: "text", header: "Condition", accessor: "text" },
    { id: "committee", header: "Committee", accessor: "committee", sortable: true },
    { id: "app", header: "Application", accessor: (c) => c.applicationId ?? "—" },
    { id: "owner", header: "Owner", accessor: "owner", sortable: true },
    { id: "due", header: "Due / repeat", accessor: (c) => c.dueDate ?? c.repeat ?? "—", cell: (c) => (c.dueDate ? date(c.dueDate) : c.repeat ?? "—") },
    { id: "source", header: "Source", accessor: "source" },
    { id: "status", header: "Status", accessor: "status", cell: (c) => <StatusBadge status={c.status} tones={tones} /> },
    { id: "act", header: "", accessor: "id", cell: (c) => (c.status === "Open" && scope.canEdit ? <Button size="small" onClick={async () => setResult(await markConditionMet(c.id))}>Mark met</Button> : null) },
  ];
  return (
    <Frame scope={scope} description="Approval conditions shared by the MCC and BCC: confirmed from minutes or entered by hand, tracked until met.">
      <Result result={result} />
      {scope.canEdit ? (
        <Card>
          <CardHeader><CardTitle>Add a condition</CardTitle></CardHeader>
          <CardContent>
            <Form onSubmit={(e) => { e.preventDefault(); const r = addCondition({ committee: scope.committee, text: form.text, owner: form.owner, dueDate: form.dueDate || undefined, repeat: form.repeat || undefined, applicationId: form.applicationId || undefined }); setResult(r); if (r.ok) setForm({ text: "", owner: "", dueDate: "", repeat: "", applicationId: "" }); }}>
              <Stack gap="medium">
                <Grid columns={{ base: 1, md: 2 }} gap="medium">
                  <CommitteePicker scope={scope} />
                  <Field label="Application"><Input value={form.applicationId} onChange={(e) => setForm({ ...form, applicationId: e.target.value })} /></Field>
                  <Field label="Owner" required><Input value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} /></Field>
                  <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
                  <Field label="Or repeat"><Select id="cond-repeat" value={form.repeat} options={[{ value: "", label: "None" }, ...repeats.map((r) => ({ value: r, label: r }))]} onChange={(e) => setForm({ ...form, repeat: e.target.value })} /></Field>
                </Grid>
                <Field label="Condition" required><Textarea rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></Field>
                <FormActions><Button type="submit">Add condition</Button></FormActions>
              </Stack>
            </Form>
          </CardContent>
        </Card>
      ) : null}
      <DataTable label="Approval conditions" columns={columns} data={conditions} getRowId={(c) => c.id} searchable searchPlaceholder="Search conditions" emptyState={<EmptyState icon={<CheckCircle2 aria-hidden />} title="No conditions yet" description="Confirmed or manual conditions are tracked here." />} />
    </Frame>
  );
}
