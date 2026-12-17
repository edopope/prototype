"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Mail, Printer } from "lucide-react";
import { AiDraftPanel, Alert, Button, Card, CardContent, CardHeader, CardTitle, DataTable, DescriptionList, Stack, Text, useToast, type DataTableColumn } from "@credigit/web-ui";
import { dateTime } from "@/lib/format";
import { roleById } from "@/lib/rbac/roles";
import { getRule } from "@/lib/platform/rules";
import { canSeeAggregateScore, ratingBreakdown, type TransactionFacts } from "@/modules/credit-analysis/rating";
import { assembleCpm, cpmEmailSummary, type CpmBlock, type CpmDocument } from "../cpm";
import { cpmRecipientRoles, emailCpm, recordChange } from "../actions";
import { inGroup, offBalanceProducts } from "../params";
import type { AppCtx } from "./context";
import { draftMemo } from "./memo";

/** Facts of the transaction that the transaction score reads (security cover, tenor, COP ratio, limit headroom). */
export function transactionFacts(c: AppCtx): TransactionFacts {
  return { securityCoverPct: c.coverage * 100, tenorMonths: c.app.tenorMonths, copRatio: c.app.copRatio ?? null, limitUtilisationPct: c.gate.solUtilisation * 100 };
}

/** Rating breakdown for the signed-in role; null when the role may not see the aggregate scores. */
export function useRating(c: AppCtx) {
  return useMemo(
    () => (canSeeAggregateScore(c.roleId) ? ratingBreakdown({ scores: c.obligor.rar }, transactionFacts(c)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rating rules are read at call time
    [c.roleId, c.obligor.rar, c.coverage, c.app.tenorMonths, c.app.copRatio, c.gate.solUtilisation],
  );
}

/** The CPM of an application, assembled for the signed-in role. */
export function useCpmDocument(c: AppCtx): CpmDocument {
  const rating = useRating(c);
  return useMemo(() => {
    const saved = c.clauses.filter((k) => c.app.covenants.includes(k.text));
    const known = new Set(saved.map((k) => k.text));
    const covenants = c.app.covenants.length ? [...saved, ...c.app.covenants.filter((t) => !known.has(t)).map((text) => ({ text }))] : c.clauses;
    return assembleCpm({
      app: c.app,
      obligor: c.obligor,
      sectorName: c.sector?.name,
      contingent: offBalanceProducts().includes(c.app.product),
      offBalanceWeightPct: getRule<number>("origination.offBalanceWeightPct"),
      collateral: c.collateral,
      engine: c.engine,
      gate: c.gate,
      rec: c.rec,
      bureau: c.bureau,
      adverse: c.adverse,
      extra: c.extra,
      comments: c.comments,
      users: c.users,
      covenants,
      rating,
      aggregateHidden: !canSeeAggregateScore(c.roleId),
      generatedAt: new Date().toISOString(),
      generatedBy: c.me.name,
    });
  }, [c, rating]);
}

function Block({ b }: { b: CpmBlock }) {
  if (b.kind === "facts") return <DescriptionList columns={2} items={b.items.map((f) => ({ label: f.label, value: f.value }))} />;
  if (b.kind === "note") return <Alert tone={b.tone === "warning" ? "warning" : "info"} title={b.text} />;
  if (b.kind === "text") return <Stack gap="small">{b.paragraphs.map((p, i) => <Text key={i}>{p}</Text>)}</Stack>;
  const columns: DataTableColumn<string[]>[] = b.columns.map((h, i) => ({ id: `c${i}`, header: h, accessor: (r) => r[i] ?? "", numeric: b.numeric?.includes(i) }));
  return (
    <Stack gap="small">
      {b.caption ? <Text variant="eyebrow">{b.caption}</Text> : null}
      <DataTable label={b.caption ?? "Table"} columns={columns} data={b.rows} getRowId={(r) => r.join("|")} paginate={false} />
    </Stack>
  );
}

/** The memo itself: every section, on screen and in print. */
export function CpmDocumentView({ doc }: { doc: CpmDocument }) {
  return (
    <Stack gap="large">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>{doc.title} — {doc.reference}</CardTitle>
            <Text variant="small" tone="muted">{doc.obligor} · {doc.product} · {doc.amount} · {doc.instrument} · {doc.status}</Text>
          </div>
        </CardHeader>
      </Card>
      {doc.sections.map((s) => (
        <Card key={s.id}>
          <CardHeader>
            <CardTitle>{s.number}. {s.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="medium">{s.blocks.map((b, i) => <Block key={i} b={b} />)}</Stack>
          </CardContent>
        </Card>
      ))}
      <Text variant="caption" tone="muted">Generated {dateTime(doc.generatedAt)} for {doc.generatedBy}.</Text>
    </Stack>
  );
}

/** The "Credit memo" step: narrative sign-off, then the full CPM for review. */
export function CreditMemoTab({ c }: { c: AppCtx }) {
  const doc = useCpmDocument(c);
  const { toast } = useToast();
  const memo = c.extra.memo;
  const canSign = c.canEdit && inGroup("recommenders", c.roleId);
  const recipients = cpmRecipientRoles().map((r) => roleById[r]?.short ?? r).join(" / ");
  return (
    <Stack gap="large">
      <Stack direction="horizontal" gap="small" wrap className="print:hidden">
        <Button as={Link} href={`/origination/cpm/?id=${c.app.id}`} target="_blank" variant="secondary" iconBefore={<Printer aria-hidden />}>
          Print / Save as PDF
        </Button>
        <Button
          variant="tertiary"
          iconBefore={<Mail aria-hidden />}
          onClick={async () => {
            const res = await emailCpm(c.app.id, cpmEmailSummary(doc));
            toast(res.ok ? { title: "CPM queued for e-mail", description: `Sent to ${recipients}.`, tone: "success" } : { title: "Not sent", description: res.reason, tone: "danger" });
          }}
        >
          Email CPM to {recipients}
        </Button>
      </Stack>
      <AiDraftPanel
        title="Credit memo narrative"
        model="Credigit Risk Copilot (simulated)"
        generatedAt={dateTime(c.app.updatedAt)}
        confidence={0.82}
        draft={memo?.text ?? draftMemo(c)}
        sources={[{ label: "Application record", detail: "§6.1" }, { label: "360 RAR position", detail: "§6.2" }]}
        signedOffBy={memo ? `Signed off by ${memo.by} on ${dateTime(memo.at)}${memo.edited ? " (edited)" : ""}` : undefined}
        signOffNote={canSign ? undefined : "The Credit Analyst or CCO reviews, edits and signs off the narrative; everyone else reviews it here."}
        onAccept={
          canSign
            ? (text) => {
                const edited = text.trim() !== draftMemo(c).trim();
                void recordChange(c.app.id, { point: "memo.sign-off", event: "origination.memo.signed-off", action: edited ? "Edited and signed off AI-drafted credit memo" : "Signed off AI-drafted credit memo", after: "Human sign-off", payload: { edited } }).then((r) => {
                  if (r.ok) c.patchExtra({ memo: { text, by: c.me.name, at: new Date().toISOString(), edited } });
                });
              }
            : undefined
        }
      />
      <CpmDocumentView doc={doc} />
    </Stack>
  );
}
