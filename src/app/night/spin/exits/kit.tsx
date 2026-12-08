import type { WheelSlice } from "../wheel";

/**
 * Shared kit for the knockout exits: wheel geometry, timing helpers and reusable pieces.
 * Each exit draws in its slice's own coordinates: the wedge points straight up (−y) from
 * the wheel's centre, and `screenFrame` lets it move things in screen orientation.
 */

/** Viewbox size; the wheel scales to its container. */
export const SIZE = 560;
export const R = SIZE / 2;
export const RIM = R - 8; // slice radius, inside the gold rim
export const HUB = 44;
/** Roughly the visual centre of a slice, used as the pivot when it tumbles away. */
export const PIVOT_Y = -RIM * 0.6;

/** What every exit is handed. */
export type ExitProps = {
  /** 0 → 1 progress through the exit */
  p: number;
  movie: WheelSlice;
  /** The slice's width in degrees */
  sweep: number;
  /** Where the slice's middle sits on screen, degrees clockwise from the top */
  screenAngle: number;
  /** Whether the slice is on the left half (its label reads the other way) */
  flip: boolean;
  /** The slice itself: image, tint and title, ready to transform or clip */
  body: React.ReactNode;
  /** SVG path of the slice's wedge */
  wedge: string;
  /** clip-path url for the slice's wedge */
  clip: string;
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Progress through the window [a, b] of p, clamped to 0..1. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const easeIn = (t: number) => t * t;
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
export const CX = 0;
export const CY = PIVOT_Y;

/**
 * Wrap content so `inner` transforms happen in screen orientation (down is down)
 * around the slice's centre, whatever angle the slice is sitting at.
 */
export function screenFrame(screenAngle: number, inner: string) {
  return `rotate(${-screenAngle} ${CX} ${CY}) ${inner} rotate(${screenAngle} ${CX} ${CY})`;
}

/** A cheap deterministic 0..1 noise, so frames don't flicker randomly between renders. */
export function hash(n: number) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export type PixelCell = { gx: number; gy: number; size: number; w: number };

/**
 * A screen-aligned grid over the slice: cell centres as offsets from the slice's centre in
 * screen orientation, keeping only cells that touch the wedge. `w` widens cells (bands).
 */
export function pixelCells(
  sweep: number,
  screenAngle: number,
  minSize: number,
  maxCells: number,
  w?: number,
) {
  const area = (sweep / 360) * Math.PI * RIM * RIM;
  const size = Math.max(minSize, Math.sqrt(area / maxCells));
  const width = w ?? size;
  const rad = (-screenAngle * Math.PI) / 180;
  const out: PixelCell[] = [];
  const reach = Math.ceil(RIM / size);
  const cols = w ? 0 : reach;
  for (let iy = -reach; iy <= reach; iy++) {
    for (let ix = -cols; ix <= cols; ix++) {
      const gx = ix * size;
      const gy = iy * size;
      if (w) {
        out.push({ gx, gy, size, w: width });
        continue;
      }
      // Back into the slice's own coordinates to test against the wedge.
      const lx = CX + gx * Math.cos(rad) - gy * Math.sin(rad);
      const ly = CY + gx * Math.sin(rad) + gy * Math.cos(rad);
      const r = Math.hypot(lx, ly);
      const ang = (Math.atan2(lx, -ly) * 180) / Math.PI;
      const margin = r > 1 ? (Math.asin(Math.min(1, (size * 0.71) / r)) * 180) / Math.PI : 180;
      if (r < RIM + size * 0.71 && Math.abs(ang) < sweep / 2 + margin)
        out.push({ gx, gy, size, w: width });
    }
  }
  return out;
}

/** One screen-aligned cell of the slice, with its own motion in screen orientation. */
export function PixelPiece({
  id,
  cell,
  screenAngle,
  body,
  motion = "",
  scale = 1,
  opacity = 1,
  outline,
}: {
  id: string;
  cell: PixelCell;
  screenAngle: number;
  body: React.ReactNode;
  motion?: string;
  scale?: number;
  opacity?: number;
  /** A brick edge, clipped to the slice's wedge */
  outline?: { color: string; opacity: number; wedge: string };
}) {
  const x = CX + cell.gx;
  const y = CY + cell.gy;
  return (
    <g
      opacity={opacity}
      transform={screenFrame(
        screenAngle,
        `${motion} translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`,
      )}
    >
      {/* clipPath can't hold a <g>, so the rect carries the rotation itself. */}
      <clipPath id={id}>
        <rect
          x={x - cell.w / 2}
          y={y - cell.size / 2}
          width={cell.w}
          height={cell.size}
          transform={`rotate(${-screenAngle} ${CX} ${CY})`}
        />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {body}
        {outline && (
          <g clipPath={`url(#${outline.wedge})`}>
            <g transform={`rotate(${-screenAngle} ${CX} ${CY})`}>
              <rect
                x={x - cell.w / 2 + 1}
                y={y - cell.size / 2 + 1}
                width={cell.w - 2}
                height={cell.size - 2}
                fill="none"
                stroke={outline.color}
                strokeWidth={3}
                opacity={outline.opacity}
              />
            </g>
          </g>
        )}
      </g>
    </g>
  );
}

/** Chunky blinking arcade text, centred on the origin. */
export function PixelText({ text, opacity = 1 }: { text: string; opacity?: number }) {
  return (
    <text
      textAnchor="middle"
      dominantBaseline="central"
      fontFamily="ui-monospace, monospace"
      fontWeight={900}
      fontSize={46}
      letterSpacing={4}
      fill="#fff"
      stroke="#e8364f"
      strokeWidth={8}
      paintOrder="stroke"
      opacity={opacity}
    >
      {text}
    </text>
  );
}

/** One piece of a broken slice, clipped from its body. */
export function ShardPiece({
  id,
  sh,
  body,
  transform,
}: {
  id: string;
  sh: ReturnType<typeof shatterShards>[number];
  body: React.ReactNode;
  transform: string;
}) {
  return (
    <g transform={transform}>
      <clipPath id={id}>
        <path d={sh.d} />
      </clipPath>
      <g clipPath={`url(#${id})`}>{body}</g>
    </g>
  );
}

/** A fist, knuckles at the top (y = 0), wrist hanging down. */
export function Glove({ fill, shade, cuff }: { fill: string; shade: string; cuff: string }) {
  return (
    <g stroke={shade} strokeWidth={3} strokeLinejoin="round">
      <rect x={-40} y={82} width={80} height={56} rx={6} fill={cuff} />
      <path d="M-46 45 Q-50 0 -8 0 L14 0 Q50 0 50 42 L48 90 L-44 90 Z" fill={fill} />
      <ellipse cx={-44} cy={58} rx={13} ry={24} fill={fill} />
      <path d="M-30 24 Q0 14 32 24" fill="none" />
      <path d="M-22 6 Q-10 -2 2 6 M6 6 Q18 -2 30 8" fill="none" opacity={0.6} />
    </g>
  );
}

/** A spiky impact star centred on the origin. */
export function starPath(r: number, inner: number, points = 8) {
  const pts = Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * inner : r;
    return `${(Math.sin(a) * rr).toFixed(1)} ${(-Math.cos(a) * rr).toFixed(1)}`;
  });
  return `M${pts.join(" L")} Z`;
}

/** Break a wedge into a few glass shards: angular columns × radial bands. */
export function shatterShards(theta: number) {
  const cols = theta > 50 ? 3 : 2;
  const bands = [HUB, RIM * 0.55, RIM];
  const out: { d: string; angle: number; cx: number; cy: number; spin: number }[] = [];
  for (let c = 0; c < cols; c++) {
    const a0 = -theta / 2 + (theta * c) / cols;
    const a1 = a0 + theta / cols;
    for (let b = 0; b < bands.length - 1; b++) {
      const r0 = b === 0 ? 0 : bands[b];
      const r1 = bands[b + 1];
      const pt = (r: number, a: number) => {
        const rad = (a * Math.PI) / 180;
        return [r * Math.sin(rad), -r * Math.cos(rad)] as const;
      };
      const [x0, y0] = pt(r0, a0);
      const [x1, y1] = pt(r1, a0);
      const [x2, y2] = pt(r1, a1);
      const [x3, y3] = pt(r0, a1);
      const mid = (a0 + a1) / 2;
      const [cx, cy] = pt((r0 + r1) / 2, mid);
      out.push({
        d: `M${x0} ${y0} L${x1} ${y1} A${r1} ${r1} 0 0 1 ${x2} ${y2} L${x3} ${y3} ${r0 > 0 ? `A${r0} ${r0} 0 0 0 ${x0} ${y0}` : ""} Z`,
        angle: (mid * Math.PI) / 180,
        cx,
        cy,
        spin: (c + b) % 2 ? 260 : -220,
      });
    }
  }
  return out;
}

/** Wedge of `theta` degrees centred on straight up (−y), from the centre to the rim. */
export function wedgePath(theta: number) {
  const half = ((theta / 2) * Math.PI) / 180;
  const x = RIM * Math.sin(half);
  const y = -RIM * Math.cos(half);
  const large = theta > 180 ? 1 : 0;
  return `M0 0 L${-x} ${y} A${RIM} ${RIM} 0 ${large} 1 ${x} ${y} Z`;
}
