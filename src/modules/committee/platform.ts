"use client";

/** Platform registrations for the MCC / BCC secretariat module: rules, events, hook points, notification templates. */
import { defineEvents } from "@/lib/platform/events";
import { defineHookPoints } from "@/lib/platform/hooks";
import { defineTemplates, type NotificationTemplate } from "@/lib/platform/notifications";
import { defineRules } from "@/lib/platform/rules";

const MODULE = "committee";

defineRules([
  { key: "committee.mccThresholdNgn", label: "MCC approval ceiling", description: "Credits above this amount are routed to the Board Credit Committee; at or below it, to the MCC.", module: MODULE, category: "Routing", type: "money", default: 10_000_000_000, min: 0, source: "PRD §6.1.2 tier 7 / 8 committee limits (demo value; see OPEN-QUESTIONS)" },
  { key: "committee.memoPackItems", label: "Memo pack contents", description: "Standard documents collated into the memo pack for every agenda item.", module: MODULE, category: "Meetings", type: "list", default: ["Credit memorandum", "360 RAR analysis", "Offer summary", "Collateral and security schedule"], source: "Tenant parameter (demo value)" },
  { key: "committee.conditionCues", label: "Minutes cues for approval conditions", description: "A minutes line containing one of these cues is proposed as an approval condition by the OCR reader.", module: MODULE, category: "Minutes", type: "list", default: ["subject to", "condition", "must", "shall", "prior to"], source: "Tenant parameter (demo value)" },
  { key: "committee.conditionRepeats", label: "Condition repeat options", description: "How often a recurring approval condition repeats.", module: MODULE, category: "Conditions", type: "list", default: ["Monthly", "Quarterly", "Annually"], source: "Tenant parameter (demo value)" },
]);

defineEvents([
  { name: "committee.meeting.scheduled", module: MODULE, description: "A committee meeting was scheduled." },
  { name: "committee.agenda.sequenced", module: MODULE, description: "The agenda of a meeting was set or re-ordered." },
  { name: "committee.memo-pack.collated", module: MODULE, description: "A memo pack was collated for an agenda item." },
  { name: "committee.notice.sent", module: MODULE, description: "The meeting notice was sent to the members." },
  { name: "committee.circulation.opened", module: MODULE, description: "An approval by circulation was sent to members." },
  { name: "committee.circulation.opened-by-member", module: MODULE, description: "A member opened a circulation link." },
  { name: "committee.circulation.responded", module: MODULE, description: "A member answered a circulation." },
  { name: "committee.circulation.closed", module: MODULE, description: "A circulation closed with an outcome." },
  { name: "committee.minutes.uploaded", module: MODULE, description: "Minutes were uploaded and read." },
  { name: "committee.condition.proposed", module: MODULE, description: "The OCR reader proposed an approval condition." },
  { name: "committee.condition.confirmed", module: MODULE, description: "The secretariat confirmed a proposed condition." },
  { name: "committee.condition.rejected", module: MODULE, description: "The secretariat rejected a proposed condition." },
  { name: "committee.condition.added", module: MODULE, description: "A condition was entered manually." },
  { name: "committee.condition.met", module: MODULE, description: "An approval condition was marked met." },
]);

defineHookPoints([
  { point: "committee.notice.before", module: MODULE, kind: "before", description: "Before a meeting notice goes out; can veto or enrich." },
  { point: "committee.circulation.before", module: MODULE, kind: "before", description: "Before a circulation is sent; can veto or enrich." },
  { point: "committee.condition.met.before", module: MODULE, kind: "before", description: "Before a condition is marked met; can veto." },
]);

const tpl = (t: Omit<NotificationTemplate, "variables" | "tone"> & Partial<Pick<NotificationTemplate, "tone">>): NotificationTemplate => ({
  tone: "info",
  variables: [
    { name: "committee", description: "MCC or BCC", example: "MCC" },
    { name: "title", description: "Meeting, circulation or condition title", example: "MCC meeting 14 Jan" },
  ],
  ...t,
});

defineTemplates([
  tpl({ id: "committee.notice", name: "Committee meeting notice", module: MODULE, trigger: "committee.notice.sent", subject: "{{committee}} meeting notice: {{title}}", inApp: "{{committee}} meeting {{title}} on {{date}}: {{items}} agenda item(s).", body: "<p>The <strong>{{committee}}</strong> will meet on <strong>{{date}}</strong> ({{venue}}).</p><p>Agenda items: {{items}}. The memo pack is attached to each item.</p>" }),
  tpl({ id: "committee.circulation", name: "Approval by circulation", module: MODULE, trigger: "committee.circulation.opened", subject: "{{committee}} approval by circulation: {{title}}", inApp: "{{committee}} circulation sent: {{title}} to {{members}} member(s).", body: "<p>Your response is requested on <strong>{{title}}</strong> by circulation. You do not need a platform account.</p><p>Your personal response link: {{responseLink}}</p>" }),
  tpl({ id: "committee.minutes", name: "Committee minutes filed", module: MODULE, trigger: "committee.minutes.uploaded", subject: "{{committee}} minutes filed: {{title}}", tone: "success", inApp: "Minutes of {{title}} were filed; {{conditions}} condition(s) await confirmation.", body: "<p>Minutes of <strong>{{title}}</strong> were uploaded.</p><p>{{conditions}} approval condition(s) were proposed by the reader and await confirmation by the secretariat.</p>" }),
  tpl({ id: "committee.condition-met", name: "Approval condition met", module: MODULE, trigger: "committee.condition.met", subject: "{{committee}} condition met", tone: "success", inApp: "Condition marked met: {{title}}.", body: "<p>The approval condition <strong>{{title}}</strong> was marked met.</p>" }),
]);
