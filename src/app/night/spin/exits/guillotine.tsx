import { seg, easeIn, CX, CY, screenFrame, type ExitProps } from "./kit";

/** The blade drops across the slice; the two halves fall apart. */
export function Guillotine({ p, movie, screenAngle, body }: ExitProps) {
  const fall = seg(p, 0.1, 0.3);
  const apart = seg(p, 0.32, 1);
  const bladeY = -330 + 330 * easeIn(fall);
  const id = `cut-${movie.movieId}`;
  const half = (top: boolean) => (
    <clipPath id={`${id}-${top ? "t" : "b"}`}>
      <rect
        x={CX - 600}
        y={top ? CY - 600 : CY}
        width={1200}
        height={600}
        transform={`rotate(${-screenAngle} ${CX} ${CY})`}
      />
    </clipPath>
  );
  return (
    <g opacity={1 - seg(p, 0.85, 1)}>
      {half(true)}
      {half(false)}
      {fall < 1 ? (
        body
      ) : (
        <>
          <g
            transform={screenFrame(
              screenAngle,
              `translate(${-120 * apart} ${-40 * apart + 600 * apart * apart}) rotate(${-50 * apart} ${CX} ${CY})`,
            )}
          >
            <g clipPath={`url(#${id}-t)`}>{body}</g>
          </g>
          <g
            transform={screenFrame(
              screenAngle,
              `translate(${60 * apart} ${500 * apart * apart}) rotate(${25 * apart} ${CX} ${CY})`,
            )}
          >
            <g clipPath={`url(#${id}-b)`}>{body}</g>
          </g>
        </>
      )}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {/* Spurt from the cut */}
        {apart > 0 &&
          apart < 0.7 &&
          [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
            const t = seg(apart, k * 0.03, 0.5 + k * 0.03);
            const dir = k % 2 ? 1 : -1;
            return (
              <circle
                key={k}
                cx={dir * (20 + k * 9) * t * 3}
                cy={-60 * t + 160 * t * t}
                r={4 + (k % 3) * 2}
                fill="#b3001b"
                opacity={1 - t}
              />
            );
          })}
        {apart < 0.5 && (
          <g transform={`translate(0 ${bladeY})`} opacity={1 - seg(p, 0.4, 0.55)}>
            <rect x={-130} y={-140} width={260} height={110} fill="#5a3b22" />
            <path
              d="M-130 -30 L130 -30 L130 -6 L-130 22 Z"
              fill="#c9ced8"
              stroke="#6d7381"
              strokeWidth={2}
            />
          </g>
        )}
      </g>
    </g>
  );
}
