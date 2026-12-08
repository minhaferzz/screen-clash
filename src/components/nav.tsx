import Link from "next/link";
import type { Membership } from "@/lib/group";
import { NavLinks } from "./nav-links";
import { Avatar } from "./avatar";
import { NavSettingsLink } from "./nav-settings-link";
import { VoteBanner } from "./vote-banner";
import { getVoteBanner } from "@/lib/vote-banner";
import { AwardsBanner } from "./awards-banner";
import { getAwardsBanner } from "@/lib/awards";

export async function Nav({ membership }: { membership: Membership }) {
  const [vote, awards] = await Promise.all([getVoteBanner(membership), getAwardsBanner(membership)]);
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
        {/* You, and the way to Settings. */}
        <NavSettingsLink>
          <Avatar
            userId={membership.user.id}
            name={membership.user.name}
            url={membership.user.avatarUrl}
            size="xs"
          />
          <span className="max-w-[9rem] truncate">{membership.user.name}</span>
          {membership.role === "admin" && (
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-gold">admin</span>
          )}
          <GearIcon />
          <span className="sr-only">Settings</span>
        </NavSettingsLink>
      </nav>
      {vote && <VoteBanner info={vote} />}
      {awards && <AwardsBanner info={awards} />}
    </header>
  );
}

function GearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
