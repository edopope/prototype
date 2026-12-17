/**
 * Deterministic demo data for the prototype (same data on every machine).
 * All names and numbers are fictional and generated — not customer data.
 */
import { Faker, en, en_NG } from "@faker-js/faker";
import { addDays, addHours, addMonths, subDays, subMonths } from "date-fns";
import { roles, type RoleId } from "../rbac/roles";
import { buildApprovalChain, settleChain } from "../workflow";
import type {
  Application,
  ApplicationStage,
  AuditEvent,
  CbnClass,
  Collateral,
  CollateralType,
  DocumentRecord,
  Facility,
  Notification,
  Obligor,
  ObligorType,
  PerfectionStatus,
  ProductType,
  Sector,
  Task,
  Tenant,
  User,
} from "./types";

/** Identifies the reference data set; shown in the app so reviewers can confirm they see the same figures. Bump when the seed changes. */
export const DEMO_DATA_VERSION = "2026-12-16.1";

export const DEMO_NOW = new Date("2026-11-10T09:00:00+01:00");

export const tenant: Tenant = {
  id: "TEN-001",
  name: "Harbourline Bank Plc (demo tenant)",
  shortName: "Harbourline Bank",
  type: "Commercial bank",
  environment: "Demo",
};

export const sectors: Sector[] = [
  { id: "SEC-AGR", name: "Agriculture", limitPct: 10 },
  { id: "SEC-MIN", name: "Mining & quarrying", limitPct: 4 },
  { id: "SEC-MFG", name: "Manufacturing", limitPct: 18 },
  { id: "SEC-OGU", name: "Oil & gas — upstream", limitPct: 12 },
  { id: "SEC-OGD", name: "Oil & gas — downstream", limitPct: 10 },
  { id: "SEC-PWR", name: "Power & energy", limitPct: 8 },
  { id: "SEC-CON", name: "Construction", limitPct: 7 },
  { id: "SEC-RES", name: "Real estate", limitPct: 6 },
  { id: "SEC-COM", name: "General commerce", limitPct: 15 },
  { id: "SEC-TRN", name: "Transportation & storage", limitPct: 6 },
  { id: "SEC-ICT", name: "Information & communication", limitPct: 8 },
  { id: "SEC-FIN", name: "Finance & insurance", limitPct: 6 },
  { id: "SEC-EDU", name: "Education", limitPct: 3 },
  { id: "SEC-HLT", name: "Health", limitPct: 3 },
  { id: "SEC-GOV", name: "Government", limitPct: 10 },
];

export const branches = ["Victoria Island", "Ikeja", "Apapa", "Lekki", "Abuja Central", "Port Harcourt", "Kano", "Ibadan", "Enugu", "Kaduna"];
const states = ["Lagos", "Lagos", "Lagos", "FCT", "Rivers", "Kano", "Oyo", "Enugu", "Kaduna", "Ogun", "Delta", "Anambra"];

const suffixBySector: Record<string, string[]> = {
  "SEC-AGR": ["Agro Processing Ltd", "Farms Ltd", "Agro-Allied Ltd", "Poultry Ltd"],
  "SEC-MIN": ["Mining Ltd", "Quarries Ltd"],
  "SEC-MFG": ["Industries Plc", "Manufacturing Ltd", "Packaging Ltd", "Foods Plc", "Plastics Ltd"],
  "SEC-OGU": ["Petroleum Ltd", "Energy Resources Ltd", "Oilfield Services Ltd"],
  "SEC-OGD": ["Oil & Gas Ltd", "Petroleum Products Ltd", "Gas Distribution Ltd"],
  "SEC-PWR": ["Power Ltd", "Solar Energy Ltd", "Utilities Ltd"],
  "SEC-CON": ["Construction Ltd", "Engineering Ltd", "Builders Ltd"],
  "SEC-RES": ["Properties Ltd", "Estates Ltd", "Homes Ltd"],
  "SEC-COM": ["Trading Ltd", "Stores Ltd", "Distribution Ltd", "Ventures"],
  "SEC-TRN": ["Logistics Ltd", "Haulage Ltd", "Shipping Ltd"],
  "SEC-ICT": ["Technologies Ltd", "Digital Ltd", "Telecoms Ltd"],
  "SEC-FIN": ["Insurance Ltd", "Capital Ltd", "Microfinance Bank"],
  "SEC-EDU": ["Schools Ltd", "Education Services Ltd"],
  "SEC-HLT": ["Hospitals Ltd", "Pharmaceuticals Ltd", "Diagnostics Ltd"],
  "SEC-GOV": ["State Ministry of Works", "State Water Board", "Local Government Council"],
};

function makeFaker() {
  const f = new Faker({ locale: [en_NG, en] });
  f.seed(360);
  return f;
}

/** Nothing in the demo tenant is dated after "now". */
const notAfterNow = (d: Date) => (d.getTime() > DEMO_NOW.getTime() ? DEMO_NOW : d);

/** CBN prudential class and IFRS 9 stage from days past due (stage 2 also for a watchlisted obligor). */
function classify(dpd: number, watchlist: boolean): { cbnClass: CbnClass; stage: 1 | 2 | 3 } {
  const cbnClass: CbnClass = dpd >= 360 ? "Lost" : dpd >= 180 ? "Doubtful" : dpd >= 90 ? "Substandard" : dpd >= 30 || watchlist ? "Watchlist" : "Performing";
  return { cbnClass, stage: dpd >= 90 ? 3 : dpd >= 30 || watchlist ? 2 : 1 };
}

function iso(d: Date) {
  return d.toISOString();
}

export type SeedData = {
  tenant: Tenant;
  users: User[];
  sectors: Sector[];
  obligors: Obligor[];
  facilities: Facility[];
  applications: Application[];
  collateral: Collateral[];
  documents: DocumentRecord[];
  tasks: Task[];
  notifications: Notification[];
  audit: AuditEvent[];
};

/** Committee secretariat roles get their demo users at the end, with no random draws, so earlier seed data is unchanged. */
const secretariatRoles = new Set<RoleId>(["mcc-secretariat", "bcc-secretariat"]);

export function createSeed(): SeedData {
  const f = makeFaker();
  const pick = <T,>(arr: readonly T[]) => f.helpers.arrayElement(arr);
  const weighted = <T,>(items: Array<{ value: T; weight: number }>) => f.helpers.weightedArrayElement(items);

  // ---------------- Users: at least one per role ----------------
  const users: User[] = roles.filter((r) => !secretariatRoles.has(r.id)).map((role, i) => {
    const first = f.person.firstName();
    const last = f.person.lastName();
    return {
      id: `USR-${String(i + 1).padStart(3, "0")}`,
      name: `${first} ${last}`,
      email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "") + "@harbourline.example",
      roleId: role.id,
      branch: pick(branches),
      status: "Active",
      mfa: true,
      lastLogin: iso(subDays(DEMO_NOW, f.number.int({ min: 0, max: 6 }))),
    };
  });
  // Extra front-office staff
  for (let i = 0; i < 8; i++) {
    const first = f.person.firstName();
    const last = f.person.lastName();
    users.push({
      id: `USR-${String(users.length + 1).padStart(3, "0")}`,
      name: `${first} ${last}`,
      email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "") + "@harbourline.example",
      roleId: i % 2 ? "bdm" : "account-officer",
      branch: pick(branches),
      status: i === 7 ? "Pending" : "Active",
      mfa: i !== 7,
      lastLogin: i === 7 ? undefined : iso(subDays(DEMO_NOW, f.number.int({ min: 0, max: 20 }))),
    });
  }
  const seenEmails = new Set<string>();
  for (const u of users) {
    const [local, domain] = u.email.split("@") as [string, string];
    let n = 1;
    let email = u.email;
    while (seenEmails.has(email)) email = `${local}${++n}@${domain}`;
    seenEmails.add(email);
    u.email = email;
  }
  const userOf = (roleId: RoleId) => users.find((u) => u.roleId === roleId)!;
  const officers = users.filter((u) => u.roleId === "account-officer");

  // ---------------- Obligors ----------------
  const obligors: Obligor[] = Array.from({ length: 80 }, (_, i) => {
    const sector = weighted(sectors.map((s) => ({ value: s, weight: s.limitPct })));
    const type: ObligorType =
      sector.id === "SEC-GOV" ? "Public sector" : weighted([
        { value: "Corporate" as const, weight: 3 },
        { value: "Commercial" as const, weight: 3 },
        { value: "SME" as const, weight: 4 },
        { value: "Retail" as const, weight: 1 },
      ]);
    const name =
      type === "Retail"
        ? f.person.fullName()
        : sector.id === "SEC-GOV"
          ? `${pick(["Lagos", "Ogun", "Rivers", "Kaduna", "Enugu", "Oyo"])} ${pick(suffixBySector[sector.id]!)}`
          : `${f.person.lastName()} ${pick(suffixBySector[sector.id]!)}`;
    const scale = type === "Corporate" ? 1e10 : type === "Commercial" ? 2.5e9 : type === "Public sector" ? 8e9 : type === "SME" ? 4e8 : 3e7;
    const declared = Math.round(scale * f.number.float({ min: 0.4, max: 2.2 }));
    const cop = f.number.float({ min: 0.55, max: 1.08, fractionDigits: 2 });
    const score = () => f.number.float({ min: 2.5, max: 9.2, fractionDigits: 1 });
    const watch = f.number.int({ min: 0, max: 9 }) === 0;
    return {
      id: `OBL-${String(1001 + i)}`,
      name,
      type,
      sectorId: sector.id,
      rcNumber: type === "Retail" ? undefined : `RC${f.number.int({ min: 100000, max: 1899999 })}`,
      bvnMasked: type === "Retail" ? `222****${f.number.int({ min: 1000, max: 9999 })}` : undefined,
      relationshipManagerId: pick(officers).id,
      branch: pick(branches),
      state: pick(states),
      customerSince: iso(subMonths(DEMO_NOW, f.number.int({ min: 8, max: 180 }))),
      riskGrade: watch ? f.number.int({ min: 6, max: 9 }) : f.number.int({ min: 1, max: 6 }),
      rar: { internal: score(), industry: score(), comparative: score(), macro: f.number.float({ min: 3.5, max: 7.5, fractionDigits: 1 }) },
      rarUpdatedAt: iso(subDays(DEMO_NOW, f.number.int({ min: 1, max: 120 }))),
      declaredTurnover: declared,
      verifiedTurnover: Math.round(declared * cop),
      watchlist: watch,
    };
  });

  // Reconcile: a customer is served by its relationship manager's branch; names and RC numbers are unique.
  {
    const g = new Faker({ locale: [en_NG, en] });
    g.seed(361);
    const names = new Set<string>();
    const rcs = new Set<string>();
    for (const o of obligors) {
      o.branch = users.find((u) => u.id === o.relationshipManagerId)!.branch;
      while (names.has(o.name)) o.name = o.type === "Retail" ? g.person.fullName() : o.name.replace(/^[^ ]+/, g.person.lastName());
      names.add(o.name);
      while (o.rcNumber && rcs.has(o.rcNumber)) o.rcNumber = `RC${g.number.int({ min: 100000, max: 1899999 })}`;
      if (o.rcNumber) rcs.add(o.rcNumber);
    }
  }

  const products: ProductType[] = [
    "Term loan",
    "Overdraft",
    "Revolving credit",
    "Lease finance",
    "Trade finance (LC)",
    "Bank guarantee",
    "Advance payment guarantee",
    "Invoice discounting",
    "Asset finance",
  ];

  // ---------------- Collateral ----------------
  const collateral: Collateral[] = [];
  const collateralTypes: CollateralType[] = [
    "Legal mortgage",
    "Equitable mortgage",
    "Debenture",
    "Quoted shares",
    "Cash / lien on deposit",
    "Vehicle",
    "Equipment",
    "Domiciliation of proceeds",
    "Corporate guarantee",
    "Personal guarantee",
    "Insurance policy",
  ];
  // PRD §6.7.3 haircut weightings where stated (cash 0%, quoted equities 20%, legal mortgages 50%);
  // other types are tenant parameters (demo values).
  const haircut: Record<CollateralType, number> = {
    "Legal mortgage": 50,
    "Equitable mortgage": 50,
    Debenture: 50,
    "Quoted shares": 20,
    "Cash / lien on deposit": 0,
    Vehicle: 40,
    Equipment: 45,
    "Domiciliation of proceeds": 60,
    "Personal guarantee": 100,
    "Corporate guarantee": 70,
    "Insurance policy": 50,
    };
  const tickers = ["DANGCEM", "MTNN", "ZENITHBANK", "GTCO", "NESTLE", "SEPLAT", "BUACEMENT", "AIRTELAFRI", "OKOMUOIL", "PRESCO"];
  const newCollateral = (obligor: Obligor, value: number): Collateral => {
    const type = pick(collateralTypes);
    const perfection: PerfectionStatus = weighted([
      { value: "Perfected" as const, weight: 16 },
      { value: "Registration" as const, weight: 1 },
      { value: "Documentation" as const, weight: 1 },
      { value: "Search in progress" as const, weight: 1 },
      { value: "Defective" as const, weight: 0.4 },
    ]);
    const c: Collateral = {
      id: `COL-${String(5001 + collateral.length)}`,
      obligorId: obligor.id,
      type,
      description:
        type === "Quoted shares"
          ? "Lien over quoted equities held at CSCS"
          : type.includes("mortgage")
            ? `${pick(["Duplex", "Warehouse", "Office complex", "Plot of land", "Factory premises"])}, ${f.location.street()}, ${obligor.state}`
            : type === "Vehicle"
              ? `${pick(["Toyota Hilux", "Mack trucks (fleet)", "Toyota Coaster bus", "MAN tanker"])}`
              : type === "Equipment"
                ? `${pick(["Production line", "Generating sets", "Earth-moving equipment", "Cold-room equipment"])}`
                : type,
      marketValue: Math.round(value),
      forcedSaleValue: type === "Cash / lien on deposit" ? Math.round(value) : Math.round(value * 0.7),
      haircutPct: haircut[type],
      valuedAt: iso(subMonths(DEMO_NOW, f.number.int({ min: 1, max: 30 }))),
      valuer: pick(["Ubosi Eleh & Co", "Knight Frank Nigeria", "Jide Taiwo & Co", "Diya Fatimilehin & Co", "Internal valuation"]),
      nextRevaluation: iso(addMonths(DEMO_NOW, f.number.int({ min: -3, max: 24 }))),
      perfection,
      insuranceExpiry: ["Legal mortgage", "Vehicle", "Equipment"].includes(type) ? iso(addDays(DEMO_NOW, f.number.int({ min: -30, max: 330 }))) : undefined,
      location: obligor.state,
      ticker: type === "Quoted shares" ? pick(tickers) : undefined,
      units: type === "Quoted shares" ? f.number.int({ min: 100_000, max: 25_000_000 }) : undefined,
      facilityIds: [],
    };
    collateral.push(c);
    return c;
  };

  // ---------------- Facilities ----------------
  const facilities: Facility[] = [];
  for (const o of obligors) {
    const count = o.type === "Corporate" ? f.number.int({ min: 2, max: 4 }) : f.number.int({ min: 1, max: 2 });
    for (let k = 0; k < count; k++) {
      const product = o.type === "Retail" ? pick(["Term loan", "Overdraft", "Asset finance"] as ProductType[]) : pick(products);
      const amount = Math.round((o.declaredTurnover * f.number.float({ min: 0.05, max: 0.35 })) / 1e5) * 1e5;
      const tenor = product === "Overdraft" || product === "Revolving credit" ? 12 : pick([12, 18, 24, 36, 48, 60]);
      const start = subMonths(DEMO_NOW, f.number.int({ min: 1, max: Math.max(2, tenor - 1) }));
      const dpd = o.watchlist
        ? pick([15, 32, 45, 75, 95, 130, 200, 380])
        : weighted([
            { value: 0, weight: 18 },
            { value: f.number.int({ min: 1, max: 29 }), weight: 2 },
            { value: f.number.int({ min: 30, max: 89 }), weight: 0.7 },
          ]);
      const drawn = product.includes("guarantee") ? 0 : f.number.float({ min: 0.35, max: 1 });
      // Nothing drawn (an undrawn guarantee) cannot be past due.
      const { cbnClass, stage } = classify(drawn === 0 ? 0 : dpd, o.watchlist);
      const fac: Facility = {
        id: `FAC-${String(20001 + facilities.length)}`,
        obligorId: o.id,
        product,
        approvedAmount: amount,
        outstanding: Math.round(amount * drawn),
        currency: product === "Trade finance (LC)" && f.number.int({ min: 0, max: 2 }) === 0 ? "USD" : "NGN",
        ratePct: f.number.float({ min: 18, max: 32, fractionDigits: 1 }),
        tenorMonths: tenor,
        startDate: iso(start),
        maturityDate: iso(addMonths(start, tenor)),
        dpd: drawn === 0 ? 0 : dpd,
        cbnClass,
        stage,
        collateralIds: [],
        status: "Active",
        branch: o.branch,
      };
      const nCol = f.number.int({ min: 1, max: 2 });
      for (let c = 0; c < nCol; c++) {
        const col = newCollateral(o, amount * f.number.float({ min: 0.6, max: 1.6 }));
        col.facilityIds.push(fac.id);
        fac.collateralIds.push(col.id);
      }
      // Foreign-currency lines price off USD rates, not naira rates (values are NGN equivalents; see Facility.currency).
      if (fac.currency === "USD") fac.ratePct = Number((fac.ratePct * 0.4).toFixed(1));
      facilities.push(fac);
    }
  }
  // A customer with arrears is graded accordingly.
  for (const o of obligors) {
    const worst = Math.max(0, ...facilities.filter((x) => x.obligorId === o.id).map((x) => x.dpd));
    if (!o.watchlist && worst >= 30) o.riskGrade = Math.max(o.riskGrade, worst >= 90 ? 6 : 5);
  }

  // ---------------- Applications (pipeline) ----------------
  const stages: ApplicationStage[] = ["Draft", "Documents", "Analysis", "Recommendation", "Approval", "Approval", "Approval", "Offer", "Conditions", "Disbursement", "Booked", "Declined"];
  const purposes = [
    "Working capital to finance raw material imports",
    "Purchase of new production line",
    "Bridge finance for confirmed government contract",
    "Expansion of warehouse capacity",
    "Refinancing of existing obligations",
    "Fleet expansion (12 trucks)",
    "Import of finished goods under LC",
    "Construction of solar mini-grid",
    "Advance payment guarantee for EPC contract",
    "Invoice discounting for confirmed receivables",
  ];
  const documents: DocumentRecord[] = [];
  const applications: Application[] = Array.from({ length: 36 }, (_, i) => {
    const o = obligors[(i * 7) % obligors.length]!;
    const stage = stages[i % stages.length]!;
    const product = pick(products);
    const amount = Math.round((o.declaredTurnover * f.number.float({ min: 0.08, max: 0.5 })) / 1e6) * 1e6;
    const flow = amount <= 50_000_000 && o.type !== "Corporate" ? "Fast-Track" : "Standard";
    const created = subDays(DEMO_NOW, f.number.int({ min: 1, max: 40 }));
    const ao = users.find((u) => u.id === o.relationshipManagerId)!;
    const chain = buildApprovalChain(amount, users);
    const app: Application = {
      id: `APP-${String(2026001 + i)}`,
      obligorId: o.id,
      product,
      amount,
      tenorMonths: product === "Overdraft" ? 12 : pick([12, 24, 36, 48]),
      purpose: pick(purposes),
      flow,
      requestType: pick(["New", "New", "Renewal", "Enhancement", "Restructure"] as const),
      stage,
      createdById: ao.id,
      createdAt: iso(created),
      updatedAt: iso(notAfterNow(addDays(created, f.number.int({ min: 0, max: 5 })))),
      slaDueAt: iso(addDays(created, flow === "Fast-Track" ? 3 : 10)),
      approvals: settleChain(chain, stage, i, users, f),
      documentIds: [],
      collateralIds: collateral.filter((c) => c.obligorId === o.id).slice(0, 2).map((c) => c.id),
      copRatio: stage === "Draft" ? undefined : Number((o.verifiedTurnover / o.declaredTurnover).toFixed(2)),
      recommendation: ["Draft", "Documents", "Analysis"].includes(stage) ? undefined : stage === "Declined" ? "Decline" : pick(["Approve", "Approve with conditions"] as const),
      covenants: ["Debt service cover ratio ≥ 1.25x", "Domiciliation of contract proceeds", "Quarterly management accounts within 45 days"].slice(0, f.number.int({ min: 1, max: 3 })),
      bureauChecked: stage !== "Draft",
      crmsChecked: !["Draft", "Documents"].includes(stage),
      limitGate: stage === "Draft" ? "Not checked" : "Within limit",
    };
    // Decisions fall after the request was raised, one tier after another, never in the future.
    app.approvals = app.approvals.map((st) => (st.decidedAt ? { ...st, decidedAt: iso(notAfterNow(addHours(created, 24 + st.tier * 6))) } : st));
    const lastDecision = Math.max(0, ...app.approvals.flatMap((st) => (st.decidedAt ? [Date.parse(st.decidedAt)] : [])));
    if (lastDecision > Date.parse(app.updatedAt)) app.updatedAt = iso(new Date(lastDecision));
    const kinds: DocumentRecord["kind"][] = ["Audited financials", "Management accounts", "Bank statement", "KYC", "Board resolution"];
    if (stage !== "Draft") {
      for (const kind of kinds) {
        const d: DocumentRecord = {
          id: `DOC-${String(70001 + documents.length)}`,
          ownerType: "application",
          ownerId: app.id,
          name: `${kind} — ${o.name}.pdf`,
          kind,
          sizeKb: f.number.int({ min: 180, max: 6200 }),
          version: kind === "Audited financials" && i % 4 === 0 ? 2 : 1,
          uploadedById: ao.id,
          uploadedAt: iso(notAfterNow(addDays(created, 1))),
          status: stage === "Documents" && kind === "Audited financials" ? "Processing OCR" : kind === "Audited financials" || kind === "Bank statement" ? "Verified" : "Extracted",
        };
        documents.push(d);
        app.documentIds.push(d.id);
      }
    }
    return app;
  });

  // Facilities created from booked applications
  for (const app of applications.filter((a) => a.stage === "Disbursement" || a.stage === "Booked")) {
    const o = obligors.find((x) => x.id === app.obligorId)!;
    facilities.push({
      id: `FAC-${String(20001 + facilities.length)}`,
      obligorId: o.id,
      applicationId: app.id,
      product: app.product,
      approvedAmount: app.amount,
      outstanding: app.stage === "Booked" ? app.amount : 0,
      currency: "NGN",
      ratePct: 24.5,
      tenorMonths: app.tenorMonths,
      startDate: app.updatedAt,
      maturityDate: iso(addMonths(new Date(app.updatedAt), app.tenorMonths)),
      dpd: 0,
      cbnClass: "Performing",
      stage: 1,
      collateralIds: app.collateralIds,
      status: app.stage === "Booked" ? "Active" : "Pending disbursement",
      branch: o.branch,
    });
    const booked = facilities.at(-1)!;
    for (const cid of app.collateralIds) collateral.find((c) => c.id === cid)?.facilityIds.push(booked.id);
  }

  // Portfolio-limit gate: an application in an over-limit sector (share of the loan book) is flagged while it is still being decided.
  {
    const total = facilities.reduce((sum, x) => sum + x.outstanding, 0);
    const share = new Map<string, number>();
    for (const x of facilities) {
      const sid = obligors.find((o) => o.id === x.obligorId)!.sectorId;
      share.set(sid, (share.get(sid) ?? 0) + x.outstanding);
    }
    const over = new Set(sectors.filter((sec) => ((share.get(sec.id) ?? 0) / total) * 100 > sec.limitPct).map((sec) => sec.id));
    for (const a of applications) {
      if (["Recommendation", "Approval"].includes(a.stage) && over.has(obligors.find((o) => o.id === a.obligorId)!.sectorId)) a.limitGate = "Breach — sector";
    }
  }

  // ---------------- Tasks, notifications, audit (all derived from the records above) ----------------
  const obligorOf = (id: string) => obligors.find((o) => o.id === id)!;
  const tasks: Task[] = [];
  const addTask = (t: Omit<Task, "id" | "status">) => tasks.push({ id: `TSK-${tasks.length + 1}`, status: "Open", ...t });
  for (const app of applications.filter((a) => a.stage === "Approval")) {
    const next = app.approvals.find((s) => s.decision === "pending");
    if (next) {
      addTask({
        title: `Approve ${app.id} — ${obligorOf(app.obligorId).name}`,
        module: "Loan origination",
        href: `/origination/application?id=${app.id}`,
        assigneeRoleId: next.roleId,
        dueAt: app.slaDueAt,
        priority: app.amount > 1e9 ? "High" : "Medium",
      });
    }
  }
  // Work items point at records that are really in the stage the task belongs to.
  const inStage = (...st: ApplicationStage[]) => applications.filter((a) => st.includes(a.stage));
  const workItems: Array<{ roleId: RoleId; module: string; href: string; items: Array<{ title: string; href?: string }> }> = [
    { roleId: "credit-analyst", module: "Credit analysis", href: "/credit-analysis", items: inStage("Analysis").map((a) => ({ title: `Run 360 RAR for ${obligorOf(a.obligorId).name} (${a.id})`, href: `/origination/application?id=${a.id}` })) },
    { roleId: "credit-admin-officer", module: "Credit administration", href: "/credit-admin", items: inStage("Conditions").map((a) => ({ title: `Confirm conditions precedent for ${obligorOf(a.obligorId).name} (${a.id})` })) },
    { roleId: "loan-review-officer", module: "Active Facility Management", href: "/monitoring", items: facilities.filter((x) => x.dpd > 0).sort((a, b) => b.dpd - a.dpd).map((x) => ({ title: `Review past-due exposure — ${obligorOf(x.obligorId).name} (${x.id}, ${x.dpd} days)` })) },
    { roleId: "collateral-officer", module: "Collateral & legal", href: "/collateral", items: collateral.filter((c) => Date.parse(c.nextRevaluation) <= DEMO_NOW.getTime() + 60 * 86_400_000).sort((a, b) => a.nextRevaluation.localeCompare(b.nextRevaluation)).map((c) => ({ title: `Revalue ${c.id} for ${obligorOf(c.obligorId).name}` })) },
    { roleId: "legal-officer", module: "Collateral & legal", href: "/collateral/legal", items: collateral.filter((c) => c.perfection !== "Perfected").map((c) => ({ title: `Complete perfection of ${c.id} for ${obligorOf(c.obligorId).name} (${c.perfection.toLowerCase()})` })) },
    { roleId: "disbursement-maker", module: "Disbursement", href: "/disbursement", items: inStage("Disbursement").map((a) => ({ title: `Prepare disbursement for ${obligorOf(a.obligorId).name} (${a.id})` })) },
    { roleId: "disbursement-checker", module: "Disbursement", href: "/disbursement", items: inStage("Disbursement").map((a) => ({ title: `Authorise disbursement for ${obligorOf(a.obligorId).name} (${a.id})` })) },
    { roleId: "account-officer", module: "Loan origination", href: "/origination", items: inStage("Draft", "Documents").map((a) => ({ title: `Upload outstanding KYC for ${obligorOf(a.obligorId).name} (${a.id})`, href: `/origination/application?id=${a.id}` })) },
    { roleId: "bdm", module: "Loan origination", href: "/origination", items: inStage("Recommendation").map((a) => ({ title: `Recommend or decline ${a.id} — ${obligorOf(a.obligorId).name}`, href: `/origination/application?id=${a.id}` })) },
  ];
  workItems.forEach(({ roleId, module, href, items }) => {
    items.slice(0, 3).forEach((item, n) => addTask({ title: item.title, module, href: item.href ?? href, assigneeRoleId: roleId, dueAt: iso(addDays(DEMO_NOW, n - 1)), priority: n === 0 ? "High" : "Medium" }));
  });
  addTask({ title: "Reconcile month-end portfolio to CBA", module: "Portfolio & MIS", href: "/portfolio", assigneeRoleId: "portfolio-mis-officer", dueAt: iso(addDays(DEMO_NOW, 1)), priority: "High" });

  // Notification figures are counted from the data they describe.
  const total = facilities.reduce((s, x) => s + x.outstanding, 0);
  const sectorShare = sectors
    .map((s) => ({ s, share: (facilities.filter((x) => obligorOf(x.obligorId).sectorId === s.id).reduce((a, x) => a + x.outstanding, 0) / total) * 100 }))
    .sort((a, b) => b.share / b.s.limitPct - a.share / a.s.limitPct)[0]!;
  const overLimit = sectorShare.share > sectorShare.s.limitPct;
  const lowInflow = obligors.filter((o) => o.verifiedTurnover / o.declaredTurnover < 0.6).length;
  const insuranceDue = collateral.filter((c) => c.insuranceExpiry && Date.parse(c.insuranceExpiry) >= DEMO_NOW.getTime() && Date.parse(c.insuranceExpiry) <= DEMO_NOW.getTime() + 30 * 86_400_000).length;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const notifications: Notification[] = [
    {
      id: "NTF-1",
      title: overLimit ? `${sectorShare.s.name} exposure above ceiling` : `${sectorShare.s.name} exposure nearest its ceiling`,
      body: `${sectorShare.s.name} is ${sectorShare.share.toFixed(1)}% of the loan book against a ${sectorShare.s.limitPct}% ceiling. Review in Portfolio → Limits.`,
      tone: overLimit ? "warning" : "info",
      createdAt: iso(subDays(DEMO_NOW, 0)),
      read: false,
      href: "/portfolio/limits",
      roleIds: ["cro", "head-of-risk", "portfolio-mis-officer", "credit-analyst"],
    },
    { id: "NTF-2", title: "AI flag: inflow shortfall", body: `${plural(lowInflow, "obligor shows", "obligors show")} verified turnover below 60% of declared turnover.`, tone: "danger", createdAt: iso(subDays(DEMO_NOW, 1)), read: false, href: "/monitoring/covenants?tab=inflows", roleIds: ["loan-review-officer", "cro", "head-of-risk", "credit-analyst"] },
    { id: "NTF-3", title: "Bureau connector delayed", body: "Credit bureau responses are taking longer than usual. Retrying automatically.", tone: "info", createdAt: iso(subDays(DEMO_NOW, 1)), read: true, href: "/connectors", roleIds: [] },
    { id: "NTF-4", title: "Approval requested", body: "A facility above your limit has been escalated to you.", tone: "info", createdAt: iso(subDays(DEMO_NOW, 0)), read: false, href: "/inbox", roleIds: ["cco", "directorate-head", "cro", "md", "group-head"] },
    { id: "NTF-5", title: "Insurance expiring", body: `${plural(insuranceDue, "collateral insurance policy expires", "collateral insurance policies expire")} in the next 30 days.`, tone: "warning", createdAt: iso(subDays(DEMO_NOW, 2)), read: false, href: "/collateral", roleIds: ["collateral-officer", "credit-admin-officer", "legal-officer"] },
    { id: "NTF-6", title: "Month-end MIS ready", body: "October portfolio pack has been generated and reconciled to the CBA.", tone: "success", createdAt: iso(subDays(DEMO_NOW, 3)), read: true, href: "/portfolio/reports", roleIds: [] },
  ];

  // Audit trail: what the records above say happened (requests raised, steps decided, documents uploaded),
  // plus sign-ins and a few configuration changes by the administrators.
  const actorOf = (id: string) => users.find((u) => u.id === id)!;
  const entries: Array<Omit<AuditEvent, "id">> = [];
  const event = (at: Date, actor: User, action: string, entityType: string, entityId: string, change?: [string, string]) =>
    entries.push({ at: iso(at), actorId: actor.id, actorName: actor.name, roleId: actor.roleId, action, entityType, entityId, before: change?.[0], after: change?.[1], ip: `10.20.${f.number.int({ min: 1, max: 40 })}.${f.number.int({ min: 2, max: 250 })}`, device: pick(["Windows 11 · Edge", "Windows 11 · Chrome", "macOS · Safari", "Android · Chrome"]) });
  for (const a of applications) {
    event(new Date(a.createdAt), actorOf(a.createdById), "Created application", "Application", a.id);
    for (const st of a.approvals.filter((x) => x.decidedAt && x.assigneeId)) {
      const verb = st.decision === "recommended" ? "Recommended" : st.decision === "declined" ? "Declined" : "Approved";
      event(new Date(st.decidedAt!), actorOf(st.assigneeId!), verb, "Application", a.id, ["Pending", verb]);
    }
  }
  for (const doc of documents) event(new Date(doc.uploadedAt), actorOf(doc.uploadedById), "Uploaded document", "Document", doc.id);
  const admins = users.filter((u) => u.roleId === "system-admin" || u.roleId === "it-support");
  const changes: Array<[string, string, string]> = [
    ["workspace.nplAlertPct", "5", "7.5"],
    ["origination.fastTrack.slaHours", "6", "8"],
    ["auth.otpMaxAttempts", "3", "5"],
  ];
  changes.forEach(([key, before, after], n) => event(subDays(DEMO_NOW, 4 + n * 3), admins[n % admins.length]!, "Changed parameter", "Parameter", key, [before, after]));
  for (const u of users.filter((x) => x.lastLogin)) event(new Date(u.lastLogin!), u, "Signed in", "Session", "-");
  const audit: AuditEvent[] = entries
    .filter((e) => Date.parse(e.at) <= DEMO_NOW.getTime())
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 120)
    .map((e, i) => ({ id: `AUD-${String(900001 + i)}`, ...e }));

  void userOf;
  for (const o of obligors) o.classifications = obligorCrms(o);
  for (const a of applications) a.classifications = facilityCrms(a, obligors.find((o) => o.id === a.obligorId)!);

  for (const role of roles.filter((r) => secretariatRoles.has(r.id))) {
    const committee = role.id === "mcc-secretariat" ? "MCC" : "BCC";
    users.push({ id: `USR-${String(users.length + 1).padStart(3, "0")}`, name: `${committee} Secretariat Officer`, email: `${committee.toLowerCase()}.secretariat@harbourline.example`, roleId: role.id, branch: branches[0]!, status: "Active", mfa: true, lastLogin: iso(subDays(DEMO_NOW, 1)) });
  }
  return { tenant, users, sectors, obligors, facilities, applications, collateral, documents, tasks, notifications, audit };
}

// ---------------------------------------------------------------- CRMS codes (dummy data from the master-data code book)

/** Demo sector → CRMS business line and sub-sector. */
const crmsSector: Record<string, [string, string]> = {
  "SEC-AGR": ["40100", "40110"],
  "SEC-MIN": ["40200", "40220"],
  "SEC-MFG": ["40300", "40302"],
  "SEC-OGU": ["42400", "42420"],
  "SEC-OGD": ["42400", "42410"],
  "SEC-PWR": ["42200", "42220"],
  "SEC-CON": ["41400", "41410"],
  "SEC-RES": ["40500", "40520"],
  "SEC-COM": ["40700", "40720"],
  "SEC-TRN": ["40800", "40810"],
  "SEC-ICT": ["41500", "41540"],
  "SEC-FIN": ["40900", "40990"],
  "SEC-EDU": ["41800", "41820"],
  "SEC-HLT": ["41900", "41910"],
  "SEC-GOV": ["41200", "41230"],
};

/** Demo product → CRMS credit type. */
const crmsLoanType: Record<ProductType, string> = {
  "Term loan": "40044",
  Overdraft: "40041",
  "Revolving credit": "40041",
  "Lease finance": "40040",
  "Trade finance (LC)": "40036",
  "Bank guarantee": "40032",
  "Advance payment guarantee": "40032",
  "Invoice discounting": "40038",
  Mortgage: "40039",
  "Asset finance": "40045",
};

/** Demo state name → state code, CRMS city code and an LGA (first LGA code of the state). */
const crmsPlace: Record<string, [string, string, string]> = {
  Lagos: ["NG-LA", "015", "LA001"],
  FCT: ["NG-FC", "008", "FC001"],
  Rivers: ["NG-RI", "021", "RV001"],
  Kano: ["NG-KN", "012", "KN001"],
  Oyo: ["NG-OY", "019", "OY001"],
  Enugu: ["NG-EN", "025", "EN001"],
  Kaduna: ["NG-KD", "011", "KD001"],
  Ogun: ["NG-OG", "017", "OG001"],
  Delta: ["NG-DE", "009", "DE001"],
  Anambra: ["NG-AN", "002", "AN001"],
};

function obligorCrms(o: Obligor): Record<string, string> {
  const legal = { Corporate: "40005", Commercial: "40004", SME: "40004", Retail: "40001", "Public sector": "40008" }[o.type];
  const size = { Corporate: "CS004", Commercial: "CS003", SME: "CS002", Retail: "CS001", "Public sector": "CS004" }[o.type];
  const place = crmsPlace[o.state];
  return {
    "crms-legal-status": legal,
    "crms-relationship-type": "RT001",
    ...(o.type === "Retail" ? {} : { "crms-company-size": size }),
    ...(place ? { "crms-beneficiary-location": place[1], lga: place[2] } : {}),
  };
}

function facilityCrms(a: Application, o: Obligor): Record<string, string> {
  const [line, sub] = crmsSector[o.sectorId] ?? ["41000", "41040"];
  return {
    "crms-loan-type": crmsLoanType[a.product],
    "crms-business-line": line,
    "crms-subsector": sub,
    "crms-funding-source": "FS1000",
    "crms-repayment-status": a.product === "Overdraft" ? "500" : a.tenorMonths >= 24 ? "200" : "100",
    "crms-security-type": a.collateralIds.length ? "SEC015" : "UNSEC027",
    ...(o.type === "Public sector" ? { "crms-repayment-source": "GRS013" } : {}),
  };
}
