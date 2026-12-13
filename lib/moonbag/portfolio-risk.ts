/**
 * Pure risk rules for the BloFin execution bridge (lib/moonbag/exec.ts). No I/O here, so every rule is unit-tested
 * (tests/portfolio-risk.test.ts, run with `npm test`).
 *
 * Portfolio rules (2026-12-13, after the external review): limits come from risk_config (venue 'blofin'), but the code
 * has hard ceilings a config typo cannot raise. Crypto coins move together, so the number of trades on one side of the
 * market is capped as well as the number of trades overall.
 */

export const HARD = {
  riskPctMax: 2,          // per trade
  riskPctMin: 0.25,
  openRiskPctMax: 6,      // combined risk to the stops, all open + resting trades
  positionsMax: 3,        // open + resting trades
  sameSideMax: 2,         // trades in the same direction (longs or shorts), since alts track BTC
  leverageMax: 20,
  marginShare: 0.5,       // margin at most half the account
} as const;

export type RiskConfig = {
  max_open_risk_pct?: number | string | null;
  max_open_positions?: number | null;
  daily_loss_stop_pct?: number | string | null;
  losing_streak_len?: number | null;
  drawdown_stop_pct?: number | string | null;
};

export type Limits = {
  riskPct: number;
  openRiskPct: number;
  maxPositions: number;
  sameSideMax: number;
  dailyLossPct: number;
  maxDailyLosses: number;
  drawdownPct: number | null;
};

const num = (v: unknown, d: number) => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? d : n;
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Per-trade risk stays the owner's call (BLOFIN_RISK_PCT, default 1%); the portfolio limits come from risk_config under hard ceilings. */
export function limitsFrom(cfg: RiskConfig | null | undefined, riskPctEnv: string | undefined): Limits {
  const c = cfg ?? {};
  return {
    riskPct: clamp(num(riskPctEnv, 1), HARD.riskPctMin, HARD.riskPctMax),
    openRiskPct: clamp(num(c.max_open_risk_pct, 5), 0, HARD.openRiskPctMax),
    maxPositions: clamp(Math.floor(num(c.max_open_positions, 2)), 0, HARD.positionsMax),
    sameSideMax: HARD.sameSideMax,
    dailyLossPct: clamp(num(c.daily_loss_stop_pct, 2), 0, 2),
    maxDailyLosses: clamp(Math.floor(num(c.losing_streak_len, 2)), 1, 2),
    drawdownPct: c.drawdown_stop_pct == null ? null : clamp(num(c.drawdown_stop_pct, 15), 1, 50),
  };
}

export type Side = "long" | "short";
export type Book = {
  equity: number;
  peakEquity?: number | null;   // highest equity in the last 30 days
  dayPnl: number;
  dayLosses: number;
  busyCoins: Set<string>;       // open trades + resting live orders
  sides: { long: number; short: number };
  openRiskUsd: number;
};

/** Reason to skip this trade, or null if it may go ahead. Order matters: the first rule that fails is reported. */
export function preTradeCheck(book: Book, lim: Limits, coin: string, side: Side): string | null {
  const eq = book.equity;
  if (!(eq > 0)) return "no BloFin balance on file";
  if (lim.drawdownPct != null && book.peakEquity && book.peakEquity > 0 && eq <= book.peakEquity * (1 - lim.drawdownPct / 100))
    return `drawdown halt: equity ${((1 - eq / book.peakEquity) * 100).toFixed(1)}% below its 30-day peak (limit ${lim.drawdownPct}%)`;
  if (book.dayPnl <= -(lim.dailyLossPct / 100) * eq) return `daily stop: down ${lim.dailyLossPct}% today`;
  if (book.dayLosses >= lim.maxDailyLosses) return `${book.dayLosses} losses today — done for the day`;
  if (book.busyCoins.has(coin)) return `already a trade on ${coin}`;
  const positions = Math.max(book.sides.long + book.sides.short, book.busyCoins.size);
  if (positions >= lim.maxPositions) return `${positions} trades already open or resting (max ${lim.maxPositions})`;
  if (book.sides[side] >= lim.sameSideMax) return `${book.sides[side]} ${side}s already open or resting (max ${lim.sameSideMax} on one side — crypto moves together)`;
  const riskUsd = (eq * lim.riskPct) / 100;
  if (book.openRiskUsd + riskUsd > (lim.openRiskPct / 100) * eq + 1e-9)
    return `combined open risk would pass ${lim.openRiskPct}% (${(((book.openRiskUsd + riskUsd) / eq) * 100).toFixed(2)}%)`;
  return null;
}

/** Records a trade the bridge just placed (or paper-placed) so the next signal in the same run sees it. */
export function addToBook(book: Book, coin: string, side: Side, riskUsd: number) {
  book.busyCoins.add(coin);
  book.sides[side] += 1;
  book.openRiskUsd += riskUsd;
}

/** Stop must be on the losing side of entry and the target on the winning side, at least 1R away. */
export function bracketProblem(side: Side, entry: number, stop: number, tp: number): string | null {
  if (![entry, stop, tp].every((x) => Number.isFinite(x) && x > 0)) return "entry, stop and target must be positive numbers";
  const s = side === "long" ? 1 : -1;
  if (s * (entry - stop) <= 0) return `stop ${stop} is on the wrong side of entry ${entry} for a ${side}`;
  if (s * (tp - entry) <= 0) return `target ${tp} is on the wrong side of entry ${entry} for a ${side}`;
  if (Math.abs(tp - entry) < Math.abs(entry - stop) - 1e-12) return "target is closer than 1R";
  return null;
}

export type Inst = { contractValue: number; lotSize: number; minSize: number; maxLeverage: number };
export type Sizing =
  | { ok: true; riskUsd: number; contracts: number; leverage: number; notional: number; stopPct: number }
  | { ok: false; reason: string };

const floorTo = (x: number, step: number) => Math.floor(x / step + 1e-9) * step;

/** Contracts so that a stop-out loses at most riskPct of equity; leverage only as high as margin needs and the stop allows. */
export function sizeOrder(equity: number, riskPct: number, entry: number, stop: number, inst: Inst): Sizing {
  const riskUsd = (equity * riskPct) / 100;
  const unit = Math.abs(entry - stop);
  if (!(unit > 0)) return { ok: false, reason: "stop equals entry" };
  const contracts = floorTo(riskUsd / unit / inst.contractValue, inst.lotSize);
  if (!(contracts >= inst.minSize))
    return { ok: false, reason: `size below BloFin's minimum ${inst.minSize} contracts at ${riskPct}% risk ($${riskUsd.toFixed(2)}) — account too small for this stop` };
  const notional = contracts * inst.contractValue * entry;
  const stopPct = unit / entry;
  // liquidation must sit well beyond the stop: ~1/leverage away, with 25% room plus 0.5% for fees
  const safetyCap = Math.floor(1 / (1.25 * stopPct + 0.005));
  const needed = Math.ceil(notional / (equity * HARD.marginShare));
  const leverage = Math.max(1, Math.min(needed, safetyCap, inst.maxLeverage || HARD.leverageMax, HARD.leverageMax));
  if (needed > leverage) return { ok: false, reason: `needs ${needed}x but the safe cap is ${leverage}x for a ${(stopPct * 100).toFixed(2)}% stop` };
  return { ok: true, riskUsd, contracts, leverage, notional, stopPct };
}
