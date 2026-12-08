/** "Knocked out": the round so far, for the chance games. */
export function KnockoutLog({
  log,
  total,
  connected,
  emptyText,
  liveText,
}: {
  log: { id: number; round: number; title: string }[];
  /** How many can be knocked out (nominees − 1) */
  total: number;
  connected: boolean;
  emptyText: string;
  /** e.g. "Live: everyone sees the same spin" */
  liveText: string;
}) {
  return (
    <section className="card overflow-hidden">
      <header className="flex items-baseline justify-between px-4 pt-3">
        <h2 className="font-display text-xl tracking-wider text-gold">Knocked out</h2>
        <span className="text-xs text-muted">
          {log.length} of {Math.max(total, 0)}
        </span>
      </header>
      {log.length === 0 ? (
        <p className="px-4 pb-3 pt-1 text-muted">{emptyText}</p>
      ) : (
        <ol className="px-2 pb-2 pt-1">
          {log.map((l) => (
            <li key={l.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-semibold tabular-nums text-muted">
                {l.round}
              </span>
              <span
                className="min-w-0 truncate text-muted line-through decoration-marquee/60"
                title={l.title}
              >
                {l.title}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="flex items-center gap-2 border-t border-border px-4 py-2 text-xs text-muted">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
        />
        {connected ? liveText : "Offline: only you see your rounds"}
      </p>
    </section>
  );
}
