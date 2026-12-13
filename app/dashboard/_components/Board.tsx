// Trading-hours board (Stavros, 2026-10-12): for BTC/ETH/SOL and the top-5 movers, the range low (long zone) and
// range high (short zone) with the limit plan for each, and what is getting close. Same lines as TradingView.
// 2026-10-15 redesign: the A+ setups are shown in the "needs you now" strip above the board (see Attention.tsx);
// the board itself is the three core coins, with movers, the week plan and the reading guide one tap away.
import type { BoardPlan, BoardRow, WeekPlan } from "@/lib/moonbag/board";
import { Badge, Card, Expander, px2, whenShort } from "./ui";

const gradeTone = (g?: string | null) => (g === "A+" ? "green" : g === "A" ? "cyan" : g === "B" ? "amber" : "gray");
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`);

/** One figure on a zone ticket: the desk's ticket field (hairline rail, small label, instrument number). Label stays 11px (12/07 pass). */
function Field({ k, v, cls = "text-white" }: { k: string; v: string; cls?: string }) {
  return (
    <div className="min-w-0 border-l border-white/[0.1] py-0.5 pl-2.5">
      <div className="text-[11px] uppercase leading-tight tracking-[0.12em] text-white/45">{k}</div>
      <div className={`fig mt-1 break-words font-mono text-[15px] font-semibold leading-tight ${cls}`}>{v}</div>
    </div>
  );
}

function Zone({ side, p }: { side: "long" | "short"; p: BoardPlan | null }) {
  if (!p) return null;
  const live = p.grade === "A+" || p.grade === "A" || p.grade === "B";
  const long = side === "long";
  const col = long ? "text-accent-green" : "text-rose-300";
  const hot = p.near && live;
  // Three states, one shell: getting close = the side's colour; has a plan = the plain ticket; no plan = quiet, no box fill.
  const ring = hot ? (long ? "border-accent-green/40 bg-accent-green/[0.05]" : "border-rose-400/40 bg-rose-400/[0.05]") : live ? "border-white/[0.09] bg-white/[0.025]" : "border-white/[0.05] bg-transparent";
  return (
    <div className={`min-w-0 rounded-lg border px-3 py-2.5 ${ring}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`text-[12.5px] font-semibold tracking-wide ${live ? col : `${col} opacity-60`}`}>{long ? "▲ LONG" : "▼ SHORT"}</span>
        <Badge tone={gradeTone(p.grade)}>{p.grade}</Badge>
        {hot && <Badge tone={long ? "green" : "red"} dot>getting close</Badge>}
        <span className={`fig ml-auto whitespace-nowrap font-mono text-[12.5px] ${hot ? "font-semibold text-white" : "text-white/55"}`}>
          {p.dist_pct == null ? "—" : `${Number(p.dist_pct).toFixed(2)}%`} <span className="font-sans text-[11px] font-normal tracking-normal text-white/40">away</span>
        </span>
      </div>
      {live ? (
        <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-2.5 sm:grid-cols-4">
          <Field k={p.order === "market" ? "Market" : "Limit"} v={px2(p.entry)} />
          <Field k="Stop" v={px2(p.stop)} cls="text-rose-300" />
          <Field k="TP1" v={px2(p.tp1)} cls="text-accent-green" />
          <Field k="R : R" v={p.rr == null ? "—" : `1 : ${Number(p.rr).toFixed(1)}`} />
        </div>
      ) : (
        <p className="mt-1.5 text-[12.5px] leading-snug text-white/50">{p.note}</p>
      )}
    </div>
  );
}

function RangeBar({ r }: { r: BoardRow }) {
  const lo = r.range_low, hi = r.range_high, p = r.price;
  if (lo == null || hi == null || p == null || hi <= lo) return null;
  const x = Math.max(0, Math.min(100, ((p - lo) / (hi - lo)) * 100));
  return (
    <div className="mt-3" role="img" aria-label={`${r.asset} ${px2(p)} between range low ${px2(lo)} and range high ${px2(hi)}`}>
      {/* A gauge, not a glow: hairline track, a green end at the low (long zone), a rose end at the high (short zone), one white needle = price. */}
      <div className="relative h-3">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/15" />
        <div className="absolute left-0 top-1/2 h-[3px] w-[14%] -translate-y-1/2 rounded-full bg-accent-green/70" />
        <div className="absolute right-0 top-1/2 h-[3px] w-[14%] -translate-y-1/2 rounded-full bg-rose-400/70" />
        <div className="absolute top-0 h-3 w-[2px] rounded bg-white shadow-[0_0_0_2px_#0b0b0d]" style={{ left: `calc(${x}% - 1px)` }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-2 font-mono text-[11.5px] tabular-nums">
        <span className="min-w-0 break-words text-accent-green"><span className="font-sans text-[11px] uppercase tracking-[0.12em] text-white/40">Low</span> {px2(lo)}</span>
        <span className="min-w-0 break-words text-right text-rose-300">{px2(hi)} <span className="font-sans text-[11px] uppercase tracking-[0.12em] text-white/40">High</span></span>
      </div>
    </div>
  );
}

function CoinCard({ r }: { r: BoardRow }) {
  const status = r.cooling ? <Badge tone="gray">cooling — wait</Badge> : r.near ? <Badge tone="cyan" dot>near a zone</Badge> : null;
  const chg = r.change_24h == null ? "text-white/45" : Number(r.change_24h) >= 0 ? "text-accent-green" : "text-rose-300";
  return (
    <div className={`min-w-0 rounded-xl border p-3.5 ${r.near && !r.cooling ? "border-accent-cyan/25 bg-accent-cyan/[0.03]" : "border-white/[0.06] bg-white/[0.02]"}`}>
      {/* Line 1 says which coin and its state; line 2 is the one hero on the card — the price. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <strong className="text-[15px] font-semibold leading-none tracking-tight text-white">{r.asset}</strong>
        {r.trend && <span className="text-[11.5px] text-white/50">{r.trend === "up" ? "▲ daily up" : r.trend === "down" ? "▼ daily down" : ""}</span>}
        {status && <span className="ml-auto">{status}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <span className="fig font-mono text-[22px] font-semibold leading-none text-white">{px2(r.price)}</span>
        <span className={`fig font-mono text-[12.5px] ${chg}`}>{pct(r.change_24h)} <span className="font-sans text-[11px] tracking-normal text-white/40">24h</span></span>
      </div>
      <RangeBar r={r} />
      <div className="mt-3 grid gap-2">
        <Zone side="long" p={r.long_plan} />
        <Zone side="short" p={r.short_plan} />
      </div>
      {/* This card's own clocks, under a hairline like every ticket on the desk: when its row was written and its newest price bar. */}
      <div className="mt-3 border-t border-white/[0.06] pt-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11.5px] leading-[18px] tabular-nums text-white/55">
          <span className="whitespace-nowrap"><span className="text-white/40">card updated</span> {whenShort(r.updated_at)}</span>
          <span className="whitespace-nowrap"><span className="text-white/40">bar</span> {r.last_bar ? whenShort(new Date(new Date(r.last_bar).getTime() + 3600_000).toISOString()) : "—"}</span>
        </div>
        <div className="mt-0.5 text-[11px] leading-snug text-white/40">
          {r.range_source === "tradingview" ? "lines = your TradingView RANGE alerts" : "levels from candles — drawn on TradingView next hour"}
        </div>
      </div>
    </div>
  );
}

export type APlus = { key: string; coin: string; side: string; entry: number; stop: number; tp1: number | null; tp2?: number | null; rr: number | null; strategy: string; record: string; /** when this setup's data was written — shown on the card so its age is never in doubt */ when?: string | null };

export function Board({ core, movers, weekPlan, window, updatedAt }: {
  core: BoardRow[]; movers: BoardRow[]; weekPlan: WeekPlan; window: { open: boolean; monday: boolean }; updatedAt: string | null;
}) {
  const close = [...core, ...movers].filter((r) => r.near && !r.cooling);
  const moversHot = movers.some((r) => r.near && !r.cooling);
  return (
    <Card
      title="Range board"
      sub="Range low = long zone · range high = short zone, each with its backtested limit plan. Same lines as TradingView."
      right={<>
        <Badge tone={window.open ? "green" : "gray"} dot>{window.open ? "trading hours" : "outside trading hours"}</Badge>
        {updatedAt && <span className="whitespace-nowrap font-mono text-[11.5px] leading-[18px] tabular-nums text-white/60"><span className="text-white/40">newest card</span> {whenShort(updatedAt)}</span>}
      </>}
    >
      {window.monday && (
        <div className="mb-3 rounded-lg border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-[13px] text-amber-100">
          <strong>Monday = plan day.</strong> Levels only, no entries pushed today — use it to set the week.{weekPlan ? "" : " The week plan arrives with the morning brief."}
        </div>
      )}

      {close.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent-cyan">Getting close</span>
          {close.map((r) => (
            <span key={r.asset} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[12.5px] leading-tight">
              <strong className="font-semibold text-white">{r.asset}</strong>
              <span className={r.best_side === "short" ? "text-rose-300" : "text-accent-green"}>{r.best_side === "short" ? "▼ short zone" : "▲ long zone"}</span>
            </span>
          ))}
        </div>
      ) : (
        <p className="mb-3 text-[12.5px] text-white/45">No coin is near a zone right now.</p>
      )}

      <div className="grid gap-3 lg:grid-cols-3">{core.map((r) => <CoinCard key={r.asset} r={r} />)}</div>

      <div className="mt-3 space-y-2">
        {movers.length > 0 && (
          <Expander open={moversHot} className="[&>div]:pl-0 sm:[&>div]:pl-[22px]" summary={<span><strong className="text-white/85">Top 5 movers</strong> <span className="text-white/45">· current rotation · {movers.map((r) => r.asset).join(", ")}{moversHot ? " · one is near a zone" : ""}</span></span>}>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{movers.map((r) => <CoinCard key={r.asset} r={r} />)}</div>
          </Expander>
        )}
        {weekPlan && (
          <Expander open={window.monday} summary={<span><strong className="text-white/85">This week&apos;s plan</strong> <span className="text-white/45">· {weekPlan.report_date}</span></span>}>
            <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-white/80">{weekPlan.markdown.slice(0, 2500)}</pre>
          </Expander>
        )}
        <Expander summary={<span className="text-white/60">How to read the board</span>}>
          <p className="text-[12.5px] leading-relaxed text-white/55">
            Updated every hour 5 AM–3 PM Phoenix on weekdays. Grades: A+ / A with the daily trend (A+ = 3R or better), B against it (half size), &quot;no trade&quot; when TP1 is under 2R.
            A+ also needs the entry 0.15–2 daily ranges away and the coin not cooling. Limit = half a 1h ATR through the edge so it only fills on a sweep (backtested +0.13R per trade); market only when price is already at the entry.
            Analysis, not financial advice — you place every order.
          </p>
        </Expander>
      </div>
    </Card>
  );
}
