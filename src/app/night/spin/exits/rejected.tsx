import { seg, CX, CY, screenFrame, type ExitProps } from "./kit";

export function Rejected({ p, screenAngle, body, wedge }: ExitProps) {
  const slam = seg(p, 0, 0.12);
  const fall = seg(p, 0.55, 1);
  const shake = p > 0.12 && p < 0.3 ? Math.sin(p * 120) * 5 * (1 - seg(p, 0.12, 0.3)) : 0;
  const stampScale = 2.6 - 1.6 * slam;
  return (
    <g
      transform={screenFrame(
        screenAngle,
        `translate(${shake} ${fall * fall * 650}) rotate(${fall * 25} ${CX} ${CY})`,
      )}
      opacity={1 - seg(p, 0.85, 1)}
    >
      {body}
      <path d={wedge} fill="#555" opacity={0.55 * slam} style={{ mixBlendMode: "saturation" }} />
      <g
        transform={`translate(${CX} ${CY}) rotate(${-screenAngle - 14}) scale(${stampScale})`}
        opacity={slam}
      >
        <rect
          x={-96}
          y={-26}
          width={192}
          height={52}
          rx={6}
          fill="none"
          stroke="#e8364f"
          strokeWidth={6}
        />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={34}
          fontWeight={900}
          fill="#e8364f"
          letterSpacing={3}
        >
          REJECTED
        </text>
      </g>
    </g>
  );
}
