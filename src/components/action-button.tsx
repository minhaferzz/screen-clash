"use client";

import { useState, useTransition, type ReactNode } from "react";

/** Button that runs a (bound) server action and shows its `{ error }`, if any. */
export function ActionButton({
  action,
  children,
  className,
  wrapperClassName = "inline-flex flex-col items-start",
  confirm,
  disabled,
}: {
  action: () => Promise<{ error?: string } | void>;
  children: ReactNode;
  className?: string;
  /** The span around the button and its error message. */
  wrapperClassName?: string;
  confirm?: string;
  disabled?: boolean;
}) {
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
            const out = await action();
            if (out && out.error) setError(out.error);
          });
        }}
      >
        {children}
      </button>
      {error && <span className="mt-1 text-xs text-marquee">{error}</span>}
    </span>
  );
}
