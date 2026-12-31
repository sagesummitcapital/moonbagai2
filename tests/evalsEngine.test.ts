// Unit tests for the private prop-eval tool's engine (lib/evals/engine.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS, balanceWarning, buildAlerts, dayStart, maxNotional, planState, sizeSetup, worstCase, type Account, type CardRow, type Proof, type Setup } from "../lib/evals/engine.ts";

const at = (s: string) => new Date(s).getTime();
const NOW = at("2027-01-10T15:00:00Z");
const acct: Account = { plan: "classic", size: 10_000, stage: "evaluation", start_balance: 10_000, split_pct: 80, stage_at: "2027-01-05T12:00:00Z" };
const proof = (created_at: string, balance: number, over: Partial<Proof> = {}): Proof => ({ kind: "daily", balance, equity: balance, status: "confirmed", created_at, ...over });
const card = (over: Partial<CardRow> = {}): CardRow => ({
  signal_id: "S1", coin: "ZEC", side: "short", entry: 100, stop: 104, tp: 92, qty: 60, filled_qty: null, risk_usd: 245, leverage: 3, status: "placed", stage: "evaluation", closed_at: null, pnl: null, ...over,
});
const fresh = [proof("2027-01-05T12:00:00Z", 10_000, { kind: "start" }), proof("2027-01-10T14:00:00Z", 10_000)];
const setup: Setup = { signal_id: "S2", coin: "SOL", side: "long", entry: 100, stop: 96, lev: 5 };
const st = (proofs: Proof[], cards: CardRow[] = [], a = acct, now = NOW) => planState(a, proofs, cards, now);

test("the trading day starts at 00:30 UTC", () => {
  assert.equal(dayStart(at("2027-01-10T00:29:59Z")), at("2027-01-09T00:30:00Z"));
  assert.equal(dayStart(at("2027-01-10T00:30:00Z")), at("2027-01-10T00:30:00Z"));
});

test("fresh balance: open, with 3% daily and 6% static limits", () => {
  const s = st(fresh);
  assert.equal(s.status, "OPEN");
  assert.equal(s.dailyFloor, 9_700);
  assert.equal(s.floor, 9_400);
  assert.equal(s.room, 300);
});

test("no confirmed balance, a pending one, a rejected one or an old one all block new trades", () => {
  assert.equal(st([]).need, "start");
  assert.equal(st([proof("2027-01-10T14:00:00Z", 10_000, { status: "pending" })]).need, "wait");
  assert.equal(st([...fresh, proof("2027-01-10T14:30:00Z", 10_100, { status: "pending" })]).need, "wait");
  assert.equal(st([...fresh, proof("2027-01-10T14:30:00Z", 10_100, { status: "rejected" })]).need, "balance");
  assert.equal(st([fresh[0]]).need, "balance"); // from before today's reset
  assert.equal(st(fresh, [card({ status: "closed", closed_at: "2027-01-10T14:30:00Z", pnl: 100 })]).need, "balance"); // before the last close
});

test("a stop-out of any offered size stays above both limits, across stops, leverage and balances", () => {
  for (const bal of [9_500, 9_650, 9_800, 10_000, 10_400, 10_900]) {
    for (const stopPct of [0.3, 1, 3, 8, 20]) {
      for (const lev of [2, 3, 5, 10]) {
        const p = [proof("2027-01-05T12:00:00Z", 10_000, { kind: "start" }), proof("2027-01-10T14:00:00Z", bal)];
        const s = st(p), z = sizeSetup(acct, s, [], { ...setup, stop: 100 - stopPct, lev });
        if (!z) continue;
        assert.ok(bal - z.worstUsd >= Math.max(s.floor, s.dailyFloor!) + 9.99, `${bal} ${stopPct} ${lev}`);
        assert.ok(z.margin <= bal, "margin fits");
        assert.ok(z.riskUsd <= 270.01);
      }
    }
  }
});

test("the second order fits in what the first one leaves", () => {
  const first = card({ qty: 40 }), s = st(fresh, [first]), z = sizeSetup(acct, s, [first], setup);
  assert.ok(z);
  assert.ok(worstCase(first) + z!.worstUsd <= 290.01);
  assert.equal(sizeSetup(acct, st(fresh, [first, card({ coin: "BTC" })]), [first, card({ coin: "BTC" })], setup), null); // two slots at most
});

test("a fill bigger than the card counts at its real size", () => {
  assert.ok(st(fresh, [card({ status: "filled", filled_qty: 120 })]).openWorst > st(fresh, [card({ status: "filled" })]).openWorst * 1.9);
});

test("after a loss: parked until the reset, then 2%; after a win: never above 2.7% or below 1%", () => {
  const loss = card({ status: "closed", closed_at: "2027-01-10T13:00:00Z", pnl: -250 });
  assert.equal(st([proof("2027-01-09T14:00:00Z", 10_000), proof("2027-01-10T14:00:00Z", 9_750)], [loss]).status, "DONE");
  const old = { ...loss, closed_at: "2027-01-09T13:00:00Z" };
  const s = st([proof("2027-01-09T14:00:00Z", 9_750), proof("2027-01-10T14:00:00Z", 9_750)], [old]);
  assert.equal(s.status, "OPEN");
  assert.ok(sizeSetup(acct, s, [old], { ...setup, stop: 90, entry: 100 })!.riskUsd <= 200.01);
  const win = { ...old, pnl: 940 };
  const near = st([proof("2027-01-09T14:00:00Z", 10_940), proof("2027-01-10T14:00:00Z", 10_940)], [win]);
  const r = sizeSetup(acct, near, [win], { ...setup, stop: 90 })!.riskUsd;
  assert.ok(r > 90 && r <= 100.01, String(r)); // $60 to go would size to $31; the 1% minimum holds
});

test("30-minute break when a loss lands just before the reset", () => {
  const loss = card({ status: "closed", closed_at: "2027-01-10T00:25:00Z", pnl: -200 });
  const p = [proof("2027-01-09T14:00:00Z", 10_000), proof("2027-01-10T00:31:00Z", 9_800)];
  assert.equal(st(p, [loss], acct, at("2027-01-10T00:40:00Z")).status, "DONE");
  assert.equal(st(p, [loss], acct, at("2027-01-10T01:00:00Z")).status, "OPEN");
});

test("a loss closed before today's first reading does not lower the daily floor", () => {
  const loss = card({ status: "closed", closed_at: "2027-01-10T13:00:00Z", pnl: -250 });
  assert.equal(st([proof("2027-01-09T14:00:00Z", 10_000), proof("2027-01-10T14:00:00Z", 9_750)], [loss]).dailyFloor, 9_700);
});

test("breaches lock the account; the limit itself counts as a breach", () => {
  assert.equal(st([proof("2027-01-09T14:00:00Z", 10_000), proof("2027-01-10T14:00:00Z", 9_400)]).breached, "floor");
  assert.equal(st([...fresh, proof("2027-01-10T14:30:00Z", 10_000, { equity: 9_700 })], [card({ status: "filled" })]).breached, "daily");
});

test("passing needs the target and no open position", () => {
  const p = [proof("2027-01-10T14:00:00Z", 11_000)];
  assert.equal(st(p).passReady, true);
  assert.equal(st(p, [card({ status: "filled" })]).passReady, false);
});

test("funded: payout ready at a $50 share when flat, and a withdrawal is not a loss", () => {
  const f: Account = { ...acct, stage: "funded" };
  assert.equal(st([proof("2027-01-10T14:00:00Z", 10_062)], [], f).payoutReady, false);
  assert.equal(st([proof("2027-01-10T14:00:00Z", 10_063)], [], f).payoutReady, true);
  assert.equal(st([proof("2027-01-10T14:00:00Z", 10_063)], [card({ stage: "funded" })], f).payoutReady, false);
  const after = st([proof("2027-01-09T14:00:00Z", 10_500), proof("2027-01-10T14:00:00Z", 10_000, { kind: "payout" })], [], f);
  assert.equal(after.breached, null);
  assert.equal(after.status, "DONE");
});

test("major news days halve the size; bad levels give no order", () => {
  const s = st(fresh);
  assert.ok(sizeSetup(acct, s, [], setup, true)!.riskUsd <= 135.01);
  assert.equal(sizeSetup(acct, s, [], { ...setup, stop: 101 }), null);
});

test("numbers that don't add up are flagged for whoever checks them", () => {
  assert.equal(balanceWarning(10_000, -250, 9_750, 9_750, true), null);
  assert.match(balanceWarning(10_000, -250, 9_950, 9_950, true)!, /9750/);
});

const plan = (key: string, size: number): Account => ({ ...acct, plan: key, size, start_balance: size });

test("every plan and size: limits are its own, two losses in a row survive, and no order passes a limit, the margin or Breakout's position cap", () => {
  assert.equal(PLANS.length, 17);
  for (const p of PLANS) {
    const a = plan(p.key, p.size), first = st([proof("2027-01-10T14:00:00Z", p.size)], [], a);
    assert.equal(first.status, "OPEN", p.name);
    assert.ok(Math.abs(first.floor - p.size * (1 - p.maxDdPct / 100)) < 0.01);
    assert.ok(Math.abs(first.target - p.size * (1 + p.targetPct / 100)) < 0.01);
    for (const coin of ["BTC", "SOL", "ARB"]) for (const stop of [99.5, 97, 90]) for (const lev of [2, 5, 10]) {
      const one = sizeSetup(a, first, [], { ...setup, coin, stop, lev });
      if (!one) continue;
      assert.ok(p.size - one.worstUsd > Math.max(first.floor, first.dailyFloor!), p.name);
      assert.ok(one.margin <= p.size && one.notional <= maxNotional(coin), p.name);
      const lost = { ...card({ status: "closed", closed_at: "2027-01-09T13:00:00Z", pnl: -one.worstUsd }) };
      const bal = p.size - one.worstUsd, next = st([proof("2027-01-09T14:00:00Z", bal), proof("2027-01-10T14:00:00Z", bal)], [lost], a);
      const two = sizeSetup(a, next, [lost], { ...setup, coin, stop, lev });
      if (two) assert.ok(bal - two.worstUsd > next.floor, `${p.name} second loss`);
    }
  }
});

test("Turbo and Pro trade smaller than Classic, in step with their loss limits; an unknown plan gets the tightest", () => {
  const risk = (key: string) => { const a = plan(key, 10_000); return sizeSetup(a, st([proof("2027-01-10T14:00:00Z", 10_000)], [], a), [], { ...setup, stop: 90 })!.riskUsd; };
  assert.ok(Math.abs(risk("classic") - 270) < 2);
  assert.ok(Math.abs(risk("pro") - 225) < 2);
  assert.ok(Math.abs(risk("turbo") - 135) < 2);
  assert.equal(risk("nope"), risk("turbo"));
});

test("alerts: place, cancel, touched, expiry, missing stop, result, balance; each has one stable key and no strategy name", () => {
  const live = (o: Partial<CardRow> & { good_until?: string; bracket_ok?: boolean | null } = {}) => ({ ...card(o), id: 7, good_until: "2027-01-10T23:00:00Z", bracket_ok: true, ...o });
  const s = st(fresh), size = sizeSetup(acct, s, [], setup)!, offer = { signal_id: "S2", coin: "SOL", side: "long" as const, good_until: "2027-01-10T23:00:00Z", size };
  const kinds = (cards: ReturnType<typeof live>[], watch = {}, state = s, o: typeof offer | null = null, sent: { signal_id: string; coin: string; good_until: string }[] = []) => buildAlerts(acct, state, cards, o, sent, watch, NOW).map((a) => a.kind);
  const place = buildAlerts(acct, s, [], offer, [], {}, NOW);
  assert.equal(place[0].key, `place:S2:${size.qty}`);
  assert.match(place[0].text, /^PLACE LIMIT: SOL BUY \(long\) .* at 100\. Stop 96\. Target 108\./);
  assert.deepEqual(kinds([live()]), []);
  assert.deepEqual(kinds([live()], { S1: { status: "pending", cancel: "the setup is over" } }), ["cancel"]);
  assert.deepEqual(kinds([live({ good_until: "2027-01-10T14:59:00Z" })]), ["cancel"]);
  assert.deepEqual(kinds([live()], { S1: { status: "filled", cancel: null } }), ["touched"]);
  assert.deepEqual(kinds([live({ good_until: "2027-01-10T15:40:00Z" })]), ["expiry"]);
  assert.deepEqual(kinds([live({ status: "filled", bracket_ok: false })]), ["stop"]);
  assert.deepEqual(kinds([live({ status: "filled" })], { S1: { status: "lost", cancel: "the setup is over" } }), ["result"]);
  assert.deepEqual(kinds([], {}, st([fresh[0]])), ["balance"]);
  // Sent earlier and never recorded: say when it is off, but not while it is still good.
  const old = [{ signal_id: "S9", coin: "ETH", good_until: "2027-01-10T20:00:00Z" }];
  assert.deepEqual(kinds([], { S9: { status: "pending", cancel: null } }, s, null, old), []);
  assert.deepEqual(kinds([], { S9: { status: "expired", cancel: "the setup is over" } }, s, null, old), ["gone"]);
});

test("reaching the exact target passes on every plan and size", () => {
  for (const p of PLANS) assert.equal(st([proof("2027-01-10T14:00:00Z", (p.size * (100 + p.targetPct)) / 100)], [], plan(p.key, p.size)).passReady, true, p.name);
});
