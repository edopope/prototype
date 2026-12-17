"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** COL-2: legal review moved out of Collateral. */
export default function Page() {
  const router = useRouter();
  useEffect(() => router.replace("/legal"), [router]);
  return null;
}
