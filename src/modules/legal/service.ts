"use client";

/** Legal commands: each is permission-checked (legal: edit), hooked, audited, evented and notified (invariant 16). */
import { useDb } from "@/lib/data/store";
import { publish } from "@/lib/platform/events";
import { runHooks } from "@/lib/platform/hooks";
import { notify } from "@/lib/platform/notifications";
import { getRule } from "@/lib/platform/rules";
import { currentActor } from "@/lib/platform/scope";
import { roleById } from "@/lib/rbac/roles";
import { auditAs } from "@/modules/monitoring/audit";
import { canActLegal } from "./logic";
import { useLegalStore } from "./store";

export type Result = { ok: true } | { ok: false; reason: string };

const guard = (): Result | undefined => {
  const actor = currentActor();
  return canActLegal(roleById[actor.roleId]?.modules.legal) ? undefined : { ok: false, reason: "Your role cannot act on legal queues." };
};

/** Verify or reject a document. Rejection needs a reason (rule `legal.minReasonLength`). */
export async function reviewDocument(docId: string, decision: "Verified" | "Rejected", reason = ""): Promise<Result> {
  const denied = guard();
  if (denied) return denied;
  const actor = currentActor();
  const db = useDb.getState();
  const doc = db.documents.find((d) => d.id === docId);
  if (!doc) return { ok: false, reason: "Document not found." };
  if (doc.status === "Verified" || doc.status === "Rejected") return { ok: false, reason: `Document already ${doc.status.toLowerCase()}.` };
  if (decision === "Rejected" && reason.trim().length < getRule<number>("legal.minReasonLength")) return { ok: false, reason: "Give a reason for the rejection." };
  const hook = await runHooks("legal.document.review.before", { document: doc, decision, actor });
  if (!hook.ok) return { ok: false, reason: `Blocked by ${hook.vetoedBy}: ${hook.reason}` };
  db.update("documents", doc.id, { status: decision });
  auditAs(actor, { action: `Document ${decision.toLowerCase()} by Legal`, entityType: "Document", entityId: doc.id, before: doc.status, after: decision + (reason ? `: ${reason}` : "") });
  publish(decision === "Verified" ? "legal.document.verified" : "legal.document.rejected", { module: "legal", subject: { type: "Document", id: doc.id }, payload: { ownerType: doc.ownerType, ownerId: doc.ownerId, reason } });
  notify({ templateId: "legal.document.decided", toUserIds: [doc.uploadedById], href: "/legal/documents", data: { decision: decision.toLowerCase(), document: doc.name, owner: doc.ownerId, by: actor.name, reason } });
  await runHooks("legal.document.review.after", { document: { ...doc, status: decision }, decision });
  return { ok: true };
}

/** Confirm the hard copy of an executed document at the disbursement gate. */
export function confirmHardCopy(docId: string): Result {
  const denied = guard();
  if (denied) return denied;
  const actor = currentActor();
  const doc = useDb.getState().documents.find((d) => d.id === docId);
  if (!doc) return { ok: false, reason: "Document not found." };
  if (useLegalStore.getState().hardCopy[docId]) return { ok: false, reason: "Hard copy already checked." };
  useLegalStore.getState().setHardCopy(docId, { by: actor.name, at: new Date().toISOString() });
  auditAs(actor, { action: "Hard copy checked", entityType: "Document", entityId: docId, before: "Awaiting hard-copy check", after: "Hard copy confirmed" });
  publish("legal.hardcopy.checked", { module: "legal", subject: { type: "Document", id: docId }, payload: { ownerId: doc.ownerId } });
  return { ok: true };
}
