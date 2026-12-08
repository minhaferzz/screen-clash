import { RIM, seg, CX, CY, screenFrame, hash, pixelCells, PixelPiece, type ExitProps } from "./kit";

/** RGB split and tearing, then the picture collapses like an old CRT switching off. */
export function Glitch({ p, movie, sweep, screenAngle, body, wedge }: ExitProps) {
  const glitch = seg(p, 0, 0.55);
  const off = seg(p, 0.55, 0.85);
  const dot = seg(p, 0.85, 1);
  const frame = Math.floor(p * 28);
  const split = (6 + 14 * glitch) * (hash(frame) > 0.3 ? 1 : 0.2);
  const bands = pixelCells(sweep, screenAngle, 22, 999, RIM * 2.2);
  const rid = `rgb-r-${movie.movieId}`;
  const cid = `rgb-c-${movie.movieId}`;
  return (
    <g>
      <filter id={rid}>
        <feColorMatrix values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
      </filter>
      <filter id={cid}>
        <feColorMatrix values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" />
      </filter>
      {off === 0 ? (
        <g>
          <g
            transform={screenFrame(screenAngle, `translate(${split} 0)`)}
            filter={`url(#${rid})`}
            opacity={0.7}
          >
            {body}
          </g>
          <g
            transform={screenFrame(screenAngle, `translate(${-split} 0)`)}
            filter={`url(#${cid})`}
            opacity={0.7}
            style={{ mixBlendMode: "screen" }}
          >
            {body}
          </g>
          <g opacity={0.85}>
            {bands.map((c, i) => {
              const tear = hash(i * 3 + frame) > 0.75 ? (hash(i + frame) - 0.5) * 60 * glitch : 0;
              return (
                <PixelPiece
                  key={i}
                  id={`tear-${movie.movieId}-${i}`}
                  cell={c}
                  screenAngle={screenAngle}
                  body={body}
                  motion={`translate(${tear} 0)`}
                />
              );
            })}
          </g>
        </g>
      ) : (
        <g
          transform={screenFrame(
            screenAngle,
            `translate(${CX} ${CY}) scale(${1 - 0.98 * dot} ${1 - 0.985 * off}) translate(${-CX} ${-CY})`,
          )}
          opacity={1 - seg(dot, 0.5, 1)}
        >
          {body}
          <path d={wedge} fill="#fff" opacity={0.9 * off} />
        </g>
      )}
      {off > 0 && (
        <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
          <ellipse
            rx={160 * (1 - dot) + 6}
            ry={4 + 4 * (1 - off)}
            fill="#e8f6ff"
            opacity={0.9 * (1 - dot)}
            style={{ filter: "drop-shadow(0 0 10px #9fd8ff)" }}
          />
        </g>
      )}
    </g>
  );
}
