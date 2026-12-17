"use client";

import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle, DataTable, DescriptionList, Stack, Text, type DataTableColumn } from "@credigit/web-ui";
import type { RarScores } from "@/lib/data/types";
import { useRole } from "@/lib/auth/session";
import { canSeeAggregateScore, ratingBreakdown, type RatingComponent, type TransactionFacts } from "./rating";

const columns: DataTableColumn<RatingComponent>[] = [
  { id: "label", header: "Component", accessor: "label" },
  { id: "observed", header: "Observed", accessor: "observed", numeric: true },
  { id: "score", header: "Score (1-10)", accessor: (x) => x.score ?? 0, numeric: true, cell: (x) => (x.score == null ? "—" : x.score.toFixed(1)) },
  { id: "weight", header: "Weight", accessor: "weight", numeric: true },
  { id: "source", header: "Source", accessor: "source" },
];

/**
 * Rating breakdown (review RAR-1..3): obligor score + transaction score -> overall rating. The aggregate scores are shown to
 * analyst-to-CRO roles only (business rule `credit-analysis.rating.aggregateScoreRoles`); other roles see the cardinal points.
 */
export function RatingBreakdownCard({ scores, facts }: { scores: RarScores; facts?: TransactionFacts }) {
  const role = useRole();
  if (!canSeeAggregateScore(role?.id)) {
    return (
      <Alert tone="info" title="Aggregate score not shown to your role">
        The obligor score, transaction score and overall rating are shown to risk functions (analyst to CRO). The four cardinal-point scores above remain visible.
      </Alert>
    );
  }
  const r = ratingBreakdown({ scores }, facts ?? {});
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Rating breakdown</CardTitle>
          <CardDescription>Obligor score + transaction score give the overall rating. Weights and bands are tenant business rules with demo defaults (open question RAR12).</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <Stack gap="medium">
          <DescriptionList
            columns={3}
            items={[
              { label: "Obligor score", value: `${r.obligor.score.toFixed(1)} / 10`, mono: true, hint: `${r.weights.obligor}% of overall — average of the four cardinal points` },
              { label: "Transaction score", value: r.transaction.score == null ? "Not available" : `${r.transaction.score.toFixed(1)} / 10`, mono: true, hint: `${r.weights.transaction}% of overall — security cover, tenor, COP ratio, limit headroom` },
              { label: "Overall rating", value: `${r.overall.toFixed(1)} / 10`, mono: true, hint: r.transactionPending ? "Obligor score only until a transaction is assessed" : "Weighted from both scores" },
            ]}
          />
          <DataTable label="Obligor score components" columns={columns} data={r.obligor.components} getRowId={(x) => x.id} paginate={false} />
          {r.transaction.score == null && !facts ? <Text variant="caption" tone="muted">The transaction score is calculated on a credit request: open the application to see it.</Text> : <DataTable label="Transaction score components" columns={columns} data={r.transaction.components} getRowId={(x) => x.id} paginate={false} />}
        </Stack>
      </CardContent>
    </Card>
  );
}
