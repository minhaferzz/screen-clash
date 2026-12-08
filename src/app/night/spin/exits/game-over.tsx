import { seg, CX, CY, hash, pixelCells, PixelPiece, PixelText, type ExitProps } from "./kit";

/** Retro palette, the slice splits into pixels that crumble away, GAME OVER blinks. */
export function GameOver({ p, movie, sweep, screenAngle, body, wedge }: ExitProps) {
  const retro = seg(p, 0, 0.15);
  const split = seg(p, 0.1, 0.3);
  const cells = pixelCells(sweep, screenAngle, 32, 40);
  const fid = `retro-${movie.movieId}`;
  const retroBody = (
    <g filter={retro > 0 ? `url(#${fid})` : undefined}>
      {body}
      <path d={wedge} fill="#3a1d6e" opacity={0.25 * retro} />
    </g>
  );
  return (
    <g>
      <filter id={fid} colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="discrete" tableValues="0 0.33 0.66 1" />
          <feFuncG type="discrete" tableValues="0 0.33 0.66 1" />
          <feFuncB type="discrete" tableValues="0 0.33 0.66 1" />
        </feComponentTransfer>
      </filter>
      {cells.map((c, i) => {
        const at = 0.3 + 0.4 * hash(i);
        const t = seg(p, at, at + 0.25);
        if (t >= 1) return null;
        const jitter = p > 0.25 && t === 0 ? (hash(i + Math.floor(p * 30)) - 0.5) * 4 : 0;
        return (
          <PixelPiece
            key={i}
            id={`px-${movie.movieId}-${i}`}
            cell={c}
            screenAngle={screenAngle}
            body={retroBody}
            motion={`translate(${jitter} ${420 * t * t})`}
            scale={1 - 0.12 * split}
            opacity={1 - t}
          />
        );
      })}
      {p > 0.32 && Math.floor(p * 14) % 2 === 0 && (
        <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
          <PixelText text="GAME OVER" opacity={1 - seg(p, 0.9, 1)} />
        </g>
      )}
    </g>
  );
}
