"use client";

import { useRef, useState } from "react";

export type TimelinePoint = { label: string; title: string; value: number; count: number };

const W = 720;
const H = 240;
const PAD = { l: 32, r: 44, t: 16, b: 28 };
const TICKS = [2, 4, 6, 8, 10];

/** Group average per movie night, on one 1–10 axis. Hover for the night. */
export function RatingTimeline({ points }: { points: TimelinePoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  if (points.length === 0) return null;

  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => PAD.t + ih - ((v - 1) / 9) * ih;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join("");
  const area = `${line}L${x(points.length - 1)},${y(1)}L${x(0)},${y(1)}Z`;

  // Label the x axis sparsely: first, last, and roughly every few in between.
  const step = Math.max(1, Math.ceil(points.length / 6));
  const xLabels = points
    .map((p, i) => ({ i, label: p.label }))
    .filter(({ i }) => i === 0 || i === points.length - 1 || i % step === 0)
    .filter(
      ({ i }, k, all) => k === all.length - 1 || points.length - 1 - i >= step / 2 || i === 0,
    );

  const last = points.length - 1;
  const a = active !== null ? points[active] : null;

  function onMove(e: React.PointerEvent) {
    const box = svg.current!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    }
    setActive(best);
  }

  return (
    <div className="relative">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Group average rating per movie night, ${points.length} nights`}
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
      >
        {TICKS.map((t) => (
          <g key={t}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(t)}
              y2={y(t)}
              className="stroke-viz-grid"
              strokeWidth={1}
            />
            <text
              x={PAD.l - 8}
              y={y(t)}
              dy="0.35em"
              textAnchor="end"
              className="fill-muted text-[11px] tabular-nums"
            >
              {t}
            </text>
          </g>
        ))}
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={y(1)}
          y2={y(1)}
          className="stroke-viz-axis"
          strokeWidth={1}
        />
        {xLabels.map(({ i, label }) => (
          <text
            key={i}
            x={x(i)}
            y={H - 8}
            textAnchor={i === 0 && points.length > 1 ? "start" : i === last ? "end" : "middle"}
            className="fill-muted text-[11px]"
          >
            {label}
          </text>
        ))}

        <path d={area} className="fill-viz" fillOpacity={0.1} />
        <path
          d={line}
          className="stroke-viz"
          strokeWidth={2}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {a && (
          <line
            x1={x(active!)}
            x2={x(active!)}
            y1={PAD.t}
            y2={y(1)}
            className="stroke-viz-axis"
            strokeWidth={1}
          />
        )}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(p.value)}
            r={i === active ? 6 : 4}
            className="fill-viz stroke-surface"
            strokeWidth={2}
          />
        ))}
        {/* Direct label on the latest night only */}
        <text
          x={x(last) + 10}
          y={y(points[last].value)}
          dy="0.35em"
          className="fill-foreground text-[12px] font-semibold tabular-nums"
        >
          {points[last].value.toFixed(1)}
        </text>
      </svg>

      {a && (
        <div
          className={`pointer-events-none absolute z-10 w-max max-w-56 -translate-x-1/2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs shadow-xl ${
            // Sit below high points and above low ones, so the dot stays visible.
            a.value > 5.5 ? "translate-y-4" : "-translate-y-[calc(100%+1rem)]"
          }`}
          style={{ left: `${(x(active!) / W) * 100}%`, top: `${(y(a.value) / H) * 100}%` }}
        >
          <p className="text-muted">{a.label}</p>
          <p className="font-semibold">{a.title}</p>
          <p className="tabular-nums">
            {a.value.toFixed(1)} / 10 · {a.count} rating{a.count === 1 ? "" : "s"}
          </p>
        </div>
      )}
    </div>
  );
}
