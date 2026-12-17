import { beforeEach, describe, expect, it, vi } from "vitest";

// Persisted stores need a localStorage in the node test environment.
vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() };
});
import { useSession } from "@/lib/auth/session";
import { useDb } from "@/lib/data/store";
import { eventCatalogue, useEventStore } from "@/lib/platform/events";
import "@/lib/platform/registry";
import { addCondition, committeeFor, decideProposal, markConditionMet, openCirculation, respondByToken, scheduleMeeting, sendNotice, sequenceAgenda, uploadMinutes } from "./actions";
import { emptyCommitteeState, useCommitteeStore } from "./store";

const signInAs = (roleId: "mcc-secretariat" | "mcc" | "bcc-secretariat") => {
  const user = useDb.getState().users.find((u) => u.roleId === roleId)!;
  useSession.setState({ user: { ...user, source: "demo" } as never, roleId });
};
const auditActions = () => useDb.getState().audit.map((a) => a.action);

describe("MCC / BCC secretariat flow", () => {
  beforeEach(() => useCommitteeStore.setState(emptyCommitteeState()));

  it("routes credits above the MCC ceiling to the BCC", () => {
    expect(committeeFor(1_000_000)).toBe("MCC");
    expect(committeeFor(10_000_000_001)).toBe("BCC");
  });

  it("runs meeting, circulation, minutes and conditions with audit entries and events", async () => {
    signInAs("mcc-secretariat");
    const events = () => useEventStore.getState().log.map((e) => e.name);
    const apps = useDb.getState().applications.slice(0, 2).map((a) => a.id);

    const m = scheduleMeeting({ committee: "MCC", title: "MCC meeting", date: "2026-12-20", venue: "Board room", memberEmails: ["ext@example.com"] });
    expect(m.ok).toBe(true);
    const meetingId = (m as { data: { id: string } }).data.id;
    expect(sequenceAgenda(meetingId, [apps[1], apps[0]]).ok).toBe(true);
    const meeting = useCommitteeStore.getState().meetings[0];
    expect(meeting.agenda.map((a) => a.applicationId)).toEqual([apps[1], apps[0]]);
    expect(meeting.agenda[0].memoPack.length).toBeGreaterThan(3);
    expect((await sendNotice(meetingId)).ok).toBe(true);

    const c = await openCirculation({ committee: "MCC", applicationId: apps[0], subject: "Circulate", members: [{ email: "a@ext.com" }, { email: "b@ext.com", name: "Bee" }] });
    expect(c.ok).toBe(true);
    const circ = useCommitteeStore.getState().circulations[0];
    expect(circ.members).toHaveLength(2);
    expect(respondByToken("bad-token", "Approve", "").ok).toBe(false);
    expect(respondByToken(circ.members[0].token, "Approve", "ok").ok).toBe(true);
    expect(respondByToken(circ.members[0].token, "Decline", "").ok).toBe(false);
    expect(respondByToken(circ.members[1].token, "Approve with conditions", "need security").ok).toBe(true);
    expect(useCommitteeStore.getState().circulations[0].status).toBe("Closed");

    const min = uploadMinutes(meetingId, "minutes.pdf", "Approved. The facility is subject to a first-ranking debenture.\nNoted.\nBorrower must submit audited accounts within 90 days.");
    expect(min.ok).toBe(true);
    const stored = useCommitteeStore.getState().minutes[0];
    expect(stored.proposals).toHaveLength(2);
    expect(decideProposal(stored.id, stored.proposals[0].id, "Confirmed", { owner: "Credit Admin", dueDate: "2027-01-31" }).ok).toBe(true);
    expect(decideProposal(stored.id, stored.proposals[1].id, "Rejected").ok).toBe(true);
    expect(addCondition({ committee: "MCC", text: "Quarterly site visit", owner: "RM", repeat: "Quarterly" }).ok).toBe(true);
    const conds = useCommitteeStore.getState().conditions;
    expect(conds).toHaveLength(2);
    expect((await markConditionMet(conds[0].id)).ok).toBe(true);
    expect(useCommitteeStore.getState().conditions.find((x) => x.id === conds[0].id)?.status).toBe("Met");

    const actions = auditActions();
    for (const a of ["Scheduled committee meeting", "Sequenced committee agenda", "Sent committee meeting notice", "Opened approval by circulation", "Responded to circulation", "Closed circulation", "Uploaded committee minutes", "Confirmed proposed condition", "Rejected proposed condition", "Added approval condition", "Marked condition met"]) expect(actions, a).toContain(a);
    for (const e of ["committee.meeting.scheduled", "committee.notice.sent", "committee.circulation.responded", "committee.minutes.uploaded", "committee.condition.met"]) expect(events(), e).toContain(e);
    expect(eventCatalogue().some((e) => e.name === "committee.condition.met")).toBe(true);
  });

  it("refuses roles without edit access and the wrong committee", () => {
    signInAs("mcc");
    expect(scheduleMeeting({ committee: "MCC", title: "x", date: "2026-12-20", venue: "" }).ok).toBe(false);
    signInAs("bcc-secretariat");
    expect(scheduleMeeting({ committee: "MCC", title: "x", date: "2026-12-20", venue: "" }).ok).toBe(false);
  });
});
