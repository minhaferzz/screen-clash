import { RIM, seg, CX, CY, type ExitProps } from "./kit";

export function Burn({ p, sweep, body, wedge, screenAngle }: ExitProps) {
  const heat = seg(p, 0, 0.35);
  const char = seg(p, 0.3, 0.75);
  const gone = seg(p, 0.6, 1);
  const flicker = 0.75 + 0.25 * Math.sin(p * 60);
  return (
    <g>
      <g
        opacity={1 - gone}
        transform={`translate(0 ${-20 * gone}) translate(${CX} ${CY}) scale(${1 - 0.15 * gone}) translate(${-CX} ${-CY})`}
      >
        {body}
        <path d={wedge} fill="#ff7a1a" opacity={0.6 * heat * flicker} />
        <path d={wedge} fill="#120804" opacity={0.85 * char} />
      </g>
      {[0.35, 0.5, 0.62, 0.75, 0.88].map((r, i) => {
        const t = seg(p, 0.05 + i * 0.06, 0.75 + i * 0.05);
        if (t <= 0 || t >= 1) return null;
        const x = Math.sin(i * 2.3) * RIM * 0.12 * (sweep / 60);
        return (
          <g key={i} transform={`translate(${x} ${-RIM * r}) rotate(${-screenAngle})`}>
            <text
              y={-t * 70}
              textAnchor="middle"
              fontSize={26 + t * 18}
              opacity={Math.sin(t * Math.PI)}
            >
              🔥
            </text>
          </g>
        );
      })}
    </g>
  );
}
