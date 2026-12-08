"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** You, in the nav: the way to Settings, highlighted while you're there like the other links. */
export function NavSettingsLink({ children }: { children: React.ReactNode }) {
  const active = usePathname().startsWith("/settings");
  return (
    <Link
      href="/settings"
      title="Settings"
      aria-current={active ? "page" : undefined}
      className={`order-2 ml-auto flex shrink-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors sm:order-3 ${
        active
          ? "bg-surface-2 text-foreground"
          : "text-muted hover:bg-surface hover:text-foreground"
      }`}
    >
      {children}
    </Link>
  );
}
