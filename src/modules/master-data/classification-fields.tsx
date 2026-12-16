"use client";

/**
 * Classification codes on a record (backend MD-FR-09): one master-data value per list, e.g. the CBN CRMS codes of a facility or an
 * obligor. Which lists a record takes, and which are required, are business rules. A list whose parent list is also on the form (or
 * given in `context`, e.g. the obligor's state for the LGA) only offers the values under the chosen parent.
 */
import { useMemo } from "react";
import { Field, Grid, Select } from "@credigit/web-ui";
import { findValue, listValues, masterList, useMasterDataStore, type MasterList, type MasterValue } from "./store";
import { withClassification, type Classifications } from "./classifications";

export { cleanClassifications, missingClassifications, type Classifications } from "./classifications";

export function ClassificationFields({
  lists,
  required = [],
  value,
  onChange,
  context = {},
  idPrefix,
}: {
  lists: string[];
  required?: string[];
  value: Classifications;
  onChange: (codes: Classifications) => void;
  /** Parent codes chosen elsewhere on the form, by list (e.g. `{ state: "NG-LA" }`). */
  context?: Record<string, string | null | undefined>;
  idPrefix: string;
}) {
  const overlay = useMasterDataStore((s) => s.overlay);
  const listKey = lists.join("|");
  const definitions = useMemo(() => listKey.split("|").map((code) => masterList(code)).filter((l): l is MasterList => Boolean(l)), [listKey]);
  // Recomputed when the tenant's master data changes (overlay).
  const values = useMemo<Record<string, MasterValue[]>>(() => (overlay ? Object.fromEntries(definitions.map((d) => [d.code, listValues(d.code)])) : {}), [definitions, overlay]);
  const parentOf = (list: MasterList) => (list.parentList ? (value[list.parentList] ?? context[list.parentList] ?? "") : "");

  // A child whose value no longer sits under the new parent is cleared.
  const set = (list: string, code: string) =>
    onChange(
      withClassification(
        value,
        list,
        code,
        definitions.filter((d) => d.parentList === list).map((d) => d.code),
        (child, childCode) => values[child]?.find((v) => v.code === childCode)?.parent,
      ),
    );

  if (definitions.length === 0) return null;
  return (
    <Grid columns={{ base: 1, md: 2 }} gap="medium">
      {definitions.map((list) => {
        const parent = parentOf(list);
        const options = (values[list.code] ?? []).filter((v) => !parent || v.parent === parent);
        const isRequired = required.includes(list.code);
        return (
          <Field
            key={list.code}
            label={list.name}
            htmlFor={`${idPrefix}-${list.code}`}
            required={isRequired}
            optional={!isRequired}
            description={list.parentList && !parent ? `Choose the ${masterList(list.parentList)?.name.toLowerCase() ?? "parent"} first to narrow the list.` : undefined}
          >
            <Select
              id={`${idPrefix}-${list.code}`}
              value={value[list.code] ?? ""}
              onChange={(e) => set(list.code, e.target.value)}
              options={[{ value: "", label: "Not set" }, ...options.map((v) => ({ value: v.code, label: `${v.label} (${v.code})` }))]}
            />
          </Field>
        );
      })}
    </Grid>
  );
}

/** Description-list items for stored classification codes: list name → "label (code)"; re-renders when master data changes. */
export function useClassificationItems(codes: Classifications | null | undefined): { label: string; value: string }[] {
  const overlay = useMasterDataStore((s) => s.overlay);
  return useMemo(
    () =>
      overlay
        ? Object.entries(codes ?? {}).map(([list, code]) => {
            const label = findValue(list, code)?.label;
            return { label: masterList(list)?.name ?? list, value: label ? `${label} (${code})` : code };
          })
        : [],
    [codes, overlay],
  );
}
