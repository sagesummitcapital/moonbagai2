import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Card, Empty, Expander, Fold, Id, PageHeader, Quiet, Stamps, Ticket, TicketField, TicketFoot, TicketHead, TicketRow, Updated, whenShort } from "../_components/ui";
import { clean, fmt, getSetupsPage, rr, type LedgerRow, type Setup, type StrategyRow } from "@/lib/moonbag/site";
import { getPlans, planRecord, STATUS_WORD, type Plan } from "@/lib/moonbag/plans";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

/**
 * SETUPS — the prop trade engine (CR-91, Stavros 2026-11-21): "focus on getting trades in front of me to take on my prop firm account.
 * i want you to track the outcome of every trade you give regardless of if i take it or not ... reviewing yourself and making improvements."
 * Live trades (from strategies that passed the evidence gate) · every trade Moonbag gave and how it ended · each strategy's record, history vs live.
 * The engine runs in the database every 15 minutes; the gate promotes and demotes strategies by their own results.
 */
const STAGE: Record<string, { label: string; tone: string }> = {
  live: { label: "Sent to you", tone: "green" }, paper: { label: "Tracked, not sent", tone: "amber" }, lab: { label: "Lab", tone: "gray" },
  standby: { label: "Standby — waits for its market", tone: "cyan" }, retired: { label: "Off", tone: "gray" },
};

/** % of entry, no sign (profit / drawdown columns). */
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Number(v).toFixed(2)}%`);
/** Signed % (where the trade stands now, or closed). */
function Pct({ v }: { v: number | null | undefined }) {
  if (v == null) return <span className="text-white/30">—</span>;
  const n = Number(v);
  return <span className={n > 0 ? "text-accent-green" : n < 0 ? "text-rose-300" : "text-white/60"}>{n > 0 ? "+" : ""}{n.toFixed(2)}%</span>;
}

const OUTCOME: Record<LedgerRow["status"], { label: string; tone: string }> = {
  pending: { label: "waiting for fill", tone: "gray" }, filled: { label: "in the trade", tone: "cyan" }, won: { label: "target hit", tone: "green" },
  lost: { label: "stopped", tone: "red" }, timeout: { label: "timed out", tone: "amber" }, expired: { label: "never filled", tone: "gray" }, ran_away: { label: "ran without filling", tone: "gray" },
};

/** Colour for an R figure: green above zero, rose below, grey when there is none. */
const rTone = (v: number | null | undefined) => (v == null ? "text-white/40" : Number(v) > 0 ? "text-accent-green" : Number(v) < 0 ? "text-rose-300" : "text-white/70");

/** The order-form part of a setup, shared by the take-able ticket and the folded test ticket. Every field of the row is here. */
function SetupBody({ s, asOf }: { s: Setup; asOf?: string | null }) {
  const long = s.direction === "long";
  const sizing = s.sizing ?? [];
  return (
    <>
      <TicketRow className="mt-3" label="Order" cols={4}>
        <TicketField k={long ? "Buy limit" : "Sell limit"} v={fmt(s.limit_price)} />
        <TicketField k="Stop loss" v={fmt(s.stop)} cls="text-rose-300" />
        <TicketField k="Target (2R)" v={fmt(s.tp1)} cls="text-accent-green" />
        {s.expires_at && <TicketField k="Good until" v={whenShort(s.expires_at)} />}
      </TicketRow>
      {sizing.length > 0 && (
        <TicketRow className="mt-3" label="Size · per prop account" cols={sizing.length > 3 ? 4 : 3}>
          {sizing.map((z) => (
            <TicketField
              key={z.account}
              k={z.account.replace("BRK-PRO-", "")}
              v={z.qty ? `${z.qty} ${s.symbol}` : "no room / locked"}
              sub={z.qty ? `risk $${z.risk}${z.over_cap ? " · over the leverage cap" : ""}` : undefined}
              cls={!z.qty ? "text-white/45" : z.over_cap ? "text-amber-200" : "text-white"}
            />
          ))}
        </TicketRow>
      )}
      <div className="mt-3 space-y-1.5 text-[12.5px] leading-relaxed text-white/70">
        {s.reasoning && <p className="max-w-[72ch]"><span className="text-white/40">Why: </span>{clean(s.reasoning)}</p>}
        <p className="text-white/40">Run the prop check with Grok before placing it. Tracked to the end whether you take it or not.</p>
      </div>
      <TicketFoot>
        {asOf !== undefined && <Updated at={asOf} label="engine" verb="as of" cadenceH={0.5} />}
        <span>created {whenShort(s.created_at)}</span>
        {s.touched_at && <span className="text-accent-cyan">filled {whenShort(s.touched_at)}</span>}
        <Id>{s.limit_id}</Id>
      </TicketFoot>
    </>
  );
}

/** A trade he can take now: the shared ticket look, always open. A filled one gets the brighter "in the market" frame. */
function LiveTicket({ s, asOf }: { s: Setup; asOf?: string | null }) {
  const filled = s.status === "touched";
  return (
    <Ticket tone={filled ? "live" : "ready"}>
      <TicketHead coin={s.symbol} side={s.direction} right={<span>2R</span>}>
        <Badge tone="green">Take-able</Badge>
        {filled && <Badge tone="cyan">filled — in the trade</Badge>}
        <span className="text-[12px] text-white/45">{clean(s.level_kind)}</span>
      </TicketHead>
      <SetupBody s={s} asOf={asOf} />
    </Ticket>
  );
}

/** A setup from a strategy still on trial: one quiet line with the three prices, the full ticket one tap away. */
function TestTicket({ s, asOf }: { s: Setup; asOf?: string | null }) {
  const long = s.direction === "long";
  return (
    <details className="group min-w-0 rounded-xl border border-white/[0.06] bg-white/[0.015] open:bg-white/[0.03]">
      <summary className="flex min-h-[40px] cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <Badge tone="amber">Test</Badge>
          <span className="text-[14px] font-semibold text-white">{s.symbol} <span className={`text-[12px] tracking-wide ${long ? "text-accent-green" : "text-rose-300"}`}>{long ? "▲ LONG" : "▼ SHORT"}</span></span>
          <span className="text-[12px] text-white/40">{clean(s.level_kind)}</span>
          {s.status === "touched" && <Badge tone="cyan">filled — in the trade</Badge>}
        </span>
        <span className="fig font-mono text-[12.5px] text-white/65">limit {fmt(s.limit_price)} · stop {fmt(s.stop)} · target {fmt(s.tp1)} · 2R</span>
      </summary>
      <div className="border-t border-white/[0.06] px-3.5 pb-3.5">
        <SetupBody s={s} asOf={asOf} />
      </div>
    </details>
  );
}

const OPEN_PLAN = ["watching", "armed", "reclaimed"];

/** CR-96: his own conditional setups — watched every 15 minutes, fired only when the structure confirms, graded either way. */
function PlanRow({ p }: { p: Plan }) {
  const long = p.side === "long";
  const zone = Number(p.zone_lo) === Number(p.zone_hi) ? fmt(p.zone_lo) : `${fmt(p.zone_lo)}–${fmt(p.zone_hi)}`;
  const open = OPEN_PLAN.includes(p.status);
  const r = p.r_net == null ? null : Number(p.r_net);
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge tone={open ? (p.status === "watching" ? "gray" : "cyan") : p.status === "triggered" ? (r == null ? "cyan" : r > 0 ? "green" : "red") : "gray"}>
            {p.status === "triggered" ? (r == null ? "fired — live" : rr(r)) : STATUS_WORD[p.status]}
          </Badge>
          <span className="text-[13.5px] font-medium text-white">#{p.plan_id} {p.coin} <span className={long ? "text-accent-green" : "text-rose-300"}>{p.side}</span></span>
          <span className="text-[12px] text-white/45">{p.setup}{p.retest ? " + retest" : ""} at {zone} · {p.confirm_tf}</span>
        </div>
        <span className="font-mono text-[12px] tabular-nums text-white/60">
          {p.status === "triggered" ? `entry ${fmt(p.entry)} · stop ${fmt(p.stop)} · target ${fmt(p.tp)}` : `stop ${p.stop_px != null ? fmt(p.stop_px) : "past the wick"} · target ${p.target_px != null ? fmt(p.target_px) : "2R"}`}
          {p.taken_trade_id ? " · you took it" : ""}
        </span>
      </div>
      {(p.name || (p.status_note && !open)) && <p className="mt-1 text-[12px] leading-snug text-white/50">{clean(p.name ?? "")}{p.name && p.status_note && !open ? " — " : ""}{!open ? clean(p.status_note) : ""}</p>}
      {open && <p className="mt-1 text-[11.5px] text-white/35">good until {whenShort(p.valid_until)}</p>}
    </div>
  );
}

/** A plan that is still in play (watching, in the zone, waiting for a retest, or fired and live) as a ticket. Same fields as the row above. */
function PlanTicket({ p }: { p: Plan }) {
  const zone = Number(p.zone_lo) === Number(p.zone_hi) ? fmt(p.zone_lo) : `${fmt(p.zone_lo)}–${fmt(p.zone_hi)}`;
  const open = OPEN_PLAN.includes(p.status);
  const fired = p.status === "triggered";
  const r = p.r_net == null ? null : Number(p.r_net);
  return (
    <Ticket tone={fired ? "live" : p.status === "watching" ? "parked" : "plain"}>
      <TicketHead coin={<>{p.coin} <span className="font-mono text-[12px] font-normal text-white/40">#{p.plan_id}</span></>} side={p.side} right={p.taken_trade_id ? <span className="text-white/70">you took it</span> : undefined}>
        {open && p.status !== "watching" ? (
          <span className="text-[12.5px] font-medium leading-snug text-accent-cyan">{STATUS_WORD[p.status]}</span>
        ) : (
          <Badge tone={open ? "gray" : fired ? (r == null ? "cyan" : r > 0 ? "green" : "red") : "gray"}>
            {fired ? (r == null ? "fired — live" : rr(r)) : STATUS_WORD[p.status]}
          </Badge>
        )}
      </TicketHead>
      <TicketRow className="mt-3" cols={4}>
        <TicketField k="Zone" v={zone} sub={`${p.setup}${p.retest ? " + retest" : ""} · confirms on ${p.confirm_tf}`} />
        {fired && <TicketField k="Entry" v={fmt(p.entry)} />}
        <TicketField k="Stop loss" v={fired ? fmt(p.stop) : p.stop_px != null ? fmt(p.stop_px) : "past the wick"} cls="text-rose-300" />
        <TicketField k="Target" v={fired ? fmt(p.tp) : p.target_px != null ? fmt(p.target_px) : "2R"} cls="text-accent-green" />
        {open && <TicketField k="Good until" v={whenShort(p.valid_until)} />}
      </TicketRow>
      {(p.name || (p.status_note && !open)) && <p className="mt-2.5 text-[12px] leading-snug text-white/50">{clean(p.name ?? "")}{p.name && p.status_note && !open ? " — " : ""}{!open ? clean(p.status_note) : ""}</p>}
    </Ticket>
  );
}

function Strategy({ s }: { s: StrategyRow }) {
  const st = STAGE[s.stage] ?? { label: s.stage, tone: "gray" };
  const h = s.history;
  const cell = (k: string, v: string, cls = "text-white/85") => (
    <div className="min-w-0 border-l border-white/[0.08] pl-2">
      <div className="text-[10px] uppercase leading-tight tracking-[0.1em] text-white/35">{k}</div>
      <div className={`fig mt-0.5 font-mono text-[13px] ${cls}`}>{v}</div>
    </div>
  );
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge tone={st.tone}>{st.label}</Badge>
        <span className="min-w-0 text-[13.5px] font-medium text-white">{clean(s.name)}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-6">
        {cell("History · trades", `${h?.n ?? 0}`)}
        {cell("History · avg", rr(h?.avg_r), rTone(h?.avg_r))}
        {cell("History · wins", `${h?.win_pct ?? "—"}%`)}
        {cell("Profit factor", `${h?.pf ?? "—"}`)}
        {cell("Live · trades", `${s.league?.n ?? 0}`)}
        {cell("Live · avg", rr(s.league?.avg_r), rTone(s.league?.avg_r))}
      </div>
      {s.notes && <p className="mt-2 text-[12px] leading-snug text-white/50">{clean(s.notes)}</p>}
      {s.retired_reason && <p className="mt-1 text-[12px] text-amber-200/75">{clean(s.retired_reason)}</p>}
    </div>
  );
}

export default async function SetupsPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getSetupsPage);
  const plansRes = await load(() => getPlans(30));
  const plans = plansRes.data ?? [];
  const openPlans = plans.filter((p) => OPEN_PLAN.includes(p.status));
  const donePlans = plans.filter((p) => !OPEN_PLAN.includes(p.status));
  const planRec = planRecord(plans);
  const live = data?.live ?? [];
  const testing = data?.testing ?? [];
  const ledger = data?.ledger ?? [];
  const strategies = data?.strategies ?? [];
  const sent = ledger.filter((l) => l.pushed);
  const graded = sent.filter((l) => l.r_net != null);
  const totalR = graded.reduce((a, l) => a + Number(l.r_net), 0);
  const wins = graded.filter((l) => Number(l.r_net) > 0).length;
  // Display-only counts for the top panel: each one counts rows the page already shows below, by the badge they already carry.
  const filledNow = live.filter((s) => s.status === "touched").length;
  const firedPlans = donePlans.filter((p) => p.status === "triggered" && p.r_net == null);   // badge: "fired — live"
  const finishedPlans = donePlans.filter((p) => !(p.status === "triggered" && p.r_net == null));
  const nearPlans = openPlans.filter((p) => p.status !== "watching").length;                  // in the zone / waiting for the retest
  const sending = strategies.filter((s) => s.stage === "live").length;                        // badge: "Sent to you"
  const readAt = new Date().toISOString();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Setups"
        sub="Prop trades Moonbag finds for you, every one graded to the end whether you take it or not, and the strategies behind them. A strategy only sends you trades while its own record earns it."
      />
      <Stamps><Updated at={data?.as_of} label="engine" verb="as of" cadenceH={0.5} /></Stamps>
      <DataNotice error={error} />

      <BookHero
        state={live.length > 0 ? "go" : "ok"}
        label={
          <span className="inline-flex items-center gap-2">
            {live.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-accent-green motion-safe:animate-pulse-dot" aria-hidden />}
            Take-able now
          </span>
        }
        value={!data ? <span className="text-white/35">—</span> : live.length > 0 ? <span className="text-accent-green">{live.length}</span> : <span className="text-white/70">0</span>}
        sub={
          !data ? "The setups didn't load, so this page can't say what is take-able."
          : live.length === 0 ? "Nothing to take right now. Grok sends each new one to you as it fires."
          : <span className="text-white/80">{live.length} trade{live.length === 1 ? "" : "s"} to take — ticket{live.length === 1 ? "" : "s"} below.{filledNow > 0 ? ` ${filledNow} already filled — in the trade.` : ""}</span>
        }
        foot={
          <>
            <span>engine checks every 15 minutes</span>
            <span>page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout
          k="Your plans · open"
          v={plansRes.data ? openPlans.length : "—"}
          cls={plansRes.data ? "text-white" : "text-white/35"}
          sub={!plansRes.data ? "not loaded" : `${nearPlans} close to firing · ${firedPlans.length} fired and live`}
        />
        <Readout k="Sent to you · result" v={rr(totalR)} cls={graded.length === 0 ? "text-white/70" : totalR >= 0 ? "text-accent-green" : "text-rose-300"} sub={`${graded.length} graded · ${wins} won`} />
        <Readout k="Strategies sending" v={<>{sending}<span className="text-[13px] font-normal text-white/45"> of {strategies.length}</span></>} sub="the rest are tracked, not sent" />
        <Readout k="Being tested" v={testing.length} cls="text-white/85" sub="setups tracked, not sent to you" />
      </BookHero>

      {live.length > 0 && (
        <Card title="Take-able now" right={<span>{live.length} trade{live.length === 1 ? "" : "s"}</span>}>
          <div className="space-y-2.5">{live.map((s) => <LiveTicket key={s.limit_id} s={s} asOf={data?.as_of} />)}</div>
        </Card>
      )}

      <Card
        title="Your plans"
        right={<span>{openPlans.length} open</span>}
        sub="Your setups, given to Grok — structure, not predictions. Each fires only when price confirms it, comes to you like any trade, and is graded whether you take it or not."
      >
        {plans.length === 0 ? <Empty>No plans yet. Tell Grok a setup, e.g. &ldquo;BTC short if it deviates above 64.5–65.5K, stop above the wick.&rdquo;</Empty> : (
          <div className="space-y-2.5">
            {firedPlans.map((p) => <PlanTicket key={p.plan_id} p={p} />)}
            {openPlans.map((p) => <PlanTicket key={p.plan_id} p={p} />)}
            {openPlans.length === 0 && firedPlans.length === 0 && <p className="text-[13px] text-white/50">No plan is open right now.</p>}
            {planRec.length > 0 && (
              <p className="pt-1 text-[12.5px] leading-relaxed text-white/60">
                Your record (30 days): {planRec.map((r) => `${r.setup} — ${r.n} trades, ${rr(r.avg_r)} avg, ${r.win_pct}% wins`).join(" · ")}
              </p>
            )}
            {finishedPlans.length > 0 && (
              <Expander summary={<>Finished plans <span className="font-mono text-[12px] text-white/45">· {finishedPlans.length} in the last 30 days{finishedPlans.length > 12 ? " · newest 12 shown" : ""}</span></>}>
                <div className="-ml-[22px] space-y-2">{finishedPlans.slice(0, 12).map((p) => <PlanRow key={p.plan_id} p={p} />)}</div>
              </Expander>
            )}
          </div>
        )}
      </Card>

      <Card
        title="Every trade Moonbag sent you"
        right={<span className="font-mono">{graded.length} graded · {wins} won · <span className={totalR >= 0 ? "text-accent-green" : "text-rose-300"}>{rr(totalR)}</span></span>}
        sub="Graded on BloFin candles with fees. A bar that touches both the stop and the target counts as the stop."
      >
        {sent.length === 0 ? <Empty>No trades sent yet. The first ones arrive at the next 4-hour closes.</Empty> : (
          <>
            {/* Phone: three lines per trade, every column kept. */}
            <ul className="divide-y divide-white/[0.05] sm:hidden">
              {sent.map((l) => (
                <li key={l.signal_id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-white">{l.coin} <span className={`text-[12px] ${l.side === "long" ? "text-accent-green" : "text-rose-300"}`}>{l.side}</span></span>
                      <Badge tone={OUTCOME[l.status].tone}>{OUTCOME[l.status].label}</Badge>
                    </span>
                    <span className={`fig shrink-0 font-mono text-[14px] font-semibold ${l.r_net == null ? "text-white/30" : Number(l.r_net) > 0 ? "text-accent-green" : "text-rose-300"}`}>{l.r_net == null ? "—" : rr(l.r_net)}</span>
                  </div>
                  <div className="fig mt-1 font-mono text-[12px] text-white/70">
                    <span className="text-white/40">entry</span> {fmt(l.entry)} <span className="text-white/40">· stop</span> {fmt(l.stop)} <span className="text-white/40">· target</span> {fmt(l.tp)}
                  </div>
                  {l.mfe_pct != null && <div className="fig mt-0.5 font-mono text-[12px] tabular-nums text-white/70"><span className="text-white/40">{l.status === "filled" ? "now" : "closed"}</span> <Pct v={l.pnl_pct} /> <span className="text-white/40">· profit</span> <span className="text-accent-green">{pct(l.mfe_pct)}</span> <span className="text-white/40">· drawdown</span> <span className="text-rose-300">{pct(l.mae_pct)}</span></div>}
                  <div className="mt-0.5 font-mono text-[11.5px] tabular-nums text-white/45">sent {whenShort(l.signal_at)} · you: {l.taken_trade_id ? <span className="text-white/75">took it</span> : "—"}</div>
                </li>
              ))}
            </ul>
            <div className="-mx-1 hidden overflow-x-auto px-1 sm:block">
              <table className="w-full min-w-[820px] text-[12.5px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-white/40">
                    <th className="pb-2 pr-3 font-medium">Sent</th><th className="pb-2 pr-3 font-medium">Trade</th><th className="pb-2 pr-3 text-right font-medium">Entry / stop / target</th>
                    <th className="pb-2 pr-3 font-medium">Outcome</th><th className="pb-2 pr-3 text-right font-medium" title="Now (open) or at close, % of entry price">Now %</th><th className="pb-2 pr-3 text-right font-medium" title="Best move in its favour since the fill">Profit %</th><th className="pb-2 pr-3 text-right font-medium" title="Worst move against it since the fill, capped at the stop">Drawdown %</th><th className="pb-2 pr-3 text-right font-medium">R</th><th className="pb-2 font-medium">You</th>
                  </tr>
                </thead>
                <tbody>
                  {sent.map((l) => (
                    <tr key={l.signal_id} className="border-t border-white/[0.05]">
                      <td className="py-1.5 pr-3 font-mono text-white/50">{whenShort(l.signal_at)}</td>
                      <td className="py-1.5 pr-3 text-white">{l.coin} <span className={l.side === "long" ? "text-accent-green" : "text-rose-300"}>{l.side}</span></td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-white/70">{fmt(l.entry)} / {fmt(l.stop)} / {fmt(l.tp)}</td>
                      <td className="py-1.5 pr-3"><Badge tone={OUTCOME[l.status].tone}>{OUTCOME[l.status].label}</Badge></td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums"><Pct v={l.pnl_pct} /></td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-accent-green">{pct(l.mfe_pct)}</td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-rose-300">{pct(l.mae_pct)}</td>
                      <td className={`py-1.5 pr-3 text-right font-mono tabular-nums ${l.r_net == null ? "text-white/30" : Number(l.r_net) > 0 ? "text-accent-green" : "text-rose-300"}`}>{l.r_net == null ? "—" : rr(l.r_net)}</td>
                      <td className="py-1.5 text-white/60">{l.taken_trade_id ? "took it" : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Quiet title="Behind the trades" sub="one tap each">
        <Fold
          title="Strategies"
          count={strategies.length}
          right={<span className="font-mono">{sending} sending you trades</span>}
          sub="Sent to you only while: 30+ trades of history, +0.05R or better on average after fees, profit factor 1.1+ (wins add up to at least 1.1× the losses), and the last 60 days not negative. Pulled automatically if its last 10 live trades average −0.25R or worse. Checked every day after the 5:30 PM reset."
        >
          {strategies.length === 0 ? <Empty>No strategies on file.</Empty> : <div className="space-y-2">{strategies.map((s) => <Strategy key={s.strategy_key} s={s} />)}</div>}
        </Fold>

        {testing.length > 0 && (
          <Fold
            title="Being tested (not sent to you)"
            count={testing.length}
            sub={`Strategies that have not earned it yet. Tracked the same way, so they can promote themselves.${testing.length > 8 ? " Showing the first 8." : ""}`}
          >
            <div className="space-y-2">{testing.slice(0, 8).map((s) => <TestTicket key={s.limit_id} s={s} asOf={data?.as_of} />)}</div>
          </Fold>
        )}
      </Quiet>
    </div>
  );
}
