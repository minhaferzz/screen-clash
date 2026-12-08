"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

/**
 * A form's submit button that says what happened: "Saving…" while the action runs, then a
 * short "Saved ✓" before going back to its label. Put it inside a <form action={…}>.
 */
export function SubmitButton({
  children,
  className = "btn-ghost",
  pendingLabel = "Saving…",
  doneLabel = "Saved ✓",
}: {
  children: ReactNode;
  className?: string;
  pendingLabel?: ReactNode;
  doneLabel?: ReactNode;
}) {
  // After the action, React can report `pending` as undefined rather than false; treat
  // both the same so the effect below doesn't re-run and cancel the "Saved" timer.
  const pending = Boolean(useFormStatus().pending);
  const ran = useRef(false);
  const [done, setDone] = useState(false);

  // When the action finishes (pending goes true → false), show the done label for a bit.
  useEffect(() => {
    if (pending) {
      ran.current = true;
      return;
    }
    if (!ran.current) return;
    ran.current = false;
    const show = setTimeout(() => setDone(true), 0);
    const hide = setTimeout(() => setDone(false), 2500);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [pending]);

  const showing = pending ? 1 : done ? 2 : 0;
  return (
    <button
      className={`${className} shrink-0 whitespace-nowrap ${done ? "text-emerald-400" : ""}`}
      disabled={pending}
    >
      {/* All three labels share one grid cell, so the button is always as wide as the
          longest and doesn't wrap or shove its neighbours when the label changes. */}
      <span className="grid" aria-live="polite">
        {[children, pendingLabel, doneLabel].map((label, i) => (
          <span
            key={i}
            aria-hidden={i !== showing}
            className={`col-start-1 row-start-1 ${i === showing ? "" : "invisible"}`}
          >
            {label}
          </span>
        ))}
      </span>
    </button>
  );
}
