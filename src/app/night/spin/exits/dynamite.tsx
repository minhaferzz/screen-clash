import { seg, easeOut, CX, CY, screenFrame, shatterShards, type ExitProps } from "./kit";

/** A stick of TNT, a short fuse, then the whole slice blows apart. */
export function Dynamite({ p, movie, sweep, screenAngle, body, wedge }: ExitProps) {
  const fuse = seg(p, 0, 0.45);
  const boom = seg(p, 0.45, 1);
  const shards = shatterShards(sweep);
  const sparkX = -40 + 40 * fuse;
  const sparkY = -50 + 18 * fuse;
  return (
    <g>
      {boom === 0 ? (
        <g transform={screenFrame(screenAngle, `translate(${Math.sin(p * 90) * 2 * fuse} 0)`)}>
          {body}
        </g>
      ) : (
        <g opacity={1 - seg(boom, 0.5, 1)}>
          {shards.map((sh, i) => {
            const out = 80 + boom * 520;
            const dx = Math.sin(sh.angle) * out * boom;
            const dy = -Math.cos(sh.angle) * out * boom;
            const shardId = `blast-${movie.movieId}-${i}`;
            return (
              <g
                key={i}
                transform={`${screenFrame(screenAngle, `translate(0 ${boom * boom * 300})`)} translate(${dx} ${dy}) rotate(${boom * sh.spin * 1.6} ${sh.cx} ${sh.cy})`}
              >
                <clipPath id={shardId}>
                  <path d={sh.d} />
                </clipPath>
                <g clipPath={`url(#${shardId})`}>
                  {body}
                  <path d={wedge} fill="#1a0d05" opacity={0.55} />
                </g>
              </g>
            );
          })}
        </g>
      )}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {boom === 0 && (
          <g>
            <rect
              x={-14}
              y={-40}
              width={28}
              height={80}
              rx={5}
              fill="#c8102e"
              stroke="#5c0010"
              strokeWidth={2}
            />
            <text
              y={4}
              textAnchor="middle"
              fontSize={13}
              fontWeight={900}
              fill="#fff"
              transform="rotate(-90)"
            >
              TNT
            </text>
            <path
              d={`M0 -40 Q-10 -55 ${sparkX} ${sparkY}`}
              fill="none"
              stroke="#d8c8a0"
              strokeWidth={3}
            />
            <circle
              cx={sparkX}
              cy={sparkY}
              r={6 + 3 * Math.sin(p * 120)}
              fill="#ffe36e"
              style={{ filter: "drop-shadow(0 0 6px #ff9d2e)" }}
            />
          </g>
        )}
        {boom > 0 && (
          <g>
            {/* Smoke */}
            {[0, 1, 2, 3, 4].map((k) => {
              const a = k * 1.3;
              const d = 40 + boom * 90;
              return (
                <circle
                  key={k}
                  cx={Math.cos(a) * d}
                  cy={Math.sin(a) * d - boom * 60}
                  r={30 + boom * 40}
                  fill="#4a4550"
                  opacity={0.5 * seg(boom, 0.1, 0.3) * (1 - seg(boom, 0.5, 1))}
                />
              );
            })}
            {/* Fireball */}
            <circle r={40 + 230 * easeOut(boom)} fill="#ff9d2e" opacity={0.7 * (1 - boom)} />
            <circle r={20 + 150 * easeOut(boom)} fill="#ffe36e" opacity={0.9 * (1 - boom)} />
            <circle r={10 + 70 * easeOut(boom)} fill="#fff" opacity={1 - seg(boom, 0, 0.3)} />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={60 + 30 * seg(boom, 0, 0.15)}
              fontWeight={900}
              fill="#ffe36e"
              stroke="#c8102e"
              strokeWidth={6}
              paintOrder="stroke"
              transform="rotate(-10)"
              opacity={1 - seg(boom, 0.5, 0.8)}
            >
              BOOM!
            </text>
          </g>
        )}
      </g>
    </g>
  );
}
