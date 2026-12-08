import {
  seg,
  easeIn,
  easeOut,
  CX,
  CY,
  screenFrame,
  hash,
  pixelCells,
  PixelPiece,
  type ExitProps,
} from "./kit";

/** A pixel spaceship flies in, fires three bolts, the slice blows apart into pixels. */
export function ShotDown({ p, movie, sweep, screenAngle, body, wedge }: ExitProps) {
  const arrive = seg(p, 0, 0.15);
  const shots = [0.18, 0.26, 0.34];
  const boom = seg(p, 0.45, 1);
  const shipY = 420 - 230 * easeOut(arrive) + 600 * easeIn(seg(p, 0.75, 1));
  const flash = shots.some((t) => p >= t + 0.06 && p < t + 0.09);
  const cells = pixelCells(sweep, screenAngle, 28, 45);
  return (
    <g>
      {boom === 0 ? (
        <g transform={screenFrame(screenAngle, `translate(0 ${flash ? -6 : 0})`)}>
          {body}
          {flash && <path d={wedge} fill="#fff" opacity={0.6} />}
        </g>
      ) : (
        <g opacity={1 - seg(boom, 0.55, 1)}>
          {cells.map((c, i) => {
            const len = Math.hypot(c.gx, c.gy) || 1;
            const d = boom * (260 + 220 * hash(i));
            return (
              <PixelPiece
                key={i}
                id={`blast-px-${movie.movieId}-${i}`}
                cell={c}
                screenAngle={screenAngle}
                body={body}
                motion={`translate(${(c.gx / len) * d} ${(c.gy / len) * d + 200 * boom * boom})`}
                scale={1 - 0.4 * boom}
              />
            );
          })}
        </g>
      )}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {shots.map((t, i) => {
          const f = seg(p, t, t + 0.06);
          if (f <= 0 || f >= 1) return null;
          return (
            <rect
              key={i}
              x={-3}
              y={shipY - 30 - (shipY - 30) * f}
              width={6}
              height={26}
              fill="#7dffb0"
              style={{ filter: "drop-shadow(0 0 6px #7dffb0)" }}
            />
          );
        })}
        {boom > 0 && boom < 0.6 && (
          <g>
            {Array.from({ length: 14 }, (_, i) => {
              const a = i * 0.45;
              const d = 30 + 170 * easeOut(boom);
              return (
                <rect
                  key={i}
                  x={Math.cos(a) * d * (0.5 + hash(i))}
                  y={Math.sin(a) * d * (0.5 + hash(i + 7))}
                  width={14}
                  height={14}
                  fill={i % 3 ? "#ffb020" : "#ffe36e"}
                  opacity={1 - boom / 0.6}
                />
              );
            })}
          </g>
        )}
        {boom > 0 && (
          <text
            y={-40 - 90 * boom}
            textAnchor="middle"
            fontFamily="ui-monospace, monospace"
            fontWeight={900}
            fontSize={38}
            fill="#ffe36e"
            stroke="#000"
            strokeWidth={5}
            paintOrder="stroke"
            opacity={1 - seg(boom, 0.6, 1)}
          >
            +1000
          </text>
        )}
        {shipY < 700 && (
          <g transform={`translate(0 ${shipY}) scale(6)`}>
            <PixelShip />
          </g>
        )}
      </g>
    </g>
  );
}

/** A tiny pixel-art ship (one unit = one pixel), nose up, centred on the origin. */
function PixelShip() {
  const rows = ["...#...", "..###..", "..#.#..", ".#####.", "##.#.##", "#..#..#"];
  return (
    <g transform="translate(-3.5 -3)" shapeRendering="crispEdges">
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) =>
          ch === "#" ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width={1.02}
              height={1.02}
              fill={y < 3 ? "#7dffb0" : "#6db7ff"}
            />
          ) : null,
        ),
      )}
    </g>
  );
}
