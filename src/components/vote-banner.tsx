"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { VoteBannerInfo } from "@/lib/vote-banner";

/**
 * "Vote now: Alien vs Heat", on every page but the bracket itself, while a head-to-head
 * matchup is waiting for this member's vote. Keeps itself current as the round moves on.
 */
export function VoteBanner({ info }: { info: VoteBannerInfo }) {
  const router = useRouter();
  const pathname = usePathname();
  useCycleEvents(info.cycleId, (e) => {
    if (e.type === "vote" || e.type === "matchup" || e.type === "undo" || e.type === "reset") {
      router.refresh();
    }
  });
  if (!info.ask || pathname === "/night/h2h") return null;
  return (
    <Link
      href="/night/h2h"
      className="group block border-b border-gold/30 bg-gold/10 text-sm transition hover:bg-gold/15"
    >
      <span className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2 sm:px-6">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
        </span>
        <span className="min-w-0 truncate">
          <span className="font-semibold text-gold">Vote now:</span> {info.ask.a}{" "}
          <span className="text-muted">vs</span> {info.ask.b}
        </span>
        <span
          aria-hidden
          className="ml-auto shrink-0 text-gold transition group-hover:translate-x-0.5"
        >
          →
        </span>
      </span>
    </Link>
  );
}
