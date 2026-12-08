"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAwardsEvents } from "@/lib/use-cycle-events";
import type { AwardsBannerInfo } from "@/lib/awards";

const ASKS = {
  nominate: { lead: "Nominations are open:", tail: "make your picks" },
  vote: { lead: "Voting is open:", tail: "rank your ballot" },
  show: { lead: "Live now:", tail: "the envelopes are opening" },
} as const;

/**
 * "Nominations are open: 2nd Screen Clash Awards", on every page but the awards itself,
 * while there's something for this member to do there. Keeps itself current as the admin moves it on.
 */
export function AwardsBanner({ info }: { info: AwardsBannerInfo }) {
  const router = useRouter();
  const pathname = usePathname();
  const href = `/awards/${info.eventId}`;
  useAwardsEvents(info.eventId, () => router.refresh());
  if (!info.ask || pathname === href) return null;
  const ask = ASKS[info.ask];
  return (
    <Link href={href} className="group block border-b border-gold/30 bg-gold/10 text-sm transition hover:bg-gold/15">
      <span className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2 sm:px-6">
        <span className="relative flex h-2 w-2 shrink-0">
          {info.ask === "show" && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-75" />
          )}
          <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
        </span>
        <span className="min-w-0 truncate">
          <span className="font-semibold text-gold">{ask.lead}</span> {info.name}
          <span className="text-muted"> · {ask.tail}</span>
        </span>
        <span aria-hidden className="ml-auto shrink-0 text-gold transition group-hover:translate-x-0.5">
          →
        </span>
      </span>
    </Link>
  );
}
