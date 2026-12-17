/** Disbursement queue rules (PRD §4.1 / §4.2): stage naming and the checker's batch "Approve all" eligibility. Pure, so it is unit-tested. */
import type { Application, Facility } from "@/lib/data/types";
import { conflictedPeople, type Disbursement } from "./store";

export type QueueStage = "Awaiting checker" | "Awaiting CBA posting" | "Released" | "Disbursed";

/** Short definitions shown with the stage labels. */
export const stageDefinitions: Record<QueueStage, string> = {
  "Awaiting checker": "Prepared by the Maker; waiting for a different Checker to authorise.",
  "Awaiting CBA posting": "Authorised by the Checker; the posting to the core banking application is not yet confirmed.",
  Released: "End stage for contingent instruments (guarantees, letters of credit): the instrument has been released to the beneficiary.",
  Disbursed: "End stage for funded facilities: the funds were posted to the borrower's account.",
};

/** Contingent instruments end at "Released", funded facilities at "Disbursed". `contingentProducts` comes from the product catalogue / rules. */
export function queueStage(request: Pick<Disbursement, "status" | "cbaReference">, product: Facility["product"] | undefined, contingentProducts: readonly string[]): QueueStage | undefined {
  if (request.status === "Awaiting authorisation") return "Awaiting checker";
  if (request.status !== "Authorised") return undefined;
  if (!request.cbaReference) return "Awaiting CBA posting";
  return product && contingentProducts.includes(product) ? "Released" : "Disbursed";
}

export type BatchExclusionReason = "own preparation" | "initiator or recommender" | "step-up required" | "no open request";

export type BatchPlan = {
  eligible: { request: Disbursement; operationId: string }[];
  excluded: { request: Disbursement; reason: BatchExclusionReason }[];
};

/**
 * Items the Checker can approve in one go. Every item is still decided individually through the Operations workflow, so the
 * four-eyes and segregation rules hold: the checker's own preparations, facilities they initiated or recommended, and items
 * above the step-up threshold (which need a one-time code each) are excluded.
 */
export function planBatchApproval(args: {
  requests: Disbursement[];
  actorId: string;
  stepUpThreshold: number;
  applicationOf: (facilityId: string) => Application | undefined;
  operationIdOf: (request: Disbursement) => string | undefined;
}): BatchPlan {
  const plan: BatchPlan = { eligible: [], excluded: [] };
  for (const request of args.requests) {
    if (request.status !== "Awaiting authorisation") continue;
    const operationId = args.operationIdOf(request);
    if (request.makerId === args.actorId) plan.excluded.push({ request, reason: "own preparation" });
    else if (conflictedPeople(args.applicationOf(request.facilityId)).has(args.actorId)) plan.excluded.push({ request, reason: "initiator or recommender" });
    else if (request.amount > args.stepUpThreshold) plan.excluded.push({ request, reason: "step-up required" });
    else if (!operationId) plan.excluded.push({ request, reason: "no open request" });
    else plan.eligible.push({ request, operationId });
  }
  return plan;
}
