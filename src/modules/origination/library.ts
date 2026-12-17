/**
 * The master conditions / covenants library as a flat list (PRD §7): every clause the tagger can produce, so the analyst can
 * add one the auto-tagging did not select. Derived from `tagCovenants` with a context that satisfies every clause's trigger, so
 * the library has a single source.
 */
import type { CollateralType, Obligor, ProductType } from "@/lib/data/types";
import { rarPosition } from "@/lib/rar";
import { tagCovenants, type LibraryClause } from "./logic";

const allCollateral: CollateralType[] = ["Legal mortgage", "Equitable mortgage", "Debenture", "Quoted shares", "Cash / lien on deposit", "Vehicle", "Equipment", "Domiciliation of proceeds", "Personal guarantee", "Corporate guarantee", "Insurance policy"];

export function libraryClauses(): LibraryClause[] {
  const obligor = { type: "SME", sectorId: "SEC-AGR", watchlist: true } as Pick<Obligor, "type" | "sectorId" | "watchlist"> as Obligor;
  const seen = new Set<string>();
  return (["Advance payment guarantee", "Term loan"] as ProductType[])
    .flatMap((product) =>
      tagCovenants({ product, obligor, tenorMonths: 36, collateral: allCollateral.map((type) => ({ type })), position: rarPosition({ internal: 1, comparative: 1, industry: 1, macro: 1 }) }),
    )
    .filter((k) => !seen.has(k.id) && seen.add(k.id))
    .map((k) => ({ ...k, reason: "Master library" }));
}
