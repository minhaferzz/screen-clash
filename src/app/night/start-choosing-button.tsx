"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { SelectorId } from "@/lib/selectors";
import { startChoosing } from "./actions";

/**
 * Close nominations and start a selector, then go to it. Nominations stay closed until
 * someone resets the round.
 */
export function StartChoosingButton({
  cycleId,
  selector,
  className,
  disabled,
  confirm = "Close nominations? Resetting the round reopens them.",
  wrapperClassName = "inline-flex flex-1 flex-col items-stretch sm:flex-none",
  children,
}: {
  /** Asked first; false to skip (when the page already says nominations will close) */
  confirm?: string | false;
  wrapperClassName?: string;
  cycleId: number;
  selector: SelectorId;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className={wrapperClassName}>
      <button
        type="button"
        className={className}
        disabled={disabled || pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setError(null);
          start(async () => {
            const out = await startChoosing(cycleId, selector);
            if (out.error) setError(out.error);
            else if (out.href) router.push(out.href);
          });
        }}
      >
        {children}
      </button>
      {error && <span className="mt-1 text-xs text-marquee">{error}</span>}
    </span>
  );
}
