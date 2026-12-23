// Range map math (pure, tested in tests/rangeCalc.test.ts). Same rules as research/range:
// range = high and low of the last 30 closed 4h bars (5 days); next level = the nearest level at least half a 4h ATR past the edge.
// It says where price is. It never says which way price goes: in testing, direction was no better than distance alone.

export type Bar = { ts: string; h: number; l: number; c: number };
export type NextLevel = { px: number; label: string } | null;
export type RangeMap = {
  asset: string;
  price: number;
  price_at: string | null;
  low: number;
  high: number;
  /** 0 = at the low, 100 = at the high. Outside 0-100 when price is trading past an edge. */
  pos: number;
  where: "inside" | "above" | "below";
  to_low_pct: number;
  to_high_pct: number;
  next_up: NextLevel;
  next_down: NextLevel;
  bar_at: string; // open time of the newest closed 4h bar
};

export const RANGE_BARS = 30;
const LOOKBACK_4H = 180;
const LOOKBACK_1D = 180;
const H4 = 4 * 3600_000;

/** Swing highs and lows: the extreme of the `w` bars on each side. A tie counts once, at the first bar. */
export function swings(b: Bar[], w = 3): { px: number; side: "high" | "low" }[] {
  const out: { px: number; side: "high" | "low" }[] = [];
  for (let i = w; i < b.length - w; i++) {
    let hi = true, lo = true;
    for (let j = i - w; j <= i + w; j++) {
      if (b[j].h > b[i].h || (j < i && b[j].h === b[i].h)) hi = false;
      if (b[j].l < b[i].l || (j < i && b[j].l === b[i].l)) lo = false;
    }
    if (hi) out.push({ px: b[i].h, side: "high" });
    if (lo) out.push({ px: b[i].l, side: "low" });
  }
  return out;
}

/** Groups prices within `width` of the group's first price. Returns the average and how many swings agree. */
export function clusters(px: number[], width: number): { px: number; n: number }[] {
  const out: { px: number; n: number }[] = [];
  let g: number[] = [];
  const flush = () => { if (g.length) out.push({ px: g.reduce((a, x) => a + x, 0) / g.length, n: g.length }); };
  for (const x of [...px].sort((a, b) => a - b)) {
    if (g.length && x - g[0] > width) { flush(); g = []; }
    g.push(x);
  }
  flush();
  return out;
}

export function computeRangeMap(a: {
  asset: string; price: number | null; price_at: string | null; bars4h: Bar[]; bars1d: Bar[]; levels: { px: number; label: string }[]; now: number;
}): RangeMap | null {
  const b4 = a.bars4h.filter((b) => Date.parse(b.ts) + H4 <= a.now).sort((x, y) => Date.parse(x.ts) - Date.parse(y.ts));
  if (a.price == null || !(a.price > 0) || b4.length < RANGE_BARS) return null;
  const price = a.price;
  const win = b4.slice(-RANGE_BARS);
  const high = Math.max(...win.map((b) => b.h));
  const low = Math.min(...win.map((b) => b.l));
  if (!(high > low)) return null;
  const atr = b4.slice(-14).reduce((s, b) => s + (b.h - b.l), 0) / 14;
  const b1 = a.bars1d.filter((b) => Date.parse(b.ts) + 6 * H4 <= a.now).sort((x, y) => Date.parse(x.ts) - Date.parse(y.ts)).slice(-LOOKBACK_1D);

  const pool = [
    ...a.levels,
    ...swings(b1).map((s) => ({ px: s.px, label: `Daily swing ${s.side}` })),
    ...clusters(swings(b4.slice(-LOOKBACK_4H)).map((s) => s.px), 0.6 * atr).filter((c) => c.n >= 2).map((c) => ({ px: c.px, label: `4h level, ${c.n} turns` })),
  ].filter((l) => Number.isFinite(l.px) && l.px > 0);
  // Past the edge by half an ATR, and not already behind price.
  const up = pool.filter((l) => l.px > Math.max(high + 0.5 * atr, price)).sort((x, y) => x.px - y.px)[0] ?? null;
  const down = pool.filter((l) => l.px < Math.min(low - 0.5 * atr, price)).sort((x, y) => y.px - x.px)[0] ?? null;

  return {
    asset: a.asset, price, price_at: a.price_at, low, high,
    pos: ((price - low) / (high - low)) * 100,
    where: price > high ? "above" : price < low ? "below" : "inside",
    to_low_pct: (low / price - 1) * 100,
    to_high_pct: (high / price - 1) * 100,
    next_up: up, next_down: down, bar_at: win[win.length - 1].ts,
  };
}
