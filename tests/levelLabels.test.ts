import { test } from "node:test";
import assert from "node:assert/strict";
import { nearLabel, sideLabel, withSides } from "../lib/levelLabels.ts";

const FLIP = "Bias flip (4h close above)";

test("the flip line is worded for the side price is on", () => {
  assert.equal(sideLabel(FLIP, 43900, 46660), "Bias flip (4h close below)");
  assert.equal(sideLabel(FLIP, 43900, 42000), FLIP);
  assert.equal(sideLabel("Your flip line", 43900, 46660), "Your flip line");
  assert.equal(sideLabel(FLIP, 43900, null), FLIP);
});

test("ladder, nearest levels and at_level stay in step", () => {
  const flip = { label: FLIP, px: 43900 };
  const r = withSides({ price: 44000, ladder: [{ label: "Monday high", px: 46446 }, flip], above: [], below: [flip], at_level: FLIP });
  assert.equal(r.ladder![1].label, "Bias flip (4h close below)");
  assert.equal(r.below![0].label, r.at_level);
  assert.equal(r.ladder![0].label, "Monday high");
});

test("lows above price and highs below it say so", () => {
  assert.equal(nearLabel("Range low (4h range)", "above"), "Range low (4h range), now above price");
  assert.equal(nearLabel("Monday high", "below"), "Monday high, now below price");
  assert.equal(nearLabel("Monday high", "above"), "Monday high");
  assert.equal(nearLabel("Weekly open", "below"), "Weekly open");
});
