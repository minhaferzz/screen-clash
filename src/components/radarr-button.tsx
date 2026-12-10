"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { QualityProfile } from "@/lib/radarr";
import { sendToRadarr, type RadarrActionState } from "@/app/movies/actions";

/**
 * Ask Radarr for this movie: a small "Download ▾" button that drops down a menu of quality
 * profiles. Picking one sends the request at that quality. With one profile or none there's
 * nothing to choose, so the button sends it straight away.
 * What Radarr already has (downloading, on the server…) is shown as a tag; see radarrTag.
 * `onPoster` makes it a small pill for a poster's corner, with the menu opening upward.
 */
export function RadarrButton({
  tmdbId,
  localId,
  again,
  profiles,
  defaultProfileId,
  title,
  onPoster = false,
}: {
  tmdbId: number;
  localId: number;
  /** Radarr already has the movie but no file yet: search again rather than add it. */
  again: boolean;
  profiles: QualityProfile[];
  defaultProfileId: number | null;
  /** The movie's title, for screen readers when the button sits on a poster */
  title?: string;
  onPoster?: boolean;
}) {
  const [result, action, pending] = useActionState<RadarrActionState, FormData>(
    sendToRadarr.bind(null, tmdbId, localId),
    null,
  );
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLFormElement>(null);

  // Close once a request comes back.
  const [seen, setSeen] = useState(result);
  if (result !== seen) {
    setSeen(result);
    setOpen(false);
  }

  // Close on a click or tap outside, or Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // The usual choice first, the big 4K downloads last, the rest in Radarr's order.
  const rank = (p: QualityProfile) =>
    p.id === defaultProfileId ? 0 : /ultra|2160|4k|uhd/i.test(p.name) ? 2 : 1;
  const ordered = [...profiles].sort((a, b) => rank(a) - rank(b));
  const only = ordered.length <= 1 ? ordered[0] : undefined;
  const menu = ordered.length > 1;
  const label = again ? "Search again" : "Download";

  return (
    <div className={onPoster ? "flex flex-col-reverse items-start gap-1" : "flex flex-col gap-1"}>
      <form ref={root} action={action} className="relative">
        <button
          type={menu ? "button" : "submit"}
          name={only ? "profileId" : undefined}
          value={only?.id}
          onClick={menu ? () => setOpen((o) => !o) : undefined}
          disabled={pending}
          aria-haspopup={menu ? "menu" : undefined}
          aria-expanded={menu ? open : undefined}
          className={
            onPoster
              ? "flex h-7 items-center gap-1 rounded-full bg-black/70 px-2.5 text-xs font-semibold whitespace-nowrap text-foreground shadow transition hover:bg-black disabled:opacity-60"
              : "btn-secondary px-3 py-1.5 text-sm whitespace-nowrap"
          }
        >
          <span aria-hidden>⬇</span> {pending ? "Sending…" : label}
          {title && <span className="sr-only">{title}</span>}
          {menu && (
            <span aria-hidden className={`text-muted transition ${open ? "rotate-180" : ""}`}>
              ▾
            </span>
          )}
        </button>

        {open && (
          <div
            role="menu"
            aria-label={`${label} in which quality?`}
            className={`absolute left-0 z-20 ${onPoster ? "bottom-full mb-1" : "top-full mt-1"} min-w-48 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-2xl shadow-black/60`}
          >
            <p className="px-3 pb-1 pt-1.5 text-xs text-muted">{label} in</p>
            {ordered.map((p, i) => (
              <button
                key={p.id}
                role="menuitem"
                name="profileId"
                value={p.id}
                disabled={pending}
                autoFocus={i === 0}
                className="flex w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm whitespace-nowrap transition hover:bg-surface-2 focus:bg-surface-2 focus:outline-none disabled:opacity-50"
              >
                {p.name}
                {p.id === defaultProfileId && <span className="text-xs text-gold">usual</span>}
              </button>
            ))}
          </div>
        )}
      </form>
      {result && (
        <p
          className={`text-xs ${result.ok ? "text-muted" : "text-red-400"} ${
            onPoster ? "rounded bg-black/80 px-1.5 py-0.5" : ""
          }`}
        >
          {result.message}
        </p>
      )}
    </div>
  );
}
