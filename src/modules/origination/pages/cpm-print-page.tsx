"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileSearch, Printer } from "lucide-react";
import { Button, EmptyState, PermissionGate, Spinner, Stack } from "@credigit/web-ui";
import { useCan } from "@/lib/auth/session";
import { useApplication } from "@/lib/data/hooks";
import { CpmDocumentView, useCpmDocument } from "../application/cpm-view";
import { useApplicationContext, type AppCtx } from "../application/context";

export function CpmPrintPage() {
  return (
    <Suspense fallback={<Spinner label="Loading credit proposal memo" />}>
      <CpmPrint />
    </Suspense>
  );
}

function CpmPrint() {
  const id = useSearchParams().get("id");
  const app = useApplication(id);
  const c = useApplicationContext(app);
  const allowed = useCan("origination");
  if (!allowed) return <PermissionGate allowed={false} description="Your role does not include loan origination.">{null}</PermissionGate>;
  if (!app || !c) return <EmptyState icon={<FileSearch aria-hidden />} title="Application not found" description="No credit proposal memo for this ID." action={<Button as={Link} href="/origination/">Back to applications</Button>} />;
  return <Memo c={c} />;
}

function Memo({ c }: { c: AppCtx }) {
  const doc = useCpmDocument(c);
  return (
    <Stack gap="large">
      <Stack direction="horizontal" gap="small" wrap className="print:hidden">
        <Button iconBefore={<Printer aria-hidden />} onClick={() => window.print()}>Print / Save as PDF</Button>
        <Button as={Link} href={`/origination/application/?id=${c.app.id}&tab=memo`} variant="tertiary">Back to the application</Button>
      </Stack>
      <CpmDocumentView doc={doc} />
    </Stack>
  );
}
