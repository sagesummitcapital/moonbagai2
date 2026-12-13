// Hypothetical tracker math (Stavros 2026-12-11): a $10,000 account that takes every A+ setup delivered after the
// member signed up, risking a flat $100 (1R) per trade. No compounding, so $ P&L = R x $100.
// Pure functions; the rows come from pubTracker() in ./pub.
import type { TrackerTrade } from "./pub";

export const START = 10_000;
export const RISK = 100;

const CLOSED = new Set<TrackerTrade["status"]>(["target", "stop", "breakeven", "time_exit"]);
export const isClosed = (t: TrackerTrade) => CLOSED.has(t.status) && t.outcome_r != null;

export type TrackerStats = {
  closed: TrackerTrade[]; open: TrackerTrade[]; waiting: TrackerTrade[];
  /** A+ calls that landed on a coin and side the account was already in: same trade, R counted once. */
  sameTrade: TrackerTrade[];
  netR: number; pnl: number; balance: number; returnPct: number;
  wins: number; losses: number; flat: number; winRate: number | null;
  maxDrawdown: number; best: number | null; worst: number | null;
  /** Balance after each closed trade, starting with the opening balance. */
  curve: { at: string; balance: number }[];
};

const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : Infinity);

/** One position per coin and side: a fill while the same coin/side is already open is the same trade, not a second one. */
function oneTradePerCoinSide(trades: TrackerTrade[]) {
  const kept: TrackerTrade[] = [], same: TrackerTrade[] = [];
  const filled = trades.filter((t) => t.filled_at).sort((a, b) => ms(a.filled_at) - ms(b.filled_at));
  for (const t of filled) {
    const overlaps = kept.some((k) => k.symbol === t.symbol && k.direction === t.direction
      && ms(t.filled_at) >= ms(k.filled_at) && ms(t.filled_at) < ms(k.resolved_at));
    (overlaps ? same : kept).push(t);
  }
  return { kept: [...kept, ...trades.filter((t) => !t.filled_at)], same };
}

export function trackerStats(all: TrackerTrade[], since: string): TrackerStats {
  const { kept: trades, same: sameTrade } = oneTradePerCoinSide(all);
  const closed = trades.filter(isClosed).sort((a, b) => (a.resolved_at ?? "").localeCompare(b.resolved_at ?? ""));
  const open = trades.filter((t) => t.status === "filled");
  const waiting = trades.filter((t) => t.status === "working");
  let bal = START, peak = START, maxDrawdown = 0;
  const curve = [{ at: since, balance: START }];
  for (const t of closed) {
    bal += (t.outcome_r as number) * RISK;
    peak = Math.max(peak, bal);
    maxDrawdown = Math.max(maxDrawdown, peak - bal);
    curve.push({ at: t.resolved_at as string, balance: bal });
  }
  const rs = closed.map((t) => t.outcome_r as number);
  const wins = rs.filter((r) => r > 0.05).length;
  const losses = rs.filter((r) => r < -0.05).length;
  return {
    closed, open, waiting, sameTrade,
    netR: Math.round(rs.reduce((a, r) => a + r, 0) * 100) / 100,
    pnl: bal - START, balance: bal, returnPct: ((bal - START) / START) * 100,
    wins, losses, flat: rs.length - wins - losses,
    winRate: rs.length ? (wins / rs.length) * 100 : null,
    maxDrawdown, best: rs.length ? Math.max(...rs) * RISK : null, worst: rs.length ? Math.min(...rs) * RISK : null,
    curve,
  };
}
