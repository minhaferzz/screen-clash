import { seg, screenFrame, shatterShards, type ExitProps } from "./kit";

export function Shatter({ p, movie, sweep, screenAngle, body, wedge }: ExitProps) {
  const crack = seg(p, 0, 0.15);
  const fly = seg(p, 0.15, 1);
  const shards = shatterShards(sweep);
  return (
    <g opacity={1 - seg(p, 0.7, 1)}>
      {shards.map((sh, i) => {
        const out = 40 + fly * 260;
        const dx = Math.sin(sh.angle) * out * fly;
        const dy = -Math.cos(sh.angle) * out * fly;
        const fall = fly * fly * 420;
        const spin = fly * sh.spin;
        const id = `shard-${movie.movieId}-${i}`;
        return (
          <g
            key={i}
            transform={`${screenFrame(screenAngle, `translate(0 ${fall})`)} translate(${dx} ${dy}) rotate(${spin} ${sh.cx} ${sh.cy})`}
          >
            <clipPath id={id}>
              <path d={sh.d} />
            </clipPath>
            <g clipPath={`url(#${id})`}>{body}</g>
          </g>
        );
      })}
      {fly === 0 && (
        <g>
          <path d={wedge} fill="#fff" opacity={0.5 * (1 - crack)} />
          {shards.map((sh, i) => (
            <path key={i} d={sh.d} fill="none" stroke="#fff" strokeWidth={1.5} opacity={crack} />
          ))}
        </g>
      )}
    </g>
  );
}
