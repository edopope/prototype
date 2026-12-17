"use client";

/**
 * Platform registrations for the Middle office function (review MOO-1, AO-2): business rules, events, hook points and
 * notification templates. The PRD names the verifications (§4.1) but not their thresholds (OPEN-QUESTIONS MOO-1..3).
 */
import { defineEvents } from "@/lib/platform/events";
import { defineHookPoints } from "@/lib/platform/hooks";
import { defineTemplates } from "@/lib/platform/notifications";
import { defineRules } from "@/lib/platform/rules";

const M = "middle-office";
const DEMO = "Tenant parameter (demo value) — open question MOO-1";

defineRules([
  { key: "middle-office.exposure.warnPct", label: "Limit utilisation warning", description: "Flag a credit request whose obligor exposure (existing plus the request) uses at least this share of the single-obligor limit as near the limit.", module: M, category: "Exposure verification", type: "percent", unit: "%", default: 90, min: 1, max: 200, source: DEMO },
  { key: "middle-office.exposure.breachPct", label: "Limit utilisation breach", description: "At or above this share of the single-obligor limit the request is shown as over the limit.", module: M, category: "Exposure verification", type: "percent", unit: "%", default: 100, min: 1, max: 300, source: DEMO },
  { key: "middle-office.exposure.staleDays", label: "Verification validity", description: "A verification older than this is shown as stale and should be repeated.", module: M, category: "Exposure verification", type: "duration", durationUnit: "days", default: 30, min: 1, max: 365, source: DEMO },
  { key: "middle-office.exposure.minReasonLength", label: "Minimum note / query reason length", description: "Characters required in a verification note or query reason.", module: M, category: "Exposure verification", type: "number", unit: "characters", default: 5, min: 1, max: 500, source: DEMO },
  { key: "middle-office.exposure.notifyRoles", label: "Exposure verification recipients", description: "Roles told when the Middle Office verifies or queries a request's exposure.", module: M, category: "Exposure verification", type: "roles", default: ["head-of-risk", "loan-review-officer"], source: DEMO },
  { key: "middle-office.gates.openStages", label: "Stages with open CMO / MOO gates", description: "Application stages in which collateral management and middle office gates still apply.", module: M, category: "Gates", type: "list", default: ["Documents", "Analysis", "Recommendation", "Approval", "Offer", "Conditions", "Disbursement"], source: "PRD §4.1, §6.5 — stage list is a tenant parameter (demo value)" },
  { key: "middle-office.onboarding.minReasonLength", label: "Minimum onboarding note length", description: "Characters required when rejecting an onboarding submission.", module: M, category: "Onboarding", type: "number", unit: "characters", default: 5, min: 1, max: 500, source: DEMO },
  { key: "middle-office.onboarding.notifyRoles", label: "Onboarding recipients", description: "Roles told when a trader or IDF / PO-finance company onboarding changes status.", module: M, category: "Onboarding", type: "roles", default: ["head-of-risk", "account-officer"], source: DEMO },
]);

defineEvents([
  { name: "middle-office.exposure.verified", module: M, description: "The Middle Office verified a credit request's exposure and limit utilisation." },
  { name: "middle-office.exposure.queried", module: M, description: "The Middle Office queried a credit request's exposure or limit utilisation." },
  { name: "middle-office.onboarding.submitted", module: M, description: "A market trader or IDF / PO-finance company was submitted for onboarding." },
  { name: "middle-office.onboarding.kyc-verified", module: M, description: "KYC was verified for an onboarding submission." },
  { name: "middle-office.onboarding.approved", module: M, description: "An onboarding submission was approved." },
  { name: "middle-office.onboarding.rejected", module: M, description: "An onboarding submission was rejected." },
]);

defineHookPoints([
  { point: "middle-office.exposure.verify.before", module: M, kind: "before", description: "Before an exposure verification or query is recorded. Veto (e.g. figures not reconciled) or enrich." },
  { point: "middle-office.exposure.verify.after", module: M, kind: "after", description: "After an exposure verification or query is recorded." },
  { point: "middle-office.onboarding.advance.before", module: M, kind: "before", description: "Before an onboarding submission moves to its next status. Veto to hold it." },
  { point: "middle-office.onboarding.advance.after", module: M, kind: "after", description: "After an onboarding submission moved status." },
]);

defineTemplates([
  {
    id: "middle-office.exposure-verified",
    name: "Exposure and limit utilisation checked",
    module: M,
    trigger: "middle-office.exposure.verified / queried",
    subject: "Exposure {{outcome}} — {{request}} ({{obligor}})",
    inApp: "{{by}} {{outcome}} exposure on {{request}} ({{obligor}}): {{exposure}} of {{limit}} ({{utilisation}}). {{note}}",
    body: "<p>The Middle Office <strong>{{outcome}}</strong> the exposure and limit utilisation on <strong>{{request}}</strong> ({{obligor}}).</p><ul><li>Exposure incl. request: {{exposure}}</li><li>Single-obligor limit: {{limit}}</li><li>Utilisation: {{utilisation}}</li><li>Note: {{note}}</li><li>By: {{by}}</li></ul>",
    tone: "info",
    variables: [
      { name: "request", description: "Credit request", example: "APP-2026001" },
      { name: "obligor", description: "Obligor", example: "Lagoon Foods Ltd" },
      { name: "outcome", description: "verified or queried", example: "verified" },
      { name: "exposure", description: "Exposure including the request", example: "₦250.0m" },
      { name: "limit", description: "Single-obligor limit", example: "₦12.0bn" },
      { name: "utilisation", description: "Share of limit used", example: "2%" },
      { name: "note", description: "Note or query reason", example: "Agrees to GL" },
      { name: "by", description: "Middle Office officer", example: "Bola Ade" },
    ],
  },
  {
    id: "middle-office.onboarding-update",
    name: "Onboarding status changed",
    module: M,
    trigger: "middle-office.onboarding.*",
    subject: "Onboarding {{status}} — {{name}}",
    inApp: "{{name}} ({{kind}}) onboarding is now {{status}} (by {{by}}).",
    body: "<p>Onboarding of <strong>{{name}}</strong> ({{kind}}) is now <strong>{{status}}</strong>.</p><ul><li>Reference: {{id}}</li><li>Updated by: {{by}}</li></ul>",
    tone: "info",
    variables: [
      { name: "id", description: "Onboarding reference", example: "ONB-1001" },
      { name: "name", description: "Counterparty name", example: "Alaba Traders Association" },
      { name: "kind", description: "Counterparty kind", example: "Market trader" },
      { name: "status", description: "New status", example: "KYC verified" },
      { name: "by", description: "Officer", example: "Bola Ade" },
    ],
  },
]);
