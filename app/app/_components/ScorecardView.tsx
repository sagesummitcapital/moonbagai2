// The track record, rendered from pub_scorecard(). Same data for every visitor; reused by the public
// /track-record page. Losses are shown exactly like wins. Headline numbers up front, breakdowns on tap.
import { clean, fmt, rr } from "@/lib/moonbag/site";
import type { PubScorecard } from "@/lib/member/pub";
import { Card, Disclaimer, H, More, Stamp, when } from "./ui";

const n = (v: number | null | undefined) => (v == null ? "—" : String(v));
const tone = (v: number | null | undefined) => ((v ?? 0) > 0 ? "text-accent-green" : (v ?? 0) < 0 ? "text-red-300" : "");

export function ScorecardView({ sc, stream }: { sc: PubScorecard; stream?: "signal" | "level" }) {
  const streams = sc.streams.filter((s) => !stream || s.stream === stream);
  const recent = (sc.recent ?? []).filter((r) => !stream || r.stream === stream);
  return (
    <div className="space-y-4">
      {streams.map((s) => (
        <Card key={s.stream}>
          <H right={<Stamp at={sc.as_of} />}>{s.label}</H>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Graded", n(s.total.graded), ""], ["Hit target", n(s.total.target), ""], ["Net", rr(s.total.net_r), tone(s.total.net_r)]].map(([k, v, c]) => (
              <div key={k} className="rounded-2xl bg-white/[0.04] px-2 py-4">
                <div className={`fig text-[22px] ${c}`}>{v}</div>
                <div className="mt-0.5 text-[12px] text-white/45">{k}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-white/50">
            {n(s.total.stop)} stopped · {n(s.total.missed)} never filled · average {rr(s.total.avg_r)} a trade
            {s.total.graded < 100 ? ". Small sample: read it as early evidence, not a promise." : "."}
          </p>

          <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-3">
            <More label="By strategy">
              <ul className="divide-y divide-white/[0.05] text-[13.5px]">
                {(s.by_strategy ?? []).map((r) => (
                  <li key={r.strategy} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="text-white/85">{clean(r.strategy)}</span>
                      <span className="block text-[12px] text-white/40">{r.status} · {r.graded} graded · {r.wins} wins{r.sample_ok ? "" : " · small sample"}</span>
                    </span>
                    <span className={`fig shrink-0 ${tone(r.net_r)}`}>{rr(r.net_r)}</span>
                  </li>
                ))}
              </ul>
            </More>
            <More label="By grade and month">
              <div className="grid gap-4 text-[13.5px] sm:grid-cols-2">
                <ul className="divide-y divide-white/[0.05]">
                  {(s.by_grade ?? []).map((g) => (
                    <li key={g.grade} className="flex justify-between gap-3 py-2"><span className="text-white/70">{g.grade}: {g.graded} graded, {g.target} target, {g.stop} stop</span><span className={`fig ${tone(g.net_r)}`}>{rr(g.net_r)}</span></li>
                  ))}
                </ul>
                <ul className="divide-y divide-white/[0.05]">
                  {(s.by_month ?? []).map((g) => (
                    <li key={g.month} className="flex justify-between gap-3 py-2"><span className="text-white/70">{g.month}: {g.graded} graded, {g.wins} wins</span><span className={`fig ${tone(g.net_r)}`}>{rr(g.net_r)}</span></li>
                  ))}
                </ul>
              </div>
            </More>
          </div>
        </Card>
      ))}

      {recent.length > 0 && (
        <Card>
          <H>Latest graded</H>
          <ul className="-my-1 divide-y divide-white/[0.05] text-[13.5px]">
            {recent.slice(0, 5).map((r, i) => <Recent key={i} r={r} />)}
          </ul>
          {recent.length > 5 && (
            <More label={`${recent.length - 5} more`} className="mt-3 border-t border-white/[0.06] pt-3">
              <ul className="-my-1 divide-y divide-white/[0.05] text-[13.5px]">{recent.slice(5).map((r, i) => <Recent key={i} r={r} />)}</ul>
            </More>
          )}
        </Card>
      )}

      {sc.lab.by_strategy && sc.lab.by_strategy.length > 0 && (
        <Card>
          <H>The lab</H>
          <p className="text-[13.5px] text-white/55">{clean(sc.lab.note)}</p>
          <More label={`${sc.lab.by_strategy.length} ${sc.lab.by_strategy.length === 1 ? "strategy" : "strategies"}`} className="mt-3 border-t border-white/[0.06] pt-3">
            <ul className="divide-y divide-white/[0.05] text-[13.5px]">
              {sc.lab.by_strategy.map((r) => (
                <li key={r.strategy} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0"><span className="text-white/85">{clean(r.strategy)}</span><span className="block text-[12px] text-white/40">{r.status} · {r.graded} graded</span></span>
                  <span className={`fig shrink-0 ${tone(r.net_r)}`}>{rr(r.net_r)}</span>
                </li>
              ))}
            </ul>
          </More>
        </Card>
      )}

      <p className="text-[12.5px] text-white/40">{clean(sc.how_graded)}</p>
      <Disclaimer>Hypothetical results. Past results don&apos;t promise future ones. Educational information, not financial advice.</Disclaimer>
    </div>
  );
}

function Recent({ r }: { r: NonNullable<PubScorecard["recent"]>[number] }) {
  return (
    <li className="flex items-center justify-between gap-2 py-2.5">
      <span className="text-white/75"><span className="font-semibold text-white">{r.symbol}</span> {r.direction} · {r.grade} · <span className="fig">{fmt(r.entry)}</span></span>
      <span className="shrink-0 text-right">
        <span className={`fig ${tone(r.outcome_r)}`}>{rr(r.outcome_r)}</span>
        <span className="ml-2 text-[12px] text-white/35">{when(r.resolved_at)}</span>
      </span>
    </li>
  );
}
