import { fmtPct, fmtRR, getLeverageDesk, signalLabel, tradeMetrics, type LevHourly, type LevSignal } from "@/lib/moonbag/desk";
import type { LivePrice as LP } from "@/lib/moonbag/prices";
import type { DailyThesis } from "@/lib/moonbag/types";
import { load } from "../_components/data";
import { getLossJournal } from "@/lib/moonbag/lossJournal";
import { getLimits, getSizingContext, limitInputs } from "@/lib/moonbag/limits";
import { WoodsMachine } from "../_components/WoodsMachine";
import { feedHealth, getWoodsMachine } from "@/lib/moonbag/woodsMachine";
import { getGoal, getOpenPlan } from "@/lib/moonbag/openPlan";
import { TraderCode } from "../_components/TraderCode";
import { GoalBar, OpenPlanCard } from "../_components/OpenPlan";
import { getBoard, tradingWindow } from "@/lib/moonbag/board";
import { Board, type APlus } from "../_components/Board";
import { NeedsYou, type Flag } from "../_components/Attention";
import { Bars, DivergingBars, LevelLadder, Meter, Sparkline } from "../_components/charts";
import { LiveMetric, LivePrice, type Stored } from "../_components/LivePrice";
import { best, cryptoSetFrom, loadLive, storedOf } from "../_components/live";
import { DataNotice } from "../_components/Notice";
import { FeedStamps } from "../_components/FeedStamps";
import { requireOwner } from "@/lib/auth/owner";
import {
  Badge, Card, DocText, Empty, Expander, Fold, KV, LongText, Id, Mono, Note, PageHeader, Quiet, RMult, Section, Stat, Table, Ticket, TicketField, TicketFoot, TicketHead, TicketRow, Tile, Updated,
  ago, biasGlyph, biasTone, gradeTone, list, money, money0, num, px, px2, when, whenShort,
} from "../_components/ui";

export const dynamic = "force-dynamic";

const COMPONENT_LABELS: Record<string, string> = {
  htf_alignment: "Higher-timeframe alignment",
  level_quality: "Level quality",
  trigger_quality: "Trigger quality",
  reward_risk: "Reward : risk",
  regime_fit: "Regime fit",
  setup_track_record: "Setup track record",
  macro_catalyst: "Macro & catalysts",
};

const signalTone = (s: string) =>
  s === "armed" ? "cyan" : s === "triggered" || s === "taken" ? "green" : s === "watching" ? "amber" : "gray";

export default async function LeveragePage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getLeverageDesk);
  if (!data) return <DataNotice error={error} />;

  const { strategy, risk, equity, startingEquity, milestone, latest, signals, alerts, openTrades, closedTrades } = data;
  const rules = (strategy?.rules ?? {}) as Record<string, unknown>;
  const model = (strategy?.confidence_model ?? {}) as { components?: Record<string, number>; penalties?: Record<string, number>; grades?: Record<string, number> };
  const liveSetups = signals.filter((s) => ["watching", "armed", "triggered", "taken"].includes(s.status) && !s.outcome);
  const resolved = signals.filter((s) => s.outcome);
  const progress = milestone ? Math.max(0, Math.min(100, ((equity - startingEquity) / (milestone - startingEquity)) * 100)) : 100;
  // "Watch late" = the hourly Desk Lead itself has not run (agent_runs), not "no new hourly log row" — it only writes
  // lev_hourly on runs where a coin's map changes. Data freshness comes from Moonbag's own BloFin feed (every 5 min).
  // Seven independent loaders, run together (they used to run one after another, which made this page slow to open).
  const [machine, journal, limits, sizing, board, openPlan, goal] = await Promise.all([
    getWoodsMachine().catch(() => null), getLossJournal(12).catch(() => null), getLimits().catch(() => null), getSizingContext().catch(() => null),
    getBoard().catch(() => null), getOpenPlan().catch(() => null), getGoal().catch(() => null),
  ]);
  const lastRun = machine?.deskLead?.started_at ?? data.hourly[0]?.ts;
  // The Desk Lead runs every hour, a few minutes past (agent_runs, checked 2026-11-09: 168 runs in 7 days). Late = no run for 3 hours.
  const stale = lastRun ? Date.now() - new Date(lastRun).getTime() > 3 * 3600_000 : true;
  const deskBlind = machine?.deskLead ? /failed to connect|DEGRADED|not connected/i.test(machine.deskLead.summary ?? "") : false;
  const feed = machine ? feedHealth(machine.feed) : null;
  const ladder = Array.isArray(rules.milestones) ? (rules.milestones as number[]) : [240, 1000, 10000, 100000, 1000000];
  const riskPct = Number(risk?.risk_per_trade_pct ?? 2);
  const seriesFor = (asset: string) => data.hourly.filter((h) => h.asset === asset).slice(0, 24).reverse().map((h) => Number(h.price));
  const compMax = Math.max(1, ...Object.values(model.components ?? {}).map((v) => (typeof v === "number" ? v : 0)));

  // Live prices (Coinbase spot; BloFin perps track it within a few dollars) for every coin on this page.
  const cryptoSet = cryptoSetFrom(data.universe.map((u) => u.asset), Object.keys(latest));
  const inputsFor = (o: Parameters<typeof limitInputs>[0]) => (sizing && o.quantity == null ? limitInputs(o, sizing) : null);
  const win = tradingWindow();
  // A+ setups — only from strategies with a positive record (backtest or resolved signals).
  const paperScore = limits?.scoreboard.find((x) => x.origin === "paper");
  const limitRecord = `limit-sweep recipe · backtest +0.13R/trade (278) · paper ${paperScore?.closed ? `${paperScore.closed} closed, ${Number(paperScore.avg_r ?? 0).toFixed(2)}R avg` : "just started"}`;
  const aplus: APlus[] = [];
  // POSITIVE R ONLY (Stavros 2026-10-16: "if you test things and they are negative r:r, thats not something i want to do"):
  // the limit recipe's A+ cards show only while its paper record is positive (or has < 3 closed; the backtest is +0.13R).
  const limitPositive = !paperScore?.closed || Number(paperScore.closed) < 3 || Number(paperScore.avg_r ?? 0) > 0;
  if (limitPositive) for (const r of [...(board?.core ?? []), ...(board?.movers ?? [])]) {
    for (const [side, p] of [["long", r.long_plan], ["short", r.short_plan]] as const) {
      if (p && p.grade === "A+") aplus.push({ key: `b-${r.asset}-${side}`, coin: r.asset, side, entry: p.entry, stop: p.stop, tp1: p.tp1, rr: p.rr, strategy: "Range-edge limit", record: limitRecord, when: r.updated_at });
    }
  }
  for (const o of limits?.open ?? []) {
    if (limitPositive && o.origin === "paper" && o.grade === "A+" && !aplus.some((x) => x.coin === o.symbol && x.side === o.direction)) {
      aplus.push({ key: `l-${o.limit_id}`, coin: o.symbol, side: o.direction, entry: Number(o.limit_price), stop: Number(o.stop), tp1: o.tp1 == null ? null : Number(o.tp1), rr: o.plan_r == null ? null : Number(o.plan_r), tp2: o.tp2 == null ? null : Number(o.tp2), when: o.updated_at, strategy: "Paper limit (24h order)", record: limitRecord });
    }
  }
  for (const sg of signals) {
    if (sg.outcome || !["watching", "armed"].includes(sg.status) || Number(sg.confidence_grade) < 5) continue;
    const st = data.setups.find((x) => x.setup_id === sg.setup_id);
    const rec = st ? (Number(st.bt_avg_r) > 0 || Number(st.signal_avg_r) > 0) : false;
    if (!rec) continue;
    aplus.push({ key: `s-${sg.signal_id}`, coin: sg.asset, side: sg.direction, entry: Number(sg.entry), stop: Number(sg.stop), tp1: sg.tp1 == null ? null : Number(sg.tp1), rr: sg.rr_tp1 == null ? null : Number(sg.rr_tp1), tp2: sg.tp2 == null ? null : Number(sg.tp2), when: sg.created_at, strategy: st?.name ?? String(sg.setup_id), record: `backtest ${st?.bt_avg_r == null ? "—" : `${Number(st.bt_avg_r).toFixed(2)}R`} · signals ${st?.resolved ?? 0} resolved ${st?.signal_avg_r == null ? "" : `${Number(st.signal_avg_r).toFixed(2)}R`}` });
  }
  const boardUpdated = [...(board?.core ?? []), ...(board?.movers ?? [])].map((r) => r.updated_at).sort().pop() ?? null;
  const live = await loadLive(["BTC", "ETH", ...openTrades.map((t) => t.symbol), ...liveSetups.map((x) => x.asset), ...alerts.map((a) => a.asset)], cryptoSet);
  const storedFor = (asset: string): Stored | undefined => (latest[asset] ? storedOf(latest[asset].price, latest[asset].ts) : undefined);

  // ---------------------------------------------------------------- "needs you now" flags (display only — every one is a number the page already has)
  const flags: Flag[] = [];
  if (data.equityCalc?.needs_check) flags.push({ key: "balance", tone: "amber", title: "Balance check due", detail: `Last confirmed ${money(data.equityCalc.confirmed)} ${data.equityCalc.days_since_confirmed.toFixed(0)}d ago (due every 4 days) — send Grok your real BloFin balance.`, href: "#account", hrefLabel: "Account →" });
  if (stale) flags.push({ key: "stale", tone: "amber", title: "Desk Lead is late", detail: lastRun ? `Last run ${ago(lastRun)} (it runs every hour) — check the scheduled task.` : "The Desk Lead has not run yet.", href: "#hourly", hrefLabel: "Hourly log →" });
  else if (deskBlind) flags.push({ key: "blind", tone: "amber", title: "Last hourly run couldn't reach TradingView", detail: `Ran ${ago(lastRun)} without TradingView (rate limit). The Sweep machine and prices below use Moonbag's own BloFin feed and are unaffected.` });
  if (feed && feed.tone === "red") flags.push({ key: "feed", tone: "red", title: "Market data is stale — don't trade off this page", detail: `Newest closed BloFin bar ${feed.lastBar ? ago(feed.lastBar) : "missing"}. The feed refreshes every 5 minutes; if this stays red, something is broken.` });
  for (const o of limits?.open ?? []) {
    if (o.status === "touched") flags.push({ key: `touched-${o.limit_id}`, tone: "amber", title: `${o.symbol} ${o.direction === "long" ? "buy" : "sell"} limit ${px2(o.limit_price)} was touched — filled?`, detail: `${o.origin === "paper" ? "Paper limit" : "Your limit"} · stop ${px2(o.current_stop ?? o.stop)} · TP1 ${px2(o.tp1)}`, href: "#limits", hrefLabel: "Limits →" });
  }
  for (const s of liveSetups) {
    if (signalLabel(s) === "DESK ALERT") flags.push({ key: `alert-${s.signal_id}`, tone: "green", title: `DESK ALERT · ${s.asset} ${s.direction} · grade ${s.confidence_grade}`, detail: `trigger ${px(s.trigger_price ?? s.entry)} · stop ${px(s.stop)} · TP1 ${px(s.tp1)} · ${s.status}`, href: "#setups", hrefLabel: "Setup →" });
  }
  const yourLimits = (limits?.open ?? []).filter((o) => o.origin !== "paper");
  if (yourLimits.length) flags.push({ key: "limits", tone: "cyan", title: `${yourLimits.length} resting limit${yourLimits.length === 1 ? "" : "s"} working`, detail: yourLimits.map((o) => `${o.symbol} ${o.direction === "long" ? "buy" : "sell"} ${px2(o.limit_price)}`).join(" · "), href: "#limits", hrefLabel: "Limits →" });
  const closeRows = [...(board?.core ?? []), ...(board?.movers ?? [])].filter((r) => r.near && !r.cooling);
  if (closeRows.length) flags.push({ key: "close", tone: "cyan", title: `Getting close: ${closeRows.map((r) => `${r.asset} ${r.best_side === "short" ? "▼ short zone" : "▲ long zone"}`).join(" · ")}`, href: "#board", hrefLabel: "Board →" });

  const openRisk = openTrades.reduce((a, t) => a + Number(t.risk_dollars ?? 0), 0);
  const hasPaperLimits = (limits?.open ?? []).some((o) => o.origin === "paper");
  // The 3-second read at the top of "Needs you now" (display only): counts of what is already on this page, plus the
  // open-risk and 2% day-stop dollars the account card prints further down.
  const sweepRows = machine?.rows ?? [];
  const deskState = {
    feedTone: feed?.tone ?? null,
    sweepLive: sweepRows.filter((r) => !r.blocked).length,
    sweepTotal: sweepRows.length,
    sweepTriggers: sweepRows.filter((r) => r.trigger && !r.blocked).length,
    scanAt: sweepRows.map((r) => r.as_of).sort().pop() ?? null,
    yourLimits: yourLimits.length,
    touched: (limits?.open ?? []).filter((o) => o.status === "touched").length,
    openRisk,
    dayStop: equity * 0.02,
    equity,
    windowOpen: win.open,
  };

  return (
    <div className="space-y-5">
      <DataNotice error={error} />

      <PageHeader
        title="Leverage desk"
        kicker="BloFin"
        sub={<>Moonbag checks the market every hour and the Sweep machine every 15 minutes. You place every order. No trade is the default.<TraderCode /></>}
        right={
          <>
            <span className="font-mono text-[15px] font-semibold tabular-nums text-white">{money(equity)}</span>
            <Badge tone={stale ? "amber" : "green"} dot>{stale ? `Desk Lead late · ${lastRun ? ago(lastRun) : "never ran"}` : `desk checked ${lastRun ? ago(lastRun) : "—"}`}</Badge>
            {feed && <Badge tone={feed.tone} dot>{`data ${feed.lastBar ? whenShort(feed.lastBar) : "—"} · ${feed.label}`}</Badge>}
            {/* the per-coin clocks sit in the status panel's footer just below (always shown): the badge above is judged by
                the OLDEST coin, so when one feed lags (SOL, Nov 2026) they say which coin's numbers are hours old */}
          </>
        }
      />

      {/* ------------------------------------------------ 1. what needs you */}
      <NeedsYou trades={openTrades} live={live} storedFor={storedFor} aplus={aplus} flags={flags} nextCheck="The Desk Lead checks again a few minutes past each hour; the Sweep machine every 15 minutes." clocks={<FeedStamps feed={machine?.feed} />} desk={deskState} />

      {/* ------------------------------------------------ 1b. the Sweep machine — main strategy, live every 15 min */}
      {machine && machine.rows.length > 0 && <div id="woods"><WoodsMachine m={machine} sizing={sizing} /></div>}

      {/* ------------------------------------------------ 2. today's plan */}
      {openPlan && <OpenPlanCard plan={openPlan.today ?? openPlan.latest} record={openPlan.record} isToday={!!openPlan.today} />}

      {/* ------------------------------------------------ 3. the board */}
      {board && <div id="board"><Board core={board.core} movers={board.movers} weekPlan={board.weekPlan} window={win} updatedAt={boardUpdated} /></div>}

      {/* ------------------------------------------------ 4. account + goal */}
      <Card className="scroll-mt-32" tone={data.equityCalc?.needs_check ? "warn" : undefined}>
        <div id="account" className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Stat
            label="BloFin account"
            value={money(equity)}
            sub={<>{data.equityCalc ? <>calc from trades · confirmed {money(data.equityCalc.confirmed)} {data.equityCalc.days_since_confirmed.toFixed(0)}d ago{data.equityCalc.realized_since ? ` ${data.equityCalc.realized_since >= 0 ? "+" : "−"}${money(Math.abs(data.equityCalc.realized_since))} P&L since` : ""}{data.equityCalc.deposits_since ? ` + ${money(data.equityCalc.deposits_since)} deposits` : ""}{data.equityCalc.needs_check ? <> · <Badge tone="amber">balance check due (4+ days) — send Grok your real balance</Badge></> : ""}</> : <Updated label="balance" at={data.equityReportedAt} cadenceH={30} verb="reported by Grokbot" />} {milestone ? `· ${num(progress, 1)}% of the way from ${money0(startingEquity)} to ${money0(milestone)}` : "· all milestones reached"}</>}
            meter={
              milestone ? (
                <Meter value={equity - startingEquity} max={milestone - startingEquity} tone="green" height={6} labels={[money0(startingEquity), <>next milestone <b className="font-mono text-white/75">{money0(milestone)}</b></>]} />
              ) : undefined
            }
          />
          {goal && <GoalBar compact total={goal.total} blofin={goal.by.blofin.equity} coinbase={goal.by.coinbase.equity} robinhood={goal.by.robinhood.equity} pnlBlofin={goal.pnlBlofin} deposits={goal.by.blofin.deposits} />}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/[0.06] pt-3 text-[12.5px] text-white/50">
          {/* the risk dollars as instruments — the same figures as before, one per cell, in the ticket's field look */}
          <TicketRow className="min-w-0 basis-full" label="Risk per trade 0.5–2%" cols={openTrades.length ? 5 : 4}>
            <TicketField k="0.5% risk" v={money(equity * 0.005)} cls="text-white/85" />
            <TicketField k="1% risk" v={money(equity * 0.01)} sub="cards size here" cls="text-white/85" />
            <TicketField k="2% risk" v={money(equity * 0.02)} sub="most per trade" cls="text-white/85" />
            <TicketField k="Day stop · 2%" v={money(equity * 0.02)} sub="lose this today = done" cls="text-rose-300" />
            {openTrades.length ? <TicketField k="Open risk" v={money(openRisk)} sub={`${openTrades.length} open trade${openTrades.length === 1 ? "" : "s"}`} cls="text-white/85" /> : null}
          </TicketRow>
          <details className="group min-w-0 basis-full">
            <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center text-[12px] text-white/45 hover:text-white/75 [&::-webkit-details-marker]:hidden"><span className="group-open:hidden">risk rules &amp; milestone ladder ▾</span><span className="hidden group-open:inline">risk rules &amp; milestone ladder ▴</span></summary>
            <div className="mt-2">
            <p className="text-[12.5px] leading-snug text-white/55">Your rules (11/9): 0.5–2% per trade, sized at 1% until your last 20 trades are positive · 2% max daily drawdown · two losses in a day = done · aim 1 : 2 (1 : 1 sometimes) · 50%+ win rate · 10% high-conviction trade paused for now · cross margin · margin ≤ {num(risk?.max_margin_pct ?? 50, 0)}% of the balance{risk?.max_margin_dollars != null ? ` and ${money(risk.max_margin_dollars)}` : ""} · max {num(risk?.max_leverage, 0)}x. Cards size at 1%.</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[11.5px] tabular-nums text-white/40">
              {ladder.map((m, i) => (
                <span key={m} className="inline-flex items-center gap-1.5">
                  <span className={m <= equity ? "text-accent-green" : m === milestone ? "text-white/80" : ""}>{money0(m)}</span>
                  {i < ladder.length - 1 && <span className="text-white/25">→</span>}
                </span>
              ))}
            </div>
            <div className="mt-2"><Updated at={lastRun} cadenceH={2} verb="Desk Lead · last run" /> {stale ? "— no Desk Lead run in the last 3 hours." : "— running every hour. Pings DESK ALERTs (grade 3+ that pass the checklist); the Sweep machine updates every 15 minutes."}</div>
            </div>
          </details>
        </div>
      </Card>

      {/* ------------------------------------------------ 5. BTC / ETH bias & levels */}
      <div className="grid gap-3 lg:grid-cols-2">
        {["BTC", "ETH"].map((a) => (
          <AssetCard
            key={a}
            asset={a}
            h={latest[a]}
            live={live[a]}
            series={seriesFor(a)}
            thesis={data.theses.find((t) => t.asset === a)}
            alerts={alerts.filter((x) => x.asset === a && x.status === "active")}
          />
        ))}
      </div>

      {/* ------------------------------------------------ 6. setups being watched — a card when there are any, a quiet line when not */}
      <div id="setups" className="scroll-mt-32">
        {liveSetups.length ? (
          <Card title="Setups Moonbag is watching" right={<Badge tone="cyan">{liveSetups.length} open</Badge>}>
            <div className="grid gap-3 lg:grid-cols-2">{liveSetups.map((s) => <SignalCard key={s.signal_id} s={s} max={model.components} live={live[s.asset]} stored={storedFor(s.asset)} />)}</div>
          </Card>
        ) : (
          <Fold title="Setups Moonbag is watching" count="0">
            <Empty>No setup forming right now. That is the normal state — Moonbag is waiting for price to reach a level.</Empty>
          </Fold>
        )}
      </div>

      {/* ------------------------------------------------ 7. limits — loud when you have one resting, quiet when it is only paper */}
      {limits && (
        <div id="limits" className="scroll-mt-32">
          <Fold
            open={yourLimits.length > 0 || limits.open.some((o) => o.status === "touched")}
            title="Open limits"
            count={`${yourLimits.length} yours · ${limits.open.length - yourLimits.length} paper`}
            right={yourLimits.length ? <Badge tone="cyan" dot>{yourLimits.length} resting</Badge> : hasPaperLimits ? <span>paper only</span> : <span>none</span>}
            sub="Your resting BloFin limit orders (Grok records them; each has a TradingView alert at its price) and Moonbag's paper limits testing the backtested limit recipe."
          >
            {/* the fold's own clock: the newest order record in this list (each ticket carries its own stamp too) */}
            {limits.open.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <Updated label="limits" at={limits.open.map((o) => o.updated_at).sort().pop() ?? null} cadenceH={24} verb="newest order update" />
              </div>
            )}
            {/* every resting limit as a ticket — the same object as the open-trade, A+ and Sweep-machine tickets. Yours first, at every
                width. Paper limits are quiet tickets on a phone (where the 11-column table below cannot fit); from md up they stay in the table. */}
            {limits.open.length > 0 && (
              <div className={`mb-4 grid gap-3 lg:grid-cols-2 ${yourLimits.length ? "" : "md:hidden"}`}>
                {[...yourLimits, ...limits.open.filter((o) => o.origin === "paper")].map((o) => {
                  const i = inputsFor(o);
                  const touched = o.status === "touched";
                  const paper = o.origin === "paper";
                  return (
                    <Ticket key={`tk-${o.limit_id}`} tone={touched ? "caution" : paper ? "parked" : "plain"} className={paper ? "md:hidden" : ""}>
                      <TicketHead coin={o.symbol} side={o.direction} right={<span>plan R:R <strong className="text-white">{fmtRR(o.plan_r == null ? null : Number(o.plan_r))}</strong></span>}>
                        {paper ? <Badge tone="gray">paper · not placed</Badge> : <Badge tone="cyan" dot>{o.origin === "moonbag" ? "Moonbag pick · on BloFin" : "yours · on BloFin"}</Badge>}
                        {o.grade ? <Badge tone={o.grade === "A+" ? "green" : o.grade === "A" ? "cyan" : "amber"}>{o.grade}</Badge> : null}
                        <Badge tone={touched ? "amber" : "gray"} dot={touched}>{touched ? "touched — filled?" : "working"}</Badge>
                      </TicketHead>
                      <TicketRow className="mt-3" label="Order">
                        <TicketField k={o.direction === "long" ? "Buy limit" : "Sell limit"} v={px2(o.limit_price)} />
                        <TicketField k="Stop loss" v={px2(o.current_stop ?? o.stop)} sub={i ? `${num(i.stopPct, 2)}% from the limit` : undefined} cls="text-rose-300" />
                        <TicketField k="TP1" v={px2(o.tp1)} sub={o.plan_r == null ? undefined : `${num(o.plan_r, 1)}R`} cls="text-accent-green" />
                        <TicketField k="TP2 · runner" v={o.tp2 == null ? "—" : px2(o.tp2)} cls="text-accent-green" />
                      </TicketRow>
                      <TicketRow className="mt-3" label={o.quantity == null && i ? "Position · suggested" : "Position"} cols={i ? 5 : 4}>
                        <TicketField k="Size" v={o.quantity != null ? `${num(o.quantity, 4)} ${o.symbol}` : i ? `${i.qty} ${o.symbol}` : "—"} sub={o.quantity == null && i ? `≈ ${money(i.notional)}` : undefined} />
                        <TicketField k="Leverage" v={o.leverage != null ? `${num(o.leverage, 0)}x` : i ? `${i.leverage}x` : "—"} />
                        <TicketField k="Margin" v={o.margin != null ? money(o.margin) : i ? money(i.margin) : "—"} />
                        <TicketField k="Risk" v={o.risk_dollars != null ? money(o.risk_dollars) : i ? money(i.riskUsd) : "—"} sub={o.risk_percent != null ? `${num(o.risk_percent, 2)}% of the account` : o.risk_dollars == null && i ? `${num(i.riskPct, 2)}% of the account` : undefined} cls="text-rose-300" />
                        {i ? <TicketField k="Liq ≈" v={px2(i.liq)} sub={i.liqOk ? "beyond 1.25× stop" : "⚠ too close to stop"} cls={i.liqOk ? "text-amber-200" : "text-rose-300"} /> : null}
                      </TicketRow>
                      {o.invalid_if && <div className="mt-3 rounded-md bg-amber-300/[0.06] px-2.5 py-1.5 text-[12.5px] leading-snug text-amber-100/90"><strong className="text-amber-100">Cancel if:</strong> {o.invalid_if}</div>}
                      <TicketFoot>
                        <Updated label="order" at={o.updated_at} cadenceH={24} verb="updated" />
                        <span>recorded {whenShort(o.created_at)}</span>
                        <span>cancel by {o.expires_at ? whenShort(o.expires_at) : "— (until cancelled)"}</span>
                        {o.touched_at && <span className="text-amber-200/80">touched {whenShort(o.touched_at)}</span>}
                        <Id>{o.limit_id}</Id>
                        {i ? <a href={`#inputs-${o.limit_id}`} className="-my-3 ml-auto inline-flex min-h-[40px] items-center whitespace-nowrap text-accent-cyan hover:underline">full trade inputs ↓</a> : null}
                      </TicketFoot>
                    </Ticket>
                  );
                })}
              </div>
            )}
            {/* the side-by-side table: every limit incl. paper. Hidden on a phone only when the tickets above already show each row. */}
            <div className={limits.open.length > 0 ? "hidden md:block" : ""}>
            <Table
              head={["Coin", "Side", "Limit", "Stop", "TP1", "TP2", "R : R", "Size", "Status", "Expires", "Updated"]}
              align={["l", "l", "r", "r", "r", "r", "r", "r", "l", "l", "l"]}
              minWidth={980}
              rows={limits.open.map((o) => [
                <span key="c"><strong className="text-white">{o.symbol}</strong>{" "}<Badge tone={o.origin === "paper" ? "gray" : "cyan"}>{o.origin === "paper" ? "paper" : o.origin === "moonbag" ? "Moonbag pick" : "yours"}</Badge>{o.grade ? <>{" "}<Badge tone={o.grade === "A+" ? "green" : o.grade === "A" ? "cyan" : "amber"}>{o.grade}</Badge></> : null}<br /><Id>{o.limit_id}</Id></span>,
                <Badge key="d" tone={biasTone(o.direction)}>{biasGlyph(o.direction)} {o.direction === "long" ? "buy" : "sell"}</Badge>,
                <span key="l" className="font-mono tabular-nums text-white">{px2(o.limit_price)}</span>,
                <span key="s" className="font-mono tabular-nums text-rose-300">{px2(o.current_stop ?? o.stop)}</span>,
                <span key="t" className="font-mono tabular-nums text-accent-green">{px2(o.tp1)}</span>,
                <span key="t2" className="font-mono tabular-nums text-accent-green/80">{o.tp2 == null ? "—" : px2(o.tp2)}</span>,
                <strong key="r" className="text-white">{fmtRR(o.plan_r == null ? null : Number(o.plan_r))}</strong>,
                <span key="q" className="text-white/70">{o.quantity != null ? <>{num(o.quantity, 4)}{o.leverage != null ? ` · ${num(o.leverage, 0)}x` : ""}</> : (() => { const i = inputsFor(o); return i ? <a href={`#inputs-${o.limit_id}`} className="text-accent-cyan underline decoration-dotted underline-offset-2" title={i.text}>{i.qty} · {i.leverage}x</a> : "—"; })()}</span>,
                <Badge key="st" tone={o.status === "touched" ? "amber" : "gray"}>{o.status === "touched" ? "touched — filled?" : "working"}</Badge>,
                <span key="e" className="whitespace-nowrap text-white/60">{o.expires_at ? whenShort(o.expires_at) : "until cancelled"}</span>,
                <span key="u" className="whitespace-nowrap text-white/60">{whenShort(o.updated_at)}</span>,
              ])}
              empty="No resting limits. Tell Grok when you place one and it shows up here with a TradingView alert at its price."
            />
            </div>
            {yourLimits.some((o) => (o as typeof o & { invalid_if?: string | null }).invalid_if) && (
              <div className="mt-3 space-y-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.04] px-3 py-2 text-[13px] text-white/80">
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-200/80">Invalid if → cancel the limit (TradingView pings you)</div>
                {yourLimits.map((o) => {
                  const inv = (o as typeof o & { invalid_if?: string | null }).invalid_if;
                  return inv ? <p key={`inv-${o.limit_id}`}><strong className="text-white">{o.symbol}</strong> <span className="text-white/45">{o.limit_id}</span> — {inv}</p> : null;
                })}
              </div>
            )}
            {sizing && limits.open.some((o) => inputsFor(o)) && (
              <Section
                title="Trade inputs"
                right={<span className="font-mono text-[11.5px] tabular-nums text-white/60">sized on balance <span className="text-white/85">{money(sizing.equity)}</span>{sizing.equityAt ? ` · reported ${whenShort(sizing.equityAt)} (${ago(sizing.equityAt)})` : ""}</span>}
              >
                <div className="grid gap-2">
                  {limits.open.map((o) => {
                    const i = inputsFor(o);
                    if (!i) return null;
                    const sideWord = o.direction === "long" ? "Buy" : "Sell";
                    const long = o.direction === "long";
                    return (
                      <div key={o.limit_id} id={`inputs-${o.limit_id}`} className="scroll-mt-32">
                        <Expander
                          summary={
                            <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                              <span className="whitespace-nowrap">
                                <strong className="text-white">{o.symbol}</strong>{" "}
                                <span className={`text-[12px] font-semibold tracking-wide ${long ? "text-accent-green" : "text-rose-300"}`}>{long ? "▲ BUY" : "▼ SELL"} LIMIT</span>{" "}
                                <span className="fig font-mono font-semibold text-white">{px2(o.limit_price)}</span>
                              </span>
                              <span className="font-mono text-[12px] tabular-nums text-white/55">
                                <span className="text-white/85">{i.qty} {o.symbol}</span> · {i.leverage}x · margin {money(i.margin)} · risk <span className="text-rose-300">{money(i.riskUsd)}</span> ({num(i.riskPct, 2)}%)
                              </span>
                              <Badge tone={o.origin === "paper" ? "gray" : "cyan"}>{o.origin === "paper" ? "paper" : o.origin === "moonbag" ? "Moonbag pick" : "yours"}</Badge>
                              {i.notes.length > 0 && <Badge tone="amber">{i.notes.length} note{i.notes.length > 1 ? "s" : ""}</Badge>}
                            </span>
                          }
                        >
                          {/* laid out like BloFin's order form: what to type (Order), what it commits (Position), how it comes off (Exits) */}
                          <div className="-ml-[22px] sm:ml-0">
                            <div className="space-y-0.5 text-[13px] leading-snug text-white/80">
                              {i.plan.map((x) => <div key={x}>{x}</div>)}
                            </div>
                            <TicketRow className="mt-3" label="Order · limit · cross margin">
                              <TicketField k={`${sideWord} limit`} v={px2(o.limit_price)} />
                              <TicketField k="Stop loss" v={px2(o.current_stop ?? o.stop)} sub={`${num(i.stopPct, 2)}% from the limit`} cls="text-rose-300" />
                              <TicketField k="TP1" v={px2(o.tp1)} sub={fmtRR(o.plan_r == null ? null : Number(o.plan_r))} cls="text-accent-green" />
                              <TicketField k="TP2 · runner" v={px2(o.tp2)} cls="text-accent-green" />
                            </TicketRow>
                            <TicketRow className="mt-3" label={`Position · set BloFin's size unit to ${o.symbol}`} cols={5}>
                              <TicketField k="Size" v={`${i.qty} ${o.symbol}`} sub={`≈ ${money(i.notional)}`} />
                              <TicketField k="Leverage" v={`${i.leverage}x`} sub={`max ${i.ceiling}x`} />
                              <TicketField k="Margin" v={money(i.margin)} />
                              <TicketField k="Risk" v={money(i.riskUsd)} sub={`${num(i.riskPct, 2)}% of ${money(sizing.equity)}`} cls="text-rose-300" />
                              <TicketField k="Liq ≈" v={px2(i.liq)} sub={i.liqOk ? "beyond 1.25× stop" : "⚠ too close to stop"} cls={i.liqOk ? "text-amber-200" : "text-rose-300"} />
                            </TicketRow>
                            <TicketRow className="mt-3" label="Exits · three take-profits" cols={3}>
                              <TicketField k="+1R · take 50%" v={px2(i.halfAt)} sub={`${i.qtyHalf} ${o.symbol} · then stop to entry`} cls="text-accent-green" />
                              <TicketField k="TP1 · take 30%" v={px2(o.tp1)} sub={`${i.qtyTp1} ${o.symbol} · ${fmtRR(o.plan_r == null ? null : Number(o.plan_r))}`} cls="text-accent-green" />
                              <TicketField k="TP2 · last 20%" v={px2(o.tp2)} sub={`${i.qtyTp2} ${o.symbol}`} cls="text-accent-green" />
                            </TicketRow>
                            <TicketRow className="mt-3" label="Quick mode instead · one target">
                              <TicketField k="Take profit · 2R" v={px2(i.quickTp)} cls="text-accent-green" />
                              <TicketField k="Stop to entry at +1R" v={px2(i.quickBe)} />
                            </TicketRow>
                            <div className="mt-3 rounded-md bg-amber-300/[0.06] px-2.5 py-1.5 text-[12.5px] leading-snug text-amber-100/90"><strong className="text-amber-100">Cancel:</strong> {o.expires_at ? `${whenShort(o.expires_at)} if not filled, ` : ""}or if price reaches TP1 first</div>
                            {i.notes.length > 0 && <Note className="mt-2">{i.notes.join(" · ")}</Note>}
                            <TicketFoot>
                              <Updated label="order" at={o.updated_at} cadenceH={24} verb="updated" />
                              <span>balance {money(sizing.equity)}{sizing.equityAt ? ` · reported ${whenShort(sizing.equityAt)}` : ""}</span>
                              <Id>{o.limit_id}</Id>
                            </TicketFoot>
                            <div className="mt-2 text-[12px] text-white/45">After you place it, tell Grok so it records the order.</div>
                          </div>
                        </Expander>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[12px] text-white/45">Sized from the latest BloFin balance Grok reported. If your balance changed, have Grok post it first. Analysis only — you place every order.</p>
              </Section>
            )}
            {limits.scoreboard.length > 0 && (
              <Section title="Limit scoreboard" right={<span>feeds the Saturday review</span>}>
                <div className="grid gap-3 lg:grid-cols-3">
                  {limits.scoreboard.map((b) => {
                    const rTone = Number(b.avg_r) > 0 ? "text-accent-green" : Number(b.avg_r) < 0 ? "text-rose-300" : "text-white/50";
                    return (
                      <div key={b.origin} className="min-w-0 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">{b.origin === "paper" ? "Moonbag paper" : b.origin === "moonbag" ? "Moonbag picks you placed" : "Your own limits"}</div>
                          <div className={`fig font-mono text-[17px] font-semibold leading-none ${rTone}`}>{b.avg_r == null ? "—" : `${Number(b.avg_r).toFixed(2)}R`} <span className="text-[11px] font-normal tracking-normal text-white/40">avg</span></div>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-x-2 gap-y-2.5">
                          <TicketField k="Placed" v={b.placed} cls="text-white/85" />
                          <TicketField k="Filled" v={b.filled} cls="text-white/85" />
                          <TicketField k="Closed" v={b.closed} cls="text-white/85" />
                          <TicketField k="Target" v={b.targets} cls="text-accent-green" />
                          <TicketField k="Break-even" v={b.breakevens} cls="text-white/70" />
                          <TicketField k="Stop" v={b.stops} cls="text-rose-300" />
                        </div>
                        <div className="mt-3 border-t border-white/[0.06] pt-2 font-mono text-[11.5px] tabular-nums text-white/45">total <span className={rTone}>{b.total_r == null ? "—" : `${Number(b.total_r).toFixed(1)}R`}</span> across {b.closed} closed</div>
                      </div>
                    );
                  })}
                </div>
              </Section>
            )}
          </Fold>
        </div>
      )}

      {/* ------------------------------------------------ 8. everything else — present, quiet */}
      <Quiet title="Everything else on this desk" sub="tap any row to open it">
        <Fold title="Open trades — every column" count={openTrades.length} right={openTrades.length ? <Mono>risk {money(openRisk)}</Mono> : undefined}>
          <Table
            head={["Trade", "Side", "R : R", "Account % (stop / target)", "Entry", "Stop (orig / now)", "Targets", "Risk $", "Still open", "Banked", "Size · Lev", "Opened"]}
            align={["l", "l", "r", "r", "r", "r", "l", "r", "r", "r", "l", "l"]}
            minWidth={1180}
            rows={openTrades.map((t) => { const m = tradeMetrics(t); const riskFree = t.direction === "short" ? Number(t.current_stop) <= Number(t.entry) : Number(t.current_stop) >= Number(t.entry); return [
              <span key="i"><strong className="text-white">{t.symbol}</strong><br /><Id>{t.trade_id}</Id></span>,
              <Badge key="d" tone={biasTone(t.direction)}>{biasGlyph(t.direction)} {t.direction}</Badge>,
              <strong key="rr" className="text-white">{fmtRR(m.rr)}</strong>,
              <span key="pc"><span className={Number(m.riskPct) < 0 ? "text-rose-300" : "text-accent-green"}>{fmtPct(m.riskPct)}</span> <span className="text-white/30">/</span> <span className="text-accent-green">{fmtPct(m.rewardPct)}</span></span>,
              num(t.entry),
              <span key="st">{num(t.stop)} <span className="text-white/30">/</span> {num(t.current_stop)}{riskFree && <> <Badge tone="green">risk-free</Badge></>}</span>,
              <span key="tg" className="font-mono tabular-nums">{([[t.current_tp1 ?? t.tp1 ?? t.target, t.current_tp1_qty], [t.current_tp2 ?? t.tp2, t.current_tp2_qty], [t.current_tp3 ?? t.tp3, t.current_tp3_qty]] as [unknown, unknown][])
                .filter(([px]) => px != null)
                .map(([px, q]) => `${num(px)}${q != null && Number(t.qty_open ?? t.quantity) > 0 ? ` (${num((100 * Number(q)) / Number(t.qty_open ?? t.quantity), 0)}%)` : ""}`)
                .join(" · ") || "—"}{t.current_tp1_qty != null && <div className="text-[11.5px] text-accent-green/80">rest rides — runner</div>}</span>,
              money(t.risk_dollars),
              <span key="qo">{num(t.qty_open ?? t.quantity, 4)}{t.quantity ? <span className="text-white/45"> ({num((100 * Number(t.qty_open ?? t.quantity)) / Number(t.quantity), 0)}%)</span> : null}</span>,
              <span key="bk" className={Number(t.banked_pnl) > 0 ? "text-accent-green" : Number(t.banked_pnl) < 0 ? "text-rose-300" : "text-white/50"}>{Number(t.banked_pnl) ? `${Number(t.banked_pnl) > 0 ? "+" : ""}${money(t.banked_pnl)}` : "—"}</span>,
              <span key="sz" className="font-mono tabular-nums text-white/75">{money(t.position_notional)} · {num(t.leverage)}x · m {money(t.margin)}</span>,
              <span key="op" className="whitespace-nowrap text-white/60">{when(t.opened_at)}</span>,
            ]; })}
            empty="No open trade. Tell Moonbag (or Grokbot) when you take one and it shows up here with its next levels."
          />
        </Fold>

        {journal && (
          <Fold
            title="Trade journal — summary, losses & pre-trade checks"
            count={journal.entries.length}
            right={journal.patterns.length ? <Badge tone="amber">{journal.patterns.length} pattern{journal.patterns.length === 1 ? "" : "s"}</Badge> : undefined}
            sub="Every loss and near-miss, why it happened, and the check that catches it next time. Grok and the desk read this before giving trade inputs."
          >
            {journal.mistakes.length > 0 && (
              <Section title="Summary — what keeps repeating" right={<span>all closed BloFin trades · costliest first</span>}>
                <div className="mb-3 rounded-lg border border-accent-green/20 bg-accent-green/[0.04] p-3">
                  <div className="text-[12px] uppercase tracking-wide text-white/50">Top 3 to work on</div>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13px] leading-snug text-white/85">
                    {journal.mistakes.slice(0, 3).map((m) => <li key={m.pattern}>{m.rule}</li>)}
                  </ol>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {journal.mistakes.map((m) => (
                    <div key={m.pattern} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={m.trend.startsWith("improving") ? "green" : "red"}>{m.trend}</Badge>
                        <strong className="text-[13px] text-white">{m.label}</strong>
                      </div>
                      <p className="mt-1.5 text-[12px] text-white/60">{m.times}x · {m.losses} loss{m.losses === 1 ? "" : "es"} · cost {num(m.r_cost)}R · this week {m.last_7d} vs {m.before_7d} before</p>
                    </div>
                  ))}
                </div>
                {journal.filters.length > 0 && (
                  <div className="mt-3 text-[12px] leading-relaxed text-white/60">
                    <div className="uppercase tracking-wide text-white/45">Line filters — followed vs ignored</div>
                    {journal.filters.map((f) => (
                      <div key={f.filter_id}>{f.rule} — followed {f.n_followed} ({num(f.r_followed ?? 0)}R) · ignored {f.n_ignored} ({num(f.r_ignored ?? 0)}R)</div>
                    ))}
                  </div>
                )}
              </Section>
            )}
            {journal.leaks.length > 0 && (
              <Section title="Where you lose money" right={<span>all closed BloFin trades · buckets of 3+</span>}>
                <div className="grid gap-2 md:grid-cols-2">
                  {journal.leaks.filter((k) => k.flag).sort((a, b) => Number(a.usd_total) - Number(b.usd_total)).map((k) => (
                    <div key={`${k.dim}-${k.bucket}`} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={k.flag === "worst" ? "red" : "green"}>{k.flag === "worst" ? "leak" : "edge"}</Badge>
                        <strong className="text-[13px] text-white">{k.dim}: {k.bucket}</strong>
                      </div>
                      <p className="mt-1.5 text-[12px] text-white/60">{k.n} trades · {k.wins} wins · {num(k.r_total)}R · {money(k.usd_total)}</p>
                      {k.lesson && <p className="mt-1 text-[12px] text-white/70">lesson: {k.lesson}</p>}
                    </div>
                  ))}
                </div>
                {journal.early && journal.early.n > 0 && (
                  <p className="mt-3 text-[12px] leading-relaxed text-white/60">
                    Hand exits vs holding to the original TP1 (24h later): took {num(journal.early.r_taken ?? 0)}R · holding would have made {num(journal.early.r_if_held_to_tp1 ?? 0)}R · {journal.early.early_was_right} early exits were right, {journal.early.held_would_pay} would have paid to hold.
                  </p>
                )}
                <Table
                  head={["Group", "Bucket", "Trades", "Wins", "R", "$"]}
                  align={["l", "l", "r", "r", "r", "r"]}
                  minWidth={560}
                  rows={journal.leaks.map((k) => [
                    <span key="g" className="text-white/60">{k.dim}</span>,
                    <span key="b" className="text-white">{k.bucket}</span>,
                    <span key="n">{k.n}</span>,
                    <span key="w">{k.wins}</span>,
                    <span key="r" className={Number(k.r_total) < 0 ? "text-rose-300" : "text-accent-green"}>{num(k.r_total)}</span>,
                    <span key="u" className={Number(k.usd_total) < 0 ? "text-rose-300" : "text-accent-green"}>{money(k.usd_total)}</span>,
                  ])}
                  empty="No closed trades yet."
                />
              </Section>
            )}
            {journal.patterns.length > 0 && (
              <Section title="Pre-trade checks" right={<span>most repeated first</span>}>
                <div className="grid gap-2 md:grid-cols-2">
                  {journal.patterns.map((p) => (
                    <div key={p.tag} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={p.losses ? "red" : "amber"}>{p.tag.replace(/_/g, " ")}</Badge>
                        <span className="text-[12px] text-white/50">{p.times}x{p.losses ? ` · ${p.losses} loss${p.losses > 1 ? "es" : ""} ${money(p.cost_usd)}` : " · no cost yet"}</span>
                      </div>
                      {p.latest_check && <p className="mt-1.5 text-[13px] leading-snug text-white/80">{p.latest_check}</p>}
                    </div>
                  ))}
                </div>
              </Section>
            )}
            <Section title="Entries" right={<span>newest first</span>}>
              <Table
                head={["Date", "Trade", "Result", "Why", "Lesson"]}
                align={["l", "l", "r", "l", "l"]}
                minWidth={760}
                rows={journal.entries.map((e) => [
                  <span key="d" className="whitespace-nowrap text-white/60">{e.trade_date ?? whenShort(e.created_at)}</span>,
                  <span key="t"><strong className="text-white">{e.symbol ?? "—"}</strong>{e.direction ? ` ${e.direction}` : ""} <Badge tone={e.kind === "loss" ? "red" : "amber"}>{e.kind === "loss" ? "loss" : "near-miss"}</Badge></span>,
                  <span key="r" className={e.pnl != null && Number(e.pnl) < 0 ? "text-rose-300" : "text-white/50"}>{e.pnl != null ? money(e.pnl) : "—"}{e.r_multiple != null ? ` · ${num(e.r_multiple)}R` : ""}</span>,
                  <span key="w" className="text-white/80">{e.why_lost ?? e.what_happened}</span>,
                  <span key="l" className="text-white/70">{e.lesson ?? "—"}</span>,
                ])}
                empty="No losses journaled yet."
              />
            </Section>
          </Fold>
        )}

        <Fold title={strategy ? `Current strategy — v${strategy.version}` : "Current strategy"} right={strategy && <Mono>updated {when(strategy.created_at)}</Mono>}>
          {strategy ? (
            <>
              <LongText text={strategy.summary} max={260} className="text-[14px] leading-relaxed text-white/85" />
              <div className="mt-4 grid gap-5 lg:grid-cols-2">
                <Section title="Rules">
                  <KV
                    rows={[
                      ["Coins", Array.isArray(rules.assets) ? (rules.assets as string[]).join(", ") : "BTC, ETH"],
                      ["Positions at once", num(rules.max_positions, 0)],
                      ["Trade only at grade", `${num(rules.min_grade_to_trade, 0)} or 5`],
                      ["Risk by grade", Object.entries((rules.risk_pct_by_grade as Record<string, number>) ?? {}).sort().reverse().map(([g, p]) => `grade ${g} → ${p}%`).join(" · ") || "—"],
                      ["Minimum reward to TP1", `${num(rules.min_rr_tp1, 1)}R (aim ${num(rules.target_rr_tp1, 1)}R+)`],
                      ["At TP1", `close ${num(Number(rules.tp1_take_fraction ?? 0.5) * 100, 0)}%, ${String(rules.after_tp1 ?? "stop to breakeven")}`],
                      ["Time stop", `${num(rules.max_hold_hours, 0)} hours`],
                      ["Core hours", String(rules.core_hours ?? "—")],
                      ["Levels from / trigger on", `${Array.isArray(rules.level_timeframes) ? (rules.level_timeframes as string[]).join(", ") : "4h, 1D"} / ${String(rules.trigger_timeframe ?? "1h")}`],
                      ["After 2 losses in a row", "half risk until a win"],
                    ]}
                  />
                </Section>
                <Section title="How the confidence score is built" right={<span>points per component</span>}>
                  <Bars
                    tone="cyan"
                    max={compMax}
                    labelWidth="minmax(120px, 45%)"
                    items={Object.entries(model.components ?? {}).map(([k, pts]) => ({ label: COMPONENT_LABELS[k] ?? k, value: typeof pts === "number" ? pts : null }))}
                  />
                  <Note>
                    Penalties: {Object.entries(model.penalties ?? {}).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(" · ") || "—"}.
                    {" "}Grades: {Object.entries(model.grades ?? {}).sort((a, b) => Number(b[0]) - Number(a[0])).filter(([, v]) => Number(v) > 0).map(([g, v]) => `${v}+ = ${g}`).join(" · ")}.
                  </Note>
                </Section>
              </div>
              <div className="mt-4">
                <DocText summary="Read the full strategy" text={strategy.markdown} />
              </div>
              {strategy.change_reason && <LongText text={strategy.change_reason} label="Why this version:" max={160} className="mt-3 text-[12.5px] leading-snug text-white/50" />}
            </>
          ) : (
            <Empty>No strategy saved yet.</Empty>
          )}
        </Fold>

        <Fold title="Playbook — setups and their record" count={data.setups.length}>
          <Table
            head={["Setup", "Status", "Works in", "Backtest", "Backtest avg R", "Signals graded", "Signal avg R"]}
            align={["l", "l", "l", "l", "r", "l", "r"]}
            rows={data.setups.map((s) => [
              <span key="n"><strong className="text-white">{s.name}</strong><br /><Id>{s.setup_id}</Id></span>,
              <Badge key="s" tone={s.status === "live" ? "green" : s.status === "paper" ? "cyan" : s.status === "retired" ? "red" : s.status === "standby" ? "cyan" : "amber"} dot>{s.status}</Badge>,
              s.best_regime ?? "—",
              s.bt_trades != null ? <span key="bt" className="font-mono tabular-nums">{s.bt_trades} trades · {num(s.bt_win_rate, 0)}% wins <span className="text-white/45">· {s.bt_asset} {s.bt_timeframe}</span></span> : "—",
              <RMult key="b" v={s.bt_avg_r} />,
              s.resolved ? <span key="g" className="font-mono tabular-nums">{s.resolved} <span className="text-white/45">({num(s.win_rate_pct, 0)}% wins, {s.taken ?? 0} taken)</span></span> : <span key="g" className="font-mono text-white/45">0</span>,
              <RMult key="r" v={s.signal_avg_r} />,
            ])}
            empty="No setups in the playbook yet."
          />
          {!!data.playbook.length && (
            <div className="mt-4 grid gap-2 lg:grid-cols-2">
              {data.playbook.map((p) => (
                <Expander key={p.setup_id} summary={<span><strong className="text-white/90">{p.name}</strong> <span className="text-white/45">— rules</span></span>}>
                  <div className="space-y-1.5 text-[13px] leading-snug text-white/70">
                    {p.description && <p>{p.description}</p>}
                    <KV rows={[["Entry", <span key="e" className="font-sans text-left text-white/80">{p.entry_rule}</span>], ["Stop", <span key="s" className="font-sans text-white/80">{p.stop_rule}</span>], ["Target", <span key="t" className="font-sans text-white/80">{p.target_rule}</span>]]} />
                    {p.notes && <p className="text-white/55"><span className="text-white/45">Evidence so far: </span>{p.notes}</p>}
                  </div>
                </Expander>
              ))}
            </div>
          )}
        </Fold>

        <Fold title="Closed BloFin trades" count={closedTrades.length} right={closedTrades.length ? <Mono>last {Math.min(10, closedTrades.length)}</Mono> : undefined}>
          {closedTrades.length > 0 && (
            <DivergingBars
              className="mb-4"
              labelWidth="minmax(96px, 36%)"
              format={(v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}R`}
              items={closedTrades.slice(0, 10).map((t) => ({ label: `${t.symbol} ${t.direction}`, sub: when(t.closed_at), value: t.r_multiple == null ? null : Number(t.r_multiple) }))}
            />
          )}
          <Table
            head={["Coin", "Side", "Planned R : R", "Risked", "Result", "R", "P&L", "Lev", "Closed"]}
            align={["l", "l", "r", "r", "r", "r", "r", "r", "l"]}
            dense
            rows={closedTrades.slice(0, 10).map((t) => { const m = tradeMetrics(t); return [
              <strong key="s" className="text-white">{t.symbol}</strong>,
              <Badge key="d" tone={biasTone(t.direction)}>{biasGlyph(t.direction)} {t.direction}</Badge>,
              fmtRR(m.rr),
              <span key="rk" className="text-rose-300">{fmtPct(m.riskPct)}</span>,
              <span key="rs" className={Number(m.resultPct) >= 0 ? "text-accent-green" : "text-rose-300"}>{fmtPct(m.resultPct, 2)}</span>,
              <RMult key="r" v={t.r_multiple} />,
              <span key="p" className={Number(t.realized_pnl) >= 0 ? "text-accent-green" : "text-rose-300"}>{money(t.realized_pnl)}</span>,
              `${num(t.leverage, 0)}x`,
              <span key="c" className="whitespace-nowrap text-white/60">{when(t.closed_at)}</span>,
            ]; })}
            empty="No closed trades yet."
          />
        </Fold>

        <Fold title="Is the confidence score honest?" sub="Higher grades should win more and earn more R. If they don't, the weekly review tightens the score.">
          {data.calibration.some((c) => c.resolved > 0) && (
            <Bars
              className="mb-4"
              max={100}
              labelWidth="minmax(90px, 30%)"
              format={(v) => `${num(v, 0)}%`}
              items={data.calibration.filter((c) => c.resolved > 0).map((c) => ({ label: `grade ${c.confidence_grade ?? "—"}`, sub: `${c.resolved} graded`, value: c.win_rate_pct, tone: gradeTone(c.confidence_grade) }))}
            />
          )}
          <Table
            head={["Grade", "Signals", "Graded", "Win rate", "Avg R", "Taken"]}
            align={["l", "r", "r", "r", "r", "r"]}
            minWidth={0}
            rows={data.calibration.map((c) => [
              <Badge key="g" tone={gradeTone(c.confidence_grade)}>grade {c.confidence_grade ?? "—"}</Badge>,
              c.signals,
              c.resolved,
              c.resolved ? `${num(c.win_rate_pct, 0)}%` : "—",
              <RMult key="r" v={c.avg_r} />,
              c.taken,
            ])}
            empty="No graded signals yet. Every signal is followed after it triggers, taken or not, so this table fills in on its own."
          />
        </Fold>

        <Fold title="24-hour lookbacks — what could have gone better" count={data.lookbacks.length}>
          {data.lookbacks.length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {data.lookbacks.map((l) => (
                <Tile key={l.trade_id} tone={l.verdict === "well_managed" ? "accent" : l.verdict === "lucky" || l.verdict === "should_have_skipped" ? "warn" : undefined}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-[14px] text-white">{l.symbol}</strong>
                      <Badge tone={l.verdict === "well_managed" ? "green" : l.verdict === "lucky" || l.verdict === "should_have_skipped" ? "red" : "amber"}>{l.verdict.replace(/_/g, " ")}</Badge>
                    </div>
                    <Id>{l.trade_id}</Id>
                  </div>
                  <DivergingBars
                    className="mt-3"
                    labelWidth="minmax(120px, 40%)"
                    format={(v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}R`}
                    items={[
                      { label: "Got", value: l.r_realized },
                      { label: "Original plan would pay", value: l.r_if_held_to_plan },
                      { label: "Best possible", value: l.r_best_in_window },
                    ]}
                  />
                  <div className="mt-3 space-y-1.5">
                    <LongText text={l.what_went_well} label="Did well:" max={140} className="text-[13px] leading-snug text-white/75" />
                    <LongText text={l.could_do_better} label="Could do better:" max={140} className="text-[13px] leading-snug text-white/75" />
                    <LongText text={l.suggestion} label="Next time:" max={140} className="text-[13px] leading-snug text-white/75" />
                  </div>
                  <p className="mt-2 text-[12.5px] text-white/55">
                    {Number(l.dollars_left_on_table) > 0 && <>Left on the table <span className="font-mono text-rose-300">{money(l.dollars_left_on_table)}</span>. </>}
                    {Number(l.dollars_saved) > 0 && <>Saved by your management <span className="font-mono text-accent-green">{money(l.dollars_saved)}</span>. </>}
                    {Array.isArray(l.rules_broken) && l.rules_broken.length ? <>Rules broken: {l.rules_broken.join("; ")}.</> : <>All rules followed.</>}
                  </p>
                </Tile>
              ))}
            </div>
          ) : (
            <Empty>No lookbacks yet. About 24 hours after each trade closes, Moonbag reviews what price did next and writes it here; a weekly breakdown follows on Saturday.</Empty>
          )}
        </Fold>

        <Fold title="Past signals and what happened" count={resolved.length} right={<Mono>last {Math.min(15, resolved.length)}</Mono>}>
          <Table
            head={["Signal", "Coin", "Side", "Setup", "Score", "Entry / stop / TP1", "Outcome", "Lesson"]}
            align={["l", "l", "l", "l", "l", "r", "l", "l"]}
            minWidth={960}
            rows={resolved.slice(0, 15).map((s) => [
              <span key="i"><span className="whitespace-nowrap text-white/70">{when(s.created_at)}</span><br /><Id>{s.signal_id}</Id></span>,
              <strong key="a" className="text-white">{s.asset}</strong>,
              <Badge key="d" tone={biasTone(s.direction)}>{biasGlyph(s.direction)} {s.direction}</Badge>,
              <Mono key="su" className="text-white/70">{s.setup_id}</Mono>,
              <Badge key="g" tone={gradeTone(s.confidence_grade)}>{num(s.confidence_score, 0)} · grade {s.confidence_grade}</Badge>,
              <span key="pl" className="whitespace-nowrap">{num(s.entry)} <span className="text-white/30">/</span> {num(s.stop)} <span className="text-white/30">/</span> {num(s.tp1)}</span>,
              <span key="o" className="whitespace-nowrap"><Badge tone={s.outcome === "tp1" ? "green" : s.outcome === "stop" ? "red" : "gray"}>{s.outcome?.replace("_", " ")}</Badge> <RMult v={s.outcome_r} /> {s.status === "taken" && <Badge tone="green">taken</Badge>}</span>,
              <LongText key="l" text={s.lesson ?? s.status_reason ?? "—"} max={110} className="min-w-[200px] text-[12.5px] leading-snug text-white/65" />,
            ])}
            empty="No finished signals yet."
          />
        </Fold>

        <Fold title="Journal — one line per close or test" count={data.journal.length}>
          {data.journal.length ? (
            <ul className="divide-y divide-white/[0.05]">
              {data.journal.map((j) => (
                <li key={j.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone="gray">{j.kind}</Badge><Mono>{when(j.created_at)}</Mono></div>
                  <div className="mt-1.5 space-y-1">
                    <LongText text={j.thesis} label="Thesis:" max={150} className="text-[13px] leading-snug text-white/75" />
                    <LongText text={j.result} label="Result:" max={150} className="text-[13px] leading-snug text-white/75" />
                    <LongText text={j.mistake} label="Mistake:" max={150} className="text-[13px] leading-snug text-white/75" />
                    <LongText text={j.rule_change} label="Rule change:" max={150} className="text-[13px] leading-snug text-accent-green/90" />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No journal lines yet.</Empty>
          )}
        </Fold>

        <Fold title="Latest backtests" count={data.backtests.length} sub="Fees included, one position at a time. Under 20 trades is not proof of anything.">
          <Table
            head={["Setup", "Coin · TF", "Trades", "Win %", "Avg R", "Max DD", "Notes"]}
            align={["l", "l", "r", "r", "r", "r", "l"]}
            dense
            rows={data.backtests.slice(0, 14).map((b) => [
              <Mono key="s" className="text-white/75">{b.setup_id ?? b.engine_code ?? "custom"}</Mono>,
              <span key="a" className="whitespace-nowrap">{b.asset} · {b.timeframe}</span>,
              b.n_trades,
              num(b.win_rate, 0),
              <RMult key="r" v={b.avg_r} />,
              `${num(b.max_drawdown_r, 1)}R`,
              <LongText key="n" text={b.notes ?? "—"} max={80} className="min-w-[160px] text-[12.5px] leading-snug text-white/55" />,
            ])}
            empty="No backtests saved yet."
          />
        </Fold>

        <div id="hourly" className="scroll-mt-32">
          <Fold title="Hourly log" right={<Mono>last 24 entries · Phoenix time</Mono>} tone={stale ? "warn" : undefined}>
            <Table
              head={["Time", "Coin", "Price", "Bias (1h / higher)", "Regime", "Note"]}
              align={["l", "l", "r", "l", "l", "l"]}
              dense
              maxHeight={460}
              rows={data.hourly.slice(0, 24).map((h) => [
                <span key="t" className="whitespace-nowrap text-white/70">{when(h.ts)}</span>,
                <strong key="a" className="text-white">{h.asset}</strong>,
                num(h.price),
                <span key="b" className="whitespace-nowrap"><Badge tone={biasTone(h.bias)}>{biasGlyph(h.bias)} {h.bias ?? "—"}</Badge> <Badge tone={biasTone(h.htf_bias)}>{h.htf_bias ?? "—"}</Badge></span>,
                h.regime ?? "—",
                <LongText key="n" text={h.note ?? "—"} max={120} className="min-w-[240px] text-[12.5px] leading-snug text-white/60" />,
              ])}
              empty="The Desk Lead hasn't written its first entry yet. It runs every hour, a few minutes past."
            />
          </Fold>
        </div>
      </Quiet>
    </div>
  );
}

function AssetCard({ asset, h, live, series, thesis, alerts }: {
  asset: string;
  h?: LevHourly;
  live?: LP;
  series: number[];
  thesis?: DailyThesis;
  alerts: { alert_id: string; condition: string; trigger_price: number | null; direction: string | null; action: string; message: string | null }[];
}) {
  const lv = (h?.levels ?? thesis?.levels ?? {}) as LevHourly["levels"];
  const stored = h ? storedOf(h.price, h.ts) : undefined;
  // Nearest levels are picked around the LIVE price when we have it, so "support" is really below price now.
  const now = best(live, h ? Number(h.price) : null);
  const price = now.price;
  const sup = (lv.support ?? []).map(Number).filter((x) => Number.isFinite(x) && (price == null || x < price)).sort((a, b) => b - a).slice(0, 3);
  const res = (lv.resistance ?? []).map(Number).filter((x) => Number.isFinite(x) && (price == null || x > price)).sort((a, b) => a - b).slice(0, 3);
  const change = series.length >= 2 ? ((series[series.length - 1] - series[0]) / series[0]) * 100 : null;
  const sinceCheck = now.isLive && h && Number(h.price) > 0 ? ((price! - Number(h.price)) / Number(h.price)) * 100 : null;
  return (
    <Card
      title={`${asset} — bias & levels`}
      right={
        <>
          <Badge tone={biasTone(h?.bias ?? thesis?.bias)}>{biasGlyph(h?.bias ?? thesis?.bias)} {h?.bias ?? thesis?.bias ?? "—"}</Badge>
          {h?.regime && <Badge tone="gray">{h.regime}</Badge>}
        </>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <LivePrice symbol={asset} kind="crypto" initial={live} stored={stored} size="hero" showChange />
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[11.5px] tabular-nums text-white/40">
            {h ? (
              <>
                <span>desk check</span>
                <span className="text-white/60">{px(h.price)}</span>
                <span>· {whenShort(h.ts)}</span>
                {sinceCheck != null && <span className={sinceCheck >= 0 ? "text-accent-green/80" : "text-rose-300/80"}>({sinceCheck >= 0 ? "+" : "−"}{Math.abs(sinceCheck).toFixed(2)}% since)</span>}
              </>
            ) : (
              <span>waiting for first hourly entry</span>
            )}
          </div>
        </div>
        {series.length >= 2 && (
          <div className="flex items-end gap-3">
            <div className="text-right text-[11.5px] leading-tight text-white/45">
              last {series.length} hourly checks<br />
              <span className={`font-mono tabular-nums ${change != null && change >= 0 ? "text-accent-green" : "text-rose-300"}`}>{change == null ? "" : `${change >= 0 ? "▲ +" : "▼ −"}${Math.abs(change).toFixed(2)}%`}</span>
            </div>
            <Sparkline points={series} width={140} height={40} />
          </div>
        )}
      </div>
      {h?.note && <LongText text={h.note} max={190} className="mt-3 text-[13.5px] leading-relaxed text-white/75" />}
      {!h && thesis?.primary_scenario && <LongText text={thesis.primary_scenario} max={190} className="mt-3 text-[13.5px] leading-relaxed text-white/75" />}

      {sup.length + res.length >= 2 && <LevelLadder className="mt-3" price={price} below={sup} above={res} live={{ symbol: asset, kind: "crypto", initial: live, stored }} />}

      {!!h?.setups_forming?.length && (
        <Section title="Taking shape">
          <ul className="space-y-1.5 text-[13px] text-white/75">
            {h.setups_forming.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge tone={biasTone(s.direction)}>{biasGlyph(s.direction)} {s.direction}</Badge>
                <span><Mono className="text-white/70">{s.setup_id}</Mono> near <span className="font-mono tabular-nums text-white">{num(s.level)}</span> — needs {s.needs}</span>
                {s.est_score != null && <span className="text-white/45">(est. {s.est_score}/100)</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Expander
        className="mt-3"
        summary={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-white/70">Every level &amp; TradingView alerts</span>
            <Badge tone={alerts.length ? "cyan" : "gray"}>{alerts.length} alert{alerts.length === 1 ? "" : "s"} live</Badge>
            <Badge tone={biasTone(h?.htf_bias ?? thesis?.bias)}>Higher timeframe {biasGlyph(h?.htf_bias ?? thesis?.bias)} {h?.htf_bias ?? thesis?.bias ?? "—"}</Badge>
          </span>
        }
      >
        <KV
          cols={2}
          rows={[
            ["Higher-timeframe bias", <span key="h" className="font-sans"><Badge tone={biasTone(h?.htf_bias ?? thesis?.bias)}>{biasGlyph(h?.htf_bias ?? thesis?.bias)} {h?.htf_bias ?? thesis?.bias ?? "—"}</Badge></span>],
            ["Resistance", list(lv.resistance)],
            ["Support", list(lv.support)],
            ["Breakout above", num(lv.breakout)],
            ["Invalidation", num(lv.invalidation)],
            ...(lv.range_high != null ? ([["Range", `${num(lv.range_low)} – ${num(lv.range_high)}`]] as [string, string][]) : []),
          ]}
        />
        <Section title="TradingView alerts live on this coin">
          {alerts.length ? (
            <ul className="space-y-1.5 text-[13px]">
              {alerts.map((a) => (
                <li key={a.alert_id}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge tone={a.action === "ENTER" ? biasTone(a.direction) : a.action === "EXIT" ? "amber" : "gray"}>
                      {a.action === "ENTER" ? `${a.direction} trigger` : a.action === "EXIT" ? "trade level" : "level watch"}
                    </Badge>
                    <span className="font-mono tabular-nums text-white/90">{a.condition === "cross_up" ? "↑" : "↓"} {num(a.trigger_price)}</span>
                    {a.trigger_price != null && <span className="inline-flex items-baseline gap-1 text-[12px] text-white/45">away <LiveMetric symbol={asset} kind="crypto" initial={live} stored={stored} metric="distPct" level={a.trigger_price} /></span>}
                  </div>
                  <LongText text={a.message} max={90} className="mt-0.5 text-[12.5px] leading-snug text-white/55" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-white/45">None right now.</p>
          )}
        </Section>
      </Expander>
    </Card>
  );
}

function SignalCard({ s, max, live, stored }: { s: LevSignal; max?: Record<string, number>; live?: LP; stored?: Stored }) {
  // Components are numbers, but the desk sometimes stores a group (e.g. penalties: {} or {chasing: -10}).
  // Never render a raw object — React crashes the whole page on it. Sum groups; drop empty ones.
  const comps = Object.entries((s.confidence_components ?? {}) as Record<string, unknown>)
    .map(([k, v]): [string, number | string | null] => {
      if (typeof v === "number" || typeof v === "string") return [k, v];
      if (v && typeof v === "object") {
        const vals = Object.values(v as Record<string, unknown>).map(Number).filter((x) => Number.isFinite(x));
        return [k, vals.length ? vals.reduce((a, b) => a + b, 0) : null];
      }
      return [k, null];
    })
    .filter(([, v]) => v !== null && v !== 0 && v !== "");
  const label = signalLabel(s);
  const alert = label === "DESK ALERT";
  return (
    <Ticket tone={alert ? "ready" : "plain"}>
      {/* the same ticket object as the A+ card, Sweep ticket and resting limit: head, ORDER rail, POSITION rail, clocks in the foot */}
      <TicketHead coin={s.asset} side={s.direction} right={<Badge tone={gradeTone(s.confidence_grade)}>grade {s.confidence_grade} · {num(s.confidence_score, 0)}/100</Badge>}>
        <Badge tone={signalTone(s.status)} dot>{s.status}</Badge>
        <Badge tone={alert ? "green" : "gray"}>{label}</Badge>
      </TicketHead>
      <div className="mt-1 text-[12.5px] text-white/50"><Mono className="text-white/60">{s.setup_id}</Mono>{s.timeframe ? ` · ${s.timeframe}` : ""}</div>
      {s.trigger_condition && <LongText text={s.trigger_condition} label="Trigger:" max={150} className="mt-2 text-[13.5px] leading-snug text-white/85" />}

      {/* where price is against this plan, right now */}
      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-white/[0.07] bg-black/20 px-2.5 py-1.5 text-[12.5px]">
        <span className="text-white/45">now</span>
        <LivePrice symbol={s.asset} kind="crypto" initial={live} stored={stored} size="inline" />
        <span className="text-white/45">to trigger {px(s.trigger_price ?? s.entry)}</span>
        <LiveMetric symbol={s.asset} kind="crypto" initial={live} stored={stored} metric="distPct" level={s.trigger_price ?? s.entry} />
      </div>

      <TicketRow className="mt-3" label="Order">
        <TicketField k="Entry" v={num(s.entry)} />
        <TicketField k="Stop" v={num(s.stop)} cls="text-rose-300" />
        <TicketField k="TP1" v={num(s.tp1)} sub={`${num(s.rr_tp1, 1)}R`} cls="text-accent-green" />
        <TicketField k="R : R" v={fmtRR(s.rr_tp1)} />
      </TicketRow>
      <TicketRow className="mt-3" label="Position">
        <TicketField k="Size" v={s.quantity != null ? num(s.quantity, 4) : "—"} sub={s.quantity != null ? money(s.notional) : undefined} />
        <TicketField k="Leverage" v={s.leverage != null ? `${num(s.leverage, 0)}x` : "—"} sub={s.leverage != null ? `margin ${money(s.margin)}` : undefined} />
        <TicketField k="Risk $" v={money(s.risk_dollars)} cls="text-rose-300" />
        <TicketField k="Account %" v={s.risk_percent != null ? `${fmtPct(-Number(s.risk_percent))} / ${fmtPct(Number(s.risk_percent) * Number(s.rr_tp1 ?? 0))}` : "—"} sub="at stop / at TP1" />
      </TicketRow>
      {(s.tp2 || s.tp3) && <div className="mt-2 text-[12.5px] text-white/50">Runner targets: <span className="font-mono tabular-nums text-white/70">{[s.tp2, s.tp3].filter(Boolean).map((x) => num(x)).join(" · ")}</span></div>}

      {!!comps.length && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {comps.map(([k, v]) => (
            <span key={k} className={`rounded-md px-2 py-0.5 font-mono text-[11.5px] ${Number(v) < 0 ? "bg-rose-400/10 text-rose-300" : "bg-white/[0.04] text-white/60"}`}>
              {(COMPONENT_LABELS[k] ?? k.replace(/_/g, " ")).toLowerCase()} {v}{max?.[k] ? `/${max[k]}` : ""}
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 space-y-1.5">
        <LongText text={s.reasoning} label="Why:" max={160} className="text-[13px] leading-relaxed text-white/70" />
        <LongText text={s.evidence_against} label="Wrong if:" max={140} className="text-[13px] leading-relaxed text-white/70" />
      </div>
      <TicketFoot>
        <span>setup logged {whenShort(s.created_at)} ({ago(s.created_at)})</span>
        {s.expires_at && <span>expires {when(s.expires_at)}</span>}
        <Id>{s.signal_id}</Id>
      </TicketFoot>
    </Ticket>
  );
}
