// Unit tests for the range map math (lib/moonbag/rangeCalc.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { clusters, computeRangeMap, swings, type Bar } from "../lib/moonbag/rangeCalc.ts";

const H4 = 4 * 3600_000, T0 = Date.parse("2026-12-01T00:00:00Z");
const bar = (i: number, h: number, l: number): Bar => ({ ts: new Date(T0 + i * H4).toISOString(), h, l, c: (h + l) / 2 });
// 40 bars of 2 points each between 100 and 110; the last 30 touch both edges
const bars = Array.from({ length: 40 }, (_, i) => bar(i, i === 20 ? 110 : 106, i === 30 ? 100 : 104));
const now = T0 + 40 * H4;
const base = { asset: "X", price: 104, price_at: null, bars4h: bars, bars1d: [], now };

test("range is the last 30 closed 4h bars and position is measured inside it", () => {
  const m = computeRangeMap({ ...base, levels: [] })!;
  assert.deepEqual([m.low, m.high, m.pos, m.where], [100, 110, 40, "inside"]);
});

test("a bar that has not closed is ignored", () => {
  const m = computeRangeMap({ ...base, bars4h: [...bars, bar(40, 150, 50)], now: now + 1, levels: [] })!;
  assert.deepEqual([m.low, m.high], [100, 110]);
});

test("next level is the nearest one at least half an ATR past the edge", () => {
  const levels = [{ px: 110.2, label: "too close" }, { px: 115, label: "up" }, { px: 120, label: "far" }, { px: 95, label: "down" }, { px: 105, label: "inside" }];
  const m = computeRangeMap({ ...base, levels })!;
  assert.equal(m.next_up?.label, "up");
  assert.equal(m.next_down?.label, "down");
});

test("price past the edge: flagged, and a level already passed is skipped", () => {
  const m = computeRangeMap({ ...base, price: 117, levels: [{ px: 115, label: "passed" }, { px: 120, label: "ahead" }] })!;
  assert.equal(m.where, "above");
  assert.equal(m.next_up?.label, "ahead");
  assert.equal(m.next_down, null);
});

test("no price or under five days of bars gives no map", () => {
  assert.equal(computeRangeMap({ ...base, price: null, levels: [] }), null);
  assert.equal(computeRangeMap({ ...base, bars4h: bars.slice(0, 29), levels: [] }), null);
});

test("swings count a tie once; clusters average and count", () => {
  const s = swings([1, 2, 3, 5, 5, 2, 1, 1].map((h, i) => bar(i, h, 0)), 3).filter((x) => x.side === "high");
  assert.equal(s.length, 1);
  assert.deepEqual(clusters([10, 10.5, 20], 1), [{ px: 10.25, n: 2 }, { px: 20, n: 1 }]);
});
