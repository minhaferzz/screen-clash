import { seg, easeIn, easeOut, CX, CY, screenFrame, type ExitProps } from "./kit";

/** A UFO drops in, beams the slice up, and zips off with it. */
export function Abducted({ p, screenAngle, body, wedge }: ExitProps) {
  const arrive = seg(p, 0, 0.2);
  const lift = seg(p, 0.22, 0.82);
  const leave = seg(p, 0.82, 1);
  const ufoY = -260 + 110 * easeOut(arrive) - 300 * leave * leave;
  const ufoX = 340 * leave * leave;
  const beamOn = arrive >= 1 && leave === 0;
  const s = 1 - 0.85 * lift;
  return (
    <g>
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {beamOn && (
          <path
            d={`M-22 ${ufoY + 12} L22 ${ufoY + 12} L95 70 L-95 70 Z`}
            fill="#7dffb0"
            opacity={0.22 + 0.08 * Math.sin(p * 70)}
          />
        )}
      </g>
      {lift < 1 && (
        <g
          transform={screenFrame(
            screenAngle,
            `translate(${Math.sin(p * 40) * 6 * lift} ${(ufoY + 40) * easeIn(lift)}) translate(${CX} ${CY}) rotate(${lift * 30}) scale(${s}) translate(${-CX} ${-CY})`,
          )}
        >
          {body}
          <path d={wedge} fill="#7dffb0" opacity={0.25 * lift} />
        </g>
      )}
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle}) translate(${ufoX} ${ufoY})`}>
        <ellipse cx={0} cy={-10} rx={30} ry={22} fill="#9fd8ff" opacity={0.85} />
        <ellipse cx={0} cy={4} rx={78} ry={20} fill="#8a8fa3" stroke="#3c4050" strokeWidth={3} />
        {[-48, -16, 16, 48].map((x, i) => (
          <circle
            key={x}
            cx={x}
            cy={6}
            r={5}
            fill={(Math.floor(p * 20) + i) % 2 ? "#ffe36e" : "#7dffb0"}
          />
        ))}
      </g>
    </g>
  );
}
