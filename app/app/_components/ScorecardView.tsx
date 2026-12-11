// The track record, rendered from pub_scorecard(). Same data for every visitor; reused by the public
// /track-record page in phase 6. Losses are shown exactly like wins.
import { clean, fmt, rr } from "@/lib/moonbag/site";
import type { PubScorecard } from "@/lib/member/pub";
import { Card, H, Stamp, when } from "./ui";

const n = (v: number | null | undefined) => (v == null ? "—" : String(v));

export function ScorecardView({ sc, stream }: { sc: PubScorecard; stream?: "signal" | "level" }) {
  const streams = sc.streams.filter((s) => !stream || s.stream === stream);
  return (
    <div className="space-y-5">
      <p className="text-[13px] text-white/55">{clean(sc.how_graded)}</p>

      {streams.map((s) => (
        <Card key={s.stream}>
          <H right={<Stamp at={sc.as_of} />}>{s.label}</H>
          <div className="grid grid-cols-3 gap-3 text-center sm:grid-cols-6">
            {[
              ["Graded", n(s.total.graded)], ["Hit target", n(s.total.target)], ["Stopped", n(s.total.stop)],
              ["Missed", n(s.total.missed)], ["Net", rr(s.total.net_r)], ["Avg", rr(s.total.avg_r)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white/[0.04] px-2 py-3">
                <div className="font-mono text-lg">{v}</div>
                <div className="text-[11px] text-white/45">{k}</div>
              </div>
            ))}
          </div>

          <details className="mt-4" open>
            <summary className="cursor-pointer text-[13px] text-white/50">By strategy</summary>
            <table className="mt-2 w-full text-[13px]">
              <thead className="text-white/45"><tr><th className="py-1 text-left font-normal">Strategy</th><th className="font-normal">Graded</th><th className="font-normal">Wins</th><th className="text-right font-normal">Net</th></tr></thead>
              <tbody className="divide-y divide-white/[0.05]">
                {(s.by_strategy ?? []).map((r) => (
                  <tr key={r.strategy}>
                    <td className="py-1.5 pr-2">{clean(r.strategy)} <span className="text-white/40">({r.status}{r.sample_ok ? "" : ", small sample"})</span></td>
                    <td className="text-center font-mono">{r.graded}</td>
                    <td className="text-center font-mono">{r.wins}</td>
                    <td className="text-right font-mono">{rr(r.net_r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>

          <details className="mt-3">
            <summary className="cursor-pointer text-[13px] text-white/50">By grade and month</summary>
            <div className="mt-2 grid gap-4 sm:grid-cols-2 text-[13px]">
              <ul className="divide-y divide-white/[0.05]">
                {(s.by_grade ?? []).map((g) => (
                  <li key={g.grade} className="flex justify-between py-1.5"><span>{g.grade}: {g.graded} graded, {g.target} target, {g.stop} stop</span><span className="font-mono">{rr(g.net_r)}</span></li>
                ))}
              </ul>
              <ul className="divide-y divide-white/[0.05]">
                {(s.by_month ?? []).map((g) => (
                  <li key={g.month} className="flex justify-between py-1.5"><span>{g.month}: {g.graded} graded, {g.wins} wins</span><span className="font-mono">{rr(g.net_r)}</span></li>
                ))}
              </ul>
            </div>
          </details>
        </Card>
      ))}

      <Card>
        <H>Latest graded</H>
        <ul className="divide-y divide-white/[0.05] text-[13px]">
          {(sc.recent ?? []).filter((r) => !stream || r.stream === stream).map((r, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-2">
              <span><span className="font-semibold">{r.symbol}</span> {r.direction} {r.grade} at <span className="font-mono">{fmt(r.entry)}</span></span>
              <span className="text-right"><span className={`font-mono ${(r.outcome_r ?? 0) > 0 ? "text-accent-green" : (r.outcome_r ?? 0) < 0 ? "text-red-300" : ""}`}>{rr(r.outcome_r)}</span>
                <span className="ml-2 text-white/40">{when(r.resolved_at)}</span></span>
            </li>
          ))}
        </ul>
      </Card>

      {sc.lab.by_strategy && sc.lab.by_strategy.length > 0 && (
        <Card>
          <H>Lab</H>
          <p className="text-[13px] text-white/55">{clean(sc.lab.note)}</p>
          <ul className="mt-2 divide-y divide-white/[0.05] text-[13px]">
            {sc.lab.by_strategy.map((r) => (
              <li key={r.strategy} className="flex justify-between py-1.5"><span>{clean(r.strategy)} <span className="text-white/40">({r.status})</span>: {r.graded} graded</span><span className="font-mono">{rr(r.net_r)}</span></li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-[12px] text-white/40">Hypothetical results. Past results don&apos;t promise future ones. Educational information, not financial advice.</p>
    </div>
  );
}
