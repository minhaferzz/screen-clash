"use client";

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { DirtyContext } from "./dirty-form";

/**
 * A form's submit button that says what happened: "Saving…" while the action runs, then a
 * short "Saved ✓" before going back to its label. Put it inside a <form action={…}>.
 *
 * Inside a DirtyForm (with the default look) it also shows whether there's anything to
 * save: quiet and unclickable until a field changes, then gold.
 */
export function SubmitButton({
  children,
  className,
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

  const dirty = useContext(DirtyContext);
  const showing = pending ? 1 : done ? 2 : 0;
  // Nothing changed since the last save (and not mid-save or just saved): nothing to do.
  const idle = !className && dirty === false && !pending && !done;
  const look =
    className || dirty === null
      ? `${className ?? "btn-ghost"} ${done ? "text-emerald-300" : ""}`
      : done
        ? "btn-ghost border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
        : idle
          ? "btn-ghost cursor-default border-border/60 text-muted/50 hover:bg-transparent disabled:opacity-100"
          : "btn-primary border border-gold";
  return (
    <button className={`${look} shrink-0 whitespace-nowrap`} disabled={pending || idle}>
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
