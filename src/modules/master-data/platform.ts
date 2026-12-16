"use client";

/**
 * Platform registrations for master data (backend ADR-0021 / MD-FR-08..10): the change operation (Operations workflow), the
 * classification rules, events, the notification template and hook points.
 */
import type { RoleId } from "@/lib/rbac/roles";
import { useDb } from "@/lib/data/store";
import { defineEvents, publish } from "@/lib/platform/events";
import { defineHookPoints } from "@/lib/platform/hooks";
import { defineTemplates, notify } from "@/lib/platform/notifications";
import { registerOperation, type WorkflowStep } from "@/lib/platform/operations";
import { defineRules, type RuleDefinition } from "@/lib/platform/rules";
import { applyChange, masterList, type ValueChange } from "./store";

export const MASTER_DATA_CHANGE = "master-data.value.change";
export const MASTER_DATA_HREF = "/admin/master-data";

const SOURCE = "CBN CRMS code book (backend MD-FR-09)";
const rule = (r: Omit<RuleDefinition, "module" | "category" | "source">): RuleDefinition => ({ module: "admin", category: "Classifications", source: SOURCE, ...r });

defineRules([
  rule({
    key: "origination.classifications.lists",
    label: "Facility classifications captured",
    description: "Master-data lists a credit request's facility is classified by (the CBN CRMS lists by default). Each entry is a master-data list code.",
    type: "list",
    default: ["crms-loan-type", "crms-nib-product", "crms-business-line", "crms-subsector", "crms-funding-source", "crms-repayment-status", "crms-security-type", "crms-repayment-source"],
  }),
  rule({ key: "origination.classifications.required", label: "Facility classifications required", description: "Classification lists a credit request must have a value for before it is saved.", type: "list", default: [] }),
  rule({
    key: "obligors.classifications.lists",
    label: "Obligor classifications captured",
    description: "Master-data lists an obligor is classified by (the CBN CRMS lists by default). Each entry is a master-data list code.",
    type: "list",
    default: ["crms-legal-status", "crms-relationship-type", "crms-company-size", "crms-beneficiary-location", "lga"],
  }),
  rule({ key: "obligors.classifications.required", label: "Obligor classifications required", description: "Classification lists a new obligor must have a value for.", type: "list", default: [] }),
]);

const verbs: Record<ValueChange["action"], string> = { Add: "added", Update: "updated", Retire: "retired", Reactivate: "reactivated", Delete: "deleted" };
const confirmStep: WorkflowStep[] = [{ id: "confirm", name: "Data owner review", approverRoles: ["system-admin", "cro", "head-of-risk"] as RoleId[], mode: "any", slaHours: 24 }];

registerOperation<ValueChange>({
  type: MASTER_DATA_CHANGE,
  name: "Master-data change",
  module: "admin",
  description: "Add, update, retire, reactivate or delete a value of a master-data list (CRMS code book, State / LGA).",
  defaultSteps: confirmStep,
  apply: (change, { instance, actor }) => {
    const by = { id: instance.requestedBy.id, name: instance.requestedBy.name };
    const { before, after } = applyChange(change, by, instance.id);
    const list = masterList(change.list)!;
    const verb = verbs[change.action];
    useDb.getState().log({
      actorId: actor.id,
      actorName: actor.name,
      roleId: actor.roleId,
      action: `Master-data value ${verb} (approved)`,
      entityType: "MasterDataValue",
      entityId: `${change.list}:${change.code}`,
      before: before ? `${before.label}${before.active ? "" : " (retired)"}` : undefined,
      after: `${after.label}${after.deleted ? " (deleted)" : after.active ? "" : " (retired)"}`,
    });
    const subject = { type: "MasterDataValue", id: `${change.list}:${change.code}`, title: `${list.name} · ${after.label}`, href: `${MASTER_DATA_HREF}?list=${encodeURIComponent(change.list)}` };
    publish(`master-data.value.${verb}`, { module: "admin", subject, payload: { list: change.list, code: change.code, label: after.label, reason: change.reason } });
    notify({
      templateId: "master-data.value-changed",
      toRoles: ["system-admin"],
      href: subject.href,
      data: { list: list.name, code: change.code, label: after.label, action: verb, by: by.name, reason: change.reason },
    });
  },
});

defineEvents([
  { name: "master-data.value.added", module: "admin", description: "A value was added to a master-data list.", payloadExample: { list: "crms-fee-type", code: "F0010" } },
  { name: "master-data.value.updated", module: "admin", description: "A master-data value's label, description, order, parent or attributes changed." },
  { name: "master-data.value.retired", module: "admin", description: "A value was retired (kept for history, no longer offered)." },
  { name: "master-data.value.reactivated", module: "admin", description: "A retired value was reactivated." },
  { name: "master-data.value.deleted", module: "admin", description: "A value was deleted from its list (its code stays reserved; history kept)." },
]);

defineHookPoints([
  { point: "master-data.value.change.before", module: "admin", kind: "before", description: "Before a master-data change is submitted. Veto to block it, or enrich the change." },
  { point: "master-data.value.change.after", module: "admin", kind: "after", description: "After a master-data change was submitted to Operations." },
]);

defineTemplates([
  {
    id: "master-data.value-changed",
    name: "Master-data value changed",
    module: "admin",
    trigger: "master-data.value.*",
    subject: "{{list}}: {{code}} {{action}}",
    inApp: "{{list}}: {{label}} ({{code}}) was {{action}} by {{by}}.",
    body: "<p><strong>{{list}}</strong>: {{label}} (<code>{{code}}</code>) was <strong>{{action}}</strong>.</p><ul><li>Requested by: {{by}}</li><li>Reason: {{reason}}</li></ul>",
    tone: "info",
    variables: [
      { name: "list", description: "Master-data list", example: "CRMS fee types" },
      { name: "code", description: "Value code", example: "F0010" },
      { name: "label", description: "Value label", example: "Arrangement fee" },
      { name: "action", description: "What happened", example: "added" },
      { name: "by", description: "Who requested it", example: "Chinedu Okafor" },
      { name: "reason", description: "Reason given", example: "New fee in the 2027 tariff" },
    ],
  },
]);
