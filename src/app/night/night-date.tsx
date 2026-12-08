"use client";

import { useState, useTransition } from "react";
import { nightTitle } from "@/lib/night-dates";
import { setNightDate } from "./actions";

/** The round's heading: its date, with a quiet control to set or change it. */
export function NightDate({ cycleId, date }: { cycleId: number; date: string | null }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const save = (value: string | null) => {
    setError(null);
    start(async () => {
      const out = await setNightDate(cycleId, value);
      if (out.error) setError(out.error);
    });
  };

  return (
    <div>
      <h1 className="font-display text-[2.6rem] leading-none tracking-wide sm:text-6xl">
        {nightTitle(date)}
      </h1>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
        <label className="relative cursor-pointer hover:text-foreground">
          📅 {date ? "Change the date" : "Set the date"}
          <input
            type="date"
            aria-label="Movie night date"
            value={date ?? ""}
            disabled={pending}
            onChange={(e) => e.target.value && save(e.target.value)}
            onClick={(e) => e.currentTarget.showPicker?.()}
            className="absolute inset-0 cursor-pointer opacity-0 [color-scheme:dark]"
          />
        </label>
        {date && (
          <button
            type="button"
            disabled={pending}
            onClick={() => save(null)}
            className="hover:text-foreground"
          >
            Clear
          </button>
        )}
        {pending && <span>Saving…</span>}
        {error && <span className="text-marquee">{error}</span>}
      </div>
    </div>
  );
}
