"use client";

/**
 * MCC / BCC secretariat operations (PRD §6.1.2). Each operation is permission-gated (module access
 * `committee: edit`), audited, evented and notified. Hooks: committee.notice.before, committee.circulation.before,
 * committee.condition.met.before. BACKEND SEAM: store writes become API mutations; the circulation token and
 * the external e-mail are issued by the notification service.
 */
import { useDb } from "@/lib/data/store";
import { date } from "@/lib/format";
import { publish } from "@/lib/platform/events";
import { runHooks } from "@/lib/platform/hooks";
import { notify, renderEmail, getTemplate, useNotificationStore } from "@/lib/platform/notifications";
import { getRule } from "@/lib/platform/rules";
import { currentActor, type Actor } from "@/lib/platform/scope";
import { canAccess, roleById } from "@/lib/rbac/roles";
import { auditAs, demoNowIso, hash } from "../credit-admin/common";
import { useCommitteeStore, type CircMember, type CircResponse, type CommitteeId, type Condition, type Meeting, type Minutes } from "./store";

import "./platform";

export type ActionResult<T = unknown> = { ok: true; message: string; data?: T } | { ok: false; reason: string };

const MODULE = "committee";
const store = () => useCommitteeStore.getState();
let seq = 0;
const nextId = (prefix: string) => `${prefix}-${String(Date.now() % 1_000_000).padStart(6, "0")}${String(++seq).padStart(3, "0")}`;

/** Which committee a role runs (null = all, e.g. System Admin). */
export function committeeOfRole(roleId: string): CommitteeId | null {
  if (roleId === "mcc" || roleId === "mcc-secretariat") return "MCC";
  if (roleId === "bcc" || roleId === "bcc-secretariat") return "BCC";
  return null;
}

/** Route a credit amount to the committee that decides it (business rule committee.mccThresholdNgn). */
export const committeeFor = (amount: number): CommitteeId => (amount > getRule<number>("committee.mccThresholdNgn") ? "BCC" : "MCC");

function guard(committee?: CommitteeId): { actor: Actor } | { error: string } {
  const actor = currentActor();
  if (!canAccess(roleById[actor.roleId], MODULE, "edit")) return { error: "You do not have edit access to the MCC / BCC workflow." };
  const own = committeeOfRole(actor.roleId);
  if (committee && own && own !== committee) return { error: `You run the ${own} secretariat, not the ${committee}.` };
  return { actor };
}

const emit = (name: string, type: string, id: string, title: string, payload: Record<string, unknown> = {}) =>
  publish(name, { module: MODULE, subject: { type, id, title, href: "/committee/" }, payload });

/** Mail a person who has no platform account: rendered into the outbox (demo; the notification service sends it). */
function mailExternal(templateId: string, to: string, data: Record<string, unknown>) {
  const template = getTemplate(templateId);
  if (!template) return;
  const { subject, html } = renderEmail(template, data);
  useNotificationStore.setState((s) => ({
    outbox: [{ id: nextId("OUT"), templateId, to, subject, html, createdAt: new Date().toISOString(), status: "Queued (demo — not sent)" as const }, ...s.outbox].slice(0, 300),
  }));
}

const secretariatRoles = (c: CommitteeId) => [c === "MCC" ? ("mcc-secretariat" as const) : ("bcc-secretariat" as const)];
const memberRoles = (c: CommitteeId) => [c === "MCC" ? ("mcc" as const) : ("bcc" as const)];

// ---------------------------------------------------------------- meetings
export function scheduleMeeting(input: { committee: CommitteeId; title: string; date: string; venue: string; memberEmails?: string[] }): ActionResult<Meeting> {
  const g = guard(input.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (!input.title.trim() || !input.date) return { ok: false, reason: "Title and date are needed." };
  const meeting: Meeting = { id: nextId("MTG"), committee: input.committee, title: input.title.trim(), date: input.date, venue: input.venue.trim(), status: "Scheduled", agenda: [], memberEmails: input.memberEmails ?? [], createdById: g.actor.id };
  useCommitteeStore.setState((s) => ({ meetings: [meeting, ...s.meetings] }));
  auditAs(g.actor, "Scheduled committee meeting", "Meeting", meeting.id, undefined, `${meeting.committee} · ${meeting.title} · ${meeting.date}`);
  emit("committee.meeting.scheduled", "Meeting", meeting.id, meeting.title, { committee: meeting.committee, date: meeting.date });
  return { ok: true, message: `Meeting ${meeting.id} scheduled.`, data: meeting };
}

/** Set the agenda (ordered application ids) and collate the memo pack of every item. */
export function sequenceAgenda(meetingId: string, applicationIds: string[]): ActionResult {
  const meeting = store().meetings.find((m) => m.id === meetingId);
  if (!meeting) return { ok: false, reason: "Meeting not found." };
  const g = guard(meeting.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (meeting.status === "Held") return { ok: false, reason: "A held meeting's agenda is closed." };
  const standard = getRule<string[]>("committee.memoPackItems");
  const db = useDb.getState();
  const agenda = applicationIds.map((applicationId, i) => {
    const app = db.applications.find((a) => a.id === applicationId);
    const docs = (app?.documentIds ?? []).map((d) => `Supporting document ${d}`);
    return { applicationId, order: i + 1, memoPack: [...standard.map((s) => `${s} — ${applicationId}`), ...docs] };
  });
  const before = meeting.agenda.map((a) => a.applicationId).join(", ") || "empty";
  useCommitteeStore.setState((s) => ({ meetings: s.meetings.map((m) => (m.id === meetingId ? { ...m, agenda } : m)) }));
  auditAs(g.actor, "Sequenced committee agenda", "Meeting", meetingId, before, applicationIds.join(", "));
  emit("committee.agenda.sequenced", "Meeting", meetingId, meeting.title, { items: applicationIds });
  for (const a of agenda) emit("committee.memo-pack.collated", "Application", a.applicationId, `Memo pack ${a.applicationId}`, { meetingId, documents: a.memoPack.length });
  return { ok: true, message: `Agenda set: ${agenda.length} item(s), memo packs collated.` };
}

export async function sendNotice(meetingId: string): Promise<ActionResult> {
  const meeting = store().meetings.find((m) => m.id === meetingId);
  if (!meeting) return { ok: false, reason: "Meeting not found." };
  const g = guard(meeting.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (!meeting.agenda.length) return { ok: false, reason: "Sequence the agenda before sending the notice." };
  const hook = await runHooks("committee.notice.before", { meeting, actor: g.actor });
  if (!hook.ok) return { ok: false, reason: `Blocked by ${hook.vetoedBy}: ${hook.reason}` };
  const at = demoNowIso();
  useCommitteeStore.setState((s) => ({ meetings: s.meetings.map((m) => (m.id === meetingId ? { ...m, status: "Notice sent", noticeSentAt: at } : m)) }));
  const data = { committee: meeting.committee, title: meeting.title, date: date(meeting.date), venue: meeting.venue, items: meeting.agenda.length };
  notify({ templateId: "committee.notice", toRoles: [...memberRoles(meeting.committee), ...secretariatRoles(meeting.committee)], href: "/committee/meetings/", data });
  for (const e of meeting.memberEmails) mailExternal("committee.notice", e, data);
  auditAs(g.actor, "Sent committee meeting notice", "Meeting", meetingId, meeting.status, `Notice sent to members and ${meeting.memberEmails.length} external e-mail(s)`);
  emit("committee.notice.sent", "Meeting", meetingId, meeting.title, { agendaItems: meeting.agenda.length });
  return { ok: true, message: "Notice sent to the members." };
}

// ---------------------------------------------------------------- approval by circulation
export async function openCirculation(input: { committee: CommitteeId; applicationId: string; subject: string; members: { email: string; name?: string }[] }): Promise<ActionResult> {
  const g = guard(input.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  const emails = [...new Set(input.members.map((m) => m.email.trim().toLowerCase()).filter(Boolean))];
  if (!emails.length) return { ok: false, reason: "Add at least one member e-mail." };
  if (emails.some((e) => !/^\S+@\S+\.\S+$/.test(e))) return { ok: false, reason: "One of the e-mail addresses is not valid." };
  const hook = await runHooks("committee.circulation.before", { input, actor: g.actor });
  if (!hook.ok) return { ok: false, reason: `Blocked by ${hook.vetoedBy}: ${hook.reason}` };
  const id = nextId("CIR");
  const at = demoNowIso();
  const members: CircMember[] = emails.map((email, i) => ({
    id: `${id}-M${i + 1}`,
    email,
    name: input.members.find((m) => m.email.trim().toLowerCase() === email)?.name?.trim() || email.split("@")[0],
    token: `${id}.${hash(`${id}:${email}`).toString(36)}${hash(email + id).toString(36)}`,
    sentAt: at,
  }));
  const circulation = { id, committee: input.committee, applicationId: input.applicationId, subject: input.subject.trim() || `Approval by circulation — ${input.applicationId}`, members, status: "Open" as const, createdAt: at, createdById: g.actor.id };
  useCommitteeStore.setState((s) => ({ circulations: [circulation, ...s.circulations] }));
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  for (const m of members) mailExternal("committee.circulation", `${m.name} <${m.email}>`, { committee: circulation.committee, title: circulation.subject, members: members.length, responseLink: `${origin}${responsePath(m.token)}` });
  notify({ templateId: "committee.circulation", toRoles: secretariatRoles(input.committee), href: "/committee/circulation/", data: { committee: circulation.committee, title: circulation.subject, members: members.length, responseLink: "see tracker" } });
  auditAs(g.actor, "Opened approval by circulation", "Circulation", id, undefined, `${circulation.subject} · ${members.length} member(s) by e-mail`);
  emit("committee.circulation.opened", "Circulation", id, circulation.subject, { applicationId: input.applicationId, members: members.length });
  return { ok: true, message: `Circulation ${id} sent to ${members.length} member(s).`, data: circulation };
}

export const responsePath = (token: string) => `/committee-response/?token=${encodeURIComponent(token)}`;

export function findMemberByToken(token: string) {
  for (const c of store().circulations) {
    const m = c.members.find((x) => x.token === token);
    if (m) return { circulation: c, member: m };
  }
  return undefined;
}

/** A member opens their one-member link (no platform account; the token is the credential). */
export function markOpened(token: string) {
  const found = findMemberByToken(token);
  if (!found || found.member.openedAt) return;
  const at = demoNowIso();
  useCommitteeStore.setState((s) => ({ circulations: s.circulations.map((c) => (c.id === found.circulation.id ? { ...c, members: c.members.map((m) => (m.token === token ? { ...m, openedAt: at } : m)) } : c)) }));
  const actor: Actor = { id: `EXT-${found.member.id}`, name: found.member.name, roleId: "mcc", tenantId: currentActor().tenantId };
  auditAs(actor, "Opened circulation link", "Circulation", found.circulation.id, undefined, found.member.email);
  emit("committee.circulation.opened-by-member", "Circulation", found.circulation.id, found.circulation.subject, { member: found.member.email });
}

/** A member answers by token. Only the token holder can answer, once. */
export function respondByToken(token: string, response: CircResponse, comment: string): ActionResult {
  const found = findMemberByToken(token);
  if (!found) return { ok: false, reason: "This link is not valid." };
  const { circulation, member } = found;
  if (circulation.status === "Closed") return { ok: false, reason: "This circulation is closed." };
  if (member.respondedAt) return { ok: false, reason: "You already responded." };
  const at = demoNowIso();
  const members = circulation.members.map((m) => (m.token === token ? { ...m, openedAt: m.openedAt ?? at, respondedAt: at, response, comment } : m));
  const allIn = members.every((m) => m.respondedAt);
  const outcome = allIn ? summarise(members) : undefined;
  useCommitteeStore.setState((s) => ({ circulations: s.circulations.map((c) => (c.id === circulation.id ? { ...c, members, status: allIn ? "Closed" : "Open", outcome } : c)) }));
  const actor: Actor = { id: `EXT-${member.id}`, name: member.name, roleId: "mcc", tenantId: currentActor().tenantId };
  auditAs(actor, "Responded to circulation", "Circulation", circulation.id, "No response", `${response}${comment ? ` — ${comment}` : ""}`);
  emit("committee.circulation.responded", "Circulation", circulation.id, circulation.subject, { member: member.email, response });
  if (allIn) {
    auditAs(actor, "Closed circulation", "Circulation", circulation.id, "Open", outcome);
    emit("committee.circulation.closed", "Circulation", circulation.id, circulation.subject, { outcome });
  }
  return { ok: true, message: "Response recorded. Thank you." };
}

function summarise(members: CircMember[]): string {
  const count = (r: CircResponse) => members.filter((m) => m.response === r).length;
  const declined = count("Decline");
  const conditional = count("Approve with conditions");
  const label = declined ? "Not approved (at least one decline)" : conditional ? "Approved with conditions" : "Approved";
  return `${label} — ${count("Approve")} approve, ${conditional} with conditions, ${declined} decline`;
}

// ---------------------------------------------------------------- minutes and conditions
/** Mock OCR reader: proposes conditions from lines carrying a cue word (rule committee.conditionCues). */
export function readConditions(text: string): string[] {
  const cues = getRule<string[]>("committee.conditionCues").map((c) => c.toLowerCase());
  return text
    .split(/\r?\n|(?<=\.)\s+/)
    .map((l) => l.trim().replace(/^[-*\d.)\s]+/, ""))
    .filter((l) => l.length > 8 && cues.some((c) => l.toLowerCase().includes(c)));
}

export function uploadMinutes(meetingId: string, fileName: string, text: string): ActionResult<Minutes> {
  const meeting = store().meetings.find((m) => m.id === meetingId);
  if (!meeting) return { ok: false, reason: "Meeting not found." };
  const g = guard(meeting.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (!text.trim()) return { ok: false, reason: "The minutes are empty." };
  const id = nextId("MIN");
  const proposals = readConditions(text).map((t, i) => ({ id: `${id}-C${i + 1}`, text: t, status: "Proposed" as const }));
  const minutes: Minutes = { id, meetingId, committee: meeting.committee, fileName, text, uploadedAt: demoNowIso(), proposals };
  useCommitteeStore.setState((s) => ({ minutes: [minutes, ...s.minutes], meetings: s.meetings.map((m) => (m.id === meetingId ? { ...m, status: "Held" } : m)) }));
  auditAs(g.actor, "Uploaded committee minutes", "Minutes", id, undefined, `${fileName} · ${proposals.length} condition(s) proposed by the reader`);
  emit("committee.minutes.uploaded", "Minutes", id, meeting.title, { meetingId, proposals: proposals.length });
  for (const p of proposals) emit("committee.condition.proposed", "Minutes", id, p.text, { proposalId: p.id });
  notify({ templateId: "committee.minutes", toRoles: secretariatRoles(meeting.committee), href: "/committee/minutes/", data: { committee: meeting.committee, title: meeting.title, conditions: proposals.length } });
  return { ok: true, message: `Minutes filed; ${proposals.length} condition(s) proposed.`, data: minutes };
}

export function decideProposal(minutesId: string, proposalId: string, decision: "Confirmed" | "Rejected", terms: { owner?: string; dueDate?: string; repeat?: string; applicationId?: string } = {}): ActionResult {
  const minutes = store().minutes.find((m) => m.id === minutesId);
  const proposal = minutes?.proposals.find((p) => p.id === proposalId);
  if (!minutes || !proposal) return { ok: false, reason: "Proposal not found." };
  const g = guard(minutes.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (proposal.status !== "Proposed") return { ok: false, reason: `Already ${proposal.status.toLowerCase()}.` };
  useCommitteeStore.setState((s) => ({
    minutes: s.minutes.map((m) => (m.id === minutesId ? { ...m, proposals: m.proposals.map((p) => (p.id === proposalId ? { ...p, status: decision } : p)) } : m)),
    conditions:
      decision === "Confirmed"
        ? [{ id: nextId("CND"), committee: minutes.committee, applicationId: terms.applicationId, text: proposal.text, owner: terms.owner?.trim() || g.actor.name, dueDate: terms.dueDate, repeat: terms.repeat, source: "Minutes (OCR)" as const, minutesId, status: "Open" as const }, ...s.conditions]
        : s.conditions,
  }));
  auditAs(g.actor, decision === "Confirmed" ? "Confirmed proposed condition" : "Rejected proposed condition", "Condition", proposalId, "Proposed", `${decision} · ${proposal.text}`);
  emit(decision === "Confirmed" ? "committee.condition.confirmed" : "committee.condition.rejected", "Condition", proposalId, proposal.text, { minutesId });
  return { ok: true, message: decision === "Confirmed" ? "Condition confirmed and added to the tracker." : "Proposal rejected." };
}

export function addCondition(input: { committee: CommitteeId; text: string; owner: string; dueDate?: string; repeat?: string; applicationId?: string }): ActionResult<Condition> {
  const g = guard(input.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (!input.text.trim() || !input.owner.trim()) return { ok: false, reason: "Condition text and owner are needed." };
  if (!input.dueDate && !input.repeat) return { ok: false, reason: "Give a due date or a repeat." };
  const condition: Condition = { id: nextId("CND"), committee: input.committee, applicationId: input.applicationId, text: input.text.trim(), owner: input.owner.trim(), dueDate: input.dueDate, repeat: input.repeat, source: "Manual", status: "Open" };
  useCommitteeStore.setState((s) => ({ conditions: [condition, ...s.conditions] }));
  auditAs(g.actor, "Added approval condition", "Condition", condition.id, undefined, `${condition.committee} · ${condition.text} · owner ${condition.owner}${condition.dueDate ? ` · due ${condition.dueDate}` : ` · ${condition.repeat}`}`);
  emit("committee.condition.added", "Condition", condition.id, condition.text, { owner: condition.owner });
  return { ok: true, message: "Condition added to the tracker.", data: condition };
}

export async function markConditionMet(conditionId: string): Promise<ActionResult> {
  const c = store().conditions.find((x) => x.id === conditionId);
  if (!c) return { ok: false, reason: "Condition not found." };
  const g = guard(c.committee);
  if ("error" in g) return { ok: false, reason: g.error };
  if (c.status === "Met") return { ok: false, reason: "Already met." };
  const hook = await runHooks("committee.condition.met.before", { condition: c, actor: g.actor });
  if (!hook.ok) return { ok: false, reason: `Blocked by ${hook.vetoedBy}: ${hook.reason}` };
  const at = demoNowIso();
  useCommitteeStore.setState((s) => ({ conditions: s.conditions.map((x) => (x.id === conditionId ? { ...x, status: "Met", metAt: at, metBy: g.actor.name } : x)) }));
  auditAs(g.actor, "Marked condition met", "Condition", conditionId, "Open", `Met · ${c.text}`);
  emit("committee.condition.met", "Condition", conditionId, c.text, { committee: c.committee });
  notify({ templateId: "committee.condition-met", toRoles: secretariatRoles(c.committee), href: "/committee/conditions/", data: { committee: c.committee, title: c.text } });
  return { ok: true, message: "Condition marked met." };
}

