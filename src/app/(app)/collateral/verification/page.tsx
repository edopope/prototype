"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** COL-2: valuation verification moved out of Collateral to Middle office. */
export default function Page() {
  const router = useRouter();
  useEffect(() => router.replace("/middle-office/verification"), [router]);
  return null;
}
