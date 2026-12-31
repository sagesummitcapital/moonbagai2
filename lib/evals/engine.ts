// Prop-eval tool engine (scope #2617-#2622). Pure functions, no imports: used by the server and by `npm test`.
//
// Everything is worked out from confirmed balances and the user's own recorded orders. It never reads or changes the live
// desk. Sizing follows the desk's two-shot rules (mb_two_shot_size) with extra guards: overnight swap is part of the
// worst case, required margin must fit, and size never shrinks below 1% of start near the target (or it could never finish).

export type PlanKey = "classic" | "pro" | "turbo";
export type Plan = {
  key: PlanKey; name: string; size: number; price: number;
  targetPct: number; maxDdPct: number; dailyPct: number;
};
const TYPES: Record<PlanKey, { name: string; prices: Record<number, number>; targetPct: number; maxDdPct: number }> = {
  classic: { name: "1-Step Classic", prices: { 5_000: 45, 10_000: 85, 25_000: 215, 50_000: 400, 100_000: 800 }, targetPct: 10, maxDdPct: 6 },
  pro: { name: "1-Step Pro", prices: { 5_000: 33, 10_000: 65, 25_000: 150, 50_000: 280, 100_000: 545, 200_000: 1_090 }, targetPct: 12, maxDdPct: 5 },
  turbo: { name: "1-Step Turbo", prices: { 5_000: 20, 10_000: 40, 25_000: 95, 50_000: 180, 100_000: 330, 200_000: 660 }, targetPct: 9, maxDdPct: 3 },
};
/** Every plan and size on sale. Limits and 80/20 prices from Breakout, 2026-12-31. */
export const PLANS: Plan[] = (Object.keys(TYPES) as PlanKey[]).flatMap((key) =>
  Object.entries(TYPES[key].prices).map(([size, price]) => ({
    key, name: `${TYPES[key].name} $${Number(size) / 1000}K`, size: Number(size), price, targetPct: TYPES[key].targetPct, maxDdPct: TYPES[key].maxDdPct, dailyPct: 3,
  })));
export const findPlan = (key: string, size: number): Plan | null => PLANS.find((p) => p.key === key && p.size === Number(size)) ?? null;

export const RULES = {
  // Trade sizes as a share of the plan's total loss limit, so every plan survives the same two losses in a row.
  // On Classic (6%) this is the desk's own 2.7% first, 2% after a loss, 1% minimum. Pro: 2.25 / 1.67 / 0.83. Turbo: 1.35 / 1 / 0.5.
  shot1: 2.7 / 6, shot2: 2 / 6, funded: 2 / 6, min: 1 / 6,
  feeRoundTrip: 0.0008, slip: 0.001, swapPerDay: 0.00033, swapDays: 3,
  bufferPct: 0.1, minRiskPct: 0.25, maxSlots: 2, maxLossesDay: 2, cooloffMin: 30, rr: 2, minPayout: 50,
  marginUse: 0.95,
};
/** Dollars kept clear of both limits. */
export const buffer = (start: number) => (start * RULES.bufferPct) / 100;
const minRisk = (start: number) => (start * RULES.minRiskPct) / 100;

/** Breakout's largest position per market, in dollars (their Symbols page, 2026-12-31). Anything not listed gets their smallest cap. */
const MAX_NOTIONAL: Record<string, number> = {
  BTC: 1e6, ETH: 1e6, SOL: 5e5, XRP: 3e5, BNB: 2.5e5, HYPE: 2e5, ONDO: 1.5e5, ADA: 1.5e5, TRX: 2e5, ZEC: 1e5, DOGE: 1e5, SUI: 1e5, LINK: 1e5, UNI: 1e5,
  LTC: 1e5, AAVE: 1e5, FIL: 1e5, NEAR: 5e4, WLD: 5e4, PEPE: 5e4, BCH: 5e4, TAO: 5e4, TRUMP: 5e4, AVAX: 5e4, DOT: 5e4, HBAR: 5e4, ETC: 5e4, SHIB: 5e4, GOLD: 5e5, XAU: 5e5,
};
export const maxNotional = (coin: string) => MAX_NOTIONAL[coin.toUpperCase().replace(/^1000/, "")] ?? 25_000;

export type Stage = "evaluation" | "passed" | "funded" | "breached" | "closed";
export type Account = { plan: string; size: number; stage: Stage; start_balance: number; split_pct: number; stage_at: string };
export type Proof = { kind: string; balance: number; equity: number; status: "pending" | "confirmed" | "rejected"; created_at: string };
export type CardStatus = "placed" | "filled" | "closed" | "cancelled" | "skipped";
export type CardRow = {
  signal_id: string; coin: string; side: "long" | "short"; entry: number; stop: number; tp: number; qty: number; filled_qty: number | null;
  risk_usd: number; leverage: number; status: CardStatus; stage: string; closed_at: string | null; pnl: number | null;
};
export type Setup = { signal_id: string; coin: string; side: "long" | "short"; entry: number; stop: number; lev: number };

const DAY = 86_400_000;
const RESET_MS = 30 * 60_000; // Breakout's day starts at 00:30 UTC
const t = (iso: string) => new Date(iso).getTime();

export const dayStart = (now: number) => Math.floor((now - RESET_MS) / DAY) * DAY + RESET_MS;

/** Decimals for a price, so the number on the card can be typed into the order ticket as it stands. */
export function priceDp(v: number): number {
  const a = Math.abs(v);
  return a >= 10_000 ? 1 : a >= 100 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.01 ? 5 : 8;
}
export const roundPx = (v: number) => Number(v.toFixed(priceDp(v)));
const qtyDp = (entry: number) => (entry >= 1000 ? 4 : entry >= 10 ? 2 : entry >= 1 ? 1 : 0);

/** What one coin costs if the order fills and stops out: distance + fees + slippage + a few days of swap. */
export function worstPerUnit(entry: number, stop: number): number {
  return Math.abs(entry - stop) + entry * (RULES.feeRoundTrip + RULES.slip + RULES.swapPerDay * RULES.swapDays);
}
export const worstCase = (c: { entry: number; stop: number; qty: number; filled_qty?: number | null }) =>
  Math.max(c.qty, c.filled_qty ?? 0) * worstPerUnit(c.entry, c.stop);

/** The account's plan. An unknown one gets the tightest limits, never looser ones. */
export const planOf = (a: Pick<Account, "plan" | "size">): Plan => findPlan(a.plan, a.size) ?? { ...PLANS.find((p) => p.key === "turbo")!, size: a.size };

export type State = {
  status: "OPEN" | "DONE" | "LOCKED";
  reason: string | null;
  /** What the user has to do before anything else. */
  need: "none" | "start" | "wait" | "balance";
  balance: number | null; equity: number | null;
  target: number; floor: number; dailyFloor: number | null; toTarget: number | null;
  roomDay: number | null; roomFloor: number | null; room: number | null; openWorst: number;
  working: number; resetsAt: string; lossesToday: number;
  flat: boolean; passReady: boolean; breached: "daily" | "floor" | null;
  payoutShare: number; payoutReady: boolean;
};

export function planState(acct: Account, proofs: Proof[], cards: CardRow[], now: number): State {
  const plan = planOf(acct);
  const start = acct.start_balance, since = t(acct.stage_at), day = dayStart(now);
  const mine = cards.filter((c) => c.stage === acct.stage || (acct.stage === "passed" && c.stage === "evaluation"));
  const working = cards.filter((c) => c.status === "placed" || c.status === "filled");
  const closed = mine.filter((c) => c.status === "closed" && c.closed_at).sort((a, b) => t(a.closed_at!) - t(b.closed_at!));
  const ok = proofs.filter((p) => p.status === "confirmed" && t(p.created_at) >= since - 1000).sort((a, b) => t(a.created_at) - t(b.created_at));
  const last = ok[ok.length - 1] ?? null;
  const newest = [...proofs].sort((a, b) => t(b.created_at) - t(a.created_at))[0] ?? null;

  const cents = (v: number) => Math.round(v * 100) / 100; // 25,000 × 1.12 is 28,000.000000000004 in floating point: a pass at exactly the target must count
  const target = cents(start * (1 + plan.targetPct / 100)), floor = cents(start * (1 - plan.maxDdPct / 100));
  const openWorst = working.reduce((s, c) => s + worstCase(c), 0);
  const flat = !cards.some((c) => c.status === "filled");
  const base: State = {
    status: "LOCKED", reason: null, need: "none", balance: last?.balance ?? null, equity: last?.equity ?? null,
    target, floor, dailyFloor: null, toTarget: last ? Math.max(0, target - last.balance) : null,
    roomDay: null, roomFloor: null, room: null, openWorst, working: working.length, resetsAt: new Date(day + DAY).toISOString(),
    lossesToday: 0, flat, passReady: false, breached: null, payoutShare: 0, payoutReady: false,
  };
  if (!last) {
    return newest?.status === "pending"
      ? { ...base, need: "wait", reason: "Your balance screenshot is waiting to be checked." }
      : { ...base, need: "start", reason: "Confirm your account balance to start." };
  }

  // Balance at the 00:30 UTC reset. The first reading after the reset only counts as that balance when nothing closed in
  // between; the higher of the two candidates gives the tighter (safer) daily floor.
  const before = ok.filter((p) => t(p.created_at) < day).pop();
  const after = ok.find((p) => t(p.created_at) >= day);
  const closedBetween = after && closed.some((c) => t(c.closed_at!) >= day && t(c.closed_at!) <= t(after.created_at));
  // A withdrawal lowers the balance without being a loss: rebase on it, and wait for the next reset before trading again.
  const paidToday = [...ok].reverse().find((p) => p.kind === "payout" && t(p.created_at) >= day);
  const atReset = paidToday ? paidToday.balance : Math.max(before?.balance ?? 0, after && !closedBetween ? after.balance : 0, !before && closedBetween ? after!.balance : 0);
  const dailyFloor = atReset * (1 - plan.dailyPct / 100);
  // Flat accounts: balance and equity should match, so use the lower one. With a position open its loss is already in openWorst.
  const cash = flat ? Math.min(last.balance, last.equity) : last.balance;
  const roomDay = cash - dailyFloor, roomFloor = cash - floor, room = Math.min(roomDay, roomFloor);
  const lossesToday = closed.filter((c) => t(c.closed_at!) >= day && (c.pnl ?? 0) < 0).length;
  const lastLoss = [...closed].reverse().find((c) => (c.pnl ?? 0) < 0);
  const breached = last.equity <= floor || last.balance <= floor ? "floor" : t(last.created_at) >= day && last.equity <= dailyFloor ? "daily" : null;
  const share = Math.max(0, ((last.balance - start) * acct.split_pct) / 100);
  const noOrders = working.length === 0;
  const s: State = {
    ...base, dailyFloor, roomDay, roomFloor, room, lossesToday, breached,
    passReady: acct.stage === "evaluation" && flat && !breached && last.balance >= target,
    payoutShare: acct.stage === "funded" ? share : 0,
  };

  if (acct.stage === "breached" || breached) return { ...s, reason: breached === "daily" ? "The daily loss limit was reached." : "The account limit was reached." };
  if (acct.stage === "closed") return { ...s, reason: "This account is closed." };
  if (newest?.status === "pending") return { ...s, need: "wait", reason: "Your balance screenshot is waiting to be checked." };
  const lastClose = closed[closed.length - 1];
  if (newest?.status === "rejected") return { ...s, need: "balance", reason: "Your last screenshot didn't match. Send a new one." };
  if (t(last.created_at) < day || (lastClose && t(last.created_at) < t(lastClose.closed_at!))) {
    return { ...s, passReady: false, need: "balance", reason: "Balance out of date. Confirm today's balance to see new trades." };
  }
  s.payoutReady = acct.stage === "funded" && noOrders && share >= RULES.minPayout;
  if (acct.stage === "passed" || s.passReady) return { ...s, reason: "You passed. No more trades on the evaluation." };
  if (paidToday) return { ...s, status: "DONE", reason: "Payout taken today. New trades start after the reset." };
  // Two-shot rule: any loss parks the account until the reset, so a second loss can only come from an order already working.
  if (lossesToday >= RULES.maxLossesDay) return { ...s, status: "DONE", reason: `${lossesToday} losses today. No new trades until the reset.` };
  if (lossesToday > 0) return { ...s, status: "DONE", reason: "A loss today. The next trade waits for the daily reset." };
  if (lastLoss && now - t(lastLoss.closed_at!) < RULES.cooloffMin * 60_000) return { ...s, status: "DONE", reason: "Short break after a loss (30 minutes)." };
  if (s.payoutReady) return { ...s, status: "DONE", reason: "Payout ready. Request it before the next trade." };
  if (room - openWorst - buffer(start) < minRisk(start)) return { ...s, status: "DONE", reason: "No safe risk room left right now." };
  if (working.length >= RULES.maxSlots) return { ...s, status: "OPEN", reason: "Both trade slots are in use." };
  return { ...s, status: "OPEN" };
}

/** Risk the plan allows for the next trade, before the room caps. */
export function baseRisk(acct: Account, st: State, cards: CardRow[]): { usd: number; why: string } {
  const start = acct.start_balance, cap = planOf(acct).maxDdPct, pct = (share: number) => (start * cap * share) / 100, say = (share: number) => `${Number((cap * share).toFixed(2))}% of the starting balance`;
  const closed = cards.filter((c) => c.stage === acct.stage && c.status === "closed" && c.closed_at).sort((a, b) => t(a.closed_at!) - t(b.closed_at!));
  const last = closed[closed.length - 1];
  if (acct.stage === "funded") return { usd: pct(RULES.funded), why: `Funded size: ${say(RULES.funded)}.` };
  if (!last) return { usd: pct(RULES.shot1), why: `First trade: ${say(RULES.shot1)}.` };
  if ((last.pnl ?? 0) < 0) return { usd: pct(RULES.shot2), why: `After a loss: ${say(RULES.shot2)}.` };
  const finish = (st.toTarget ?? 0) / (RULES.rr * 0.97);
  return { usd: Math.min(pct(RULES.shot1), Math.max(finish, pct(RULES.min))), why: "After a win: sized toward the target, never above the first trade." };
}

export type Sized = {
  entry: number; stop: number; tp: number; qty: number; riskUsd: number; worstUsd: number; winUsd: number; notional: number; margin: number; lev: number; why: string;
};

/** Exact order for one setup, or null when no safe size exists. */
export function sizeSetup(acct: Account, st: State, cards: CardRow[], s: Setup, redDay = false): Sized | null {
  if (st.status !== "OPEN" || st.room == null || st.balance == null || st.working >= RULES.maxSlots) return null;
  const entry = roundPx(s.entry), stop = roundPx(s.stop), dist = Math.abs(entry - stop);
  if (!(entry > 0) || !(dist > 0) || (s.side === "long" ? stop >= entry : stop <= entry)) return null;
  const tp = roundPx(entry + (s.side === "long" ? 1 : -1) * RULES.rr * dist);
  if (tp <= 0) return null;
  const b = baseRisk(acct, st, cards), target = redDay ? b.usd / 2 : b.usd;
  const unit = worstPerUnit(entry, stop);
  const usable = st.room - buffer(acct.start_balance) - st.openWorst;
  const used = cards.filter((c) => c.status === "placed" || c.status === "filled")
    .reduce((m, c) => m + (Math.max(c.qty, c.filled_qty ?? 0) * c.entry) / c.leverage, 0);
  const marginFree = Math.max(0, Math.min(st.balance, st.equity ?? st.balance) * RULES.marginUse - used);
  const risked = dist + entry * RULES.feeRoundTrip; // "$ lost if stopped", fees included
  const p = 10 ** qtyDp(entry);
  const qty = Math.floor(Math.min(target / risked, usable / unit, (marginFree * s.lev) / entry, maxNotional(s.coin) / entry) * p) / p;
  const riskUsd = qty * risked;
  if (!(qty > 0) || riskUsd < minRisk(acct.start_balance)) return null;
  const capped = riskUsd < target * 0.98;
  return {
    entry, stop, tp, qty, riskUsd, worstUsd: qty * unit, winUsd: qty * (RULES.rr * dist - entry * RULES.feeRoundTrip),
    notional: qty * entry, margin: (qty * entry) / s.lev, lev: s.lev,
    why: `${b.why}${redDay ? " Half size: major news today." : ""}${capped ? " Made smaller to stay inside Breakout's limits." : ""}`,
  };
}

/** Does the balance the user typed fit the result they typed? Returns a note, or null when it adds up. */
export function balanceWarning(prev: number | null, pnl: number | null, balance: number, equity: number, flat: boolean): string | null {
  const w: string[] = [], slack = Math.max(5, balance * 0.0005);
  if (prev != null && pnl != null && Math.abs(prev + pnl - balance) > Math.max(slack, Math.abs(pnl) * 0.1)) {
    w.push(`Last balance $${prev.toFixed(2)} plus the result $${pnl.toFixed(2)} is $${(prev + pnl).toFixed(2)}, not $${balance.toFixed(2)}.`);
  }
  if (flat && Math.abs(balance - equity) > slack) w.push("No open trades, but balance and equity differ.");
  return w.length ? w.join(" ") : null;
}

// ---- Alerts (sent to each person's own Grok or other AI) ----

export type AlertKind = "place" | "gone" | "cancel" | "touched" | "expiry" | "stop" | "result" | "balance" | "passed" | "payout";
/** key: sent once per account. text: the whole message, in plain words. No strategy name is ever included. */
export type Alert = { key: string; kind: AlertKind; text: string; trade?: Record<string, unknown> };
type AlertCard = CardRow & { id: number; good_until: string; bracket_ok: boolean | null };
type AlertOffer = { signal_id: string; coin: string; side: "long" | "short"; good_until: string; size: Sized };
export type Sent = { signal_id: string; coin: string; good_until: string };

const LEAD: Record<AlertKind, string> = {
  place: "PLACE LIMIT", gone: "CANCEL NOW", cancel: "CANCEL NOW", touched: "LIMIT TOUCHED", expiry: "EXPIRY CHECK", stop: "ADD STOP",
  result: "RESULT", balance: "BALANCE NEEDED", passed: "PASSED", payout: "PAYOUT READY",
};
const EXPIRY_NOTICE = 60 * 60_000;
const when = (iso: string) => `${new Date(iso).toLocaleString("en-US", { timeZone: "America/Phoenix", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} Arizona time`;

/** Everything this person should hear about right now. The caller drops keys it already sent. `sent`: earlier PLACE alerts nobody acted on. */
export function buildAlerts(acct: Account, st: State, cards: AlertCard[], offer: AlertOffer | null, sent: Sent[],
  watch: Record<string, { status: string; cancel: string | null }>, now: number): Alert[] {
  const out: Alert[] = [];
  const add = (kind: AlertKind, key: string, text: string, trade?: Record<string, unknown>) => out.push({ key: `${kind}:${key}`, kind, text: `${LEAD[kind]}: ${text}`, trade });
  const day = st.resetsAt.slice(0, 10), usd = (v: number) => `$${v.toFixed(2)}`;
  if (acct.stage !== "evaluation" && acct.stage !== "funded") return out;

  for (const c of cards) {
    const w = watch[c.signal_id], left = t(c.good_until) - now, what = `${c.coin} ${c.side}`;
    if (c.status === "placed") {
      const why = left <= 0 ? "it has expired" : w?.cancel ?? null;
      if (why) add("cancel", String(c.id), `${what} limit at ${c.entry}. If it hasn't filled, cancel it on Breakout: ${why}.`);
      else if (w && ["filled", "won", "lost"].includes(w.status)) add("touched", String(c.id), `${what} reached your limit at ${c.entry} on our feed. Check Breakout. If it filled, make sure the stop ${c.stop} and target ${c.tp} are on, then record the fill in the app.`);
      else if (left <= EXPIRY_NOTICE) add("expiry", String(c.id), `${what} limit at ${c.entry} expires within the hour. If it hasn't filled by then, cancel it on Breakout.`);
    } else if (c.status === "filled") {
      if (!c.bracket_ok) add("stop", String(c.id), `${what} has no confirmed stop. Put the stop at ${c.stop} and the target at ${c.tp} on Breakout now.`);
      if (w && ["won", "lost"].includes(w.status)) add("result", String(c.id), `${what} looks closed on our feed (${w.status === "won" ? "target" : "stop"}). Check Breakout, then record the result and your new balance in the app.`);
    }
  }
  for (const s of sent) {
    if (cards.some((c) => c.signal_id === s.signal_id)) continue;
    const why = t(s.good_until) <= now ? "it has expired" : watch[s.signal_id]?.cancel ?? (["won", "lost"].includes(watch[s.signal_id]?.status) ? "the setup is over" : null);
    if (why) add("gone", s.signal_id, `the ${s.coin} order sent earlier is off: ${why}. Don't place it. If you did and it hasn't filled, cancel it on Breakout.`);
  }
  if (st.passReady) add("passed", acct.stage_at, "the account reached its target. Stop trading it and open the app for the next steps.");
  if (st.payoutReady) add("payout", day, `your share is ${usd(st.payoutShare)}. Request it on Breakout before the next trade.`);
  if (st.need === "start" || st.need === "balance") add("balance", day, "send today's balance in the app. No new trades are sent until you do.");
  if (offer) {
    const z = offer.size;
    add("place", `${offer.signal_id}:${z.qty}`, `${offer.coin} ${offer.side === "long" ? "BUY (long)" : "SELL (short)"} ${z.qty} at ${z.entry}. Stop ${z.stop}. Target ${z.tp}. Loses ${usd(z.riskUsd)} if stopped, makes ${usd(z.winUsd)} at the target. Good until ${when(offer.good_until)}. Place it on Breakout with the stop and target attached, then tap "I placed it" in the app.`,
      { signal_id: offer.signal_id, coin: offer.coin, side: offer.side, entry: z.entry, stop: z.stop, target: z.tp, qty: z.qty, risk_usd: z.riskUsd, good_until: offer.good_until });
  }
  return out;
}
