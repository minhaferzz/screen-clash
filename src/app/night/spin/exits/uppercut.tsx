import {
  seg,
  easeIn,
  easeOut,
  CX,
  CY,
  screenFrame,
  ShardPiece,
  Glove,
  starPath,
  shatterShards,
  type ExitProps,
} from "./kit";

/** A glove swings up from below, launches the slice off the top; it rains back in pieces. */
export function Uppercut({ p, movie, sweep, screenAngle, body }: ExitProps) {
  const swing = seg(p, 0, 0.15);
  const launch = seg(p, 0.15, 0.55);
  const rain = seg(p, 0.55, 1);
  const gloveY = 330 - 290 * easeIn(swing) - 260 * easeOut(seg(p, 0.15, 0.4));
  const star = seg(p, 0.15, 0.32);
  return (
    <g>
      {launch < 1 && (
        <g
          transform={screenFrame(
            screenAngle,
            `translate(0 ${-760 * easeOut(launch)}) rotate(${720 * launch} ${CX} ${CY}) translate(${CX} ${CY}) scale(${1 - 0.3 * launch}) translate(${-CX} ${-CY})`,
          )}
        >
          {body}
        </g>
      )}
      {rain > 0 && (
        <g opacity={1 - seg(p, 0.88, 1)}>
          {shatterShards(sweep).map((sh, i) => (
            <ShardPiece
              key={i}
              id={`upper-${movie.movieId}-${i}`}
              sh={sh}
              body={body}
              transform={`${screenFrame(screenAngle, `translate(${Math.sin(sh.angle * 3 + i) * 160 * rain} ${-700 + 1150 * easeIn(rain)})`)} rotate(${sh.spin * 1.5 * rain} ${sh.cx} ${sh.cy})`}
            />
          ))}
        </g>
      )}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {star > 0 && star < 1 && (
          <path
            d={starPath(30 + 90 * easeOut(star), 0.45)}
            transform="translate(0 20)"
            fill="#ffe36e"
            stroke="#fff"
            strokeWidth={3}
            opacity={1 - star}
          />
        )}
        {p < 0.42 && (
          <g transform={`translate(0 ${gloveY}) scale(1.2)`} opacity={1 - seg(p, 0.32, 0.42)}>
            <Glove fill="#d0202f" shade="#8c0f1c" cuff="#f4f1ea" />
          </g>
        )}
      </g>
    </g>
  );
}
