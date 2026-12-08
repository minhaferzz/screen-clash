import { backdropUrl, posterUrl } from "@/lib/tmdb-images";

export type WheelSlice = {
  movieId: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
};

/** Viewbox size; the wheel scales to its container. */
const SIZE = 560;
const R = SIZE / 2;
const RIM = R - 8; // slice radius, inside the gold rim
const HUB = 44;
const TINTS = ["#5b3fa0", "#a03f6e", "#3f6ea0", "#a07a3f", "#3fa08a", "#a04a3f"];
/** Roughly the visual centre of a slice, used as the pivot when it tumbles away. */
const PIVOT_Y = -RIM * 0.6;

export type Ejecting = {
  movieId: number;
  /** 0 → 1 progress of the throw */
  progress: number;
};

/**
 * Each slice is filled with a still from the movie (TMDB backdrop, poster as fallback),
 * tinted so neighbours stand apart, with the full title fitted along the radius.
 *
 * Slices take a share of the wheel proportional to `weights` (default 1 each), which
 * lets the spinner close the gap smoothly after a movie is thrown out.
 */
export function Wheel({
  movies,
  weights,
  rotation,
  transitionMs = 0,
  ejecting,
  hiddenId,
}: {
  movies: WheelSlice[];
  weights?: number[];
  rotation: number;
  /** CSS transition for rotation changes (the spin); 0 for frame-by-frame updates */
  transitionMs?: number;
  ejecting?: Ejecting | null;
  /** A slice that's gone (already thrown) but still shrinking out of the layout */
  hiddenId?: number | null;
}) {
  const w = movies.map((_, i) => weights?.[i] ?? 1);
  const layout = sliceLayout(movies, w);
  const visible = layout.filter((s) => s.m.movieId !== hiddenId && s.sweep > 0.01);
  const thrown = layout.find((s) => s.m.movieId === ejecting?.movieId);
  const resting = visible.filter((s) => s !== thrown);

  return (
    <svg
      viewBox={`${-R} ${-R} ${SIZE} ${SIZE}`}
      className="w-[min(560px,90vw)] overflow-visible drop-shadow-[0_0_40px_rgba(245,196,81,0.3)]"
      style={{
        transform: `rotate(${rotation}deg)`,
        transition: transitionMs
          ? `transform ${transitionMs}ms cubic-bezier(0.12, 0.8, 0.1, 1)`
          : "none",
      }}
    >
      <defs>
        {/* Each slice is a wedge pointing straight up, rotated into place. */}
        {visible.map((s) => (
          <clipPath key={s.m.movieId} id={`wedge-${s.m.movieId}`}>
            {s.sweep >= 359.9 ? <circle r={RIM} /> : <path d={wedgePath(s.sweep)} />}
          </clipPath>
        ))}
        {/* Darken toward the hub and the rim so titles stay readable over any image. */}
        <radialGradient id="wheel-shade" cx="0" cy="0" r={RIM} gradientUnits="userSpaceOnUse">
          <stop offset="0.15" stopColor="#000" stopOpacity="0.75" />
          <stop offset="0.55" stopColor="#000" stopOpacity="0.25" />
          <stop offset="1" stopColor="#000" stopOpacity="0.6" />
        </radialGradient>
      </defs>

      <circle r={R - 2} fill="#0b0a0f" stroke="#f5c451" strokeWidth={6} />

      {resting.map((s) => (
        <g key={s.m.movieId} transform={`rotate(${s.mid})`}>
          <SliceBody movie={s.m} sweep={s.sweep} flip={onLeft(s.mid + rotation)} />
        </g>
      ))}

      {/* Gold dividers between slices */}
      {visible.length > 1 &&
        visible.map((s) => (
          <line
            key={`d${s.m.movieId}`}
            x1={0}
            y1={-HUB}
            x2={0}
            y2={-RIM}
            stroke="#f5c451"
            strokeWidth={2}
            opacity={0.8}
            transform={`rotate(${s.start})`}
          />
        ))}
      {thrown && (
        <line
          x1={0}
          y1={-HUB}
          x2={0}
          y2={-RIM}
          stroke="#f5c451"
          strokeWidth={2}
          opacity={0.8}
          transform={`rotate(${thrown.start + thrown.sweep})`}
        />
      )}

      <circle r={HUB} fill="#0b0a0f" stroke="#f5c451" strokeWidth={4} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={34}>
        🎬
      </text>

      {/* The thrown slice is drawn last so it flies over everything. */}
      {thrown && ejecting && (
        <g transform={`rotate(${thrown.mid})`}>
          <g
            transform={throwTransform(ejecting.progress)}
            opacity={throwOpacity(ejecting.progress)}
          >
            <SliceBody movie={thrown.m} sweep={thrown.sweep} flip={onLeft(thrown.mid + rotation)} />
            {/* Red flash while it shakes loose */}
            <path
              d={wedgePath(thrown.sweep)}
              fill="none"
              stroke="#e8364f"
              strokeWidth={6}
              opacity={Math.max(0, 1 - ejecting.progress / 0.25)}
            />
          </g>
        </g>
      )}
    </svg>
  );
}

/** Start / sweep / middle angle (degrees clockwise from top) for each slice. */
function sliceLayout(movies: WheelSlice[], weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  const out: { m: WheelSlice; start: number; sweep: number; mid: number }[] = [];
  let start = 0;
  movies.forEach((m, i) => {
    const sweep = total > 0 ? (360 * weights[i]) / total : 0;
    out.push({ m, start, sweep, mid: start + sweep / 2 });
    start += sweep;
  });
  return out;
}

/** Is this angle (degrees clockwise from top, on screen) on the wheel's left half? */
function onLeft(deg: number) {
  return ((deg % 360) + 360) % 360 > 180;
}

function SliceBody({ movie, sweep, flip }: { movie: WheelSlice; sweep: number; flip: boolean }) {
  const box = imageBox(sweep);
  const img = backdropUrl(movie.backdropPath, "w780") ?? posterUrl(movie.posterPath, "w500");
  const label = fitTitle(movie.title, sweep);
  return (
    <>
      <g clipPath={`url(#wedge-${movie.movieId})`}>
        <rect x={-RIM} y={-RIM} width={RIM * 2} height={RIM * 2} fill="#1f1c28" />
        {img && (
          <image
            href={img}
            x={box.x}
            y={box.y}
            width={box.w}
            height={box.h}
            preserveAspectRatio="xMidYMid slice"
          />
        )}
        <rect
          x={-RIM}
          y={-RIM}
          width={RIM * 2}
          height={RIM * 2}
          fill={TINTS[movie.movieId % TINTS.length]}
          opacity={0.28}
        />
        <rect x={-RIM} y={-RIM} width={RIM * 2} height={RIM * 2} fill="url(#wheel-shade)" />
      </g>
      {sweep >= 8 && <SliceLabel label={label} flip={flip} />}
    </>
  );
}

/**
 * Labels run outward along the slice (straight up in the slice's own coordinates),
 * flipped on the left half of the screen so they never read upside down.
 */
function SliceLabel({ label, flip }: { label: ReturnType<typeof fitTitle>; flip: boolean }) {
  return (
    <g transform={`translate(0 ${-label.center}) rotate(${flip ? 90 : -90})`}>
      <text
        textAnchor="middle"
        fill="#fff"
        fontSize={label.fontSize}
        fontWeight={700}
        stroke="#000"
        strokeWidth={label.fontSize / 5}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {label.lines.map((line, j) => (
          <tspan
            key={j}
            x={0}
            dy={j === 0 ? `${-((label.lines.length - 1) * 1.1) / 2 + 0.35}em` : "1.1em"}
          >
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

/**
 * The throw, in the slice's own coordinates (outward = up): a short shake, then it
 * launches outward, tumbling and growing slightly as it flies off.
 */
function throwTransform(p: number) {
  const shakeEnd = 0.22;
  if (p < shakeEnd) {
    const q = p / shakeEnd;
    const x = Math.sin(q * Math.PI * 7) * 6 * (1 - q * 0.5);
    const lift = -8 * q; // pops loose
    return `translate(${x} ${lift})`;
  }
  const q = (p - shakeEnd) / (1 - shakeEnd);
  const e = q * q; // accelerate away
  const distance = 8 + e * 950;
  const spin = e * 420;
  const scale = 1 + e * 0.35;
  return `translate(0 ${-distance}) rotate(${spin} 0 ${PIVOT_Y}) translate(0 ${PIVOT_Y}) scale(${scale}) translate(0 ${-PIVOT_Y})`;
}

function throwOpacity(p: number) {
  return p < 0.6 ? 1 : Math.max(0, 1 - (p - 0.6) / 0.4);
}

/** Wedge of `theta` degrees centred on straight up (−y), from the centre to the rim. */
function wedgePath(theta: number) {
  const half = ((theta / 2) * Math.PI) / 180;
  const x = RIM * Math.sin(half);
  const y = -RIM * Math.cos(half);
  const large = theta > 180 ? 1 : 0;
  return `M0 0 L${-x} ${y} A${RIM} ${RIM} 0 ${large} 1 ${x} ${y} Z`;
}

/** Smallest upright box covering the wedge, so the image fills it. */
function imageBox(theta: number) {
  if (theta >= 180) {
    const h = theta >= 360 ? RIM * 2 : RIM * (1 - Math.cos((theta / 2) * (Math.PI / 180)));
    return { x: -RIM, y: -RIM, w: RIM * 2, h: Math.max(h, RIM) };
  }
  const half = ((theta / 2) * Math.PI) / 180;
  const w = 2 * RIM * Math.sin(half);
  return { x: -w / 2, y: -RIM, w, h: RIM };
}

/**
 * Pick a font size and up to three lines so the whole title fits in the slice:
 * along the radius (between hub and rim) and across the slice's width.
 */
function fitTitle(title: string, theta: number) {
  const pad = 14;
  const outer = RIM - pad; // labels hug the rim, where the slice is widest
  const length = outer - HUB - pad; // most room along the radius
  const charWidth = 0.58; // average glyph width / font size for bold sans
  const lineHeight = 1.1;
  const maxFont = 24;
  // How wide the slice is per unit of radius (capped for very wide slices).
  const widthPerRadius = theta >= 180 ? 2 : 2 * Math.sin(((theta / 2) * Math.PI) / 180);
  const usable = 0.85; // keep clear of the dividers

  let best = { lines: [title], fontSize: 0, textLength: 0 };
  for (let k = 1; k <= 3; k++) {
    const lines = splitBalanced(title, k);
    if (lines.length < k) break;
    const longest = Math.max(...lines.map((l) => l.length));
    const byLength = length / (charWidth * longest);
    // The text's inner end sits at radius `outer - textLength`, where the slice is narrowest.
    // Need: k·lineHeight·fs ≤ usable·widthPerRadius·(outer − charWidth·longest·fs)
    const w = usable * widthPerRadius;
    const byAcross = (w * outer) / (k * lineHeight + w * charWidth * longest);
    const fontSize = Math.min(maxFont, byLength, byAcross);
    if (fontSize > best.fontSize) {
      best = { lines, fontSize, textLength: charWidth * longest * fontSize };
    }
    if (fontSize >= 16) break; // comfortably readable; prefer fewer lines
  }
  const fontSize = Math.max(9, Math.floor(best.fontSize));
  const textLength = charWidth * Math.max(...best.lines.map((l) => l.length)) * fontSize;
  const center = Math.max(HUB + pad + textLength / 2, outer - textLength / 2);
  return { lines: best.lines, fontSize, center };
}

/** Split into k lines of roughly equal length, breaking only at spaces. */
function splitBalanced(text: string, k: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (k <= 1 || words.length < k) return k <= 1 ? [text] : [];
  const target = text.length / k;
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    const remainingSlots = k - lines.length - 1;
    if (current && next.length > target && remainingSlots > 0) {
      // Break before this word if that's closer to the target length.
      if (Math.abs(current.length - target) <= Math.abs(next.length - target)) {
        lines.push(current);
        current = w;
        continue;
      }
      lines.push(next);
      current = "";
      continue;
    }
    current = next;
  }
  if (current) lines.push(current);
  return lines;
}
