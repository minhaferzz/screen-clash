import { clamp01, seg, CX, CY, hash, pixelCells, PixelPiece, type ExitProps } from "./kit";

/** The slice becomes bricks; a ball bounces off a paddle and breaks them out. */
export function Bricks({ p, movie, sweep, screenAngle, body }: ExitProps) {
  const form = seg(p, 0, 0.1);
  const cells = pixelCells(sweep, screenAngle, 34, 40);
  const size = cells[0]?.size ?? 34;
  const order = [...cells].sort((a, b) => b.gy - a.gy + (hash(a.gx) - hash(b.gx)) * size);
  const step = Math.max(1, Math.ceil(order.length / 9));
  const hits = order.filter((_, i) => i % step === 0);
  const paddleY = Math.max(...cells.map((c) => c.gy), 0) + 70;
  // Waypoints: paddle, two bricks, paddle, two bricks…
  const pts: { x: number; y: number; hit: boolean }[] = [{ x: 0, y: paddleY - 14, hit: false }];
  hits.forEach((h, i) => {
    pts.push({ x: h.gx, y: h.gy, hit: true });
    if (i % 2 === 1)
      pts.push({ x: (h.gx + (hits[i + 1]?.gx ?? 0)) / 2, y: paddleY - 14, hit: false });
  });
  const t0 = 0.12;
  const t1 = 0.84;
  const at = (k: number) => t0 + ((t1 - t0) * k) / (pts.length - 1);
  const breakAt = cells.map((c) => {
    let best = t1;
    pts.forEach((w, k) => {
      if (w.hit && Math.hypot(w.x - c.gx, w.y - c.gy) < size * 1.7) best = Math.min(best, at(k));
    });
    return best;
  });
  const k = Math.min(
    pts.length - 2,
    Math.max(0, Math.floor(((p - t0) / (t1 - t0)) * (pts.length - 1))),
  );
  const f = clamp01((p - at(k)) / (at(k + 1) - at(k)));
  const ball =
    p < t0
      ? pts[0]
      : {
          x: pts[k].x + (pts[k + 1].x - pts[k].x) * f,
          y: pts[k].y + (pts[k + 1].y - pts[k].y) * f,
        };
  const toys = 1 - seg(p, 0.86, 0.96);
  return (
    <g>
      {cells.map((c, i) => {
        const b = seg(p, breakAt[i], breakAt[i] + 0.05);
        if (b >= 1) return null;
        return (
          <PixelPiece
            key={i}
            id={`brick-${movie.movieId}-${i}`}
            cell={c}
            screenAngle={screenAngle}
            body={body}
            motion={`translate(0 ${40 * b})`}
            scale={(1 - 0.14 * form) * (1 + 0.3 * b)}
            opacity={1 - b}
            outline={{ color: "#f5c451", opacity: 0.7 * form, wedge: `wedge-${movie.movieId}` }}
          />
        );
      })}
      {toys > 0 && (
        <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`} opacity={toys}>
          <rect
            x={ball.x * 0.8 - 50}
            y={paddleY}
            width={100}
            height={14}
            rx={3}
            fill="#e8f6ff"
            stroke="#6db7ff"
            strokeWidth={3}
          />
          <rect
            x={ball.x - 9}
            y={ball.y - 9}
            width={18}
            height={18}
            fill="#fff"
            style={{ filter: "drop-shadow(0 0 6px #fff)" }}
          />
        </g>
      )}
    </g>
  );
}
