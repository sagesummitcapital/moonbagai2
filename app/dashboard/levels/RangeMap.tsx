import { Card, Expander, Updated } from "../_components/ui";
import { fmtPx } from "@/lib/moonbag/levelsBoard";
import type { NextLevel, RangeMap } from "@/lib/moonbag/rangeCalc";

/**
 * RANGE MAP (Stavros 2026-12-23): the current range, where price sits in it, and the next level each way if it breaks.
 * Deliberately no up or down call: in testing, support and resistance did not predict direction (research/range/README.md).
 */
const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;

function Edge({ name, px, pct, right }: { name: string; px: number; pct: number; right?: boolean }) {
  return (
    <div className={`min-w-0 ${right ? "text-right" : ""}`}>
      <div className="text-[11px] uppercase leading-tight tracking-[0.12em] text-white/40">{name}</div>
      <div className="fig mt-0.5 font-mono text-[14.5px] font-semibold leading-tight text-white">{fmtPx(px)}</div>
      <div className="fig font-mono text-[11.5px] text-white/50">{signed(pct)}</div>
    </div>
  );
}

function Next({ l, price, dir }: { l: NextLevel; price: number; dir: "up" | "down" }) {
  const up = dir === "up";
  return (
    <div className={`min-w-0 text-[12px] leading-snug text-white/50 ${up ? "text-right" : ""}`}>
      <div>{up ? "If it breaks up" : "If it breaks down"}</div>
      {l ? (
        <>
          <div className="fig font-mono text-[13px] text-accent-cyan">{fmtPx(l.px)} <span className="text-[11.5px] text-white/45">{signed((l.px / price - 1) * 100)}</span></div>
          <div className="break-words text-[11px] text-white/40">{l.label}</div>
        </>
      ) : <div className="text-white/60">No level on file</div>}
    </div>
  );
}

function MapRow({ m }: { m: RangeMap }) {
  // The range fills the middle of the track; the dashed ends run to the next levels (ends are not to scale).
  const L = 16, W = 68;
  const x = m.where === "above" ? L + W + 8 : m.where === "below" ? L - 8 : L + (W * m.pos) / 100;
  const where = m.where === "inside" ? `${Math.round(m.pos)}% of the way up` : m.where === "above" ? "Trading above the range" : "Trading below the range";
  return (
    <li className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-3.5 py-3 sm:px-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[16px] font-semibold leading-none tracking-tight text-white">{m.asset}</span>
          <span className="fig font-mono text-[15px] font-semibold text-white">{fmtPx(m.price)}</span>
        </div>
        <span className={`text-[12.5px] ${m.where === "inside" ? "text-white/70" : "text-amber-200"}`}>{where}</span>
      </div>
      <div className="relative mt-2.5 h-5" role="img" aria-label={`${m.asset}: range ${fmtPx(m.low)} to ${fmtPx(m.high)}, price ${fmtPx(m.price)}, ${where}`}>
        <div className="absolute inset-x-0 top-[9px] border-t border-dashed border-white/20" />
        <div className="absolute top-[7px] h-[5px] rounded-full bg-white/[0.16]" style={{ left: `${L}%`, width: `${W}%` }} />
        {[L, L + W].map((p) => <div key={p} className="absolute top-[2px] h-[15px] w-[2px] -translate-x-1/2 rounded-full bg-white/60" style={{ left: `${p}%` }} />)}
        {m.next_down && <div className="absolute left-0 top-[2px] h-[15px] w-[2px] rounded-full bg-accent-cyan/70" />}
        {m.next_up && <div className="absolute right-0 top-[2px] h-[15px] w-[2px] rounded-full bg-accent-cyan/70" />}
        <div className="absolute top-[4px] h-[11px] w-[11px] -translate-x-1/2 rounded-full border-2 border-black bg-white shadow-[0_0_0_3px_rgba(255,255,255,0.08)]" style={{ left: `${x}%` }} />
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <div className="order-3 sm:order-1"><Next l={m.next_down} price={m.price} dir="down" /></div>
        <div className="order-1 sm:order-2"><Edge name="Range low" px={m.low} pct={m.to_low_pct} /></div>
        <div className="order-2 sm:order-3"><Edge name="Range high" px={m.high} pct={m.to_high_pct} right /></div>
        <div className="order-4"><Next l={m.next_up} price={m.price} dir="up" /></div>
      </div>
    </li>
  );
}

/** `main` coins show at once; the rest sit one tap away. */
export default function RangeMapCard({ maps, main, failed }: { maps: RangeMap[]; main: string[]; failed: boolean }) {
  const top = maps.filter((m) => main.includes(m.asset));
  const rest = maps.filter((m) => !main.includes(m.asset));
  const oldest = maps.reduce<string | null>((a, m) => (m.price_at && (!a || Date.parse(m.price_at) < Date.parse(a)) ? m.price_at : a), null);
  return (
    <Card
      title="Range map"
      sub="The 5-day range, where price sits in it, and the next level each way."
      right={maps.length > 0 ? <Updated at={oldest} label="oldest price" verb="as of" cadenceH={0.5} /> : undefined}
    >
      {maps.length === 0 ? (
        <p className="text-[13px] text-white/60">{failed ? "The range map didn't load. The levels below are unaffected." : "No coin has five days of 4h bars yet."}</p>
      ) : (
        <>
          <ul className="space-y-2">{top.map((m) => <MapRow key={m.asset} m={m} />)}</ul>
          {rest.length > 0 && (
            <Expander className="mt-3" summary={<span className="text-white/60">{rest.length} more coins you&apos;ve traded</span>}>
              <ul className="space-y-2">{rest.map((m) => <MapRow key={m.asset} m={m} />)}</ul>
            </Expander>
          )}
          <p className="mt-3 max-w-[75ch] text-[12px] leading-relaxed text-white/50">
            This is a map, not a forecast. In past ranges, which side price reached first came down to which side was closer. A break counts when a 4h
            candle closes outside the range, and price often comes back to the broken level before it reaches the next one.
          </p>
        </>
      )}
    </Card>
  );
}
