import Link from "next/link";

export type Bar = { label: string; value: number; href?: string; hint?: string };

/** Ranked horizontal bars, one series: thin marks, value at the tip, hover for detail. */
export function BarList({
  bars,
  unit,
  max: fullScale,
  digits = 0,
}: {
  bars: Bar[];
  unit?: [string, string];
  /** The value a full-width bar stands for, e.g. 10 for scores; default the biggest bar */
  max?: number;
  /** Decimal places to show */
  digits?: number;
}) {
  if (bars.length === 0) return <p className="text-sm text-muted">Not enough data yet.</p>;
  const max = fullScale ?? Math.max(...bars.map((b) => b.value));
  const show = (v: number) => v.toFixed(digits);
  const word = (v: number) => (unit ? ` ${v === 1 ? unit[0] : unit[1]}` : "");

  return (
    <ul className="space-y-1">
      {bars.map((b) => {
        const label = b.href ? (
          <Link href={b.href} className="hover:underline">
            {b.label}
          </Link>
        ) : (
          b.label
        );
        return (
          <li
            key={b.label}
            className="group relative grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded-md py-1 text-sm hover:bg-surface-2"
          >
            <span className="truncate pl-1 text-foreground" title={b.label}>
              {label}
            </span>
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span
                  className="block h-3 rounded-r bg-viz"
                  style={{ width: `${Math.max(2, (b.value / max) * 100)}%` }}
                />
              </span>
              <span className="w-8 tabular-nums text-muted">{show(b.value)}</span>
            </span>
            <span className="pointer-events-none absolute -top-8 left-1/3 z-10 hidden w-max rounded-md border border-border bg-surface-2 px-2 py-1 text-xs shadow-xl group-hover:block">
              {b.label}: {show(b.value)}
              {word(b.value)}
              {b.hint && ` · ${b.hint}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
