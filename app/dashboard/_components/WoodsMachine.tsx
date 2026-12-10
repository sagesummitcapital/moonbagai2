// THE WOODS MACHINE — the top of the leverage desk (Stavros, 2026-10-16: "I love the woods map ... make it a machine.
// accuracy and r:r ... make sure i always know the time of this data, if i use bad data its a bad trade ... always have
// limits with confidence score that way i can throw them in if i agree" / "the copy trade button doesnt really work ...
// just show it but in a nice visually appealing way"). Display only: every number comes from public.woods_scan(), which
// runs every 15 minutes on Moonbag's own BloFin candles. Each ticket is laid out the way BloFin's order form asks for it.
import type { SizingContext } from "@/lib/moonbag/limits";
import { limitInputs, type LimitOrder } from "@/lib/moonbag/limits";
import { feedHealth, type Freshness, type WoodsMachine as WM, type WoodsRow } from "@/lib/moonbag/woodsMachine";
import { FeedStamp, FeedStamps, feedRow } from "./FeedStamps";
import { Badge, Card, Ticket, TicketField as Field, TicketFoot, TicketHead, TicketRow, ago, money, num, px2, whenShort } from "./ui";

const LEGS: [key: "a" | "b" | "c" | "d", label: string][] = [
  ["a", "Sweep"],
  ["b", "Close back"],
  ["c", "4H RSI divergence"],
  ["d", "1H trigger"],
];

const COMP_LABEL: Record<string, string> = { level: "level", anchor: "BTC anchor", rr: "R:R", rsi: "4H RSI", trend: "trend", record: "track record", macro: "macro read", bias: "weekly bias", fib: "fib 0.75–0.786" };
const COMP_MAX: Record<string, number> = { level: 25, anchor: 20, rr: 20, rsi: 15, trend: 10, record: 10, macro: 10, bias: 10, fib: 10 };

function gradeTone(g: string | null) {
  return g === "A+" ? "green" : g === "A" ? "cyan" : g === "B" ? "amber" : "gray";
}

function Leg({ v, label }: { v: boolean | null | undefined; label: string }) {
  const cls = v === true ? "border-accent-green/40 bg-accent-green/10 text-accent-green" : v === false ? "border-white/10 bg-white/[0.03] text-white/40" : "border-white/[0.06] text-white/25";
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] ${cls}`}>
      <span aria-hidden>{v === true ? "✓" : v === false ? "✗" : "·"}</span>
      {label}
    </span>
  );
}

function SweepTicket({ r, sizing, feed }: { r: WoodsRow; sizing: SizingContext | null; feed?: Freshness }) {
  const lp = r.limit_plan;
  const long = r.side === "long";
  const order: LimitOrder | null = lp
    ? ({ limit_id: `woods-${r.coin}-${r.side}`, symbol: r.coin, direction: r.side, limit_price: lp.entry, stop: lp.stop, current_stop: lp.stop, tp1: lp.tp1, tp2: lp.tp2, plan_r: lp.rr1, grade: r.grade } as unknown as LimitOrder)
    : null;
  const inp = order && sizing ? limitInputs(order, sizing, { split: 0.7 }) : null;
  const conf = r.confidence ?? 0;
  const dim = !!r.blocked;
  return (
    <Ticket tone={r.trigger ? "live" : dim ? "parked" : "plain"} className={dim && !r.trigger ? "opacity-70" : ""}>
      {/* header: coin + side, then grade + confidence — the same header every ticket on the desk uses */}
      <TicketHead coin={r.coin} side={r.side} right={<><Badge tone={gradeTone(r.grade)}>{r.grade ?? "—"}</Badge><span className="text-[13px] text-white/80">{conf}<span className="text-white/35">/100</span></span></>}>
        {r.trigger && <Badge tone="green" dot>SWEEP TRIGGER</Badge>}
      </TicketHead>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
        <div className={`h-full rounded-full ${conf >= 75 ? "bg-accent-green" : conf >= 60 ? "bg-accent-cyan" : conf >= 45 ? "bg-amber-300" : "bg-white/30"}`} style={{ width: `${Math.max(4, Math.min(100, conf))}%` }} />
      </div>

      {/* the four Woods legs on the last closed bars */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {LEGS.map(([k, label]) => <Leg key={k} v={r.checklist?.[k]} label={label} />)}
      </div>
      {r.checklist?.pool && (
        <div className="mt-1.5 text-[12px] leading-snug text-white/55">
          Swept {r.checklist.pool}{r.checklist.wick != null ? ` · wick ${px2(r.checklist.wick)}` : ""}{r.checklist.bar ? ` · 4H bar ${whenShort(r.checklist.bar)}` : ""}
          {r.checklist.rsi_note ? <span className="block text-white/40">{r.checklist.rsi_note}</span> : null}
        </div>
      )}
      {(r.checklist?.fib_zone || r.checklist?.ema200 != null) && (
        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11.5px]">
          {r.checklist?.fib_zone && (
            <span className={`rounded-md px-1.5 py-0.5 ${r.checklist.fib_confluence ? "bg-accent-green/[0.1] text-accent-green" : "bg-white/[0.04] text-white/45"}`}>
              {r.checklist.fib_confluence ? "FIB ✓" : "fib"} {px2(r.checklist.fib_zone[0])}–{px2(r.checklist.fib_zone[1])}
            </span>
          )}
          {r.checklist?.combo_aligned && <span className="rounded-md bg-violet-400/[0.12] px-1.5 py-0.5 text-violet-200" title="Paper test only: 4H RSI divergence combo (BTC + TOTAL2 + TOTAL3) on this side">COMBO ✓ · paper</span>}
          {r.checklist?.ctx_aligned && <span className="rounded-md bg-accent-green/[0.1] px-1.5 py-0.5 text-accent-green" title="Paper test only: market context (USDT.D / TOTAL) on this side">CTX ✓ · paper</span>}
          {r.checklist?.ema200 != null && (
            <span className={`rounded-md px-1.5 py-0.5 ${r.checklist.ema200_confluence ? "bg-accent-cyan/[0.1] text-accent-cyan" : "bg-white/[0.04] text-white/45"}`} title="Paper test only: not in the score until the Saturday review proves it adds R">
              {r.checklist.ema200_confluence ? "EMA200 ✓" : "EMA200"} {px2(r.checklist.ema200)} · paper
            </span>
          )}
        </div>
      )}

      {/* the order, laid out like BloFin's form */}
      {lp ? (
        <>
          <TicketRow className="mt-3" label="Order">
            <Field k={long ? "Buy limit" : "Sell limit"} v={px2(lp.entry)} sub={`at ${lp.pool}`} />
            <Field k="Stop loss" v={px2(lp.stop)} sub={`${num(lp.stop_pct, 2)}% away`} cls="text-rose-300" />
            <Field k="TP1 · 70%" v={px2(lp.tp1)} sub={`${num(lp.rr1, 2)}R${lp.rr1 < 2 ? " · under 2:1 aim" : ""}`} cls="text-accent-green" />
            <Field k="TP2 · 30%" v={px2(lp.tp2)} sub={`${num(lp.rr2, 2)}R runner`} cls="text-accent-green" />
          </TicketRow>
          {!inp ? (
            // No balance to size from (or the sizing didn't load): keep the form's shape with blanks and say why, so a
            // missing Position row is never mistaken for a finished ticket.
            <>
              <TicketRow className="mt-3" label="Position" cols={5}>
                {["Size", "Leverage", "Margin", "Risk", "Liq ≈"].map((k) => <Field key={k} k={k} v="—" cls="text-white/35" />)}
              </TicketRow>
              <div className="mt-2 text-[12px] leading-snug text-white/55">
                {!sizing ? "Not sized — the balance didn't load with this page. Refresh to fill these in." : !sizing.equity ? <>Not sized — the BloFin balance on file is <span className="font-mono tabular-nums text-white/80">{money(sizing.equity)}</span>. Send Grok your real BloFin balance and these fill in.</> : "Not sized — this plan's entry and stop can't be sized."}
              </div>
            </>
          ) : (
            <TicketRow className="mt-3" label="Position" cols={5}>
              <Field k="Size" v={`${inp.qty} ${r.coin}`} sub={`≈ ${money(inp.notional)}`} />
              <Field k="Leverage" v={`${inp.leverage}x`} sub={`max safe ${inp.ceiling}x`} />
              <Field k="Margin" v={money(inp.margin)} sub="cross · stop on exchange" />
              <Field k="Risk" v={money(inp.riskUsd)} sub={`${num(inp.riskPct, 2)}% of ${money(sizing?.equity)}`} cls="text-rose-300" />
              <Field k="Liq ≈" v={px2(inp.liq)} sub={inp.liqOk ? "beyond 1.25× stop" : "⚠ too close to stop"} cls={inp.liqOk ? "text-amber-200" : "text-rose-300"} />
            </TicketRow>
          )}
          <div className="mt-3 text-[11.5px] leading-snug text-white/45">
            At +1R take 50% and move the stop to entry; TP1 {px2(lp.tp1)} 30% more; last 20% to TP2.{inp ? ` +1R qty ${inp.qtyHalf} · TP1 qty ${inp.qtyTp1} · TP2 qty ${inp.qtyTp2}.` : ""} Fills only if price sweeps {lp.pool_note ?? lp.pool}.
          </div>
        </>
      ) : null}
      {r.blocked && <div className="mt-2 rounded-md bg-amber-300/[0.06] px-2 py-1 text-[12px] text-amber-200/90">Not now: {r.blocked}</div>}
      {r.components && (
        <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10.5px] text-white/35">
          {Object.entries(r.components).map(([k, v]) => (
            <span key={k}>{COMP_LABEL[k] ?? k} {v}/{COMP_MAX[k] ?? "?"}</span>
          ))}
        </div>
      )}
      {/* this ticket's own clocks: the coin's bar feed, the bar the scan read, and when it was scanned */}
      <TicketFoot>
        <FeedStamp coin={r.coin} f={feed} />
        {r.data_as_of && <span>data {whenShort(r.data_as_of)}</span>}
        <span>scanned {whenShort(r.as_of)} ({ago(r.as_of)})</span>
      </TicketFoot>
    </Ticket>
  );
}

export function WoodsMachine({ m, sizing }: { m: WM; sizing: SizingContext | null }) {
  const health = feedHealth(m.feed);
  const scanned = m.rows.map((r) => r.as_of).sort().pop() ?? null;
  const anchor = m.rows.find((r) => r.anchor)?.anchor ?? null;
  const live = [...m.rows].filter((r) => !r.blocked).sort((a, b) => Number(b.trigger) - Number(a.trigger) || (b.confidence ?? 0) - (a.confidence ?? 0));
  const parked = m.rows.filter((r) => r.blocked);
  const dot = health.tone === "green" ? "bg-accent-green" : health.tone === "amber" ? "bg-amber-300" : "bg-rose-400";
  const recentTriggers = m.events.filter((e) => e.kind === "trigger");
  // Quiet day (every side blocked, no trigger): the macro / combo / market banners fold behind one tap so the
  // "nothing to place" line and the parked sides are on the first screen. The anchor and your weekly bias stay visible.
  const quietDay = !live.length && !recentTriggers.length;
  const context = (
    <>
      {anchor?.macro?.text && (
        <div className="-mt-1.5 mb-3 rounded-lg bg-accent-cyan/[0.05] px-3 py-2 text-[13px] text-accent-cyan/90">
          <strong>Macro:</strong> {anchor.macro.text.replace(/^(Eliz|Woods): /, "")} <a href="/dashboard/mentors" className="ml-1 text-white/45 hover:text-white/70">playbook →</a>
        </div>
      )}
      {anchor?.combo && (anchor.combo.state || anchor.combo.woodsbot) && (
        <div className={`-mt-1.5 mb-3 rounded-lg px-3 py-2 text-[13px] ${anchor.combo.state === "bear" || anchor.combo.woodsbot?.side === "short" ? "bg-rose-400/[0.07] text-rose-200" : "bg-violet-400/[0.08] text-violet-100"}`}>
          <strong>Divergence combo:</strong>{" "}
          {anchor.combo.woodsbot
            ? `RSI bot ${anchor.combo.woodsbot.side === "short" ? "▼ bearish" : "▲ bullish"} combo on the ${whenShort(anchor.combo.woodsbot.bar)} 4H bar — ${anchor.combo.woodsbot.side === "short" ? "momentum fading across the market; look for shorts at swept highs, no new longs at highs" : "selling momentum fading across the market; look for longs at swept lows, no shorts into it"}.`
            : "No RSI-bot combo in the last 40h."}
          <div className="mt-1 text-[11.5px] text-white/50">Not an entry by itself: wait for the sweep + 1H trigger, stop past the swing. Moonbag&apos;s own scan (experimental, 4/10 right so far): {anchor.combo.text}</div>
        </div>
      )}
      {anchor?.context && (() => {
        const cx = anchor.context;
        const on = cx.state === "risk_on" || cx.state === "leaning_on";
        const off = cx.state === "risk_off" || cx.state === "leaning_off";
        const sgn = (v: number | null | undefined, d = 2) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(d)}`);
        return (
          <div className={`-mt-1.5 mb-3 rounded-lg px-3 py-2 text-[13px] ${on ? "bg-accent-green/[0.06] text-accent-green/90" : off ? "bg-rose-400/[0.06] text-rose-200" : "bg-white/[0.03] text-white/65"}`}>
            <strong>Market:</strong> {cx.text}
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11.5px] tabular-nums text-white/55">
              <span>USDT.D {cx.usdt_d?.toFixed(2) ?? "—"}% ({sgn(cx.usdt_d_24h)} 24h · {sgn(cx.usdt_d_7d)} 7d)</span>
              <span>TOTAL ${cx.total_bn != null ? (cx.total_bn / 1000).toFixed(2) : "—"}T ({sgn(cx.total_24h_pct)}% 24h · {sgn(cx.total_7d_pct)}% 7d)</span>
              <span>ETH/BTC {cx.ethbtc?.toFixed(5) ?? "—"} ({sgn(cx.ethbtc_7d_pct)}% 7d)</span>
              <span className="text-white/35">4H bar {whenShort(cx.as_of)} · paper test, not scored yet</span>
            </div>
          </div>
        );
      })()}
    </>
  );
  const hasContext = !!(anchor?.macro?.text || (anchor?.combo && (anchor.combo.state || anchor.combo.woodsbot)) || anchor?.context);
  return (
    <Card
      title="Sweep machine"
      tone={health.tone === "red" ? "warn" : recentTriggers.length ? "accent" : undefined}
      right={
        <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-[11.5px] tabular-nums">
          <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
          <span className={health.tone === "red" ? "text-rose-300" : health.tone === "amber" ? "text-amber-200" : "text-white/60"}>
            BloFin bars to {whenShort(health.lastBar)}{health.ageMin != null ? ` (${health.ageMin <= 0 ? "just closed" : `${health.ageMin}m ago`})` : ""} · {health.label}
          </span>
          <span className="text-white/35">· scanned {scanned ? `${whenShort(scanned)} (${ago(scanned)})` : "never"}</span>
        </span>
      }
    >
      {health.tone === "red" && (
        <div className="mb-3 rounded-lg border border-rose-400/30 bg-rose-400/[0.07] px-3 py-2 text-[13px] text-rose-200">
          The data feed is stale — these numbers may be wrong. Don&apos;t place anything from this card until the stamp turns green.
          {/* which coin: the verdict above follows the oldest feed, so name the one(s) that are behind */}
          <div className="mt-1.5"><FeedStamps feed={m.feed} label="" /></div>
        </div>
      )}
      {quietDay && (
        // The quiet state, said first and plainly (Stavros: the most important thing on a card in 3 seconds). Same
        // sentence as before, now the lead line with the scan time beside it; the anchor / week / parked sides follow.
        <div className="mb-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="text-[15px] font-semibold text-white">Nothing to place</span>
            <span className="font-mono text-[11.5px] tabular-nums text-white/45">scanned {scanned ? `${whenShort(scanned)} (${ago(scanned)})` : "never"} · re-checks every 15 min</span>
          </div>
          <p className="mt-1 text-[13px] leading-snug text-white/60">No limit worth placing right now — every side is blocked below. That is a normal state.</p>
          {parked.length > 0 && (
            // Why each side is parked, one line a side, without a tap — the same "Not now" reason, grade and score the
            // full tickets carry (they stay in the fold below with every price).
            <ul className="mt-3">
              {parked.map((r) => (
                <li key={`why-${r.coin}-${r.side}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-white/[0.06] py-2 last:pb-0">
                  <span className="w-[104px] shrink-0 whitespace-nowrap text-[13px]">
                    <strong className="font-semibold text-white">{r.coin}</strong>{" "}
                    <span className={`text-[11.5px] font-semibold tracking-wide ${r.side === "long" ? "text-accent-green" : "text-rose-300"}`}>{r.side === "long" ? "▲ LONG" : "▼ SHORT"}</span>
                  </span>
                  <span className="fig w-[84px] shrink-0 whitespace-nowrap font-mono text-[12px] text-white/55">{r.grade ?? "—"} · {r.confidence ?? 0}<span className="text-white/35">/100</span></span>
                  <span className="min-w-0 flex-1 basis-full text-[12.5px] leading-snug text-white/65 sm:basis-0"><span className="text-white/40">Not now:</span> {r.blocked}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {anchor && (
        <div className={`mb-3 rounded-lg px-3 py-2 text-[13.5px] ${anchor.state === "above" ? "bg-accent-green/[0.07] text-accent-green" : anchor.state === "below" ? "bg-rose-400/[0.06] text-rose-200" : "bg-amber-300/[0.07] text-amber-200"}`}>
          <strong>Anchor:</strong> {anchor.text}
        </div>
      )}
      {!quietDay && context}
      <div className={`-mt-1.5 mb-3 rounded-lg px-3 py-2 text-[13px] ${anchor?.bias?.confirmed ? "bg-violet-400/[0.07] text-violet-200" : "bg-white/[0.03] text-white/60"}`}>
        <strong>Your week:</strong>{" "}
        {!anchor?.bias?.bias
          ? "no weekly bias yet — Moonbag's draft lands Monday 5:15 AM; tell Grok your view to lock it in."
          : anchor.bias.confirmed
            ? `${anchor.bias.bias.toUpperCase()}${anchor.bias.conviction ? ` (conviction ${anchor.bias.conviction}/5)` : ""}${anchor.bias.thoughts ? ` — ${anchor.bias.thoughts}` : ""}`
            : `Moonbag's draft says ${anchor.bias.bias.toUpperCase()} — not confirmed. Tell Grok "accept" or your own view.`}
      </div>
      {recentTriggers.length > 0 && (
        <div className="mb-3 space-y-1">
          {recentTriggers.map((e) => (
            <div key={e.id} className="rounded-lg border border-accent-green/40 bg-accent-green/[0.08] px-3 py-2 text-[13px] text-accent-green">
              SWEEP TRIGGER · {e.coin} {e.side} · all four legs · {whenShort(e.created_at)}
            </div>
          ))}
        </div>
      )}
      {live.length ? (
        <div className="grid gap-3 lg:grid-cols-2">{live.map((r) => <SweepTicket key={`${r.coin}-${r.side}`} r={r} sizing={sizing} feed={feedRow(m.feed, r.coin)} />)}</div>
      ) : quietDay ? null : (
        <p className="text-[13.5px] text-white/60">No limit worth placing right now — every side is blocked below. That is a normal state.</p>
      )}
      {quietDay && hasContext && (
        <details className="group mt-3">
          <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center text-[12.5px] text-white/45 hover:text-white/70 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">▸</span><span className="hidden group-open:inline">▾</span>&nbsp;Macro · divergence combo · market context — tap to see
          </summary>
          <div className="mt-3">{context}</div>
        </details>
      )}
      {parked.length > 0 && (
        <details className="group mt-3">
          <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center text-[12.5px] text-white/45 hover:text-white/70 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">▸</span><span className="hidden group-open:inline">▾</span>&nbsp;{parked.length} side{parked.length === 1 ? "" : "s"} not now (anchor, no-man&apos;s land, R:R) — tap to see {quietDay ? "the full tickets" : "them"}
          </summary>
          <div className="mt-2 grid gap-3 lg:grid-cols-2">{parked.map((r) => <SweepTicket key={`${r.coin}-${r.side}`} r={r} sizing={sizing} feed={feedRow(m.feed, r.coin)} />)}</div>
        </details>
      )}
      <p className="mt-3 text-[11.5px] text-white/35">Sweep → close back → 4H RSI divergence → 1H trigger, checked every 15 minutes on closed BloFin bars. Limits sit at the nearest pool outside no-man&apos;s land; the confidence score shows how it was built. Sized from your calculated BloFin balance. Score = the components (out of 110) scaled to 100 · A+ ≥ 75 · A ≥ 60 · B ≥ 45. A and A+ are paper-tracked automatically and graded every Saturday. Analysis only — you place every order.</p>
    </Card>
  );
}
