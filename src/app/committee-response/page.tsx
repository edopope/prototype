"use client";

import { Suspense } from "react";
import { ResponsePage } from "@/modules/committee/pages/response-page";
import "@/lib/platform/registry";

export default function Page() {
  return (
    <Suspense>
      <ResponsePage />
    </Suspense>
  );
}
