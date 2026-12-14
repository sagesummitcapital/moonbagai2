// Unit tests for the prop eval Monte Carlo simulator (lib/moonbag/propSim.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { economics, poolStats, riskSweep, simulate, type SimParams, type SimRules } from "../lib/moonbag/propSim.ts";

const rules: SimRules = {
  start: 10_000, targetPct: 10, dailyLossPct: 3, dailyBasis: "prior_day_balance", maxDdPct: 6, ddType: "static",
  maxLossesPerDay: 2, maxTradesPerDay: 3, minTradingDays: 0, fee: 85,
};
const params: SimParams = { riskPct: 0.6, riskMode: "fixed", tradesPerDay: 1, costR: 0, horizon: 60, runs: 2000, seed: 7 };

test("all winners: every attempt passes, none breach", () => {
  const r = simulate([2], rules, params);
  assert.equal(r.passH, 1);
  assert.equal(r.breachH, 0);
  // +2R × $60 = $120 a trade, $1,000 target -> 9 winning trades
  assert.ok(r.medianDaysToPass! >= 5 && r.medianDaysToPass! <= 20);
});

test("all losers: every attempt breaches the 6% static drawdown, never passes", () => {
  const r = simulate([-1], rules, { ...params, riskPct: 1 });
  assert.equal(r.passH, 0);
  assert.equal(r.breachH, 1);
  // $100 a loss, 2 losses a day max = $200 < $300 daily limit, so the drawdown floor ($9,400) is what ends it
  assert.equal(r.breachDd, 1);
});

test("daily loss limit fires when one day's losses reach it", () => {
  // 2% risk, -1R each, 3 trades allowed and no loss cap: 2 losses = 4% > 3% of prior day balance
  const r = simulate([-1], { ...rules, maxLossesPerDay: 0, maxDdPct: 50 }, { ...params, riskPct: 2, tradesPerDay: 5 });
  assert.ok(r.breachDaily > 0.9);
});

test("2-loss stop keeps the day under the daily limit", () => {
  // 1% fixed risk: two losses = $200, under 3% of any balance above the 25% floor ($7,500 -> $225)
  const r = simulate([-1], { ...rules, maxDdPct: 25 }, { ...params, riskPct: 1, tradesPerDay: 5 });
  assert.equal(r.breachDaily, 0);
});

test("same seed, same answer", () => {
  const pool = [-1, -1, 2, 0.5, -0.3, 2];
  assert.deepEqual(simulate(pool, rules, params), simulate(pool, rules, params));
});

test("cost per trade lowers the pass rate", () => {
  const pool = [-1, -1, 2, 2, -1, 2, -1];
  const a = simulate(pool, rules, params).passH;
  const b = simulate(pool, rules, { ...params, costR: 0.3 }).passH;
  assert.ok(b < a);
});

test("pool stats flag small samples", () => {
  assert.equal(poolStats([1, 2, 3]).tooFew, true);
  assert.equal(poolStats(new Array(25).fill(0.1)).tooFew, false);
  assert.equal(Math.round(poolStats([1, -1, 2], 0).avg * 1000) / 1000, 0.667);
});

test("economics and sweep pick the highest EV", () => {
  const e = economics(0.25, 85, 400);
  assert.equal(e.evPerAttempt, 15);
  assert.equal(e.costPerPass, 340);
  const pool = [-1, -1, 2, 2, -1, 2, -1, 0.4];
  const { rows, best } = riskSweep(pool, rules, { ...params, runs: 500 }, 400);
  assert.equal(best.econ.evPerAttempt, Math.max(...rows.map((r) => r.econ.evPerAttempt)));
});
