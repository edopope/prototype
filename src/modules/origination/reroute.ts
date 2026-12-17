"use client";

/**
 * Reroute an application to another initiating officer (review PA-1). The platform administrator may move an
 * application between Draft and Recommendation to a different officer; a reason is required. Permission-driven (rule roles),
 * audited, evented and notified. Pure checks are in `rerouteCheck` so they can be tested without the stores.
 */
import { useDb } from "@/lib/data/store";
import type { Application } from "@/lib/data/types";
import { defineEvents, publish } from "@/lib/platform/events";
import { defineRules, getRule } from "@/lib/platform/rules";
import { defineTemplates, notify } from "@/lib/platform/notifications";
import { currentActor } from "@/lib/platform/scope";
import type { RoleId } from "@/lib/rbac/roles";
import { appHref } from "./actions";

const M = "origination";

defineRules([
  { key: "origination.rerouteRoles", label: "Who reroutes an application", description: "Roles that may move an application to another initiating officer.", module: M, category: "Roles", type: "roles", default: ["it-support"], source: "Review PA-1" },
  { key: "origination.rerouteStages", label: "Stages where rerouting is allowed", description: "Application stages from which an application may be rerouted.", module: M, category: "Workflow", type: "list", default: ["Draft", "Documents", "Analysis", "Recommendation"], source: "Review PA-1" },
  { key: "origination.rerouteMinReason", label: "Minimum reroute reason", description: "Characters required in the reason for rerouting.", module: M, category: "Workflow", type: "number", unit: "characters", default: 10, min: 1, max: 500, source: "Tenant parameter (demo value)" },
]);

defineEvents([{ name: "origination.application.rerouted", module: M, description: "An application was rerouted to another initiating officer.", payloadExample: { from: "USR-1", to: "USR-2" } }]);

defineTemplates([
  {
    id: "origination.application-rerouted",
    name: "Application rerouted",
    module: M,
    trigger: "origination.application.rerouted",
    subject: "Application {{appId}} rerouted to {{to}}",
    inApp: "{{appId}} was rerouted from {{from}} to {{to}} by {{by}}: {{reason}}",
    body: "<p>Application <strong>{{appId}}</strong> was rerouted from {{from}} to <strong>{{to}}</strong> by {{by}}.</p><ul><li>Reason: {{reason}}</li></ul>",
    tone: "info",
    variables: [
      { name: "appId", description: "Application ID", example: "APP-1001" },
      { name: "from", description: "Previous initiator", example: "Tunde Bakare" },
      { name: "to", description: "New initiator", example: "Ada Okafor" },
      { name: "by", description: "Administrator", example: "Platform Admin" },
      { name: "reason", description: "Reason", example: "Officer on leave" },
    ],
  },
]);

export type RerouteInput = { stage: string; createdById: string; newOwnerId: string; reason: string; roleId: string; allowedRoles: string[]; allowedStages: string[]; minReason: number };

/** Returns an error message, or null when the reroute is allowed. */
export function rerouteCheck(i: RerouteInput): string | null {
  if (!i.allowedRoles.includes(i.roleId)) return "Your role cannot reroute applications.";
  if (!i.allowedStages.includes(i.stage)) return `An application at ${i.stage} cannot be rerouted.`;
  if (i.newOwnerId === i.createdById) return "Choose a different officer.";
  if (i.reason.trim().length < i.minReason) return `Give a reason (at least ${i.minReason} characters).`;
  return null;
}

export function rerouteApplication(app: Application, newOwnerId: string, reason: string): { ok: true } | { ok: false; reason: string } {
  const actor = currentActor();
  const db = useDb.getState();
  const to = db.users.find((u) => u.id === newOwnerId);
  if (!to) return { ok: false, reason: "Unknown officer." };
  const err = rerouteCheck({ stage: app.stage, createdById: app.createdById, newOwnerId, reason, roleId: actor.roleId, allowedRoles: getRule<RoleId[]>("origination.rerouteRoles"), allowedStages: getRule<string[]>("origination.rerouteStages"), minReason: getRule<number>("origination.rerouteMinReason") });
  if (err) return { ok: false, reason: err };
  const from = db.users.find((u) => u.id === app.createdById);
  db.update("applications", app.id, { createdById: newOwnerId, updatedAt: new Date().toISOString() });
  db.log({ actorId: actor.id, actorName: actor.name, roleId: actor.roleId, action: "Rerouted application", entityType: "Application", entityId: app.id, before: from?.name ?? app.createdById, after: `${to.name} — ${reason.trim()}` });
  publish("origination.application.rerouted", { module: M, subject: { type: "Application", id: app.id, href: appHref(app.id) }, payload: { from: app.createdById, to: newOwnerId, reason: reason.trim(), stage: app.stage } });
  notify({ templateId: "origination.application-rerouted", toUserIds: [newOwnerId, app.createdById], href: appHref(app.id), data: { appId: app.id, from: from?.name ?? app.createdById, to: to.name, by: actor.name, reason: reason.trim() } });
  return { ok: true };
}
