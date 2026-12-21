"use client";
// Daily P&L calendar (Stavros 2026-11-01): each day shows that day's realized $ — green up day, red down day, blank no-trade day.
// Phoenix days (no DST). Month total, green-day count, prev/next month, venue toggle. Display only.
// 2026-12-19 design pass (the 3-second read): the month's result is the one big figure in a hairline instrument row;
// every day is a 40px+ tap that opens its exact $ and trade count underneath (no hover needed on a phone); an empty
// month says so and offers the latest day on file; the calendar carries its own clocks. Same rows, same sums.
import { useMemo, useState } from "react";
import type { PnlDay } from "@/lib/moonbag/pnlCalendar";

const VENUES = [
  { k: "blofin", label: "BloFin" },
  { k: "robinhood", label: "Robinhood" },
  { k: "coinbase", label: "Coinbase" },
  { k: "all", label: "All real money" },
  { k: "breakout", label: "Prop (eval)" },
] as const;
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const usd = (v: number, cents = true) =>
  `${v < 0 ? "−" : v > 0 ? "+" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;

// Phone squares are ~32px of text: whole dollars, no "$" (the exact figure is in the day readout under the grid).
const short = (v: number) => {
  const a = Math.abs(v);
  return `${v < 0 ? "−" : v > 0 ? "+" : ""}${a >= 10000 ? `${(a / 1000).toFixed(0)}k` : a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a >= 10 ? a.toFixed(0) : a.toFixed(1)}`;
};
const sign = (v: number) => (v > 0 ? "text-accent-green" : v < 0 ? "text-rose-300" : "text-white/60");
const dayLabel = (k: string, weekday = true) =>
  new Date(`${k}T00:00:00Z`).toLocaleDateString("en-US", { ...(weekday ? { weekday: "short" as const } : {}), month: "short", day: "numeric", year: k.slice(0, 4) === String(new Date().getUTCFullYear()) ? undefined : "numeric", timeZone: "UTC" });
const LABEL = "text-[11px] font-medium uppercase tracking-[0.16em] text-white/45";
const CELL = "min-w-0 border-l border-t border-white/[0.06] px-4 py-3.5";

function phxToday(): { y: number; m: number; d: string } {
  const s = new Date().toLocaleDateString("en-CA", { timeZone: "America/Phoenix" }); // YYYY-MM-DD
  return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) - 1, d: s };
}

export function PnlCalendar({ days, readAt }: { days: PnlDay[]; /** when the page read the data (ISO), shown as the calendar's clock */ readAt?: string }) {
  const today = phxToday();
  const [ym, setYm] = useState({ y: today.y, m: today.m });
  const [venue, setVenue] = useState<(typeof VENUES)[number]["k"]>("blofin");
  const [picked, setPicked] = useState<string | null>(null);

  const byDay: Map<string, { pnl: number; trades: number }> = useMemo(() => {
    const map = new Map<string, { pnl: number; trades: number }>();
    for (const d of days) {
      if (venue === "all" ? d.venue === "breakout" : d.venue !== venue) continue; // "all" = real money; the prop evaluation has its own toggle
      const cur = map.get(d.day) ?? { pnl: 0, trades: 0 };
      map.set(d.day, { pnl: cur.pnl + d.pnl_usd, trades: cur.trades + d.trades });
    }
    return map;
  }, [days, venue]);

  const first = new Date(Date.UTC(ym.y, ym.m, 1));
  const nDays = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first
  const key = (d: number) => `${ym.y}-${String(ym.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: nDays }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const monthRows = Array.from({ length: nDays }, (_, i) => byDay.get(key(i + 1))).filter(Boolean) as { pnl: number; trades: number }[];
  const total = monthRows.reduce((a, r) => a + r.pnl, 0);
  const green = monthRows.filter((r) => r.pnl > 0).length;
  const red = monthRows.filter((r) => r.pnl < 0).length;
  const maxAbs = Math.max(1, ...monthRows.map((r) => Math.abs(r.pnl)));
  const label = first.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const isCurrent = ym.y === today.y && ym.m === today.m;
  const step = (n: number) => setYm(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }));

  // Display only: where the data is, so an empty month is never a dead end.
  const prefix = key(1).slice(0, 8);
  const venueName = VENUES.find((v) => v.k === venue)?.label ?? venue;
  const latest = Array.from(byDay.keys()).sort().pop() ?? null; // newest day on file for this venue
  const inMonth = new Set(days.filter((d) => d.day.startsWith(prefix)).map((d) => d.venue)); // venues with a day in the month shown
  const hasDay = (k: string) => (k === "all" ? Array.from(inMonth).some((v) => v !== "breakout") : inMonth.has(k));
  const jump = (k: string) => { setYm({ y: Number(k.slice(0, 4)), m: Number(k.slice(5, 7)) - 1 }); setPicked(k); };
  // The day whose detail is open: the one tapped, else today, else the month's newest day with a result.
  const sel = picked && picked.startsWith(prefix) ? picked
    : isCurrent ? today.d
    : Array.from(byDay.keys()).filter((k) => k.startsWith(prefix)).sort().pop() ?? null;
  const selRow = sel ? byDay.get(sel) : undefined;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => step(-1)} className="h-10 w-10 rounded-lg border border-white/10 text-white/70 hover:bg-white/5" aria-label="Previous month">‹</button>
          <div className="min-w-[9.5rem] text-center text-[15px] font-semibold text-white">{label}</div>
          <button type="button" onClick={() => step(1)} disabled={isCurrent} className="h-10 w-10 rounded-lg border border-white/10 text-white/70 hover:bg-white/5 disabled:opacity-30" aria-label="Next month">›</button>
          {!isCurrent && <button type="button" onClick={() => jump(today.d)} className="min-h-[40px] rounded-lg border border-white/10 px-3 text-[12.5px] text-white/70 hover:bg-white/5">This month</button>}
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Account">
          {VENUES.map((v) => (
            <button key={v.k} type="button" onClick={() => setVenue(v.k)} aria-pressed={venue === v.k}
              title={hasDay(v.k) ? `${v.label} has a result in ${label}` : `Nothing closed on ${v.label} in ${label}`}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-[12.5px] ${venue === v.k ? "bg-white text-black" : "border border-white/10 text-white/60 hover:bg-white/5"}`}>
              {/* a dot = this account has at least one result in the month shown, so empty ones need no tap */}
              <span className={`h-1.5 w-1.5 rounded-full ${hasDay(v.k) ? (venue === v.k ? "bg-black/70" : "bg-accent-cyan") : venue === v.k ? "bg-black/15" : "bg-white/10"}`} aria-hidden />
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* The month at a glance: one figure, then the day counts. */}
      <div className="mb-3 overflow-hidden rounded-lg border border-white/[0.06]">
        <div className="-ml-px -mt-px grid grid-cols-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className={`relative col-span-2 sm:col-span-1 ${CELL} pl-5`}>
            <span className={`absolute inset-y-3 left-0 w-[3px] rounded-r ${total > 0 ? "bg-accent-green" : total < 0 ? "bg-rose-400" : "bg-white/20"}`} aria-hidden />
            <div className={LABEL}>{label} · {venueName}</div>
            <div className={`fig mt-1.5 break-words font-mono text-[28px] font-semibold leading-none ${sign(total)}`}>{usd(total)}</div>
            <div className="mt-1.5 text-[11.5px] leading-snug text-white/45">{monthRows.length ? `realized over ${monthRows.length} trading day${monthRows.length === 1 ? "" : "s"}` : "no trading days on file this month"}</div>
          </div>
          <div className={CELL}>
            <div className={LABEL}>Green days</div>
            <div className={`fig mt-1.5 font-mono text-[20px] font-semibold leading-none ${green ? "text-accent-green" : "text-white/35"}`}>{green + red ? <>{green}<span className="text-[12.5px] font-normal text-white/50"> / {green + red}</span></> : "—"}</div>
            <div className="mt-1.5 text-[11.5px] leading-snug text-white/45">days that closed up</div>
          </div>
          <div className={CELL}>
            <div className={LABEL}>Red days</div>
            <div className={`fig mt-1.5 font-mono text-[20px] font-semibold leading-none ${red ? "text-rose-300" : "text-white/35"}`}>{green + red ? red : "—"}</div>
            <div className="mt-1.5 text-[11.5px] leading-snug text-white/45">days that closed down</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {DOW.map((d) => <div key={d} className="pb-1 text-[11px] uppercase tracking-wider text-white/35">{d}</div>)}
        {cells.map((d, i) => {
          if (d == null) return <div key={`e${i}`} />;
          const k = key(d);
          const r = byDay.get(k);
          const isToday = k === today.d;
          const ahead = k > today.d; // a day that hasn't happened yet
          const on = k === sel;
          const a = r ? 0.12 + 0.38 * Math.min(1, Math.abs(r.pnl) / maxAbs) : 0;
          const bg = !r || r.pnl === 0 ? undefined : r.pnl > 0 ? `rgba(16,185,129,${a})` : `rgba(244,63,94,${a})`;
          return (
            <button key={d} type="button" disabled={ahead} onClick={() => setPicked(k)} aria-pressed={on}
              aria-label={r ? `${dayLabel(k)}: ${usd(r.pnl)}, ${r.trades} trade${r.trades === 1 ? "" : "s"}` : `${dayLabel(k)}: no trades closed`}
              title={r ? `${k} · ${usd(r.pnl)} · ${r.trades} trade${r.trades === 1 ? "" : "s"}` : k}
              className={`flex min-h-[52px] min-w-0 flex-col justify-between rounded-lg border px-0.5 py-1.5 text-left transition-colors sm:px-1.5 ${on ? "border-white/70" : isToday ? "border-white/35" : "border-white/[0.06]"} ${ahead ? "cursor-default" : "hover:border-white/30"}`}
              style={{ background: bg }}>
              <span className={`flex items-center justify-between gap-1 px-0.5 text-[11px] leading-none sm:px-0 ${ahead ? "text-white/20" : isToday ? "font-semibold text-white" : "text-white/40"}`}>
                {d}
                {isToday && <span className="h-1 w-1 rounded-full bg-white" aria-hidden />}
              </span>
              {r && (
                <span className={`block truncate px-0.5 font-mono text-[11px] font-semibold tabular-nums tracking-tighter sm:px-0 sm:text-[12.5px] sm:tracking-normal ${r.pnl > 0 ? "text-emerald-300" : r.pnl < 0 ? "text-rose-300" : "text-white/60"}`}>
                  <span className="sm:hidden">{short(r.pnl)}</span>
                  <span className="hidden sm:inline">{usd(r.pnl, Math.abs(r.pnl) < 100)}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* The day you tapped, in full — the exact figure a phone square has no room for. */}
      <div className="mt-3 flex min-h-[56px] flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-lg border border-white/[0.06] px-4 py-3" aria-live="polite">
        {sel ? (
          <>
            <div className="min-w-0">
              <div className={LABEL}>{dayLabel(sel)}{sel === today.d ? " · today" : ""}</div>
              <div className="mt-1 text-[12.5px] leading-snug text-white/55">
                {selRow ? <><span className="font-mono tabular-nums text-white/80">{selRow.trades}</span> trade{selRow.trades === 1 ? "" : "s"} closed on {venueName}</> : `No trades closed on ${venueName}`}
              </div>
            </div>
            <div className={`fig font-mono text-[22px] font-semibold leading-none ${selRow ? sign(selRow.pnl) : "text-white/35"}`}>{selRow ? usd(selRow.pnl) : "—"}</div>
          </>
        ) : (
          <div className="text-[12.5px] leading-snug text-white/55">Tap a day to see its exact result and trade count.</div>
        )}
      </div>

      {/* An empty month explains itself and points at where the results are. */}
      {!monthRows.length && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-dashed border-white/10 px-4 py-3 text-[12.5px] leading-snug text-white/55">
          <span>
            {!days.length ? "No daily results on file for any account. If you have closed trades, the calendar's data didn't load — the squares are blanks, not zero days."
              : latest ? `Nothing closed on ${venueName} in ${label}.`
              : `Nothing closed on ${venueName} yet. A dot on an account above means it has a result this month.`}
          </span>
          {latest && <button type="button" onClick={() => jump(latest)} className="min-h-[40px] whitespace-nowrap rounded-lg border border-white/10 px-3 text-white/80 hover:bg-white/5">Go to latest day · {dayLabel(latest, false)}</button>}
        </div>
      )}

      {/* The calendar's own clocks. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.06] pt-2.5 font-mono text-[11.5px] tabular-nums text-white/45">
        <span className="whitespace-nowrap">latest day on file · <span className={latest ? "text-white/80" : "text-white/55"}>{latest ? dayLabel(latest) : "none"}</span> · {venueName}</span>
        {readAt && <span className="whitespace-nowrap">page read · <span className="text-white/80">{new Date(readAt).toLocaleTimeString("en-US", { timeZone: "America/Phoenix", hour: "numeric", minute: "2-digit", second: "2-digit" })}</span> Phoenix</span>}
      </div>
      <p className="mt-2 text-[11.5px] leading-snug text-white/35">Realized $ per day (exits and closes), Phoenix time. No-trade days stay blank.<span className="sm:hidden"> Squares show rounded dollars; tap a day for the exact figure.</span></p>
    </div>
  );
}
