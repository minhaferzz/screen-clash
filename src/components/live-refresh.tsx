"use client";

import { useRouter } from "next/navigation";
import { useCycleEvents } from "@/lib/use-cycle-events";

/** Re-render the page whenever anyone changes this round. */
export function LiveRefresh({ cycleId }: { cycleId: number }) {
  const router = useRouter();
  const connected = useCycleEvents(cycleId, () => router.refresh());
  return (
    <span
      title={connected ? "Live updates on" : "Live updates off — refresh to see changes"}
      className={`inline-block h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
    />
  );
}
