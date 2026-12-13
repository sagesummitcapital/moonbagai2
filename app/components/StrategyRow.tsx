// One strategy: public summary name, status and R up front; safe details on tap. Never the internal name or rules
// (rows come from maskScorecard()).
import { ChevronDown } from "lucide-react";
import { rr } from "@/lib/moonbag/site";
import type { StrategyInfo } from "@/lib/member/mask";

const STATUS_STYLE: Record<string, string> = {
  live: "bg-accent-green/15 text-accent-green",
  testing: "bg-white/[0.08] text-white/75",
  retired: "bg-white/[0.04] text-white/40",
};

export function StrategyRow({ r }: {
  r: { strategy: string; status: string; graded: number; wins: number; net_r: number | null; avg_r?: number | null; missed?: number; info: StrategyInfo };
}) {
  const i = r.info;
  const winPct = r.graded > 0 ? Math.round((100 * r.wins) / r.graded) : null;
  const facts: [string, string | null][] = [
    ["Market", i.market], ["Timeframe", i.timeframe], ["Style", i.style.charAt(0).toUpperCase() + i.style.slice(1)],
    ["Regime", i.regime], ["Trades", i.sides], ["Typical hold", i.hold], ["Status", r.status.charAt(0).toUpperCase() + r.status.slice(1)],
    ["Evidence", i.validated ? "Passed the 4-year re-test and 30+ days of forward trading" : null],
    ["Record", `${r.graded} graded · ${r.wins} wins${winPct != null ? ` (${winPct}%)` : ""}`],
    ["Net R", rr(r.net_r)], ["Average R", r.avg_r != null ? rr(r.avg_r) : null],
    ["Never filled", r.missed != null ? String(r.missed) : null],
  ];
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="block truncate text-[14.5px] text-white/85">{r.strategy}</span>
            {i.validated && <span className="shrink-0 rounded-full border border-accent-green/40 px-1.5 text-[10.5px] text-accent-green">Validated</span>}
          </span>
          <span className="block text-[12px] text-white/40">{r.graded} graded · {r.wins} wins{r.graded < 30 ? " · small sample" : ""}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className={`fig text-[14px] ${(r.net_r ?? 0) > 0 ? "text-accent-green" : (r.net_r ?? 0) < 0 ? "text-red-300" : "text-white/70"}`}>{rr(r.net_r)}</span>
          <span className={`w-[64px] rounded-full py-0.5 text-center text-[11px] font-medium ${STATUS_STYLE[r.status] ?? STATUS_STYLE.retired}`}>{r.status}</span>
          <ChevronDown className="h-4 w-4 text-white/35 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="mb-3 rounded-2xl bg-white/[0.03] p-4">
        {i.description && <p className="mb-3 text-[13.5px] leading-relaxed text-white/70">{i.description}</p>}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-3">
          {facts.filter(([, v]) => v).map(([k, v]) => (
            <div key={k}><dt className="text-[11.5px] text-white/40">{k}</dt><dd className="text-white/80">{v}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-[11.5px] text-white/35">
          {r.graded < 30 ? "Small sample: read it as early evidence, not a promise. " : ""}Exact rules stay private. Hypothetical results.
        </p>
      </div>
    </details>
  );
}
