// Prop eval Monte Carlo simulator (CR-147, journal #1604; Stavros 2026-12-13: "i want a prop eval simulator").
// Pure functions, no imports: runs in the browser on /dashboard/prop/sim and in `npm test`.
//
// One run = one evaluation attempt. Each day draws a number of trades (Poisson around tradesPerDay, capped by the
// daily trade limit). Each trade draws one R-multiple from the chosen pool (bootstrap), subtracts the cost per trade,
// and books R × risk dollars. The run ends when the account passes (target reached, minimum trading days met),
// breaches (daily loss or max drawdown hit) or the horizon runs out.
//
// Simplifications, said on the page too:
//   - Trades are closed results; open-trade swings inside a day are not modelled, so intraday breaches are understated.
//   - Trades are independent draws: losing streaks in real markets cluster more than this.
//   - Daily loss is checked after every closed trade, against the firm's basis (prior day balance or start).
// Research only: a suggested risk size never changes the live prop rules or sizing (#1614).

export type SimRules = {
  start: number;
  targetPct: number;
  dailyLossPct: number;
  /** "prior_day_balance" (Breakout) or "start". */
  dailyBasis: string;
  maxDdPct: number;
  /** "static" = from the starting balance, "trailing" = from the highest closed balance. */
  ddType: string;
  /** His rule: stop for the day after this many losses (0 = no limit). */
  maxLossesPerDay: number;
  /** His rule: at most this many new trades a day. */
  maxTradesPerDay: number;
  minTradingDays: number;
  fee: number;
};

export type SimParams = {
  /** Risk per trade, % of the starting balance (fixed dollars, how he sizes the $60 A+ risk) or of the current balance. */
  riskPct: number;
  riskMode: "fixed" | "compound";
  tradesPerDay: number;
  /** Extra cost per trade in R (fees, slippage) taken off every draw. */
  costR: number;
  /** Days simulated per attempt. */
  horizon: number;
  runs: number;
  seed: number;
};

export type SimResult = {
  runs: number;
  /** Share of attempts that passed within 30 / 60 days and within the horizon. */
  pass30: number;
  pass60: number;
  passH: number;
  /** Share that breached (account lost) within the horizon. */
  breachH: number;
  /** Share still running at the horizon (neither passed nor breached). */
  openH: number;
  breachDaily: number;
  breachDd: number;
  /** Days to pass among the attempts that passed (null when none passed). */
  medianDaysToPass: number | null;
  p25DaysToPass: number | null;
  p75DaysToPass: number | null;
  avgTrades: number;
  /** Passes by week (index 0 = days 1-7). */
  passByWeek: number[];
  /** Median and 10th / 90th percentile closing balance at the horizon (or at the end of the attempt). */
  endBalance: { p10: number; p50: number; p90: number };
};

export type PoolStats = { n: number; avg: number; win: number; tooFew: boolean };

export const MIN_POOL = 20;

export function poolStats(r: number[], costR = 0): PoolStats {
  const n = r.length;
  if (!n) return { n: 0, avg: 0, win: 0, tooFew: true };
  let s = 0, w = 0;
  for (const x of r) { s += x - costR; if (x - costR > 0) w++; }
  return { n, avg: s / n, win: w / n, tooFew: n < MIN_POOL };
}

/** mulberry32: small seeded generator so the same inputs give the same answer. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(lambda: number, rand: () => number) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= rand(); } while (p > L && k < 50);
  return k - 1;
}

const quantile = (sorted: number[], q: number) => {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
};

export function simulate(pool: number[], rules: SimRules, p: SimParams): SimResult {
  if (!pool.length) throw new Error("empty pool");
  const rand = rng(p.seed);
  const start = rules.start;
  const target = start * (1 + rules.targetPct / 100);
  const ddFloorStatic = start * (1 - rules.maxDdPct / 100);
  const weeks = Math.ceil(p.horizon / 7);
  const passByWeek = new Array(weeks).fill(0);
  const passDays: number[] = [];
  const ends: number[] = [];
  let pass30 = 0, pass60 = 0, passH = 0, breachDaily = 0, breachDd = 0, trades = 0;

  for (let run = 0; run < p.runs; run++) {
    let bal = start, peak = start, tradingDays = 0, outcome: "pass" | "daily" | "dd" | null = null, day = 0;
    for (day = 1; day <= p.horizon && !outcome; day++) {
      const dayStart = bal;
      const dailyLimit = (rules.dailyLossPct / 100) * (rules.dailyBasis === "start" ? start : dayStart);
      const n = Math.min(poisson(p.tradesPerDay, rand), rules.maxTradesPerDay > 0 ? rules.maxTradesPerDay : Infinity);
      let losses = 0;
      if (n > 0) tradingDays++;
      for (let i = 0; i < n; i++) {
        if (rules.maxLossesPerDay > 0 && losses >= rules.maxLossesPerDay) break;
        const r = pool[Math.floor(rand() * pool.length)] - p.costR;
        const riskUsd = (p.riskPct / 100) * (p.riskMode === "compound" ? bal : start);
        bal += r * riskUsd;
        trades++;
        if (r < 0) losses++;
        if (rules.dailyLossPct > 0 && dayStart - bal >= dailyLimit) { outcome = "daily"; break; }
        const floor = rules.ddType === "trailing" ? peak * (1 - rules.maxDdPct / 100) : ddFloorStatic;
        if (rules.maxDdPct > 0 && bal <= floor) { outcome = "dd"; break; }
        if (bal > peak) peak = bal;
        if (bal >= target && tradingDays >= (rules.minTradingDays || 0)) { outcome = "pass"; break; }
      }
      // A pass can also land on a later day once the minimum trading days are met.
      if (!outcome && bal >= target && tradingDays >= (rules.minTradingDays || 0)) outcome = "pass";
      if (outcome) break;
    }
    ends.push(bal);
    if (outcome === "pass") {
      passH++;
      passDays.push(day);
      if (day <= 30) pass30++;
      if (day <= 60) pass60++;
      passByWeek[Math.min(weeks - 1, Math.floor((day - 1) / 7))]++;
    } else if (outcome === "daily") breachDaily++;
    else if (outcome === "dd") breachDd++;
  }

  passDays.sort((a, b) => a - b);
  ends.sort((a, b) => a - b);
  const R = p.runs;
  return {
    runs: R,
    pass30: pass30 / R,
    pass60: p.horizon >= 60 ? pass60 / R : NaN,
    passH: passH / R,
    breachH: (breachDaily + breachDd) / R,
    openH: (R - passH - breachDaily - breachDd) / R,
    breachDaily: breachDaily / R,
    breachDd: breachDd / R,
    medianDaysToPass: quantile(passDays, 0.5),
    p25DaysToPass: quantile(passDays, 0.25),
    p75DaysToPass: quantile(passDays, 0.75),
    avgTrades: trades / R,
    passByWeek,
    endBalance: { p10: quantile(ends, 0.1) ?? start, p50: quantile(ends, 0.5) ?? start, p90: quantile(ends, 0.9) ?? start },
  };
}

export type Economics = {
  /** Expected value of one attempt: pass chance × what a pass is worth − the fee. */
  evPerAttempt: number;
  /** Expected fees spent before one pass, if he keeps buying attempts (fee ÷ pass chance). */
  costPerPass: number | null;
  attemptsPerPass: number | null;
};

/**
 * passValue = what a pass is worth to him in dollars (default on the page: the first payout at start +5%,
 * times the profit split). An attempt still running at the horizon counts as not passed.
 */
export function economics(passChance: number, fee: number, passValue: number): Economics {
  return {
    evPerAttempt: passChance * passValue - fee,
    costPerPass: passChance > 0 ? fee / passChance : null,
    attemptsPerPass: passChance > 0 ? 1 / passChance : null,
  };
}

export const RISK_STEPS = [0.25, 0.4, 0.5, 0.6, 0.75, 1, 1.25, 1.5, 2];

export type SweepRow = { riskPct: number; res: SimResult; econ: Economics };

/** Runs the same attempt at each risk size; `best` is the size with the highest EV per attempt. */
export function riskSweep(pool: number[], rules: SimRules, p: SimParams, passValue: number, steps = RISK_STEPS) {
  const rows: SweepRow[] = steps.map((riskPct) => {
    const res = simulate(pool, rules, { ...p, riskPct });
    return { riskPct, res, econ: economics(res.passH, rules.fee, passValue) };
  });
  let best = rows[0];
  for (const r of rows) if (r.econ.evPerAttempt > best.econ.evPerAttempt) best = r;
  return { rows, best };
}
