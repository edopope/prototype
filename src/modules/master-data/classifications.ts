/** Classification codes of a record by master-data list (backend MD-FR-09), e.g. `{ "crms-loan-type": "40044" }`. */
export type Classifications = Record<string, string>;

/** Codes with blanks dropped (undefined when none is left). */
export function cleanClassifications(codes: Classifications | null | undefined): Classifications | undefined {
  const clean = Object.fromEntries(
    Object.entries(codes ?? {})
      .filter(([, v]) => v.trim() !== "")
      .map(([k, v]) => [k, v.trim()]),
  );
  return Object.keys(clean).length ? clean : undefined;
}

/** Required lists without a code. */
export function missingClassifications(codes: Classifications, required: string[]): string[] {
  return required.filter((list) => !codes[list]?.trim());
}

/**
 * The codes after `list` changes to `code`: a child list (its parent list is `list`) keeps its code only while that code still sits under
 * the new parent. `parentOf(child, code)` gives a value's parent code.
 */
export function withClassification(
  codes: Classifications,
  list: string,
  code: string,
  children: string[],
  parentOf: (child: string, childCode: string) => string | null | undefined,
): Classifications {
  const next: Classifications = { ...codes, [list]: code };
  for (const child of children) {
    const chosen = next[child];
    if (chosen && code && parentOf(child, chosen) !== code) next[child] = "";
  }
  return next;
}
