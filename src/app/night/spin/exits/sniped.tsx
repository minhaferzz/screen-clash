import { seg, easeOut, CX, CY, screenFrame, type ExitProps } from "./kit";

/** Crosshair locks on, three shots, the slice slumps off. */
export function Sniped({ p, screenAngle, body, wedge }: ExitProps) {
  const aim = seg(p, 0, 0.35);
  const shots = [0.35, 0.43, 0.51];
  const slump = seg(p, 0.62, 1);
  const holes = [
    [-18, -30],
    [22, 8],
    [-6, 38],
  ];
  const flash = shots.some((t) => p >= t && p < t + 0.03);
  return (
    <g opacity={1 - seg(p, 0.85, 1)}>
      <g
        transform={screenFrame(
          screenAngle,
          `translate(0 ${slump * slump * 500}) rotate(${slump * -35} ${CX} ${CY})`,
        )}
      >
        {body}
        {flash && <path d={wedge} fill="#fff" opacity={0.45} />}
        <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
          {holes.map(([x, y], i) => {
            const hit = seg(p, shots[i], shots[i] + 0.04);
            if (hit === 0) return null;
            const drip = seg(p, shots[i] + 0.04, 0.9);
            return (
              <g key={i} transform={`translate(${x} ${y})`}>
                {/* Splatter */}
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const a = k * 1.1 + i;
                  const d = (14 + (k % 3) * 9) * hit;
                  return (
                    <circle
                      key={k}
                      cx={Math.cos(a) * d}
                      cy={Math.sin(a) * d}
                      r={3 + (k % 3) * 2}
                      fill="#b3001b"
                    />
                  );
                })}
                <circle r={13 * hit} fill="#b3001b" opacity={0.85} />
                <rect x={-2} y={0} width={4} height={30 * drip} rx={2} fill="#8c0015" />
                <circle r={6} fill="#0a0a0a" stroke="#3a0008" strokeWidth={2} />
              </g>
            );
          })}
        </g>
      </g>
      {aim < 1 && (
        <g
          transform={`translate(${CX} ${CY}) rotate(${-screenAngle + 90 * (1 - aim)}) scale(${2.2 - 1.2 * easeOut(aim)})`}
          opacity={0.4 + 0.6 * aim}
        >
          <circle r={42} fill="none" stroke="#e8364f" strokeWidth={3} />
          <circle r={4} fill="#e8364f" />
          {[0, 90, 180, 270].map((a) => (
            <line
              key={a}
              x1={0}
              y1={-18}
              x2={0}
              y2={-58}
              stroke="#e8364f"
              strokeWidth={3}
              transform={`rotate(${a})`}
            />
          ))}
        </g>
      )}
    </g>
  );
}
