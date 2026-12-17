"use client";

/** Legal module persisted state (`credigit.ser.legal`): hard-copy checks of executed documents at the disbursement gate. */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type HardCopyCheck = { by: string; at: string };

type State = {
  hardCopy: Record<string, HardCopyCheck>;
  setHardCopy: (docId: string, v: HardCopyCheck) => void;
  reset: () => void;
};

export const useLegalStore = create<State>()(
  persist(
    (set) => ({
      hardCopy: {},
      setHardCopy: (docId, v) => set((s) => ({ hardCopy: { ...s.hardCopy, [docId]: v } })),
      reset: () => set({ hardCopy: {} }),
    }),
    { name: "credigit.ser.legal", version: 1, storage: createJSONStorage(() => localStorage), partialize: ({ hardCopy }) => ({ hardCopy }) },
  ),
);
