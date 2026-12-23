import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import { BookHero, Readout } from "../_components/Book";
import { Expander, PageHeader, Updated, whenShort } from "../_components/ui";
import { fmtPx, getLevelsBoard, LEVEL_NAME, statusWord, type BoardRow, type Level } from "@/lib/moonbag/levelsBoard";
import { biasWord, type Bias, type Outlook } from "@/lib/moonbag/outlook";
import { requireOwner } from "@/lib/auth/owner";
import { getRangeMaps } from "@/lib/moonbag/rangeMap";
import RangeMapCard from "./RangeMap";
import WeeklyLevels from "./WeeklyLevels";

export const dynamic = "force-dynamic";

/**
 * LEVELS (CR-72, Stavros 2026-11-11): "a super simple display ... my range levels at a glance and highlights changes."
 * Core · Top 5 · Traded. One row per coin: where price sits between its nearest levels, one status word, three checks.
 * 2026-12-04 design pass: a top panel (how many coins are at a line, the market gate, every clock) and rows that name
 * the next line below and above at a readable size, each with its own price time. Display only.
 * Tap a row for every level, the Monday range and the chart. Same numbers as GET /levels/board and the TradingView lines.
 */
const SHORT: Record<string, string> = {
  mo: "Month open", pmo: "Prev month open", pmc: "Prev month close", mon_h: "Mon high", mon_l: "Mon low",
  pdh: "Yday high", pdl: "Yday low", sup: "Range low", res: "Range high", flip: "Flip",
  wo: "Week open", pwh: "Prev wk high", pwl: "Prev wk low", mine: "Yours",
};

/** Colour per source: white = range levels, blue = Moonbag's range, amber = yours (CR-77). */
const SRC_TICK: Record<Level["src"], string> = { range: "bg-white/45", moonbag: "bg-accent-cyan/70", yours: "bg-amber-300" };
const SRC_TEXT: Record<Level["src"], string> = { range: "text-white/75", moonbag: "text-accent-cyan", yours: "text-amber-200" };
const BIAS_TONE: Record<Bias, string> = { bullish: "text-accent-green", bearish: "text-rose-300", neutral: "text-white/70" };

function BiasChip({ label, b }: { label: string; b: Bias | null }) {
  return (
    <span className="whitespace-nowrap text-[11px]">
      <span className="text-white/35">{label} </span>
      <span className={`font-semibold ${b ? BIAS_TONE[b] : "text-white/30"}`}>{biasWord(b)}</span>
    </span>
  );
}

/** His own view (CR-77): HTF / LTF bias, notes, flip line, invalidation, plans. */
function MyView({ o, title }: { o: Outlook; title: string }) {
  const line = (k: string, v: string | null | undefined) =>
    v ? (
      <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-2">
        <span className="text-white/40">{k}</span>
        <span className="text-white/85">{v}</span>
      </div>
    ) : null;
  return (
    <div className={`rounded-lg border px-3 py-2.5 text-[12.5px] ${o.stale ? "border-white/10 bg-white/[0.02]" : "border-amber-300/25 bg-amber-300/[0.04]"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-200/80">{title}</span>
        <span className={`text-[11px] ${o.stale ? "text-rose-300" : "text-white/40"}`}>
          {o.stale ? `${o.age_days} days old — give Grok a fresh view` : `given ${whenShort(o.given_at)}`}
        </span>
      </div>
      <div className="mt-1.5 space-y-1">
        {line("Higher TF", `${biasWord(o.htf_bias)}${o.htf_note ? ` — ${o.htf_note}` : ""}`)}
        {line("Lower TF", `${biasWord(o.ltf_bias)}${o.ltf_note ? ` — ${o.ltf_note}` : ""}`)}
        {line("Macro", o.macro_note)}
        {line("Flip line", o.flip != null ? `${fmtPx(Number(o.flip))} — above bullish, below bearish` : null)}
        {line("Wrong if", o.invalidation != null ? fmtPx(Number(o.invalidation)) : null)}
        {line("Long if", o.long_plan)}
        {line("Short if", o.short_plan)}
        {line("Watching", o.indicators)}
        {line("Chart", o.chart_note)}
      </div>
    </div>
  );
}

const STATUS_STYLE: Record<BoardRow["status"], string> = {
  "A+ SETUP": "border-accent-green/40 bg-accent-green/[0.12] text-accent-green",
  TRIGGERED: "border-accent-cyan/40 bg-accent-cyan/[0.10] text-accent-cyan",
  "AT LEVEL": "border-amber-300/40 bg-amber-300/[0.10] text-amber-200",
  WAIT: "border-white/10 bg-white/[0.03] text-white/45",
};

/** The status in his words — the pill on every row. The page's own four states, nothing new. */
const STATUS_PILL: Record<BoardRow["status"], string> = {
  "A+ SETUP": "A+ setup live", TRIGGERED: "Swept, closed back", "AT LEVEL": "At a level", WAIT: "Wait",
};

function Check({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11.5px] ${on ? "text-white/85" : "text-white/35"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-accent-green" : "bg-white/20"}`} aria-hidden />
      {label}
    </span>
  );
}

const lineName = (l: Level) => (l.src === "yours" && l.key === "mine" ? `Yours: ${l.label}` : SHORT[l.key] ?? l.key);
const dist = (l: Level) => `${l.dist_pct > 0 ? "+" : ""}${l.dist_pct}%`;

/** Price between its nearest levels: up to 2 below and 2 above, on one track. The names sit under the track (NextLine). */
function Ladder({ r }: { r: BoardRow }) {
  const pts: Level[] = [...(r.below ?? []), ...(r.above ?? [])];
  const price = r.price;
  if (price == null || pts.length === 0) return <div className="py-1 text-[12px] text-white/40">No levels on file for {r.asset}.</div>;
  const all = [...pts.map((l) => Number(l.px)), price];
  const lo = Math.min(...all), hi = Math.max(...all);
  const span = hi - lo || hi * 0.01;
  const pos = (v: number) => 4 + ((v - lo) / span) * 92;
  return (
    <div className="relative h-6 w-full" role="img" aria-label={`${r.asset} price between its nearest levels`}>
      <div className="absolute left-0 right-0 top-[11px] h-px bg-white/[0.12]" />
      {pts.map((l, i) => (
        <div
          key={`${l.key}-${i}`}
          title={`${lineName(l)} ${fmtPx(Number(l.px))} (${dist(l)})`}
          className={`absolute top-[4px] h-[15px] w-[2px] -translate-x-1/2 rounded-full ${SRC_TICK[l.src] ?? "bg-white/45"}`}
          style={{ left: `${pos(Number(l.px))}%` }}
        />
      ))}
      <div className="absolute top-[6px] -translate-x-1/2" style={{ left: `${pos(price)}%` }}>
        <div className="h-[11px] w-[11px] rounded-full border-2 border-black bg-white shadow-[0_0_0_3px_rgba(255,255,255,0.08)]" />
      </div>
    </div>
  );
}

/** The nearest line on one side, as an instrument cell: name, price, distance — and the line after it in one quiet line. */
function NextLine({ ls, dir }: { ls: Level[] | null; dir: "up" | "down" }) {
  const [l, then] = ls ?? [];
  const up = dir === "up";
  return (
    <div className={`min-w-0 ${up ? "text-right" : ""}`}>
      <div className="text-[11px] uppercase leading-tight tracking-[0.12em] text-white/40">
        <span className={up ? "text-rose-300" : "text-accent-green"}>{up ? "▲" : "▼"}</span> {up ? "Next above" : "Next below"}
      </div>
      {l ? (
        <>
          <div className={`mt-1 break-words text-[12.5px] leading-tight ${SRC_TEXT[l.src] ?? "text-white/75"}`}>{lineName(l)}</div>
          <div className="fig mt-0.5 font-mono text-[14.5px] font-semibold leading-tight text-white">
            {fmtPx(Number(l.px))} <span className="text-[11.5px] font-normal text-white/50">{dist(l)}</span>
          </div>
          {then && (
            <div className="mt-1 break-words text-[11px] leading-snug text-white/40">
              then {lineName(then)} <span className="font-mono tabular-nums">{fmtPx(Number(then.px))} ({dist(then)})</span>
            </div>
          )}
        </>
      ) : (
        <div className="mt-1 text-[12.5px] leading-snug text-white/60">{up ? "No line above — price is over every line on file" : "No line below — price is under every line on file"}</div>
      )}
    </div>
  );
}

/** The one-sentence read for a coin — the page's own wording, moved up to the row when the coin is at a line. */
function ReadLine({ r, className }: { r: BoardRow; className: string }) {
  const trig = r.status === "TRIGGERED" && r.trigger;
  return (
    <p className={className}>
      {statusWord(r.status)}
      {r.at_level && r.status !== "TRIGGERED" ? ` (${r.at_level})` : ""}
      {trig ? ` — ${r.trigger!.side === "long" ? "swept below" : "swept above"} the ${LEVEL_NAME[r.trigger!.level] ?? r.trigger!.level} ${fmtPx(Number(r.trigger!.px))} and closed back on the 4h bar of ${whenShort(r.trigger!.bar)}.` : "."}
      {r.setup ? ` Live: ${r.setup}.` : ""}
      {!r.market_ok ? ` ${r.market_text}.` : ""}
    </p>
  );
}

function Row({ r }: { r: BoardRow }) {
  const ladder = (r.ladder ?? []).slice().sort((a, b) => Number(b.px) - Number(a.px));
  const priceIdx = ladder.findIndex((l) => Number(l.px) <= Number(r.price));
  const chart = r.tv_symbol ? `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(r.tv_symbol)}` : null;
  const atLine = r.status !== "WAIT";
  const hasLines = r.price != null && (r.below?.length ?? 0) + (r.above?.length ?? 0) > 0;
  return (
    <details className={`group rounded-xl border transition open:bg-white/[0.03] hover:border-white/[0.14] ${atLine ? "border-white/[0.12] bg-white/[0.025]" : "border-white/[0.06] bg-white/[0.015]"}`}>
      <summary className="grid cursor-pointer list-none grid-cols-1 gap-x-6 gap-y-2.5 px-3.5 py-3 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:px-4 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 sm:col-start-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-[16px] font-semibold leading-none tracking-tight text-white">{r.asset}</span>
            {r.my_view && (
              <span className={`inline-flex gap-1.5 ${r.my_view.stale ? "opacity-50" : ""}`} title="Your view (higher / lower timeframe)">
                <span className={`text-[11.5px] font-semibold ${r.my_view.htf_bias ? BIAS_TONE[r.my_view.htf_bias] : "text-white/30"}`}>{r.my_view.htf_bias ? r.my_view.htf_bias[0].toUpperCase() : "–"}</span>
                <span className={`text-[11.5px] ${r.my_view.ltf_bias ? BIAS_TONE[r.my_view.ltf_bias] : "text-white/30"}`}>{r.my_view.ltf_bias ? r.my_view.ltf_bias[0].toLowerCase() : "–"}</span>
              </span>
            )}
            {r.changes.length > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-amber-200" title={r.changes.join(" · ")}>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden />changed
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="fig font-mono text-[15px] font-semibold text-white">{fmtPx(r.price)}</span>
            <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] font-semibold ${STATUS_STYLE[r.status]}`}>{STATUS_PILL[r.status]}</span>
          </div>
        </div>

        {atLine && <ReadLine r={r} className="text-[13px] leading-snug text-white/85 sm:col-start-1" />}

        <div className="min-w-0 sm:col-start-2 sm:row-span-3 sm:row-start-1">
          <Ladder r={r} />
          {hasLines && (
            <div className="mt-1.5 grid grid-cols-2 gap-x-4">
              <NextLine ls={r.below} dir="down" />
              <NextLine ls={r.above} dir="up" />
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 sm:col-start-1">
          <Check on={!!r.at_level || r.status === "TRIGGERED" || r.status === "A+ SETUP"} label="Level" />
          <Check on={r.status === "TRIGGERED" || r.status === "A+ SETUP"} label="Trigger" />
          <Check on={r.market_ok} label="Market" />
          <span className="ml-auto inline-flex items-center gap-2">
            <Updated at={r.price_at} label="price" verb="" cadenceH={0.5} />
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-white/35 transition-transform group-open:rotate-90" aria-hidden>
              <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </summary>

      <div className="space-y-4 border-t border-white/[0.06] px-3.5 pb-4 pt-3 sm:px-4">
        {r.my_view ? <MyView o={r.my_view} title={`Your view — ${r.asset}`} /> : <p className="text-[12px] text-white/40">No view of yours on file for {r.asset} — tell Grok your HTF/LTF bias and levels and it shows here.</p>}
        {!atLine && <ReadLine r={r} className="text-[13px] leading-snug text-white/75" />}

        {r.range_formed && <p className="text-[12px] text-white/45">{r.range_formed}.</p>}

        {r.changes.length > 0 && (
          <div className="rounded-lg border border-amber-300/20 bg-amber-300/[0.05] px-3 py-2 text-[12.5px] text-amber-100/90">
            Changed since yesterday: {r.changes.join(" · ")}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <ol className="divide-y divide-white/[0.05] rounded-lg border border-white/[0.06]">
            {ladder.map((l, i) => (
              <li key={`${l.key}-${i}`}>
                {i === priceIdx && (
                  <div className="flex items-center justify-between bg-white/[0.06] px-3 py-1.5 text-[12px]">
                    <span className="font-semibold text-white">Price now</span>
                    <span className="font-mono tabular-nums text-white">{fmtPx(r.price)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 px-3 py-1.5 text-[12.5px]">
                  <span className={l.src === "yours" ? "text-amber-200" : l.src === "moonbag" ? "text-accent-cyan/85" : "text-white/70"}>{l.src === "yours" && l.key === "mine" ? `Yours: ${l.label}` : l.label}</span>
                  <span className="flex items-baseline gap-2">
                    <span className="font-mono tabular-nums text-white/90">{fmtPx(Number(l.px))}</span>
                    <span className="w-14 text-right font-mono text-[11px] tabular-nums text-white/35">{l.dist_pct > 0 ? "+" : ""}{l.dist_pct}%</span>
                  </span>
                </div>
              </li>
            ))}
            {priceIdx === -1 && (
              <li className="flex items-center justify-between bg-white/[0.06] px-3 py-1.5 text-[12px]">
                <span className="font-semibold text-white">Price now</span>
                <span className="font-mono tabular-nums text-white">{fmtPx(r.price)}</span>
              </li>
            )}
          </ol>
          <div className="space-y-3 text-[12.5px]">
            {r.monday?.high != null && (
              <div className="rounded-lg border border-white/[0.06] px-3 py-2">
                <div className="text-[11px] uppercase tracking-[0.12em] text-white/40">Monday range · week of {r.monday.week}</div>
                <div className="mt-1 font-mono tabular-nums text-white/85">{fmtPx(Number(r.monday.low))} – {fmtPx(Number(r.monday.high))}</div>
                <div className="mt-1 text-white/55">
                  {r.monday.dev_high ? `Swept the high and closed back below (${whenShort(r.monday.dev_high)}). ` : ""}
                  {r.monday.dev_low ? `Swept the low and closed back above (${whenShort(r.monday.dev_low)}). ` : ""}
                  {!r.monday.dev_high && !r.monday.dev_low ? "No sweep of the Monday range yet this week." : ""}
                </div>
              </div>
            )}
            <div className="rounded-lg border border-white/[0.06] px-3 py-2 text-white/60">
              4h RSI <span className="font-mono text-white/85">{r.rsi_4h ?? "—"}</span>
              {r.rsi_4h != null && (r.rsi_4h <= 30 ? " · stretched down" : r.rsi_4h >= 70 ? " · stretched up" : "")}
            </div>
            {chart && (
              <a href={chart} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center rounded-lg border border-white/10 px-3 text-[12.5px] text-white/80 hover:border-white/25 hover:text-white">
                Open chart on TradingView →
              </a>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

const names = (rs: BoardRow[]) => (rs.length ? rs.map((r) => r.asset).join(" · ") : "none right now");

export default async function LevelsPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(() => getLevelsBoard());
  const readAt = new Date().toISOString();
  const rows = data ?? [];
  const range = rows.length ? await load(() => getRangeMaps(rows)) : null; // its own load: a failure here never hides the levels
  const sections = ["Core", "Top 5", "Traded"].map((s) => ({ s, rows: rows.filter((r) => r.section === s) })).filter((x) => x.rows.length);
  const first = rows[0];
  const btc = rows.find((r) => r.asset === "BTC");
  const flip = btc?.levels?.flip != null ? Number(btc.levels.flip) : null;
  const live = rows.filter((r) => r.status !== "WAIT").length;
  const mk = first?.my_market ?? null;
  // Display only: the same rows, grouped by the status each already carries, for the top panel.
  const aplus = rows.filter((r) => r.status === "A+ SETUP");
  const swept = rows.filter((r) => r.status === "TRIGGERED");
  const atLevel = rows.filter((r) => r.status === "AT LEVEL");
  const changed = rows.filter((r) => r.changes.length > 0);
  // The coin whose price is oldest — shown as its own clock when it is not the first row's.
  const oldest = rows.reduce<BoardRow | null>((a, r) => (r.price_at && (!a?.price_at || new Date(r.price_at).getTime() < new Date(a.price_at).getTime()) ? r : a), null);
  return (
    <div className="space-y-6">
      <PageHeader title="Levels" sub="Where price sits against your lines, coin by coin. Range levels reset at the daily close (5 PM Phoenix)." />
      <DataNotice error={error} />

      <BookHero
        state={aplus.length > 0 ? "go" : "ok"}
        label={
          <span className="inline-flex items-center gap-2">
            {aplus.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-accent-green motion-safe:animate-pulse-dot" aria-hidden />}
            At a line now
          </span>
        }
        value={
          !data ? <span className="text-white/35">—</span> : (
            <>
              <span className={aplus.length > 0 ? "text-accent-green" : live > 0 ? "text-white" : "text-white/70"}>{live}</span>
              <span className="text-[18px] font-normal tracking-normal text-white/45"> of {rows.length}</span>
            </>
          )
        }
        sub={
          !data ? "The levels didn't load, so this page can't say where price is."
          : rows.length === 0 ? "No levels yet — they are computed at the next 4h close."
          : live === 0 ? "Every coin is waiting mid-range. Nothing at a line right now."
          : <span className="text-white/80">{live} of {rows.length} coins at a level or triggered — named on the right, rows below.</span>
        }
        foot={
          <>
            <Updated at={first?.computed_at} label="levels" cadenceH={4} />
            <Updated at={first?.price_at} label="prices" verb="as of" cadenceH={0.5} />
            {oldest && first && oldest.asset !== first.asset && oldest.price_at !== first.price_at && (
              <Updated at={oldest.price_at} label={`oldest price · ${oldest.asset}`} verb="as of" cadenceH={0.5} />
            )}
            <span>page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout
          className="col-span-2"
          text
          k="Market"
          v={!first ? "—" : flip == null ? "No flip line" : first.market_ok ? "Confirmed" : "Patience"}
          cls={!first ? "text-white/35" : first.market_ok && flip != null ? "text-accent-green" : "text-amber-200"}
          sub={
            first ? (
              <span className="text-[12.5px] text-white/70">
                {flip == null
                  ? "No current BTC flip line — give Grok yours (above = bullish, below = bearish)."
                  : first.market_ok ? `Confirmed — BTC is holding above ${btc?.levels?.flip_mine ? "your" : "its"} flip line (${fmtPx(flip)}) and risk is on.` : `Patience — BTC is below ${btc?.levels?.flip_mine ? "your" : "its"} flip line (${fmtPx(flip)}). Alts need BTC to confirm first.`}
              </span>
            ) : undefined
          }
        />
        <Readout k="A+ setup live" v={data ? aplus.length : "—"} cls={aplus.length > 0 ? "text-accent-green" : "text-white/70"} sub={names(aplus)} />
        <Readout k="Swept, closed back" v={data ? swept.length : "—"} cls={swept.length > 0 ? "text-accent-cyan" : "text-white/70"} sub={names(swept)} />
        <Readout k="At a level" v={data ? atLevel.length : "—"} cls={atLevel.length > 0 ? "text-amber-200" : "text-white/70"} sub={names(atLevel)} />
        <Readout k="Changed since yesterday" v={data ? changed.length : "—"} cls={changed.length > 0 ? "text-white" : "text-white/70"} sub={names(changed)} />
      </BookHero>

      {mk && <MyView o={mk} title="Your market view" />}
      {first && !mk && (
        <p className="px-1 text-[12px] text-white/45">No market view of yours on file — tell Grok your macro / HTF / LTF read and it leads this page.</p>
      )}

      {range && <RangeMapCard maps={range.data ?? []} main={rows.filter((r) => r.section !== "Traded").map((r) => r.asset)} failed={range.error != null} />}

      {sections.map(({ s, rows: rs }) => {
        const n = rs.filter((r) => r.status !== "WAIT").length;
        return (
          <section key={s} className="space-y-2">
            <h2 className="flex flex-wrap items-baseline justify-between gap-x-3 px-1 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-white/45">
              <span>{s === "Traded" ? "Coins you've traded" : s === "Top 5" ? "Top 5 rotation" : "Core"}</span>
              <span className="font-mono text-[11.5px] font-normal normal-case tracking-normal tabular-nums text-white/40">{rs.length} coin{rs.length === 1 ? "" : "s"} · <span className={n > 0 ? "text-white/80" : ""}>{n} at a line</span></span>
            </h2>
            <div className="space-y-2">{rs.map((r) => <Row key={r.asset} r={r} />)}</div>
          </section>
        );
      })}

      {/* Weekly levels (CR-148): the Sunday email is on hold, the numbers live here. */}
      <WeeklyLevels />

      {rows.length > 0 && (
        <div className="space-y-2">
          <p className="px-1 text-[12px] leading-relaxed text-white/50">Context only — only Moonbag A/A+ setups are trades. Prices are BloFin; TradingView charts on other exchanges can differ by a few hundredths of a percent.</p>
          <Expander summary={<span className="text-white/60">How to read this page</span>}>
            <p className="text-[12.5px] leading-relaxed text-white/55">
              On each coin&apos;s track the white dot is price. Amber ticks are the levels and flip line you gave Grok; white ticks are the range levels (week open, previous week, month open, previous month, Monday high/low, yesterday&apos;s high/low); blue ticks are Moonbag&apos;s range.
              Level = price within half a 4h candle of a level. Trigger = a 4h candle swept a key level and closed back, and price is still on the right side of it.
              Market = BTC holding above its flip line with risk on. Tap a coin for every level, the Monday range and the chart.
            </p>
          </Expander>
        </div>
      )}
    </div>
  );
}
