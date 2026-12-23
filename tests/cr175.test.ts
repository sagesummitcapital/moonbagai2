// CR-175: answer formatting, plan copy and checkout copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inline, parseMarkdown } from "../lib/agent/markdown.ts";
import { checkoutCopy, endDate, proFeatures, scarcity } from "../lib/billing/plan.ts";

const text = (src: string) => JSON.stringify(parseMarkdown(src));

test("bold, bullets, numbers and headings lose their marks", () => {
  const b = parseMarkdown("## BTC now\nPrice is **47,224**.\n\n- **Above:** 48,000\n* Below: 46,687\n\n1. First\n2) Second");
  assert.deepEqual(b.map((x) => x.type), ["h", "p", "ul", "ol"]);
  assert.ok(!/\*\*|##|"- /.test(JSON.stringify(b)));
  assert.deepEqual(inline("Price is **47,224**."), [{ text: "Price is " }, { text: "47,224", style: "bold" }, { text: "." }]);
});

test("ordinary text survives: negatives, maths, underscores, cut-off bold", () => {
  assert.deepEqual(inline("-1R at 2 * 3 and snake_case_name"), [{ text: "-1R at 2 * 3 and snake_case_name" }]);
  assert.equal(parseMarkdown("-1R so far")[0].type, "p");
  assert.ok(!text("Near **48,0").includes("**"));
});

test("links keep only their text and HTML stays text", () => {
  assert.deepEqual(inline("See [Setups](https://evil.example/x)"), [{ text: "See Setups" }]);
  assert.deepEqual(inline("<img src=x>"), [{ text: "<img src=x>" }]);
});

test("checkout copy: price lock, features, cancel, within Stripe's limits", () => {
  const prices = { founding: 49, standard: 99, annual: 399 };
  const f = checkoutCopy({ interval: "month", founding: true, prices, askPro: 25 });
  assert.match(f.submit, /\$49 a month, locked in/);
  assert.match(f.submit, /\$99/);
  assert.match(f.submit, /Cancel any time/);
  for (const [interval, founding] of [["month", true], ["month", false], ["year", false]] as const) {
    const c = checkoutCopy({ interval, founding, prices, askPro: 25 });
    assert.ok(c.submit.length <= 1200 && c.description.length <= 500);
    if (!founding) assert.ok(!c.submit.includes("$49"));
  }
});

test("nothing sells the unbuilt email alerts; counts hide until half are gone; dates are exact", () => {
  assert.ok(!proFeatures({ askFree: 5, askPro: 25 }).some((x) => /email|recap/i.test(x)));
  assert.equal(scarcity(100), null);
  assert.equal(scarcity(51), null);
  assert.equal(scarcity(50), 50);
  assert.equal(scarcity(null), null);
  assert.equal(endDate("2027-01-20T13:04:05Z"), "Jan 20, 2027");
  assert.match(endDate("2027-01-20T13:04:05Z", true), /^Jan 20, 2027, 1:04\sPM UTC$/);
});
