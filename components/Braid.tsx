const WIDTH = 280;
const MIDDLE = 24;
const COLORS = ["var(--ai-green)", "var(--ai-orange)", "var(--ai-blue)"];

/** One strand: it starts apart from the others, weaves through them, and ends on the shared line. */
function strand(turn: number): string {
  const points = Array.from({ length: 71 }, (_, i) => {
    const x = (i / 70) * WIDTH;
    const calm = Math.max(0, 1 - x / (WIDTH * 0.82));
    return `${x.toFixed(1)} ${(MIDDLE + Math.sin(x / 21 + (turn * 2 * Math.PI) / 3 + 0.5) * 17 * calm ** 0.7).toFixed(1)}`;
  });
  return `M${points.join("L")}`;
}
const STRANDS = COLORS.map((color, i) => ({ color, path: strand(i) }));

/** The idea of the app as a picture: several AIs, one piece of work. */
export function Braid() {
  return (
    <svg viewBox={`-4 0 ${WIDTH + 14} 48`} className="mx-auto mb-5 block h-auto w-64" aria-hidden>
      {STRANDS.map(({ color, path }) => <path key={color} d={path} pathLength={1} className="strand" fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" />)}
      <circle cx={WIDTH + 2} cy={MIDDLE} r={6} fill="var(--ink)" />
    </svg>
  );
}
