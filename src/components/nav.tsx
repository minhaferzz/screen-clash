import Link from "next/link";
import type { Membership } from "@/lib/group";
import { NavLinks } from "./nav-links";
import { VoteBanner } from "./vote-banner";
import { getVoteBanner } from "@/lib/vote-banner";

export async function Nav({ membership }: { membership: Membership }) {
  const vote = await getVoteBanner(membership);
  return (
    <header className="border-b border-border bg-background/80 backdrop-blur">
      {/* Mobile: brand + user on the first row, links on a scrollable second row.
          sm and up: everything on one row. */}
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:flex-nowrap sm:px-6 sm:py-3">
        <Link
          href="/"
          className="order-1 min-w-0 truncate font-display text-xl tracking-wide text-gold sm:shrink-0 sm:text-2xl"
        >
          🎬 {membership.group.name}
        </Link>
        <div className="order-3 w-full sm:order-2 sm:w-auto sm:min-w-0">
          <NavLinks />
        </div>
        <span className="order-2 ml-auto flex shrink-0 items-center gap-2 text-sm text-muted sm:order-3">
          <span className="max-w-[9rem] truncate">{membership.user.name}</span>
          {membership.role === "admin" && (
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-gold">admin</span>
          )}
        </span>
      </nav>
      {vote && <VoteBanner info={vote} />}
    </header>
  );
}
