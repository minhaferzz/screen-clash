import { seg, CX, CY, screenFrame, type ExitProps } from "./kit";

export function Trapdoor({ p, screenAngle, body }: ExitProps) {
  const open = seg(p, 0, 0.2);
  const drop = seg(p, 0.15, 0.85);
  const close = seg(p, 0.85, 1);
  const holeScale = open * (1 - close);
  const s = 1 - drop;
  return (
    <g>
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        <ellipse
          cy={40}
          rx={90 * holeScale}
          ry={26 * holeScale}
          fill="#000"
          stroke="#3a3547"
          strokeWidth={3}
        />
      </g>
      {drop < 1 && (
        <g
          transform={screenFrame(
            screenAngle,
            `translate(0 ${drop * 40}) translate(${CX} ${CY}) scale(${Math.max(0.01, s)}) translate(${-CX} ${-CY})`,
          )}
        >
          {body}
        </g>
      )}
    </g>
  );
}
