import Link from "next/link";
import { load } from "./_components/data";
import { DataNotice } from "./_components/Notice";
import { BookHero, Readout } from "./_components/Book";
import { Badge, Card, Empty, Id, PageHeader, Stamps, Ticket, TicketField, TicketFoot, TicketHead, TicketRow, Updated, whenShort } from "./_components/ui";
import { clean, fmt, getToday, pct, usd, type Setup, type TodayCoin } from "@/lib/moonbag/site";
import { biasWord, type Bias, type Outlook } from "@/lib/moonbag/outlook";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

/**
 * TODAY (CR-78, Stavros 2026-11-13). One screen, in the order he decides:
 * 1. Can I trade? (his prop plan)  2. The market in real numbers  3. His own view  4. A / A+ setups  5. Open trades.
 * The old home page lives at /dashboard/command (System → Archive).
 */
const BIAS_TONE: Record<Bias, string> = { bullish: "text-accent-green", bearish: "text-rose-300", neutral: "text-white/70" };
const tone = (v: number | null | undefined) => (v == null || v === 0 ? "text-white/60" : v > 0 ? "text-accent-green" : "text-rose-300");

function vs(price: number | null, level: unknown) {
  const l = Number(level);
  if (price == null || !Number.isFinite(l) || l <= 0) return null;
  return ((price - l) / l) * 100;
}

// Small caps label used by the phone market rows — same size and tracking as the ticket fields.
const K = "text-[11px] uppercase leading-tight tracking-[0.08em] text-white/40";
const LINK = "inline-flex min-h-[40px] items-center whitespace-nowrap text-[12.5px] text-white/70 hover:text-white";

/** One of his views: a hairline row with the two biases and his two prices as ticket fields. A view that is too old says so in rose. */
function ViewLine({ o, label }: { o: Outlook; label: string }) {
  return (
    <div className="border-t border-white/[0.06] py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[15px] font-semibold leading-none tracking-tight text-white">{label}</span>
        {o.stale ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-rose-300">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400 motion-safe:animate-pulse-dot" aria-hidden />
            {o.age_days} days old — give Grok a fresh view
          </span>
        ) : (
          <span className="font-mono text-[11.5px] tabular-nums text-white/50">given {whenShort(o.given_at)}</span>
        )}
      </div>
      <TicketRow className="mt-2.5" cols={4}>
        <TicketField k="Higher timeframe" v={biasWord(o.htf_bias)} cls={o.htf_bias ? BIAS_TONE[o.htf_bias] : "text-white/40"} />
        <TicketField k="Lower timeframe" v={biasWord(o.ltf_bias)} cls={o.ltf_bias ? BIAS_TONE[o.ltf_bias] : "text-white/40"} />
        {o.flip != null && <TicketField k="Flip line" v={fmt(Number(o.flip))} />}
        {o.invalidation != null && <TicketField k="Wrong if" v={fmt(Number(o.invalidation))} />}
      </TicketRow>
      {(o.htf_note || o.ltf_note || o.macro_note) && <p className="mt-2 max-w-[72ch] text-[12.5px] leading-snug text-white/65">{[o.htf_note, o.ltf_note, o.macro_note].filter(Boolean).join(" · ")}</p>}
    </div>
  );
}

/** A prop trade to take, in the desk's shared ticket look: coin, side, grade, then the order the way BloFin's form lays it out. */
function SetupRow({ s }: { s: Setup }) {
  const long = s.direction === "long";
  return (
    <Ticket tone={s.grade === "A+" ? "ready" : "plain"}>
      <TicketHead coin={s.symbol} side={s.direction} right={<span>plan <span className="text-[13px] text-white/85">{s.plan_r != null ? `${Number(s.plan_r).toFixed(1)}R` : "—"}</span></span>}>
        <Badge tone={s.grade === "A+" ? "green" : "cyan"}>{s.grade}</Badge>
        {s.origin === "paper" && <span className="text-[11.5px] text-white/40">paper-tracked</span>}
      </TicketHead>
      <TicketRow className="mt-3" cols={3}>
        <TicketField k={long ? "Buy limit" : "Sell limit"} v={fmt(s.limit_price)} />
        <TicketField k="Stop loss" v={fmt(s.stop)} cls="text-rose-300" />
        <TicketField k="Target" v={fmt(s.tp1)} cls="text-accent-green" />
      </TicketRow>
      <TicketFoot>
        <span>created <span className="text-white/75">{whenShort(s.created_at)}</span></span>
        {s.expires_at && <span>good until <span className="text-white/75">{whenShort(s.expires_at)}</span></span>}
        <Id>{s.limit_id}</Id>
      </TicketFoot>
    </Ticket>
  );
}

const rsiTone = (v: number | null) => (v != null && v <= 30 ? "text-accent-green" : v != null && v >= 70 ? "text-rose-300" : "text-white/75");

/** "Your view" for one coin: higher / lower timeframe, dimmed when the view is too old. */
function CoinView({ c }: { c: TodayCoin }) {
  const v = c.my_view;
  if (!v) return <span className="text-white/25">no view</span>;
  return <span className={v.stale ? "opacity-50" : ""}><span className={`font-semibold ${v.htf_bias ? BIAS_TONE[v.htf_bias] : "text-white/40"}`}>{biasWord(v.htf_bias)}</span><span className="text-white/30"> / </span><span className={v.ltf_bias ? BIAS_TONE[v.ltf_bias] : "text-white/40"}>{biasWord(v.ltf_bias)}</span></span>;
}

/** One coin on a phone: every column of the desktop table, stacked so nothing scrolls sideways. Price is the one big figure. */
function CoinCard({ c }: { c: TodayCoin }) {
  const wo = vs(c.price, c.levels?.wo), mo = vs(c.price, c.levels?.mo);
  const dn = c.below?.[0], up = c.above?.[0];
  const fig = "fig mt-1 font-mono text-[14px] font-semibold leading-tight";
  return (
    <li className="border-t border-white/[0.06] py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <strong className="text-[17px] font-semibold leading-none tracking-tight text-white">{c.asset}</strong>
          {c.status !== "WAIT" && <Badge tone={c.status === "A+ SETUP" ? "green" : c.status === "TRIGGERED" ? "cyan" : "amber"}>{c.status}</Badge>}
        </span>
        <span className="fig font-mono text-[20px] font-semibold leading-none text-white">{fmt(c.price)}</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3">
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>24h</div><div className={`${fig} ${tone(c.chg_24h)}`}>{pct(c.chg_24h)}</div></div>
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>7d</div><div className={`${fig} ${tone(c.chg_7d)}`}>{pct(c.chg_7d)}</div></div>
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>4h RSI</div><div className={`${fig} ${rsiTone(c.rsi_4h)}`}>{c.rsi_4h ?? "—"}</div></div>
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>vs week open</div><div className={`${fig} ${tone(wo)}`}>{pct(wo)}</div><div className="mt-0.5 font-mono text-[11px] tabular-nums text-white/40">{fmt(Number(c.levels?.wo))}</div></div>
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>vs month open</div><div className={`${fig} ${tone(mo)}`}>{pct(mo)}</div><div className="mt-0.5 font-mono text-[11px] tabular-nums text-white/40">{fmt(Number(c.levels?.mo))}</div></div>
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>Your view</div><div className="mt-1 text-[12.5px] leading-tight"><CoinView c={c} /></div></div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-2">
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>Next level down</div><div className={`${fig} text-white/85`}>{dn ? fmt(Number(dn.px)) : "—"}</div>{dn && <div className="mt-0.5 break-words text-[11.5px] leading-snug text-white/45">{clean(dn.label)}</div>}</div>
        <div className="min-w-0 border-l border-white/[0.1] pl-2.5"><div className={K}>Next level up</div><div className={`${fig} text-white/85`}>{up ? fmt(Number(up.px)) : "—"}</div>{up && <div className="mt-0.5 break-words text-[11.5px] leading-snug text-white/45">{clean(up.label)}</div>}</div>
      </div>
      <div className="mt-2.5"><Updated at={c.price_at} label={`${c.asset} price`} verb="as of" cadenceH={0.5} /></div>
    </li>
  );
}

function CoinRow({ c }: { c: TodayCoin }) {
  const wo = vs(c.price, c.levels?.wo), mo = vs(c.price, c.levels?.mo);
  const dn = c.below?.[0], up = c.above?.[0];
  return (
    <tr className="border-t border-white/[0.05]">
      <td className="py-2 pr-3">
        <span className="text-[14px] font-semibold text-white">{c.asset}</span>
        {c.status !== "WAIT" && <span className="ml-2 align-middle"><Badge tone={c.status === "A+ SETUP" ? "green" : c.status === "TRIGGERED" ? "cyan" : "amber"}>{c.status}</Badge></span>}
        {/* this coin's own price time, so one lagging feed shows on its row */}
        <div className="mt-0.5"><Updated at={c.price_at} verb="" cadenceH={0.5} title={`${c.asset} price time`} /></div>
      </td>
      <td className="py-2 pr-3 text-right font-mono tabular-nums text-white">{fmt(c.price)}</td>
      <td className={`py-2 pr-3 text-right font-mono tabular-nums ${tone(c.chg_24h)}`}>{pct(c.chg_24h)}</td>
      <td className={`py-2 pr-3 text-right font-mono tabular-nums ${tone(c.chg_7d)}`}>{pct(c.chg_7d)}</td>
      <td className={`py-2 pr-3 text-right font-mono tabular-nums ${rsiTone(c.rsi_4h)}`}>{c.rsi_4h ?? "—"}</td>
      <td className={`py-2 pr-3 text-right font-mono tabular-nums ${tone(wo)}`} title={`Weekly open ${fmt(Number(c.levels?.wo))}`}>{pct(wo)}</td>
      <td className={`py-2 pr-3 text-right font-mono tabular-nums ${tone(mo)}`} title={`Monthly open ${fmt(Number(c.levels?.mo))}`}>{pct(mo)}</td>
      <td className="py-2 pr-3 text-right font-mono text-[12px] tabular-nums text-white/70">{dn ? <>{fmt(Number(dn.px))} <span className="text-white/35">{clean(dn.label)}</span></> : "—"}</td>
      <td className="py-2 pr-3 text-right font-mono text-[12px] tabular-nums text-white/70">{up ? <>{fmt(Number(up.px))} <span className="text-white/35">{clean(up.label)}</span></> : "—"}</td>
      <td className="py-2 text-right text-[12px]"><CoinView c={c} /></td>
    </tr>
  );
}

export default async function TodayPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getToday);
  const p = data?.plan ?? null;
  const coins = data?.coins ?? [];
  const setups = data?.setups ?? [];
  const open = data?.open_trades ?? [];
  const btcFeed = data?.feed?.BTC ?? null;
  const feedAgeMin = btcFeed ? Math.round((Date.now() - new Date(btcFeed).getTime()) / 60000) : null;
  const feedStale = feedAgeMin != null && feedAgeMin > 45;
  const views = coins.filter((c) => c.my_view).map((c) => c.my_view!) as Outlook[];
  const macroKey = data?.macro?.key ?? null;
  const planOpen = p?.status === "OPEN";
  const readAt = new Date().toISOString(); // display only: when this page was read

  return (
    <div className="space-y-6">
      <PageHeader title="Today" sub="Can you trade, the market in real numbers, your view, and the trades worth taking. You place every order." />
      <Stamps>
        <Updated at={btcFeed} label="prices" verb="as of" cadenceH={0.5} />
        <Updated at={data?.macro?.created_at} label="macro read" cadenceH={26} />
      </Stamps>
      <DataNotice error={error} />
      {feedStale && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-400/[0.07] px-4 py-3 text-[14px] leading-snug text-rose-100">
          <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-rose-400 motion-safe:animate-pulse-dot" aria-hidden />
          <span><strong className="font-semibold text-rose-200">Prices on this page are <span className="fig font-mono">{feedAgeMin}</span> minutes old.</strong> Check your chart before acting on any number here.</span>
        </div>
      )}

      {/* 1 — Can I trade? One answer, big: the most he can risk on the next trade, or why not. Same plan numbers as before. */}
      {p && (
        <div className="space-y-2.5">
          <BookHero
            state={planOpen ? "go" : "stop"}
            label={
              <span className="inline-flex items-center gap-2">
                {p.status === "STALE" && <span className="h-1.5 w-1.5 rounded-full bg-rose-400 motion-safe:animate-pulse-dot" aria-hidden />}
                Can I trade? · prop account
              </span>
            }
            value={planOpen ? <span className="text-accent-green">{usd(p.allowed_risk)}</span> : <span className="text-rose-300">{p.status === "STALE" ? "NOT YET" : "NO"}</span>}
            sub={
              <>
                <span className={`text-[14px] font-semibold ${planOpen ? "text-accent-green" : "text-rose-300"}`}>
                  {planOpen ? `Yes — risk up to ${usd(p.allowed_risk)} on the next trade` : p.status === "STALE" ? "Not yet — balance is out of date" : "No — done for now"}
                </span>
                {!planOpen && (
                  <ul className="mt-2 space-y-1 text-[13px] leading-snug text-rose-100/85">
                    {p.locks.map((l, i) => <li key={i}>• {l.startsWith("STALE") ? "Send Grok a fresh Breakout balance and equity screenshot before the next trade." : clean(l)}</li>)}
                  </ul>
                )}
                {setups.length > 0 && <div className="mt-1"><a href="#take" className={LINK}>{setups.length} prop trade{setups.length === 1 ? "" : "s"} to take ↓</a></div>}
              </>
            }
            foot={
              <>
                {p.snapshot_at && <Updated at={p.snapshot_at} label="prop balance" verb="snapshot" cadenceH={24} />}
                <span>page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
              </>
            }
          >
            <Readout k="Trades left" v={<>{p.trades_left}<span className="text-[13px] font-normal text-white/45"> of {p.rules.max_trades}</span></>} />
            <Readout k="Losses left" v={<>{p.losses_left}<span className="text-[13px] font-normal text-white/45"> of {p.rules.max_losses}</span></>} cls={p.losses_left === 0 ? "text-rose-300" : "text-white"} />
            <Readout k="Today" v={`${p.pnl_today >= 0 ? "+" : "−"}$${Math.abs(Math.round(p.pnl_today))}`} cls={tone(p.pnl_today)} sub="prop result so far" />
            <Readout k="To day stop" v={usd(p.room_to_day_stop)} cls={p.room_to_day_stop <= 0 ? "text-rose-300" : "text-white"} sub="lose this today = done" />
            <Readout k="To target" v={p.to_target != null ? usd(p.to_target) : "—"} />
            <Readout
              k="Open trades"
              v={open.length}
              cls={open.length > 0 ? "text-white" : "text-white/55"}
              sub={open.length > 0 ? <a href="#open-trades" className={`${LINK} -my-2`}>{open.map((t) => t.symbol).join(" · ")} ↓</a> : "nothing in the market"}
            />
          </BookHero>
          {data?.top_mistake && (
            <div className="rounded-xl border border-amber-300/25 bg-amber-300/[0.05] px-3.5 py-2.5 text-[12.5px] leading-snug text-amber-100/90">
              <span className="font-semibold">Before you click:</span> your most expensive habit this week is “{clean(data.top_mistake.label)}” ({data.top_mistake.last_7d}× in 7 days). {clean(data.top_mistake.rule)}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-3 px-1 text-[12px] leading-snug text-white/45">
            <span>Take profit at 2R · alert at +1R · 2 trades a day · 2 losses = done · no entries 6 PM–5 AM.</span>
            <Link href="/dashboard/prop" className={LINK}>Prop account →</Link>
          </div>
        </div>
      )}

      {/* 2 — The market in numbers */}
      <Card
        title="Market"
        right={macroKey ? <span className="font-mono text-[11.5px] text-white/55">{["US10Y", "DXY", "VIX", "GOLD", "OIL"].filter((k) => macroKey[k]).map((k) => `${k} ${macroKey[k]}`).join(" · ")}{macroKey.as_of ? ` (${macroKey.as_of})` : ""}</span> : undefined}
        sub={data?.macro?.regime ? `Macro read: ${clean(data.macro.regime)}. ${clean(data.macro.changes_mind) ? `What changes it: ${clean(data.macro.changes_mind)}` : ""}` : undefined}
      >
        {coins.length === 0 ? <Empty>No market data yet.</Empty> : (
          <>
          {/* Phone: one stacked row per coin, every column kept, nothing scrolls sideways. */}
          <ul className="md:hidden">{coins.map((c) => <CoinCard key={c.asset} c={c} />)}</ul>
          <div className="-mx-1 hidden overflow-x-auto px-1 md:block">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead>
                <tr className="text-right text-[11px] uppercase tracking-[0.1em] text-white/40">
                  <th className="pb-2 pr-3 text-left font-medium">Coin</th>
                  <th className="pb-2 pr-3 font-medium">Price</th>
                  <th className="pb-2 pr-3 font-medium">24h</th>
                  <th className="pb-2 pr-3 font-medium">7d</th>
                  <th className="pb-2 pr-3 font-medium">4h RSI</th>
                  <th className="pb-2 pr-3 font-medium">vs week open</th>
                  <th className="pb-2 pr-3 font-medium">vs month open</th>
                  <th className="pb-2 pr-3 font-medium">Next level down</th>
                  <th className="pb-2 pr-3 font-medium">Next level up</th>
                  <th className="pb-2 font-medium">Your view</th>
                </tr>
              </thead>
              <tbody>{coins.map((c) => <CoinRow key={c.asset} c={c} />)}</tbody>
            </table>
          </div>
          </>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 border-t border-white/[0.06] pt-2 text-[12px] leading-snug text-white/45">
          <span>RSI under 30 = stretched down, over 70 = stretched up. “Your view” is higher / lower timeframe. The time on each coin is its own price time.</span>
          <Link href="/dashboard/levels" className={LINK}>All levels →</Link>
        </div>
      </Card>

      {/* 3 — His view */}
      <Card title="Your view" sub="What you told Grok. A new view replaces the old one everywhere on the site.">
        {!data?.my_market && views.length === 0 ? (
          <Empty>No view on file yet. Tell Grok your read (higher and lower timeframe, your levels, where you are wrong) and it shows here, on Levels, and on your TradingView lines.</Empty>
        ) : (
          <div>
            {data?.my_market && <ViewLine o={data.my_market} label="Market" />}
            {views.map((o) => <ViewLine key={o.scope} o={o} label={o.scope} />)}
          </div>
        )}
      </Card>

      {/* 4 — Setups */}
      <Card
        title={<span id="take">Prop trades to take{setups.length > 0 ? <span className="ml-2 font-mono text-accent-green">{setups.length}</span> : null}</span>}
        right={<Link href="/dashboard/setups" className={LINK}>Every trade and its result →</Link>}
        sub={data?.engine ? `Last 7 days: ${data.engine.sent_7d} sent, ${data.engine.graded_7d} graded, ${data.engine.r_7d == null ? "—" : `${data.engine.r_7d > 0 ? "+" : ""}${data.engine.r_7d}R`}. Sending: ${data.engine.live ?? "nothing yet"}.` : undefined}
      >
        {setups.length === 0 ? <Empty>Nothing to take right now. Grok sends each new one to you the moment it fires. No trade is the default.</Empty> : <div className="grid gap-3 md:grid-cols-2">{setups.slice(0, 5).map((s) => <SetupRow key={s.limit_id} s={s} />)}</div>}
      </Card>

      {/* 5 — Open trades */}
      {open.length > 0 && (
        <Card title={<span id="open-trades">Open trades · in the market<span className="ml-2 font-mono text-white/85">{open.length}</span></span>}>
          <div className="grid gap-3 md:grid-cols-2">
            {open.map((t) => (
              <Ticket key={t.trade_id} tone="live">
                <TicketHead coin={t.symbol} side={t.direction}>
                  <Badge tone="green" dot>open</Badge>
                  <span className="text-[12px] text-white/45">{t.venue === "breakout" ? "prop" : t.venue}</span>
                </TicketHead>
                <TicketRow className="mt-3" cols={3}>
                  <TicketField k="Entry" v={fmt(Number(t.entry))} />
                  <TicketField k="Stop loss" v={fmt(t.stop == null ? null : Number(t.stop))} cls="text-rose-300" />
                  <TicketField k="Risk" v={t.risk_dollars != null ? usd(Number(t.risk_dollars)) : "—"} sub="lost if the stop is hit" />
                </TicketRow>
                <TicketFoot>
                  <span>opened <span className="text-white/75">{t.opened_at ? whenShort(t.opened_at) : "—"}</span></span>
                  <Id>{t.trade_id}</Id>
                </TicketFoot>
              </Ticket>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
