"use client";

import { useOptimistic, useState, useTransition } from "react";
import { BALLOT_SIZE, NOMINATIONS_PER_MEMBER, writeInKey, type PoolEntry } from "@/lib/awards-shared";
import { Thumb } from "../shared";
import { nominate, unnominate, writeIn } from "../actions";

type Cat = { id: number; name: string; type: string; entries: PoolEntry[] };
type Change = { catId: number; key: string; on: boolean };

const SHOWN_AT_FIRST = 18;

export function NominateBoard({ categories, mine }: { categories: Cat[]; mine: Record<number, string[]> }) {
  const [catId, setCatId] = useState(categories[0]?.id);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const [picks, apply] = useOptimistic(mine, (state, c: Change) => {
    const cur = state[c.catId] ?? [];
    return { ...state, [c.catId]: c.on ? [...cur.filter((k) => k !== c.key), c.key] : cur.filter((k) => k !== c.key) };
  });

  const cat = categories.find((c) => c.id === catId) ?? categories[0];
  if (!cat) return <p className="text-muted">This awards has no categories.</p>;
  const myKeys = picks[cat.id] ?? [];
  const full = myKeys.length >= NOMINATIONS_PER_MEMBER;

  const run = (change: Change, action: () => Promise<{ error?: string }>) => {
    setError(null);
    start(async () => {
      apply(change);
      const out = await action();
      if (out.error) setError(out.error);
    });
  };
  const toggle = (e: PoolEntry) => {
    const on = !myKeys.includes(e.key);
    if (on && full) {
      setError(`That's ${NOMINATIONS_PER_MEMBER} already: take one back first.`);
      return;
    }
    run({ catId: cat.id, key: e.key, on }, () => (on ? nominate(cat.id, e.key) : unnominate(cat.id, e.key)));
  };
  const addWriteIn = () => {
    const text = draft.trim();
    if (!text) return;
    if (full) {
      setError(`That's ${NOMINATIONS_PER_MEMBER} already: take one back first.`);
      return;
    }
    setDraft("");
    run({ catId: cat.id, key: writeInKey(text), on: true }, () => writeIn(cat.id, text));
  };

  const q = query.trim().toLowerCase();
  const matches = cat.entries.filter((e) => !q || `${e.label} ${e.sub}`.toLowerCase().includes(q));
  // Your picks first, then the pool in watch order.
  const ordered = [...matches.filter((e) => myKeys.includes(e.key)), ...matches.filter((e) => !myKeys.includes(e.key))];
  const shown = showAll || q ? ordered : ordered.slice(0, SHOWN_AT_FIRST);
  const pendingWriteIns = myKeys.filter((k) => k.startsWith("w:") && !cat.entries.some((e) => e.key === k));

  return (
    <section className="grid gap-6 lg:grid-cols-[15rem_1fr]">
      <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Categories">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => (setCatId(c.id), setShowAll(false), setQuery(""), setError(null))}
            aria-current={c.id === cat.id ? "true" : undefined}
            className={`flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm ${
              c.id === cat.id ? "bg-surface-2 text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            <span className="truncate">{c.name}</span>
            <span className={`text-xs ${(picks[c.id] ?? []).length ? "text-gold" : "text-muted"}`}>
              {(picks[c.id] ?? []).length}/{NOMINATIONS_PER_MEMBER}
            </span>
          </button>
        ))}
      </nav>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl tracking-wide text-gold">{cat.name}</h2>
            <p className="text-sm text-muted">
              Nominate up to {NOMINATIONS_PER_MEMBER}. The {BALLOT_SIZE} with the most nominations make the ballot;
              nobody sees the counts.
            </p>
          </div>
          {cat.entries.length > SHOWN_AT_FIRST && (
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              aria-label="Search the pool"
              className="w-48 rounded-md border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-gold"
            />
          )}
        </div>

        {cat.entries.length === 0 && pendingWriteIns.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">
            Nothing to pick from here: write in your nominations below.
          </p>
        )}

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {pendingWriteIns.map((k) => (
            <div key={k} className="relative opacity-70">
              <Thumb n={{ label: k.slice(2), img: null, kind: "writein" }} className="w-full ring-2 ring-gold" />
              <p className="mt-1 truncate text-sm">Saving…</p>
            </div>
          ))}
          {shown.map((e) => {
            const picked = myKeys.includes(e.key);
            return (
              <button
                key={e.key}
                onClick={() => toggle(e)}
                aria-pressed={picked}
                className={`relative text-left transition ${picked ? "" : full ? "opacity-50" : "opacity-90 hover:opacity-100"}`}
              >
                <Thumb n={e} className={`w-full ${picked ? "ring-2 ring-gold" : ""}`} />
                {picked && (
                  <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-gold text-sm font-bold text-black">
                    ✓
                  </span>
                )}
                <p className="mt-1 truncate text-sm font-medium">{e.label}</p>
                <p className="truncate text-xs text-muted">{e.sub}</p>
              </button>
            );
          })}
        </div>
        {!showAll && !q && ordered.length > shown.length && (
          <button onClick={() => setShowAll(true)} className="text-sm text-gold hover:underline">
            Show all {ordered.length} →
          </button>
        )}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addWriteIn();
          }}
        >
          <input
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={cat.type === "movie" ? "Write in something else…" : "Write in someone else…"}
            aria-label="Write-in"
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-gold"
          />
          <button type="submit" className="rounded-md bg-surface-2 px-3 text-sm hover:bg-border">
            Add write-in
          </button>
        </form>
        {error && <p className="text-sm text-marquee">{error}</p>}
      </div>
    </section>
  );
}
