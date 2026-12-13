// Strategy names stay private (Stavros, 2026-12-11): every page shows a public summary name such as
// "BTC trend pullback, 4H" plus a few safe facts (market, timeframe, style, regime, sides). The internal name,
// parameters, thresholds and entry rules are never shown. This runs on the server before rendering, so the
// internal names never reach the page or its RSC payload.
//
// Public names come from pub_strategy_public() (table strategy_public, written by the engine thread: public
// name, summary, detail, timeframe, markets, direction, typical hold; no parameters). A strategy not in that table
// falls back to a summary derived here from generic keywords and the markets it traded.
import type { PubScorecard, PubSetup } from "./pub";
import { clean } from "@/lib/moonbag/site";
import { supabaseAdmin } from "@/lib/supabase/admin";

type PublicRow = { key: string; name: string; summary: string | null; detail: string | null; family: string | null; timeframe: string | null; markets: string | null; direction: string | null; typical_hold: string | null; validated?: boolean };

/** Look up public-safe info for each internal name (one call per distinct name; failures fall back to derived names). */
async function lookup(names: string[]): Promise<Map<string, PublicRow>> {
  const out = new Map<string, PublicRow>();
  await Promise.all([...new Set(names)].map(async (n) => {
    try {
      const r = await supabaseAdmin().rpc("pub_strategy_public", { p: n });
      if (!r.error && r.data && (r.data as PublicRow).name) out.set(n, r.data as PublicRow);
    } catch { /* fall back */ }
  }));
  return out;
}

const TF_LABEL: Record<string, string> = { "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m", "1w": "Weekly" };
const SIDES: Record<string, string> = { both: "Longs and shorts", long: "Longs only", short: "Shorts only" };

export type StrategyInfo = {
  name: string;
  description: string | null;
  market: string;
  timeframe: string | null;
  style: string;
  regime: string | null;
  sides: string | null;
  hold: string | null;
  /** Re-test pass AND a forward record (30+ days, 20+ trades, positive after costs). Shown only when true. */
  validated: boolean;
};

type Row = { strategy: string };
export type Masked<T> = T & { info: StrategyInfo };
export type MaskedScorecard = Omit<PubScorecard, "streams" | "lab"> & {
  streams: (Omit<PubScorecard["streams"][number], "by_strategy"> & { by_strategy: Masked<NonNullable<PubScorecard["streams"][number]["by_strategy"]>[number]>[] | null })[];
  lab: { note: string; by_strategy: Masked<NonNullable<PubScorecard["lab"]["by_strategy"]>[number]>[] | null };
};

const TF: [RegExp, string][] = [
  [/\b(1d|daily|d1)\b/i, "Daily"], [/\b(4h|4-?hour|h4)\b/i, "4H"], [/\b(1h|1-?hour|h1|hourly)\b/i, "1H"],
  [/\b(15m|15-?min)\b/i, "15m"], [/\b(5m|5-?min)\b/i, "5m"], [/\b(weekly|1w)\b/i, "Weekly"],
];
const STYLE: [RegExp, string][] = [
  [/pull-?back|retrace/i, "trend pullback"], [/break-?out|\bbo\b/i, "breakout"], [/reclaim/i, "level reclaim"],
  [/sweep|liquidity|stop.?hunt/i, "liquidity sweep"], [/fade|mean|revert|reversion/i, "mean reversion"],
  [/momentum|\bmom\b/i, "momentum"], [/range/i, "range trade"], [/trend/i, "trend follow"],
  [/swing/i, "swing level"], [/open/i, "session open level"], [/level|limit/i, "level limit"],
];
const REGIME: [RegExp, string][] = [[/bull|uptrend|\bup\b/i, "Uptrend"], [/bear|downtrend|\bdown\b/i, "Downtrend"], [/range|chop/i, "Ranging market"]];
const MARKET: [RegExp, string][] = [[/\bbtc|bitcoin/i, "BTC"], [/\beth|ether/i, "ETH"], [/\bsol\b|solana/i, "SOL"], [/gold|xau/i, "Gold"], [/stock|spy|qqq|equit/i, "Stocks"]];

const pick = (name: string, table: [RegExp, string][]) => table.find(([re]) => re.test(name))?.[1] ?? null;

function derive(name: string, symbols: string[], directions: string[], fallbackStyle: string): Omit<StrategyInfo, "name" | "description" | "hold" | "validated"> {
  const counts = new Map<string, number>();
  symbols.forEach((s) => counts.set(s === "XAU" ? "Gold" : s, (counts.get(s) ?? 0) + 1));
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const market = pick(name, MARKET) ?? (top.length === 0 ? "Crypto" : top.length <= 2 ? top.join(" and ") : "Multi-market");
  const longs = directions.filter((d) => d === "long").length;
  const shorts = directions.length - longs;
  return {
    market,
    timeframe: pick(name, TF),
    style: pick(name, STYLE) ?? fallbackStyle,
    regime: pick(name, REGIME),
    sides: directions.length === 0 ? null : longs && shorts ? "Longs and shorts" : longs ? "Longs only" : "Shorts only",
  };
}

export async function maskScorecard(sc: PubScorecard): Promise<MaskedScorecard> {
  const all = [...sc.streams.flatMap((s) => (s.by_strategy ?? []).map((r) => r.strategy)), ...(sc.lab.by_strategy ?? []).map((r) => r.strategy), ...(sc.recent ?? []).map((r) => r.strategy)];
  const pub = await lookup(all);
  // Which markets and sides each strategy traded, from the recent graded setups (server-side only).
  const seen = new Map<string, { symbols: string[]; directions: string[] }>();
  for (const r of sc.recent ?? []) {
    const e = seen.get(r.strategy) ?? { symbols: [], directions: [] };
    e.symbols.push(r.symbol); e.directions.push(r.direction);
    seen.set(r.strategy, e);
  }
  const infos = new Map<string, StrategyInfo>();
  const used = new Map<string, number>();
  const info = (row: Row, fallbackStyle: string): StrategyInfo => {
    const cached = infos.get(row.strategy);
    if (cached) return cached;
    const e = seen.get(row.strategy) ?? { symbols: [], directions: [] };
    const d = derive(row.strategy, e.symbols, e.directions, fallbackStyle);
    const p = pub.get(row.strategy);
    if (p) {
      d.market = p.markets ? clean(p.markets) : d.market;
      d.timeframe = p.timeframe ? TF_LABEL[p.timeframe] ?? clean(p.timeframe) : d.timeframe;
      d.style = p.family ? clean(p.family).replace(/_/g, " ") : d.style;
      d.sides = p.direction ? SIDES[p.direction] ?? d.sides : d.sides;
    }
    let name = p ? clean(p.name) : `${d.market} ${d.style}${d.timeframe ? `, ${d.timeframe}` : ""}`;
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    if (n > 1) name = `${name} · ${n}`;
    const description = p ? [p.summary, p.detail].filter(Boolean).map((x) => clean(x)).join(" ") || null : null;
    const out = { ...d, name, description, hold: p?.typical_hold ? clean(p.typical_hold) : null, validated: p?.validated === true };
    infos.set(row.strategy, out);
    return out;
  };
  // Strip the internal name: `strategy` becomes the public name, `info` carries the safe facts.
  const mask = <T extends Row>(r: T, style: string): Masked<T> => {
    const i = info(r, style);
    return { ...r, strategy: i.name, info: i };
  };
  return {
    ...sc,
    streams: sc.streams.map((s) => ({ ...s, by_strategy: s.by_strategy?.map((r) => mask(r, s.stream === "level" ? "level limit" : "signal model")) ?? null })),
    lab: { ...sc.lab, by_strategy: sc.lab.by_strategy?.map((r) => mask(r, "test model")) ?? null },
    recent: sc.recent?.map((r) => ({ ...r, strategy: infos.get(r.strategy)?.name ?? "Moonbag strategy" })) ?? null,
  };
}

/** Swap each setup's internal strategy name for its public name (member setup cards). */
export async function maskSetups<T extends Pick<PubSetup, "strategy" | "symbol" | "direction" | "stream">>(setups: T[]): Promise<T[]> {
  const pub = await lookup(setups.map((s) => s.strategy));
  return setups.map((s) => {
    const p = pub.get(s.strategy);
    if (p) return { ...s, strategy: p.name };
    const d = derive(s.strategy, [s.symbol], [s.direction], s.stream === "level" ? "level limit" : "signal model");
    return { ...s, strategy: `${d.market} ${d.style}${d.timeframe ? `, ${d.timeframe}` : ""}` };
  });
}
