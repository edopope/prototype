"use client";

/**
 * Master data (prototype): tenant code lists — the CBN CRMS code book (CRMS + NIB books merged by code) and the State / LGA codes.
 *
 * - The shipped values are JSON dummy data (`./master-data.json`, mirrors backend config/master-data.json).
 * - The tenant's changes are kept as an overlay in this browser (`credigit.ser.master-data`); nothing is copied until a value changes,
 *   and "Reset" drops the overlay.
 * - Codes are unique per list and never reused: a deleted value leaves the list but stays as a tombstone (backend MD-FR-08).
 * - Changes are applied only by the "master-data.value.change" operation (./platform.ts) once approved.
 *
 * BACKEND SEAM: `/api/v1/master-data` (backend ADR-0021) replaces the JSON and the overlay.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import shipped from "./master-data.json";

export type AttributeType = "Text" | "Number" | "Boolean" | "List";
export type AttributeDefinition = { key: string; label: string; type: AttributeType; required: boolean; description: string | null };

export type MasterList = {
  code: string;
  name: string;
  description: string;
  module: string;
  parentList: string | null;
  attributes: AttributeDefinition[];
};

export type ChangeAction = "Add" | "Update" | "Retire" | "Reactivate" | "Delete";

export type Snapshot = { label: string; description?: string; sortOrder: number; parent?: string; attributes: Record<string, string>; active: boolean; deleted: boolean };

export type HistoryEntry = { action: ChangeAction; byId: string; byName: string; at: string; reason: string; operationId?: string; before?: Snapshot; after: Snapshot };

export type MasterValue = {
  list: string;
  code: string;
  label: string;
  description?: string;
  sortOrder: number;
  parent?: string;
  attributes: Record<string, string>;
  active: boolean;
  deleted: boolean;
  history: HistoryEntry[];
  /** False for a shipped value the tenant never changed. */
  changed: boolean;
};

export type ValueChange = {
  list: string;
  action: ChangeAction;
  code: string;
  label?: string;
  description?: string;
  sortOrder?: number;
  parent?: string;
  attributes?: Record<string, string>;
  reason: string;
};

type ShippedValue = { code: string; label: string; description?: string; sortOrder: number; parent?: string; attributes?: Record<string, string> };
type ShippedList = MasterList & { values: ShippedValue[] };

const catalogue = (shipped as { lists: ShippedList[] }).lists;

/** The list definitions, in catalogue order. */
export const masterLists: MasterList[] = catalogue.map((l) => ({ code: l.code, name: l.name, description: l.description, module: l.module, parentList: l.parentList, attributes: l.attributes }));

export function masterList(code: string): MasterList | undefined {
  return masterLists.find((l) => l.code === code);
}

const key = (list: string, code: string) => `${list}:${code}`;

const fromShipped = (list: string, v: ShippedValue): MasterValue => ({
  list,
  code: v.code,
  label: v.label,
  description: v.description,
  sortOrder: v.sortOrder,
  parent: v.parent,
  attributes: { ...(v.attributes ?? {}) },
  active: true,
  deleted: false,
  history: [],
  changed: false,
});

type MasterDataState = { overlay: Record<string, MasterValue> };

export const useMasterDataStore = create<MasterDataState>()(
  persist((): MasterDataState => ({ overlay: {} }), {
    name: "credigit.ser.master-data",
    version: 1,
    storage: createJSONStorage(() => localStorage),
  }),
);

/** Every value of a list (shipped merged with the tenant's changes), deleted ones included, ordered by sort order then label. */
function allValues(list: string, overlay: Record<string, MasterValue>): MasterValue[] {
  const base = catalogue.find((l) => l.code === list)?.values ?? [];
  const merged = base.map((v) => overlay[key(list, v.code)] ?? fromShipped(list, v));
  const custom = Object.values(overlay).filter((v) => v.list === list && !base.some((b) => b.code === v.code));
  return [...merged, ...custom].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
}

/** Values of a list as they are now (active, plus retired with `includeRetired`; deleted never). */
export function listValues(list: string, opts: { includeRetired?: boolean } = {}): MasterValue[] {
  return allValues(list, useMasterDataStore.getState().overlay).filter((v) => !v.deleted && (opts.includeRetired || v.active));
}

/** The value with this code (deleted included: records keep showing it), or undefined. */
export function findValue(list: string, code: string): MasterValue | undefined {
  const { overlay } = useMasterDataStore.getState();
  if (overlay[key(list, code)]) return overlay[key(list, code)];
  const seed = catalogue.find((l) => l.code === list)?.values.find((v) => v.code === code);
  return seed ? fromShipped(list, seed) : undefined;
}

/** Values of a list: active only, or active and retired. Deleted values are never listed. */
export function useMasterValues(list: string | null | undefined, opts: { includeRetired?: boolean } = {}): MasterValue[] {
  const overlay = useMasterDataStore((s) => s.overlay);
  const includeRetired = Boolean(opts.includeRetired);
  return useMemo(() => (list ? allValues(list, overlay).filter((v) => !v.deleted && (includeRetired || v.active)) : []), [list, overlay, includeRetired]);
}

/** Active / retired counts per list (deleted values not counted). */
export function useListCounts(): Record<string, { active: number; retired: number }> {
  const overlay = useMasterDataStore((s) => s.overlay);
  return useMemo(
    () =>
      Object.fromEntries(
        masterLists.map((l) => {
          const values = allValues(l.code, overlay).filter((v) => !v.deleted);
          return [l.code, { active: values.filter((v) => v.active).length, retired: values.filter((v) => !v.active).length }];
        }),
      ),
    [overlay],
  );
}

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,39}$/;

/** Checks a change against the list and the current value (same rules as the backend MasterDataValue). Returns the problem, or null. */
export function checkChange(change: ValueChange): string | null {
  const list = masterList(change.list);
  if (!list) return `There is no master-data list "${change.list}".`;
  if (!change.reason.trim()) return "Give a reason for the change.";
  const current = findValue(change.list, change.code);
  switch (change.action) {
    case "Add":
      if (current?.deleted) return `Code ${change.code} belonged to a deleted value; codes are never reused. Choose another code.`;
      if (current) return `Code ${change.code} already exists in ${list.name}${current.active ? "" : " (retired — reactivate it instead)"}.`;
      if (!CODE_PATTERN.test(change.code)) return "Code must be 1–40 characters: capital letters, digits, '-' or '_' (starting with a letter or digit).";
      return checkContent(list, change.label ?? "", change.parent, change.attributes ?? {});
    case "Update":
      if (!current || current.deleted) return `${change.code} is not a value of ${list.name}.`;
      return checkContent(list, change.label ?? current.label, change.parent ?? current.parent, change.attributes ?? current.attributes);
    case "Retire":
      if (!current || current.deleted) return `${change.code} is not a value of ${list.name}.`;
      return current.active ? null : `${change.code} is already retired.`;
    case "Reactivate":
      if (!current || current.deleted) return `${change.code} is not a value of ${list.name}.`;
      return current.active ? `${change.code} is already active.` : null;
    case "Delete":
      return !current || current.deleted ? `${change.code} is not a value of ${list.name}.` : null;
  }
}

function checkContent(list: MasterList, label: string, parent: string | undefined, attributes: Record<string, string>): string | null {
  if (!label.trim()) return "Give the value a label.";
  if (label.trim().length > 200) return "Label is longer than 200 characters.";
  if (list.parentList) {
    if (!parent) return `Choose the parent (${masterList(list.parentList)?.name ?? list.parentList}).`;
    if (!findValue(list.parentList, parent)?.active) return `${parent} is not an active value of ${list.parentList}.`;
  }
  for (const a of list.attributes) {
    const raw = (attributes[a.key] ?? "").trim();
    if (!raw) {
      if (a.required) return `${a.label} is required.`;
      continue;
    }
    if (a.type === "Number" && Number.isNaN(Number(raw))) return `${a.label} must be a number.`;
    if (a.type === "Boolean" && raw !== "true" && raw !== "false") return `${a.label} must be true or false.`;
  }
  return null;
}

const snapshot = (v: MasterValue): Snapshot => ({ label: v.label, description: v.description, sortOrder: v.sortOrder, parent: v.parent, attributes: { ...v.attributes }, active: v.active, deleted: v.deleted });

/** Applies an approved change (only the "master-data.value.change" operation calls this). Returns the value before and after. */
export function applyChange(change: ValueChange, by: { id: string; name: string }, operationId?: string): { before?: MasterValue; after: MasterValue } {
  const problem = checkChange(change);
  if (problem) throw new Error(problem);
  const before = findValue(change.list, change.code);
  const at = new Date().toISOString();
  const clean = (attrs: Record<string, string>) => Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v !== ""));
  let next: MasterValue;
  if (change.action === "Add") {
    next = {
      list: change.list,
      code: change.code,
      label: (change.label ?? "").trim(),
      description: change.description?.trim() || undefined,
      sortOrder: change.sortOrder ?? 0,
      parent: change.parent || undefined,
      attributes: clean(change.attributes ?? {}),
      active: true,
      deleted: false,
      history: [],
      changed: true,
    };
  } else {
    const current = before!;
    next = { ...current, changed: true, history: [...current.history] };
    if (change.action === "Update") {
      next.label = (change.label ?? current.label).trim();
      next.description = change.description !== undefined ? change.description.trim() || undefined : current.description;
      next.sortOrder = change.sortOrder ?? current.sortOrder;
      next.parent = change.parent ?? current.parent;
      next.attributes = change.attributes ? clean(change.attributes) : current.attributes;
    }
    if (change.action === "Retire") next.active = false;
    if (change.action === "Reactivate") next.active = true;
    if (change.action === "Delete") {
      next.active = false;
      next.deleted = true;
    }
  }
  next.history = [...next.history, { action: change.action, byId: by.id, byName: by.name, at, reason: change.reason.trim(), operationId, before: before ? snapshot(before) : undefined, after: snapshot(next) }];
  useMasterDataStore.setState((s) => ({ overlay: { ...s.overlay, [key(change.list, change.code)]: next } }));
  return { before, after: next };
}

/** Drops the tenant's changes (back to the shipped JSON). */
export function resetMasterData() {
  useMasterDataStore.setState({ overlay: {} });
}
