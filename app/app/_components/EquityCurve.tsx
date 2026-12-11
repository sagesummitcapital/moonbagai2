// Hypothetical equity curve for the profit tracker. Server-rendered SVG, no chart library.
// X is time (sign-up to now) so clustered trades look clustered; Y is the balance, with a dashed line at the start.
import { usd } from "@/lib/moonbag/site";

const W = 600, H = 160, PAD = 6;

export function EquityCurve({ points, start }: { points: { at: string; balance: number }[]; start: number }) {
  const t0 = new Date(points[0].at).getTime();
  const t1 = Math.max(Date.now(), t0 + 86_400_000);
  const vals = points.map((p) => p.balance);
  const lo = Math.min(start, ...vals), hi = Math.max(start, ...vals);
  const span = Math.max(hi - lo, start * 0.01); // at least 1% of the account, so a flat line sits mid-chart
  const mid = (hi + lo) / 2;
  const x = (iso: string) => ((new Date(iso).getTime() - t0) / (t1 - t0)) * W;
  const y = (v: number) => PAD + (1 - (v - (mid - span / 2)) / span) * (H - 2 * PAD);

  // Step line: the balance holds until the next trade closes, then carries on to today.
  let d = `M0,${y(points[0].balance)}`;
  for (const p of points.slice(1)) d += ` H${x(p.at)} V${y(p.balance)}`;
  d += ` H${W}`;
  const last = vals[vals.length - 1];
  const up = last >= start;

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-40 w-full" role="img"
        aria-label={`Hypothetical balance from ${usd(start)} to ${usd(last)}`}>
        <line x1={0} x2={W} y1={y(start)} y2={y(start)} stroke="white" strokeOpacity={0.18} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <path d={`${d} V${H} H0 Z`} fill={up ? "rgb(62 243 162 / 0.07)" : "rgb(248 113 113 / 0.07)"} />
        <path d={d} fill="none" stroke="white" strokeWidth={1.75} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1.5 flex justify-between text-[11.5px] text-white/35">
        <span>Joined</span>
        <span>Dashed line: {usd(start)} start</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}
