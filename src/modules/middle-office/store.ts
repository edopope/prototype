"use client";

/**
 * Middle office persisted state (`credigit.ser.middle-office`): exposure verification stamps per credit request and the
 * onboarding register for market traders and IDF / PO-finance companies. BACKEND SEAM: replace with API commands.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ExposureStamp, OnboardingKind, OnboardingStatus } from "./logic";

export type OnboardingRecord = {
  id: string;
  name: string;
  kind: OnboardingKind;
  rcNumber: string;
  status: OnboardingStatus;
  submittedBy: string;
  submittedAt: string;
  history: { status: OnboardingStatus; by: string; at: string; note?: string }[];
};

/** Demo register entries (fictional counterparties). */
const seedRegister: OnboardingRecord[] = [
  { id: "ONB-1001", name: "Alaba Electronics Traders Association (demo)", kind: "Market trader", rcNumber: "RC-DEMO-1001", status: "Submitted", submittedBy: "System", submittedAt: "2026-11-05T09:00:00.000Z", history: [{ status: "Submitted", by: "System", at: "2026-11-05T09:00:00.000Z" }] },
  { id: "ONB-1002", name: "Harbour Import Discounting Ltd (demo)", kind: "IDF company", rcNumber: "RC-DEMO-1002", status: "KYC verified", submittedBy: "System", submittedAt: "2026-11-03T09:00:00.000Z", history: [{ status: "Submitted", by: "System", at: "2026-11-03T09:00:00.000Z" }, { status: "KYC verified", by: "System", at: "2026-11-06T09:00:00.000Z" }] },
  { id: "ONB-1003", name: "Crestline PO Finance Ltd (demo)", kind: "PO-finance company", rcNumber: "RC-DEMO-1003", status: "Approved", submittedBy: "System", submittedAt: "2026-10-20T09:00:00.000Z", history: [{ status: "Submitted", by: "System", at: "2026-10-20T09:00:00.000Z" }, { status: "KYC verified", by: "System", at: "2026-10-24T09:00:00.000Z" }, { status: "Approved", by: "System", at: "2026-10-28T09:00:00.000Z" }] },
];

type State = {
  stamps: Record<string, ExposureStamp>;
  onboarding: OnboardingRecord[];
  setStamp: (applicationId: string, s: ExposureStamp) => void;
  addOnboarding: (r: OnboardingRecord) => void;
  updateOnboarding: (id: string, patch: Partial<OnboardingRecord>) => void;
  reset: () => void;
};

export const useMiddleOfficeStore = create<State>()(
  persist(
    (set) => ({
      stamps: {},
      onboarding: seedRegister,
      setStamp: (id, s) => set((st) => ({ stamps: { ...st.stamps, [id]: s } })),
      addOnboarding: (r) => set((st) => ({ onboarding: [r, ...st.onboarding] })),
      updateOnboarding: (id, patch) => set((st) => ({ onboarding: st.onboarding.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
      reset: () => set({ stamps: {}, onboarding: seedRegister }),
    }),
    { name: "credigit.ser.middle-office", version: 1, storage: createJSONStorage(() => localStorage), partialize: ({ stamps, onboarding }) => ({ stamps, onboarding }) },
  ),
);
