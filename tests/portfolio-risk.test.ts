// Unit tests for the execution bridge's risk rules (lib/moonbag/portfolio-risk.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { HARD, addToBook, bracketProblem, limitsFrom, preTradeCheck, sizeOrder, type Book } from "../lib/moonbag/portfolio-risk.ts";

const cfg = { max_open_risk_pct: 15, max_open_positions: 2, daily_loss_stop_pct: 2, losing_streak_len: 2, drawdown_stop_pct: 15 };
const book = (p: Partial<Book> = {}): Book => ({
  equity: 1000, peakEquity: 1000, dayPnl: 0, dayLosses: 0, busyCoins: new Set(), sides: { long: 0, short: 0 }, openRiskUsd: 0, ...p,
});

test("limits: config can't raise the hard ceilings", () => {
  const l = limitsFrom({ ...cfg, max_open_risk_pct: 15, max_open_positions: 10 }, "5");
  assert.equal(l.openRiskPct, HARD.openRiskPctMax);     // 15% in config -> 6%
  assert.equal(l.maxPositions, HARD.positionsMax);      // 10 -> 3
  assert.equal(l.riskPct, HARD.riskPctMax);             // 5% per trade -> 2%
});

test("limits: per-trade risk defaults to 1% and has a floor", () => {
  assert.equal(limitsFrom(cfg, undefined).riskPct, 1);
  assert.equal(limitsFrom(cfg, "").riskPct, 1);
  assert.equal(limitsFrom(cfg, "0.01").riskPct, HARD.riskPctMin);
  assert.equal(limitsFrom(cfg, "abc").riskPct, 1);
});

test("limits: missing config falls back to safe values", () => {
  const l = limitsFrom(null, undefined);
  assert.equal(l.openRiskPct, 5);
  assert.equal(l.maxPositions, 2);
  assert.equal(l.drawdownPct, null);
});

test("pre-trade: an empty book allows a trade", () => {
  assert.equal(preTradeCheck(book(), limitsFrom(cfg, "1"), "BTC", "long"), null);
});

test("pre-trade: no balance, daily stop, loss count", () => {
  const l = limitsFrom(cfg, "1");
  assert.match(preTradeCheck(book({ equity: 0 }), l, "BTC", "long")!, /no BloFin balance/);
  assert.match(preTradeCheck(book({ dayPnl: -20 }), l, "BTC", "long")!, /daily stop/);
  assert.equal(preTradeCheck(book({ dayPnl: -19.99 }), l, "BTC", "long"), null);
  assert.match(preTradeCheck(book({ dayLosses: 2 }), l, "BTC", "long")!, /losses today/);
});

test("pre-trade: drawdown halt from the 30-day peak", () => {
  const l = limitsFrom(cfg, "1");
  assert.match(preTradeCheck(book({ equity: 850, peakEquity: 1000 }), l, "BTC", "long")!, /drawdown halt/);
  assert.equal(preTradeCheck(book({ equity: 851, peakEquity: 1000 }), l, "BTC", "long"), null);
});

test("pre-trade: one trade per coin", () => {
  assert.match(preTradeCheck(book({ busyCoins: new Set(["ETH"]), sides: { long: 1, short: 0 } }), limitsFrom(cfg, "1"), "ETH", "short")!, /already a trade on ETH/);
});

test("pre-trade: position count and same-side cap (correlated crypto)", () => {
  const l = limitsFrom({ ...cfg, max_open_positions: 3 }, "1");
  const b = book();
  addToBook(b, "SOL", "long", 10);
  addToBook(b, "AVAX", "long", 10);
  assert.match(preTradeCheck(b, l, "DOGE", "long")!, /2 longs already/);   // third long refused
  assert.equal(preTradeCheck(b, l, "DOGE", "short"), null);                 // a short is fine
  addToBook(b, "DOGE", "short", 10);
  assert.match(preTradeCheck(b, l, "LINK", "short")!, /3 trades already/);  // 3 positions max
});

test("pre-trade: positions counted from busy coins when sides are unknown", () => {
  const l = limitsFrom(cfg, "1"); // max 2
  assert.match(preTradeCheck(book({ busyCoins: new Set(["A", "B"]) }), l, "C", "long")!, /2 trades already/);
});

test("pre-trade: combined open risk", () => {
  const l = limitsFrom({ ...cfg, max_open_positions: 3, max_open_risk_pct: 3 }, "2");
  assert.equal(preTradeCheck(book({ openRiskUsd: 10 }), l, "BTC", "long"), null);        // 1% + 2% = 3%
  assert.match(preTradeCheck(book({ openRiskUsd: 10.01 }), l, "BTC", "long")!, /combined open risk/);
});

test("bracket: stop and target on the right sides, target at least 1R", () => {
  assert.equal(bracketProblem("long", 100, 95, 110), null);
  assert.equal(bracketProblem("short", 100, 105, 90), null);
  assert.match(bracketProblem("long", 100, 105, 110)!, /stop .* wrong side/);
  assert.match(bracketProblem("short", 100, 95, 90)!, /stop .* wrong side/);
  assert.match(bracketProblem("long", 100, 95, 98)!, /target .* wrong side/);
  assert.match(bracketProblem("long", 100, 95, 103)!, /closer than 1R/);
  assert.match(bracketProblem("long", 100, Number.NaN, 110)!, /positive numbers/);
});

const inst = { contractValue: 0.001, lotSize: 1, minSize: 1, maxLeverage: 100 };

test("sizing: a stop-out loses at most the risk budget", () => {
  const s = sizeOrder(1000, 1, 100000, 98000, inst); // $10 risk, $2000 stop per BTC, 0.001 BTC per contract
  assert.ok(s.ok);
  if (!s.ok) return;
  assert.equal(s.contracts, 5);                      // 10 / 2000 / 0.001 = 5
  const loss = s.contracts * inst.contractValue * 2000;
  assert.ok(loss <= 10 + 1e-9);
  assert.equal(s.riskUsd, 10);
});

test("sizing: rounds contracts DOWN to the lot size", () => {
  const s = sizeOrder(1000, 1, 100000, 97000, inst); // 3.33 -> 3
  assert.ok(s.ok && s.contracts === 3);
});

test("sizing: below exchange minimum is refused", () => {
  const s = sizeOrder(50, 1, 100000, 90000, inst);   // $0.5 risk -> 0.05 contracts
  assert.ok(!s.ok);
  if (!s.ok) assert.match(s.reason, /below BloFin's minimum/);
});

test("sizing: leverage keeps liquidation beyond the stop and never above 20x", () => {
  const s = sizeOrder(1000, 2, 100, 99.5, { contractValue: 1, lotSize: 1, minSize: 1, maxLeverage: 100 }); // 0.5% stop, $20 risk -> 40 contracts, $4000 notional
  assert.ok(s.ok);
  if (!s.ok) return;
  assert.ok(s.leverage <= HARD.leverageMax);
  assert.ok(s.leverage <= Math.floor(1 / (1.25 * 0.005 + 0.005)));     // liquidation at ~1/lev stays past 1.25x the stop
  assert.ok(s.notional / s.leverage <= 1000 * HARD.marginShare + 1e-9); // margin <= half the account
});

test("sizing: refuses when the margin needed is above the safe leverage cap", () => {
  const s = sizeOrder(100, 2, 100, 99.9, { contractValue: 1, lotSize: 1, minSize: 1, maxLeverage: 100 }); // 0.1% stop -> huge notional
  assert.ok(!s.ok);
  if (!s.ok) assert.match(s.reason, /safe cap/);
});

test("sizing: stop equal to entry is refused", () => {
  assert.ok(!sizeOrder(1000, 1, 100, 100, inst).ok);
});
