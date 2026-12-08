import { RIM, seg, CX, CY, type ExitProps } from "./kit";

export function Projector({ p, body, clip }: ExitProps) {
  const tint = seg(p, 0, 0.3);
  const hole = seg(p, 0.1, 0.8);
  const gone = seg(p, 0.75, 1);
  const wobble = Math.sin(p * 40) * 4 * tint;
  return (
    <g opacity={1 - gone} transform={`skewX(${wobble})`}>
      {body}
      <g clipPath={clip}>
        <rect
          x={-RIM}
          y={-RIM}
          width={RIM * 2}
          height={RIM * 2}
          fill="#c46a1b"
          opacity={0.4 * tint * (0.7 + 0.3 * Math.sin(p * 50))}
        />
        {hole > 0 && (
          <g>
            <circle
              cx={CX + 6}
              cy={CY}
              r={RIM * 0.95 * hole + 10}
              fill="none"
              stroke="#ffb347"
              strokeWidth={22}
              opacity={0.35}
            />
            <circle
              cx={CX + 6}
              cy={CY}
              r={RIM * 0.95 * hole}
              fill="#050302"
              stroke="#ff9d2e"
              strokeWidth={6}
            />
          </g>
        )}
      </g>
    </g>
  );
}
