import { seg, CX, CY, screenFrame, type ExitProps } from "./kit";

/** Screen-space: an anvil drops on the slice and flattens it. */
export function Anvil({ p, screenAngle, body }: ExitProps) {
  const drop = seg(p, 0, 0.3);
  const squash = seg(p, 0.3, 0.4);
  const gone = seg(p, 0.7, 1);
  const anvilY = -420 + 420 * drop * drop;
  const sy = 1 - 0.82 * squash;
  const sx = 1 + 0.35 * squash;
  const dust = seg(p, 0.3, 0.8);
  return (
    <g opacity={1 - gone}>
      <g
        transform={screenFrame(
          screenAngle,
          `translate(${CX} ${CY + 60 * squash}) scale(${sx} ${sy}) translate(${-CX} ${-CY})`,
        )}
      >
        {body}
      </g>
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {/* Shadow grows as it falls */}
        <ellipse cy={70} rx={70 * drop} ry={12 * drop} fill="#000" opacity={0.5 * (1 - squash)} />
        {dust > 0 &&
          dust < 1 &&
          [-1, 1].map((dir) =>
            [0, 1, 2].map((i) => (
              <circle
                key={`${dir}${i}`}
                cx={dir * (40 + dust * (90 + i * 30))}
                cy={55 - i * 12 - dust * 20}
                r={10 + dust * 18 - i * 3}
                fill="#b8ae9c"
                opacity={0.7 * (1 - dust)}
              />
            )),
          )}
        <g transform={`translate(0 ${anvilY + 60 * squash - 40})`}>
          <path
            d="M-70 -30 H55 Q80 -30 92 -18 L60 -10 L40 -10 L40 10 L58 30 L-58 30 L-40 10 L-40 -10 L-70 -10 Z"
            fill="#3a3a44"
            stroke="#16161c"
            strokeWidth={3}
          />
          <path d="M-64 -27 H50" stroke="#6b6b78" strokeWidth={3} />
          <text y={20} textAnchor="middle" fontSize={14} fontWeight={900} fill="#9a9aa8">
            ACME
          </text>
        </g>
      </g>
    </g>
  );
}
