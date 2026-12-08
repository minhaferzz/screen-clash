import Link from "next/link";

/**
 * The way back up, as a small link above the page title. Name it after where it goes
 * ("This round", "Watch log"), so it reads like a breadcrumb.
 */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group mb-2 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
    >
      <span aria-hidden className="transition-transform group-hover:-translate-x-0.5">
        ←
      </span>
      {children}
    </Link>
  );
}
