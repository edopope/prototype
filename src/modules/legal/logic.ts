/** Legal queues (PRD §6.5): pure selectors over documents, collateral and facilities — no store access, so they are unit-tested. */
import type { Collateral, DocumentRecord, Facility } from "@/lib/data/types";

/** Documents the Legal Officer still has to review (not yet verified or rejected). */
export function documentsToReview(documents: DocumentRecord[]): DocumentRecord[] {
  return documents.filter((d) => d.status !== "Verified" && d.status !== "Rejected" && d.ownerType !== "collateral");
}

/** Collateral documents to verify/accept before the collateral is accepted, at any stage. */
export function collateralDocumentsToVerify(documents: DocumentRecord[]): DocumentRecord[] {
  return documents.filter((d) => d.ownerType === "collateral" && d.status !== "Verified" && d.status !== "Rejected");
}

/**
 * Executed documents (kinds from the rule `legal.executedDocumentKinds`) that are verified but whose hard copy has not been checked.
 * They are chased at the disbursement gate.
 */
export function executedAwaitingHardCopy(documents: DocumentRecord[], executedKinds: string[], hardCopyChecked: Record<string, unknown>): DocumentRecord[] {
  return documents.filter((d) => executedKinds.includes(d.kind) && d.status === "Verified" && !hardCopyChecked[d.id]);
}

/** Collateral whose valuation report is out of date (next revaluation date passed), oldest first. */
export function expiredValuations(collateral: Collateral[], now: Date): Collateral[] {
  return collateral.filter((c) => new Date(c.nextRevaluation).getTime() < now.getTime()).sort((a, b) => a.nextRevaluation.localeCompare(b.nextRevaluation));
}

/** Collateral whose legal search is not yet clean (search and property documents queue). */
export function searchQueue<T extends { legalRecord: { searchStatus: string } }>(items: T[]): T[] {
  return items.filter((c) => c.legalRecord.searchStatus !== "Clean");
}

/** True when the role's `legal` module access lets it act (edit) on legal queues. */
export const canActLegal = (access: string | undefined) => access === "edit";

/** True when a facility's executed documents are not all hard-copy checked (blocks the disbursement gate). */
export function gateBlocked(facility: Pick<Facility, "id" | "applicationId">, docs: DocumentRecord[], executedKinds: string[], hardCopyChecked: Record<string, unknown>): boolean {
  const owned = docs.filter((d) => (d.ownerId === facility.id || d.ownerId === facility.applicationId) && executedKinds.includes(d.kind));
  return owned.some((d) => !hardCopyChecked[d.id]);
}
