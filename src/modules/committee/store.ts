"use client";

/**
 * MCC / BCC secretariat state (PRD §6.1.2 committee tiers). Persisted as `credigit.ser.committee`.
 * BACKEND SEAM: every mutation in ./actions.ts becomes an API call; circulation tokens are issued server-side.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type CommitteeId = "MCC" | "BCC";
export type AgendaItem = { applicationId: string; order: number; memoPack: string[] };
export type Meeting = {
  id: string;
  committee: CommitteeId;
  title: string;
  date: string;
  venue: string;
  status: "Scheduled" | "Notice sent" | "Held";
  agenda: AgendaItem[];
  memberEmails: string[];
  noticeSentAt?: string;
  createdById: string;
};
export type CircResponse = "Approve" | "Approve with conditions" | "Decline";
export type CircMember = { id: string; email: string; name: string; token: string; sentAt?: string; openedAt?: string; respondedAt?: string; response?: CircResponse; comment?: string };
export type Circulation = { id: string; committee: CommitteeId; applicationId: string; subject: string; members: CircMember[]; status: "Open" | "Closed"; outcome?: string; createdAt: string; createdById: string };
export type ConditionProposal = { id: string; text: string; status: "Proposed" | "Confirmed" | "Rejected" };
export type Minutes = { id: string; meetingId: string; committee: CommitteeId; fileName: string; text: string; uploadedAt: string; proposals: ConditionProposal[] };
export type Condition = {
  id: string;
  committee: CommitteeId;
  applicationId?: string;
  text: string;
  owner: string;
  dueDate?: string;
  repeat?: string;
  source: "Minutes (OCR)" | "Manual";
  minutesId?: string;
  status: "Open" | "Met";
  metAt?: string;
  metBy?: string;
};

export type CommitteeState = { meetings: Meeting[]; circulations: Circulation[]; minutes: Minutes[]; conditions: Condition[] };

export const emptyCommitteeState = (): CommitteeState => ({ meetings: [], circulations: [], minutes: [], conditions: [] });

export const useCommitteeStore = create<CommitteeState>()(
  persist(emptyCommitteeState, { name: "credigit.ser.committee", storage: createJSONStorage(() => localStorage) }),
);
