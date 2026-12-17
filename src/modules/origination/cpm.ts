/**
 * The complete credit proposal memo (CPM) of a credit request (review items X4 / CA-4 / E3).
 *
 * Pure assembly: every figure comes from the record the application already holds (obligor, request, financial validation / COP,
 * 360 RAR, bureau and CRMS, collateral, conditions and covenants, recommendation, approval chain, comments). The rating
 * breakdown is derived by `credit-analysis/rating`. The Credigit CPM template has not been supplied (OPEN-QUESTIONS CPM1): when
 * it is, only the section list below changes; the on-screen view, the print route and the e-mail do not.
 *
 * Contingent instruments (APG, bank guarantee; rule `origination.offBalanceProducts`) and funded facilities share the layout; the
 * facility section states the instrument class and, for contingent ones, the weighting used in the single-obligor test.
 */
import type { Application, Collateral, Obligor, User } from "@/lib/data/types";
import { date, dateTime, money, pct } from "@/lib/format";
import { roleById } from "@/lib/rbac/roles";
import type { RatingBreakdown } from "@/modules/credit-analysis/rating";
import type { ApplicationExtra, BureauReport, OriginationComment, Reconciliation } from "./data";
import { copBand, lendingValue, recommendationLabel, type EngineOutput, type LimitGateResult } from "./logic";

export type CpmFact = { label: string; value: string };
export type CpmBlock =
  | { kind: "facts"; items: CpmFact[] }
  | { kind: "table"; caption?: string; columns: string[]; rows: string[][]; numeric?: number[] }
  | { kind: "text"; paragraphs: string[] }
  | { kind: "note"; tone: "info" | "warning"; text: string };
export type CpmSection = { id: string; number: number; title: string; blocks: CpmBlock[] };

export type CpmDocument = {
  reference: string;
  title: string;
  /** "Contingent" instruments end at release; "Funded" facilities at disbursement. */
  instrument: "Contingent" | "Funded";
  applicationId: string;
  obligor: string;
  amount: string;
  product: string;
  status: string;
  generatedAt: string;
  generatedBy: string;
  sections: CpmSection[];
};

export type CpmInput = {
  app: Application;
  obligor: Obligor;
  sectorName?: string;
  contingent: boolean;
  /** Off-balance-sheet weighting used by the single-obligor test, % (business rule). */
  offBalanceWeightPct: number;
  collateral: Collateral[];
  engine: EngineOutput;
  gate: LimitGateResult;
  rec: Reconciliation;
  bureau: BureauReport[];
  adverse: boolean;
  extra: ApplicationExtra;
  comments: OriginationComment[];
  users: Pick<User, "id" | "name">[];
  /** Conditions and covenants on the request: the saved clauses, or the auto-tagged suggestion while none is saved. */
  covenants: { text: string; library?: string; category?: string; reason?: string }[];
  /** Rating breakdown; null when none is available. */
  rating: RatingBreakdown | null;
  /** True when the viewer is barred from the aggregate scores (the CPM then says so instead of showing them). */
  aggregateHidden: boolean;
  generatedAt: string;
  generatedBy: string;
};

const dash = "—";
const facts = (items: [string, string | null | undefined][]): CpmBlock => ({ kind: "facts", items: items.map(([label, value]) => ({ label, value: value && value.length ? value : dash })) });
const note = (text: string, tone: "info" | "warning" = "info"): CpmBlock => ({ kind: "note", tone, text });

export function memoStatus(extra: ApplicationExtra): string {
  const m = extra.memo;
  if (!m) return "System-drafted narrative, not yet signed off";
  return `Signed off by ${m.by}, ${dateTime(m.at)}${m.edited ? " (edited)" : ""}`;
}

/** Assembles the CPM. Missing parts of an early-stage request read "not yet available" rather than being left out. */
export function assembleCpm(input: CpmInput): CpmDocument {
  const { app, obligor, engine, gate, rec, extra, contingent } = input;
  const sections: CpmSection[] = [];
  const add = (id: string, title: string, blocks: CpmBlock[]) => sections.push({ id, number: sections.length + 1, title, blocks });
  const name = (id?: string) => input.users.find((u) => u.id === id)?.name ?? dash;
  const lendingTotal = input.collateral.reduce((s, c) => s + lendingValue(c), 0);
  const coverage = app.amount ? lendingTotal / app.amount : 0;
  const band = copBand(app.copRatio);
  const weighted = contingent ? (app.amount * input.offBalanceWeightPct) / 100 : app.amount;
  const adoptedText = app.recommendation ? recommendationLabel[app.recommendation] : "Not adopted yet";

  add("summary", "Summary and recommendation", [
    facts([
      ["Application", app.id],
      ["Obligor", obligor.name],
      ["Facility", `${app.product} · ${app.requestType}`],
      ["Instrument", contingent ? "Contingent (off-balance-sheet)" : "Funded"],
      ["Amount", money(app.amount)],
      ["Tenor", `${app.tenorMonths} months`],
      ["Stage", app.stage],
      ["System recommendation", recommendationLabel[engine.recommendation]],
      ["Adopted recommendation", adoptedText],
      ["Credit memo", memoStatus(extra)],
    ]),
  ]);

  add("obligor", "Obligor", [
    facts([
      ["Name", obligor.name],
      ["Obligor type", obligor.type],
      ["Sector", input.sectorName],
      ["RC number", obligor.rcNumber],
      ["Branch", obligor.branch],
      ["State", obligor.state],
      ["Declared turnover", money(obligor.declaredTurnover)],
      ["Customer since", date(obligor.customerSince)],
      ["Relationship manager", name(obligor.relationshipManagerId)],
      ["Internal risk grade", `${obligor.riskGrade} / 10`],
      ["Watchlist", obligor.watchlist ? "Yes" : "No"],
      ["Initiator", `${name(app.createdById)}, ${date(app.createdAt)}`],
    ]),
  ]);

  add("facility", "Facility request", [
    facts([
      ["Product", app.product],
      ["Request type", app.requestType],
      ["Purpose", app.purpose],
      ["Amount", money(app.amount)],
      ["Tenor", `${app.tenorMonths} months`],
      ["Chart-flow", app.flow],
      ["Exposure in the single-obligor test", contingent ? `${money(weighted)} (${input.offBalanceWeightPct}% weighting of the contingent amount)` : `${money(weighted)} (funded, counted in full)`],
      ["Life of the request ends at", contingent ? "Release of the instrument" : "Disbursement of the facility"],
    ]),
  ]);

  add("financials", "Financial validation and COP Ratio", [
    note("Declared turnover is validated against verified bank-account credit turnover (inter-branch / suspense, in-and-out and reversal entries excluded)."),
    facts([
      ["Declared turnover", money(rec.declared)],
      ["Verified bank-account turnover", money(rec.verified)],
      ["COP Ratio", app.copRatio == null ? null : `${app.copRatio.toFixed(2)}${band ? ` — ${band.label}` : ""}`],
      ["Customer explanation", extra.copExplanation ?? (band?.requiresExplanation ? "Required for a low ratio — not yet recorded" : "Not required")],
    ]),
    {
      kind: "table",
      caption: "Statement reconciliation (NGN)",
      columns: ["Item", "Amount"],
      rows: [
        ["CBA gross credits", money(rec.cbaGross)],
        ...rec.otherBanks.map((b) => [`${b.name} gross credits`, money(b.gross)]),
        ["Inter-branch / suspense (excluded)", money(rec.interBranchSuspense)],
        ["In-and-out (excluded)", money(rec.inAndOut)],
        ["Reversals (excluded)", money(rec.reversals)],
        ["Verified turnover", money(rec.verified)],
      ],
      numeric: [1],
    },
  ]);

  const bureauRows = input.bureau.map((b) => [b.source, b.reference, b.score == null ? dash : String(b.score), String(b.lines.length), String(b.lines.filter((l) => l.status === "Non-performing").length), money(b.lines.reduce((s, l) => s + l.outstanding, 0))]);
  add("checks", "Bureau and CRMS checks", [
    note(input.adverse ? "Adverse item reported: at least one non-performing line." : "No adverse item reported.", input.adverse ? "warning" : "info"),
    { kind: "table", columns: ["Source", "Reference", "Score", "Facilities", "Non-performing", "Outstanding"], rows: bureauRows, numeric: [2, 3, 4, 5] },
  ]);

  const rar: CpmBlock[] = [
    facts([
      ["North — Internal Risk", obligor.rar.internal.toFixed(1)],
      ["East — Comparative", obligor.rar.comparative.toFixed(1)],
      ["South — Operating Industry", obligor.rar.industry.toFixed(1)],
      ["West — Macro-Economic", obligor.rar.macro.toFixed(1)],
      ["Posture", engine.position.label],
    ]),
  ];
  const r = input.rating;
  if (input.aggregateHidden) rar.push(note("The aggregate obligor score, transaction score and overall rating are shown to risk functions only."));
  else if (r) {
    rar.push({ kind: "table", caption: `Obligor score ${r.obligor.score.toFixed(1)} / 10 — average of the four cardinal points`, columns: ["Component", "Score", "Source"], rows: r.obligor.components.map((x) => [x.label, x.score == null ? dash : x.score.toFixed(1), x.source]), numeric: [1] });
    rar.push({ kind: "table", caption: `Transaction score ${r.transaction.score == null ? "not available yet" : `${r.transaction.score.toFixed(1)} / 10`}`, columns: ["Component", "Observed", "Score", "Weight"], rows: r.transaction.components.map((x) => [x.label, x.observed, x.score == null ? dash : x.score.toFixed(1), String(x.weight)]), numeric: [2, 3] });
    rar.push(
      facts([
        ["Obligor score", `${r.obligor.score.toFixed(1)} (${r.weights.obligor}% of the overall rating)`],
        ["Transaction score", r.transaction.score == null ? "Not available yet" : `${r.transaction.score.toFixed(1)} (${r.weights.transaction}% of the overall rating)`],
        ["Overall rating", `${r.overall.toFixed(1)} / 10${r.transactionPending ? " — obligor score only until the transaction score is available" : ""}`],
      ]),
    );
    rar.push(note("Weights, transaction components and bands are tenant business rules with demo defaults (OPEN-QUESTIONS RAR12)."));
  }
  add("rar", "360 RAR and rating breakdown", rar);

  add("limits", "Portfolio limits", [
    facts([
      ["Recorded result", app.limitGate],
      ["Single-obligor exposure", `${money(gate.obligorTotal)} of ${money(gate.solLimit)} (${pct(gate.solUtilisation * 100)})`],
      ["Large exposure", gate.largeExposure ? "Yes" : "No"],
      ["Sector", gate.sector ? `${gate.sector.name} — ${money(gate.sectorExposure)} of ${money(gate.sectorLimit)} (${pct(gate.sectorUtilisation * 100)})` : null],
      ["Exception", extra.exception ? `${extra.exception.decision} by ${extra.exception.by} — ${extra.exception.comment}` : "None"],
    ]),
  ]);

  add("collateral", "Collateral and security", [
    input.collateral.length
      ? { kind: "table", columns: ["Item", "Type", "Description", "Lending value", "Perfection"], rows: input.collateral.map((c) => [c.id, c.type, c.description, money(lendingValue(c)), c.perfection]), numeric: [3] }
      : note("No collateral is registered against this request (unsecured)."),
    facts([
      ["Total lending value", input.collateral.length ? money(lendingTotal) : null],
      ["Security cover", `${pct(coverage * 100, 0)} of the amount`],
    ]),
  ]);

  add(
    "covenants",
    "Conditions and covenants",
    input.covenants.length
      ? [{ kind: "table", columns: ["Library", "Category", "Clause", "Why it applies"], rows: input.covenants.map((c) => [c.library ?? "Added by the analyst", c.category ?? dash, c.text, c.reason ?? "Added by the analyst"]) }]
      : [note("No conditions or covenants are tagged yet.")],
  );

  const narrative = (extra.memo?.text ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  add("recommendation", "Recommendation and rationale", [
    facts([
      ["System recommendation", recommendationLabel[engine.recommendation]],
      ["Adopted recommendation", adoptedText],
      ["360 RAR posture", engine.position.label],
      ["Override", extra.override ? `${extra.override.from} to ${extra.override.to} by ${extra.override.by} — ${extra.override.reason}` : "None"],
    ]),
    { kind: "text", paragraphs: engine.rationale },
    narrative.length ? { kind: "text", paragraphs: narrative } : note("The credit memo narrative is signed off on the Credit memo tab."),
  ]);

  add("approvals", "Approval chain", [
    app.approvals.length
      ? { kind: "table", columns: ["Tier", "Role", "Approver", "Decision", "Comment", "When"], rows: app.approvals.map((s) => [String(s.tier), roleById[s.roleId]?.name ?? s.roleId, name(s.assigneeId), s.decision, s.comment ?? "", s.decidedAt ? dateTime(s.decidedAt) : dash]), numeric: [0] }
      : note("The request has not been submitted for approval yet."),
  ]);

  add("comments", "Comments", [
    input.comments.length ? { kind: "table", columns: ["Author", "When", "Comment"], rows: input.comments.map((c) => [c.authorName, dateTime(c.at), c.body]) } : note("No comments on this request."),
  ]);

  add("signoff", "Sign-off", [
    facts([
      ["Credit memo", memoStatus(extra)],
      ["Generated", `${dateTime(input.generatedAt)} for ${input.generatedBy}`],
    ]),
  ]);

  return {
    reference: `CPM-${app.id}`,
    title: "Credit Proposal Memo",
    instrument: contingent ? "Contingent" : "Funded",
    applicationId: app.id,
    obligor: obligor.name,
    amount: money(app.amount),
    product: app.product,
    status: memoStatus(extra),
    generatedAt: input.generatedAt,
    generatedBy: input.generatedBy,
    sections,
  };
}

/** One-paragraph summary used in the e-mail body. */
export function cpmEmailSummary(doc: CpmDocument): string {
  return `${doc.reference}: ${doc.obligor} — ${doc.product}, ${doc.amount} (${doc.instrument.toLowerCase()}). ${doc.status}.`;
}
