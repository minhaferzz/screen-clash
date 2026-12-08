import { RIM, seg, CX, CY, screenFrame, ShardPiece, shatterShards, type ExitProps } from "./kit";

/** Frost creeps over the slice, it cracks, then bursts into ice. */
export function Freeze({ p, movie, sweep, screenAngle, body, wedge }: ExitProps) {
  const frost = seg(p, 0, 0.4);
  const crack = seg(p, 0.4, 0.5);
  const burst = seg(p, 0.5, 1);
  const ice = (
    <>
      <path d={wedge} fill="#a8dcff" opacity={0.6 * frost} />
      <path
        d={wedge}
        fill="none"
        stroke="#eaf7ff"
        strokeWidth={10 * frost}
        strokeLinejoin="round"
        opacity={0.8}
      />
    </>
  );
  const cracks = [-0.5, -0.15, 0.2, 0.45].map((f, i) => {
    const a = ((f * sweep) / 180) * Math.PI;
    const r = RIM * (0.55 + 0.1 * (i % 3));
    return `M${CX} ${CY} L${CX + Math.sin(a) * 40} ${CY - 20 + (i % 2) * 30} L${Math.sin(a) * r} ${-Math.cos(a) * r}`;
  });
  if (burst === 0) {
    return (
      <g transform={screenFrame(screenAngle, `translate(${Math.sin(p * 120) * 2 * crack} 0)`)}>
        {body}
        {ice}
        {crack > 0 &&
          cracks.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="#fff"
              strokeWidth={3}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - crack}
            />
          ))}
      </g>
    );
  }
  return (
    <g opacity={1 - seg(burst, 0.6, 1)}>
      {shatterShards(sweep).map((sh, i) => {
        const out = 60 + burst * 300;
        return (
          <ShardPiece
            key={i}
            id={`ice-${movie.movieId}-${i}`}
            sh={sh}
            body={
              <>
                {body}
                {ice}
              </>
            }
            transform={`${screenFrame(screenAngle, `translate(0 ${burst * burst * 380})`)} translate(${Math.sin(sh.angle) * out * burst} ${-Math.cos(sh.angle) * out * burst}) rotate(${burst * sh.spin} ${sh.cx} ${sh.cy})`}
          />
        );
      })}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = i * 0.63 + 0.3;
          const d = 40 + burst * (180 + (i % 3) * 60);
          return (
            <rect
              key={i}
              x={-9}
              y={-9}
              width={18}
              height={18}
              rx={3}
              fill="#d6f0ff"
              stroke="#7cc4f0"
              strokeWidth={2}
              transform={`translate(${Math.cos(a) * d} ${Math.sin(a) * d * 0.6 - 60 * burst + 420 * burst * burst}) rotate(${burst * 400 + i * 30})`}
            />
          );
        })}
      </g>
    </g>
  );
}
