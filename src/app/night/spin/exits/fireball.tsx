import { seg, easeIn, easeOut, CX, CY, screenFrame, type ExitProps } from "./kit";

/** A fireball streaks in from the left; the slice is blasted to ash and embers. */
export function Fireball({ p, screenAngle, body, wedge }: ExitProps) {
  const travel = seg(p, 0, 0.35);
  const hit = seg(p, 0.35, 0.45);
  const scorch = seg(p, 0.35, 0.7);
  const ash = seg(p, 0.55, 1);
  const fx = -560 + 560 * easeIn(travel);
  const fy = -60 * (1 - travel);
  const flicker = 0.75 + 0.25 * Math.sin(p * 70);
  return (
    <g>
      {ash < 1 && (
        <g
          opacity={1 - ash}
          transform={screenFrame(
            screenAngle,
            `translate(${50 * easeOut(hit)} ${-30 * ash}) translate(${CX} ${CY}) scale(${1 - 0.45 * ash}) translate(${-CX} ${-CY})`,
          )}
        >
          {body}
          <path d={wedge} fill="#ff7a1a" opacity={0.55 * scorch * (1 - ash) * flicker} />
          <path d={wedge} fill="#1a0c05" opacity={0.85 * scorch} />
          <path d={wedge} fill="#8a8580" opacity={0.6 * ash} />
        </g>
      )}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {travel < 1 && (
          <g transform={`translate(${fx} ${fy})`}>
            {[5, 4, 3, 2, 1].map((k) => (
              <circle
                key={k}
                cx={-k * 26}
                cy={Math.sin(p * 50 + k) * 6}
                r={34 - k * 5}
                fill={k > 2 ? "#ff7a1a" : "#ffb020"}
                opacity={0.65 - k * 0.1}
              />
            ))}
            <circle r={40} fill="#ff7a1a" style={{ filter: "drop-shadow(0 0 16px #ff9d2e)" }} />
            <circle r={26} cx={6} fill="#ffe36e" />
            <circle r={12} cx={10} fill="#fff" />
          </g>
        )}
        {hit > 0 && hit < 1 && (
          <circle r={40 + 160 * easeOut(hit)} fill="#ffe36e" opacity={0.8 * (1 - hit)} />
        )}
        {scorch > 0 &&
          Array.from({ length: 12 }, (_, i) => {
            const t = seg(p, 0.38 + (i % 6) * 0.04, 0.85 + (i % 4) * 0.04);
            if (t <= 0 || t >= 1) return null;
            return (
              <circle
                key={i}
                cx={Math.sin(i * 2.1) * 70 + Math.sin(t * 9 + i) * 14}
                cy={30 - t * (160 + (i % 3) * 50)}
                r={3 + (i % 3)}
                fill={i % 2 ? "#ffb020" : "#ff5a1a"}
                opacity={1 - t}
              />
            );
          })}
      </g>
    </g>
  );
}
