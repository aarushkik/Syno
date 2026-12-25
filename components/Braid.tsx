const NAMES = [["ChatGPT", "var(--ai-green)"], ["Claude", "var(--ai-orange)"], ["Gemini", "var(--ai-blue)"]] as const;
const START = 74;

/** One strand: it starts at its AI's name, weaves through the others, and ends on the shared line. */
function strand(turn: number, width: number, middle: number, swing: number, wave: number): string {
  const long = width - START - 10;
  const points = Array.from({ length: 121 }, (_, i) => {
    const x = (i / 120) * long;
    const calm = Math.max(0, 1 - x / (long * 0.85));
    return `${(START + x).toFixed(1)} ${(middle + Math.sin(x / wave + (turn * 2 * Math.PI) / 3) * swing * calm ** 0.75).toFixed(1)}`;
  });
  return `M${points.join("L")}`;
}

function Drawing({ active, width, height, swing, wave, className }: { active: string[]; width: number; height: number; swing: number; wave: number; className: string }) {
  const middle = height / 2;
  const quiet = (color: string) => active.length > 0 && !active.includes(color);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={`mb-3 h-auto w-full overflow-visible ${className}`} aria-hidden>
      {NAMES.map(([name, color], i) => (
        <g key={name} className="transition-opacity duration-300" opacity={quiet(color) ? 0.22 : 1}>
          <text x={START - 10} y={middle + Math.sin((i * 2 * Math.PI) / 3) * swing + 4.5} textAnchor="end" fontSize={13} fontWeight={600} fill={color}>{name}</text>
          <path d={strand(i, width, middle, swing, wave)} pathLength={1} className="strand" fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" />
        </g>
      ))}
      <circle cx={width - 9} cy={middle} r={6} className="transition-colors duration-300" fill={active.length === 1 ? active[0] : "var(--ink)"} />
    </svg>
  );
}

/** The idea of the app as a picture: several AIs, one piece of work. The AIs that will answer stay bright, and the others fade. */
export function Braid({ active = [] }: { active?: string[] }) {
  return (
    <>
      <Drawing active={active} width={672} height={92} swing={34} wave={22.5} className="max-sm:hidden" />
      <Drawing active={active} width={336} height={72} swing={25} wave={17} className="sm:hidden" />
    </>
  );
}
