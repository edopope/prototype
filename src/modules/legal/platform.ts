"use client";

/** Platform registrations for the Legal module: rules, notification template, events, hook points (PRD §6.5). */
import { defineEvents } from "@/lib/platform/events";
import { defineHookPoints } from "@/lib/platform/hooks";
import { defineTemplates } from "@/lib/platform/notifications";
import { defineRules } from "@/lib/platform/rules";

const MODULE = "legal";

defineRules([
  { key: "legal.executedDocumentKinds", label: "Executed documents needing a hard-copy check", description: "Document kinds that must be executed in hard copy and checked by Legal before the disbursement gate.", module: MODULE, category: "Documents", type: "list", default: ["Offer letter", "Board resolution", "Title document"], source: "Tenant parameter (demo value)" },
  { key: "legal.minReasonLength", label: "Minimum rejection reason length", description: "Characters required in the reason when Legal rejects a document.", module: MODULE, category: "Documents", type: "number", unit: "characters", default: 5, min: 1, max: 500, source: "Tenant parameter (demo value)" },
]);

defineTemplates([
  {
    id: "legal.document.decided",
    name: "Legal document decision",
    module: MODULE,
    trigger: "legal.document.verified",
    subject: "Document {{decision}}: {{document}}",
    inApp: "Legal {{decision}} {{document}} ({{owner}}) — {{by}}.",
    body: "<p>Legal has <strong>{{decision}}</strong> the document <strong>{{document}}</strong> on {{owner}}.</p><p>Reviewed by {{by}}. {{reason}}</p>",
    tone: "info",
    variables: [
      { name: "decision", description: "Verified or Rejected", example: "verified" },
      { name: "document", description: "Document name", example: "Title deed.pdf" },
      { name: "owner", description: "Owning record", example: "APP-1001" },
      { name: "by", description: "Legal Officer", example: "Ngozi Eze" },
      { name: "reason", description: "Reason, if rejected", example: "Illegible scan." },
    ],
  },
]);

defineEvents([
  { name: "legal.document.verified", module: MODULE, description: "Legal verified a document." },
  { name: "legal.document.rejected", module: MODULE, description: "Legal rejected a document." },
  { name: "legal.hardcopy.checked", module: MODULE, description: "Legal confirmed the hard copy of an executed document at the disbursement gate." },
]);

defineHookPoints([
  { point: "legal.document.review.before", module: MODULE, kind: "before", description: "Before Legal verifies or rejects a document. Veto to block or enrich." },
  { point: "legal.document.review.after", module: MODULE, kind: "after", description: "After Legal verifies or rejects a document." },
]);
