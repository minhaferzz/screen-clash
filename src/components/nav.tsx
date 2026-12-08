import Link from "next/link";
import type { Membership } from "@/lib/group";

export function Nav({ membership }: { membership: Membership }) {
  return (
    <header className="border-b border-border bg-background/80 backdrop-blur">
      <nav className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
        <Link href="/" className="font-display text-2xl tracking-wide text-gold">
          🎬 {membership.group.name}
        </Link>
        <Link href="/night" className="text-sm text-muted hover:text-foreground">
          This round
        </Link>
        <Link href="/history" className="text-sm text-muted hover:text-foreground">
          Watch log
        </Link>
        <Link href="/stats" className="text-sm text-muted hover:text-foreground">
          Stats
        </Link>
        <Link href="/movies" className="text-sm text-muted hover:text-foreground">
          Movies
        </Link>
        <span className="ml-auto text-sm text-muted">
          {membership.user.name}
          {membership.role === "admin" && (
            <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 text-xs text-gold">admin</span>
          )}
        </span>
      </nav>
    </header>
  );
}
