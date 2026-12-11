import Link from "next/link";
import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Card, Empty, Expander, GoLink, PageHeader, Updated, whenShort } from "../_components/ui";
import { clean, getScorecard, rr, usd } from "@/lib/moonbag/site";
import { PRE_TRADE_CHECKLIST } from "@/lib/moonbag/propPlan";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

/**
 * SCORECARD (CR-78, Stavros 2026-11-13): "tracking against my metrics ... you keep my emotions in check, help me keep my rules ...
 * journal so i dont repeat mistakes". His numbers, his rules and whether he kept them, the habits that cost money, the latest lessons.
 * 2026-12-07 design pass: a top panel (average per trade over the last 20 as the one big number; win rate against the rate
 * he needs, average win, average loss and rules kept beside it; the clocks in its footer), the costliest habit marked
 * "fix first", and "—" where a figure is missing. Display only — same loader, same numbers, same wording of every rule.
 */
const tone = (v: number | null | undefined) => (v == null || v === 0 ? "text-white" : v > 0 ? "text-accent-green" : "text-rose-300");
const LABEL = "text-[11px] font-medium uppercase tracking-[0.16em] text-white/45";

/** One cell of the breakdown strip: who or what, the average R, how many trades it is drawn from. */
function Split({ k, v, n }: { k: string; v: number | null | undefined; n: number | null | undefined }) {
  return (
    <div className="min-w-0 border-l border-t border-white/[0.06] px-3.5 py-3 md:px-4">
      <div className={LABEL}>{k}</div>
      <div className={`fig mt-1.5 font-mono text-[18px] font-semibold leading-none ${tone(v)}`}>{rr(v)}</div>
      <div className="mt-1.5 font-mono text-[11.5px] tabular-nums text-white/45">{n ?? "—"} trade{n === 1 ? "" : "s"}</div>
    </div>
  );
}

/** Win rate on a thin track, with a tick at the rate he needs to break even. Both numbers are the page's own. */
function WinMeter({ win, need }: { win: number; need: number }) {
  const at = (v: number) => `${Math.max(0, Math.min(100, v))}%`;
  return (
    <div className="relative h-[3px] rounded-full bg-white/[0.08]" role="img" aria-label={`Win rate ${win}% against the ${need}% you need`}>
      <div className={`h-[3px] rounded-full ${win < need ? "bg-rose-400" : "bg-accent-green"}`} style={{ width: at(win) }} />
      <div className="absolute -top-[4px] h-[11px] w-px bg-white/70" style={{ left: at(need) }} />
    </div>
  );
}

export default async function ScorecardPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getScorecard);
  const n = data?.numbers ?? null;
  const p = data?.plan ?? null;
  const d = data?.discipline ?? null;
  const days = data?.days ?? [];
  const maxAbs = Math.max(1, ...days.map((x) => Math.abs(Number(x.pnl ?? 0))));
  const l20 = n?.last20;
  // The win rate needed to break even at his real average win and loss.
  const need = l20 && l20.avg_win_r > 0 ? Math.round((Math.abs(l20.avg_loss_r) / (l20.avg_win_r + Math.abs(l20.avg_loss_r))) * 100) : null;

  // Display only: when this page was read, and which way the hero number leans (the same sign the colour already used).
  const readAt = new Date().toISOString();
  const exp = l20?.expectancy_r;
  const kept = d && d.trades > 0 ? d : null;
  const mistakes = data?.mistakes ?? [];
  const lessons = (data?.reviews ?? []).filter((r) => r.lesson);

  return (
    <div className="space-y-6">
      <PageHeader title="Scorecard" sub="Your numbers, your rules and whether you kept them, and the habits that cost you money. This is the edge." />
      <DataNotice error={error} />

      <BookHero
        state={exp == null || exp === 0 ? "ok" : exp > 0 ? "go" : "stop"}
        label="Average per trade · last 20 trades"
        value={n ? <span className={tone(exp)}>{rr(exp)}</span> : <span className="text-white/35">—</span>}
        sub={
          !data ? "The scorecard didn't load, so the figures here are blanks, not zeros."
          : !n ? "No closed trades yet."
          : <>This has to be above zero. R = one unit of the risk you planned on the trade. <span className="whitespace-nowrap">Leverage and prop trades.</span></>
        }
        foot={
          <>
            <Updated at={data?.as_of} label="scorecard" verb="as of" cadenceH={1} />
            <span>page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout
          k="Win rate · last 20"
          v={l20?.win_pct != null ? `${l20.win_pct}%` : "—"}
          cls={!l20 ? "text-white/35" : need != null && l20.win_pct < need ? "text-rose-300" : "text-white"}
          meter={l20?.win_pct != null && need != null ? <WinMeter win={l20.win_pct} need={need} /> : undefined}
          sub={need != null ? `you need ${need}% at your current win and loss size` : undefined}
        />
        <Readout
          k="Rules · last 14 days"
          v={kept ? <>{kept.off_plan}<span className="text-[12.5px] font-normal tracking-normal text-white/50"> off plan</span></> : "—"}
          cls={!kept ? "text-white/35" : kept.off_plan > 0 ? "text-rose-300" : "text-accent-green"}
          sub={
            kept ? (
              <>
                <span className={`font-mono ${kept.away_from_level > 0 ? "text-rose-300" : "text-accent-green"}`}>{kept.away_from_level}</span> entered away from a level ·{" "}
                <span className="font-mono text-white/80">{kept.trades}</span> trades · <span className={`font-mono ${tone(kept.net_r)}`}>{rr(kept.net_r)}</span> ·{" "}
                <span className={`font-mono ${tone(kept.net_usd)}`}>{usd(kept.net_usd)}</span>
              </>
            ) : data ? "No trades in the last 14 days." : undefined
          }
        />
        <Readout
          k="Average win · last 20"
          v={n ? rr(l20?.avg_win_r) : "—"}
          cls={n ? "text-white" : "text-white/35"}
          sub={n ? `all time ${rr(n.avg_win_r)} · ${n.wins_under_half_r} of ${n.wins} wins were under 0.5R` : undefined}
        />
        <Readout
          k="Average loss · last 20"
          v={n ? rr(l20?.avg_loss_r) : "—"}
          cls={n ? "text-rose-300" : "text-white/35"}
          sub={n ? `all time ${rr(n.avg_loss_r)} · ${n.full_stop_losses} full stops` : undefined}
        />
      </BookHero>

      <Card title="Habits that cost you money" sub="From your own reviewed trades. Fix the top one first.">
        {mistakes.length === 0 ? <Empty>No tagged mistakes yet.</Empty> : (
          <div className="space-y-2">
            {mistakes.map((m, i) => (
              <div key={m.cost_rank} className={`relative overflow-hidden rounded-xl border px-3.5 py-3 ${i === 0 ? "border-rose-400/25 bg-rose-400/[0.04] pl-4" : "border-white/[0.06] bg-white/[0.02]"}`}>
                {i === 0 && <span className="absolute inset-y-3 left-0 w-[3px] rounded-r bg-rose-400" aria-hidden />}
                {i === 0 && <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-rose-300">Fix first</div>}
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`min-w-0 font-medium leading-snug text-white ${i === 0 ? "text-[15px]" : "text-[13.5px]"}`}><span className="font-mono text-white/40">{m.cost_rank}.</span> {clean(m.label)}</span>
                  <span className={`fig shrink-0 font-mono font-semibold text-rose-300 ${i === 0 ? "text-[18px]" : "text-[14px]"}`}>{rr(m.r_cost)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] tabular-nums text-white/55">
                  <span>{m.times}× · {m.last_7d} this week</span>
                  <Badge tone={m.trend === "improving" ? "green" : m.trend === "repeating" ? "red" : "gray"}>{m.trend}</Badge>
                </div>
                <p className={`mt-1.5 text-[12.5px] leading-snug ${i === 0 ? "text-white/80" : "text-white/60"}`}>Rule: {clean(m.rule)}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Where your R comes from" sub="Average result per trade, by side and by how long you held." right={<GoLink href="/dashboard/performance">Full performance →</GoLink>}>
        {!n ? <Empty>No closed trades yet.</Empty> : (
          <>
            <div className="overflow-hidden rounded-xl border border-white/[0.06]">
              <div className="-ml-px -mt-px grid grid-cols-2 sm:grid-cols-4">
                <Split k="Shorts" v={n.shorts.avg_r} n={n.shorts.n} />
                <Split k="Longs" v={n.longs.avg_r} n={n.longs.n} />
                <Split k="Held over 1h" v={n.over_1h.avg_r} n={n.over_1h.n} />
                <Split k="Held under 1h" v={n.under_1h.avg_r} n={n.under_1h.n} />
              </div>
            </div>
            {n.reviews_72h && (
              <p className="mt-3 rounded-xl border border-white/[0.06] px-3.5 py-2.5 text-[13px] leading-relaxed text-white/70">
                <span className={`mr-1.5 ${LABEL}`}>Exits</span>
                On <span className="font-mono text-white">{n.reviews_72h.exited_early}</span> trades you closed early for <span className="font-mono text-white">{rr(n.reviews_72h.exited_early_took_r)}</span> when the plan paid <span className="font-mono text-white">{rr(n.reviews_72h.exited_early_plan_r)}</span>. The average trade showed <span className="font-mono text-white">{rr(n.reviews_72h.avg_best_r_seen)}</span> at its best.
              </p>
            )}
          </>
        )}
      </Card>

      <Card title="Your rules" sub="Prop plan" right={<GoLink href="/dashboard/prop">Prop account →</GoLink>}>
        {p ? (
          <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] text-[13px] leading-snug text-white/80 [&>li]:px-3.5 [&>li]:py-2.5">
            <li>Risk up to ${p.rules.risk_cap} a trade; never bigger after a win or a loss</li>
            <li>Take profit at 2R; alert at +1R, you manage it</li>
            <li>{p.rules.max_trades} trades a day · {p.rules.max_losses} losses = done · day stop −${p.rules.day_stop}</li>
            <li>New York open · no entries 6 PM–5 AM · {p.rules.cooloff_min} min after a loss</li>
          </ul>
        ) : <Empty>No plan loaded.</Empty>}
        <Expander className="mt-3" summary={<span className="text-white/70">Your {PRE_TRADE_CHECKLIST.length} checks before every trade</span>}>
          <ol className="grid gap-x-6 gap-y-1.5 text-[12.5px] leading-snug text-white/75 sm:grid-cols-2">
            {PRE_TRADE_CHECKLIST.map((x, i) => <li key={i} className="flex gap-2"><span className="w-4 shrink-0 text-right font-mono text-white/35">{i + 1}</span><span>{x}</span></li>)}
          </ol>
        </Expander>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Latest lessons" right={<GoLink href="/dashboard/journal">Journal →</GoLink>}>
          {lessons.length === 0 ? <Empty>No reviewed trades yet.</Empty> : (
            <div className="space-y-2.5">
              {lessons.slice(0, 6).map((r) => (
                <div key={r.trade_id} className="border-t border-white/[0.05] pt-2.5 text-[12.5px] first:border-t-0 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 font-mono text-[11.5px] tabular-nums text-white/45">
                    <span>{r.trade_id.replace("MBT-", "")} · {whenShort(r.reviewed_at)}</span>
                    <span className={tone(r.r_multiple)}>{rr(r.r_multiple)}{r.followed_plan === false ? <span className="text-amber-200"> · off plan</span> : ""}</span>
                  </div>
                  <p className="mt-1 text-[13px] leading-snug text-white/80">{clean(r.lesson)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Last 30 days" right={<GoLink href="/dashboard/tracker">Trade tracker →</GoLink>}>
          {days.length === 0 ? <Empty>No closed trades in the last 30 days.</Empty> : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-[44px_minmax(0,1fr)_76px_52px] items-center gap-2 text-[11px] font-medium uppercase tracking-[0.1em] text-white/45">
                <span>Day</span><span /><span className="text-right">Result</span><span className="text-right">Trades</span>
              </div>
              {days.map((x) => {
                const v = Number(x.pnl ?? 0);
                const known = x.pnl != null;
                return (
                  <div key={x.day} className="grid grid-cols-[44px_minmax(0,1fr)_76px_52px] items-center gap-2 font-mono text-[12px] tabular-nums">
                    <span className="text-white/45">{x.day.slice(5)}</span>
                    <div className="h-[3px] rounded-full bg-white/[0.05]">{known && <div className={`h-[3px] rounded-full ${v >= 0 ? "bg-accent-green/80" : "bg-rose-400/80"}`} style={{ width: `${Math.max(2, (Math.abs(v) / maxAbs) * 100)}%` }} />}</div>
                    <span className={`text-right ${known ? tone(v) : "text-white/35"}`}>{known ? usd(v) : "—"}</span>
                    <span className="text-right text-white/45">{x.n}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <p className="flex flex-wrap items-center gap-x-3 px-1 text-[12px] text-white/40">
        <span>Long-term holds:</span>
        <Link href="/dashboard/robinhood" className="inline-flex min-h-[40px] items-center text-white/70 hover:text-white">Robinhood</Link>
        <Link href="/dashboard/coinbase" className="inline-flex min-h-[40px] items-center text-white/70 hover:text-white">Coinbase</Link>
      </p>
    </div>
  );
}
