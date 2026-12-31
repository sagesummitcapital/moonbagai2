"use server";
// Actions for the private prop-eval tool. Each one checks access and re-reads the account; form values are never trusted
// for sizing. The tool records what the user did on Breakout. It places nothing and never asks for Breakout login details.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { checkUrl } from "@/lib/agent/webhook";
import { getConnection, newLinkKey, postAlert } from "./connect";
import { RULES, balanceWarning, buffer, findPlan, planState, worstCase, type Stage } from "./engine";
import { readShot, type ShotRead } from "./readShot";
import { FAMILY_SEATS, getAccount, getEvalAccess, getGate, getOffers, hashToken, loadBook, newToken, saveShot, type AccountRow, type CardDb } from "./server";

const back = (q = ""): never => { revalidatePath("/evals", "layout"); redirect(`/evals${q}`); };
const money = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  const n = Number(s);
  return s !== "" && Number.isFinite(n) ? n : null;
};

async function me() {
  const a = await getEvalAccess();
  if (!a?.allowed) redirect("/evals");
  return a;
}
async function mine() {
  const a = await me();
  const acct = await getAccount(a.member.clerk_user_id);
  if (!acct) redirect("/evals");
  return { ...a, acct };
}
async function owner() {
  const a = await getEvalAccess();
  if (!a?.owner) throw new Error("owners only");
  return a;
}

/** Takes the account's lock. False when another tab or tap changed it first. */
async function lock(acct: AccountRow): Promise<boolean> {
  const r = await supabaseAdmin().from("evals_accounts").update({ rev: acct.rev + 1 }).eq("id", acct.id).eq("rev", acct.rev).select("id");
  return !r.error && (r.data ?? []).length === 1;
}

async function breachIfOver(acct: AccountRow) {
  const { state } = await loadBook(acct);
  if (state.breached) await supabaseAdmin().from("evals_accounts").update({ stage: "breached" }).eq("id", acct.id);
}

/** A typed balance, with an optional screenshot kept beside it. Equity can be left out only when no trade is open. */
async function readBalance(form: FormData, acct: AccountRow, tradeOpen: boolean) {
  const balance = money(form.get("balance")), equity = money(form.get("equity")) ?? (tradeOpen ? null : balance);
  if (balance == null || equity == null || balance <= 0 || equity <= 0 || balance > 1e6 || equity > 1e6) back("?e=balance");
  const shot = await saveShot(acct.id, form.get("shot"));
  if (shot === "bad") back("?e=shot");
  return { balance: balance!, equity: equity!, shot: shot as string | null };
}

/** Reads a screenshot's numbers into the form. Nothing is saved until the person sends them. */
export async function readScreenshot(form: FormData): Promise<ShotRead> {
  const a = await getEvalAccess();
  if (!a?.allowed) return { ok: false, error: "Sign in again." };
  return readShot(a.member.clerk_user_id, form.get("shot"));
}

export async function acceptIntro(form: FormData) {
  const a = await me();
  if (form.get("ok") !== "on" || !a.person) back("?e=ack");
  await supabaseAdmin().from("evals_people").update({ ack_at: new Date().toISOString() }).eq("id", a.person!.id);
  back();
}

export async function startAccount(form: FormData) {
  const a = await me();
  if (!a.owner && !a.person?.ack_at) back();
  const plan = findPlan(String(form.get("plan")), Number(form.get("size"))), split = Number(form.get("split")) === 90 ? 90 : 80;
  if (!plan) back("?e=plan");
  const now = new Date().toISOString(), db = supabaseAdmin();
  const ins = await db.from("evals_accounts").insert({
    member_id: a.member.clerk_user_id, plan: plan!.key, size: plan!.size, start_balance: plan!.size, split_pct: split, fee_paid: Math.max(0, money(form.get("fee")) ?? 0), stage_at: now, created_at: now,
  }).select("*").single();
  if (ins.error) back("?e=exists");
  back("?ok=started");
}

/** Start, daily and correction balances. */
export async function sendBalance(form: FormData) {
  const { acct } = await mine();
  const { proofs, cards, state } = await loadBook(acct);
  const b = await readBalance(form, acct, !state.flat);
  const now = new Date().toISOString(), kind = proofs.some((p) => p.status === "confirmed") ? "daily" : "start";
  const test = planState(acct, [...proofs, { kind, balance: b.balance, equity: b.equity, status: "confirmed", created_at: now }], cards, Date.now());
  if (test.breached && form.get("sure") !== "on") back("?e=sure");
  const ins = await supabaseAdmin().from("evals_proofs").insert({
    account_id: acct.id, kind, ...b, created_at: now, warn: balanceWarning(null, null, b.balance, b.equity, state.flat), status: "confirmed", decided_at: now,
  });
  if (ins.error) throw new Error(ins.error.message);
  await breachIfOver(acct);
  back("?ok=balance");
}

/** "I placed it": sized again on the server, one per setup, and only if the order still matches what was on the card. */
export async function placeCard(form: FormData) {
  const { acct } = await mine();
  const { cards, state } = await loadBook(acct);
  const o = (await getOffers(acct, state, cards)).find((x) => x.signal_id === String(form.get("signal_id")));
  if (!o) back("?e=gone");
  if (Number(form.get("qty")) !== o!.size.qty) back("?e=changed");
  if (!(await lock(acct))) back("?e=busy");
  const z = o!.size;
  const ins = await supabaseAdmin().from("evals_cards").insert({
    account_id: acct.id, signal_id: o!.signal_id, strategy_key: o!.strategy_key, coin: o!.coin, side: o!.side, entry: z.entry, stop: z.stop, tp: z.tp,
    qty: z.qty, risk_usd: z.riskUsd, worst_usd: z.worstUsd, leverage: z.lev, stage: acct.stage, good_until: o!.good_until, status: "placed",
  });
  back(ins.error ? "?e=twice" : "?ok=placed");
}

export async function skipCard(form: FormData) {
  const { acct } = await mine();
  const { cards, state } = await loadBook(acct);
  const o = (await getOffers(acct, state, cards)).find((x) => x.signal_id === String(form.get("signal_id")));
  if (o) {
    const z = o.size;
    await supabaseAdmin().from("evals_cards").insert({
      account_id: acct.id, signal_id: o.signal_id, strategy_key: o.strategy_key, coin: o.coin, side: o.side, entry: z.entry, stop: z.stop, tp: z.tp,
      qty: z.qty, risk_usd: z.riskUsd, worst_usd: z.worstUsd, leverage: z.lev, stage: acct.stage, good_until: o.good_until, status: "skipped", closed_at: new Date().toISOString(),
    });
  }
  back();
}

async function card(form: FormData, acct: AccountRow, statuses: CardDb["status"][]) {
  const book = await loadBook(acct);
  const c = book.cards.find((x) => x.id === Number(form.get("card_id")) && statuses.includes(x.status));
  if (!c) back("?e=gone");
  return { ...book, c: c! };
}

export async function cancelledCard(form: FormData) {
  const { acct } = await mine();
  const { c } = await card(form, acct, ["placed"]);
  await supabaseAdmin().from("evals_cards").update({ status: "cancelled", closed_at: new Date().toISOString() }).eq("id", c.id).eq("status", "placed");
  back();
}

export async function filledCard(form: FormData) {
  const { acct } = await mine();
  const { c, cards, state } = await card(form, acct, ["placed"]);
  const qty = money(form.get("qty"));
  if (qty == null || qty <= 0) back("?e=qty");
  const shot = await saveShot(acct.id, form.get("shot"));
  if (shot === "bad") back("?e=shot");
  await supabaseAdmin().from("evals_cards").update({
    status: "filled", filled_at: new Date().toISOString(), filled_qty: qty, bracket_ok: form.get("bracket") === "on", fill_shot: shot as string | null,
  }).eq("id", c.id).eq("status", "placed");
  // A bigger position than the card said can break the limits. Say so straight away.
  const others = cards.filter((x) => x.id !== c.id && (x.status === "placed" || x.status === "filled")).reduce((s, x) => s + worstCase(x), 0);
  const over = state.room != null && others + worstCase({ ...c, filled_qty: qty }) > state.room - buffer(acct.start_balance);
  back(qty! > c.qty * 1.02 ? (over ? "?e=toobig" : "?e=bigger") : "?ok=filled");
}

export async function bracketDone(form: FormData) {
  const { acct } = await mine();
  const { c } = await card(form, acct, ["filled"]);
  await supabaseAdmin().from("evals_cards").update({ bracket_ok: true }).eq("id", c.id);
  back();
}

/** An oversized position was cut back to the card's size. */
export async function sizeFixed(form: FormData) {
  const { acct } = await mine();
  const { c } = await card(form, acct, ["filled"]);
  await supabaseAdmin().from("evals_cards").update({ filled_qty: c.qty }).eq("id", c.id);
  back();
}

/** A trade ended: the result and the new balance come in together. */
export async function closedCard(form: FormData) {
  const { acct } = await mine();
  const { c, cards, proofs, state } = await card(form, acct, ["filled"]);
  const pnl = money(form.get("pnl"));
  if (pnl == null || Math.abs(pnl) > acct.start_balance) back("?e=pnl");
  const b = await readBalance(form, acct, cards.some((x) => x.id !== c.id && x.status === "filled"));
  const now = new Date().toISOString();
  const after = cards.map((x) => (x.id === c.id ? { ...x, status: "closed" as const, closed_at: now, pnl } : x));
  const test = planState(acct, [...proofs, { kind: "close", balance: b.balance, equity: b.equity, status: "confirmed", created_at: now }], after, Date.now());
  if (test.breached && form.get("sure") !== "on") back("?e=sure");
  if (!(await lock(acct))) back("?e=busy");
  const db = supabaseAdmin();
  const up = await db.from("evals_cards").update({ status: "closed", closed_at: now, pnl }).eq("id", c.id).eq("status", "filled");
  if (up.error) throw new Error(up.error.message);
  const ins = await db.from("evals_proofs").insert({
    account_id: acct.id, kind: "close", card_id: c.id, ...b, created_at: now, warn: balanceWarning(state.balance, pnl, b.balance, b.equity, test.flat), status: "confirmed", decided_at: now,
  });
  if (ins.error) throw new Error(ins.error.message);
  await breachIfOver(acct);
  back("?ok=balance");
}

/** Passed: stop trading the evaluation while Breakout sets up the funded account. */
export async function markPassed() {
  const { acct } = await mine();
  const { state } = await loadBook(acct);
  if (state.passReady) await supabaseAdmin().from("evals_accounts").update({ stage: "passed" }).eq("id", acct.id).eq("stage", "evaluation");
  back();
}

export async function startFunded(form: FormData) {
  const { acct } = await mine();
  if (acct.stage !== "passed") back();
  const b = await readBalance(form, acct, false);
  if (Math.abs(b.balance - acct.size) > 1) back("?e=start");
  const now = new Date().toISOString(), db = supabaseAdmin();
  const up = await db.from("evals_accounts").update({ stage: "funded", stage_at: now, start_balance: b.balance }).eq("id", acct.id).eq("stage", "passed").select("id");
  if (up.error || !up.data?.length) back("?e=busy");
  await db.from("evals_proofs").insert({ account_id: acct.id, kind: "funded", ...b, created_at: now, status: "confirmed", decided_at: now });
  back();
}

export async function requestPayout(form: FormData) {
  const { acct } = await mine();
  const { state, payouts } = await loadBook(acct);
  const gross = money(form.get("gross"));
  if (!state.payoutReady || payouts.some((p) => !p.received_at)) back("?e=payout");
  const net = gross == null ? 0 : (gross * acct.split_pct) / 100;
  if (gross == null || gross > state.balance! - acct.start_balance + 0.01 || net < RULES.minPayout) back("?e=gross");
  const b = await readBalance(form, acct, false);
  const now = new Date().toISOString(), db = supabaseAdmin();
  const ins = await db.from("evals_payouts").insert({ account_id: acct.id, gross, net, requested_at: now });
  if (ins.error) throw new Error(ins.error.message);
  await db.from("evals_proofs").insert({
    account_id: acct.id, kind: "payout", ...b, created_at: now, warn: balanceWarning(state.balance, -gross!, b.balance, b.equity, true), status: "confirmed", decided_at: now,
  });
  back();
}

export async function payoutReceived(form: FormData) {
  const { acct } = await mine();
  await supabaseAdmin().from("evals_payouts").update({ received_at: new Date().toISOString() }).eq("id", Number(form.get("payout_id"))).eq("account_id", acct.id).is("received_at", null);
  back();
}

export async function closeAccount(form: FormData) {
  const { acct } = await mine();
  const { cards } = await loadBook(acct);
  if (form.get("sure") !== "on") back("?e=closesure");
  if (acct.stage !== "breached" && cards.some((c) => c.status === "placed" || c.status === "filled")) back("?e=open");
  const now = new Date().toISOString(), db = supabaseAdmin();
  await db.from("evals_cards").update({ status: "cancelled", closed_at: now, reason: "account ended" }).eq("account_id", acct.id).in("status", ["placed", "filled"]);
  await db.from("evals_accounts").update({ stage: "closed" satisfies Stage, stage_at: now }).eq("id", acct.id);
  back();
}

/** Opening an invite: ties the link to the signed-in member, once. */
export async function joinInvite(form: FormData) {
  const a = await getEvalAccess();
  const token = String(form.get("token") ?? "");
  if (!a || a.owner || !(await getGate()).open) back();
  if (a!.person) back();
  const r = await supabaseAdmin().from("evals_people").update({ member_id: a!.member.clerk_user_id, joined_at: new Date().toISOString() })
    .eq("token_hash", hashToken(token)).is("member_id", null).is("revoked_at", null).select("id");
  if (r.error || !r.data?.length) redirect(`/evals/join/${encodeURIComponent(token)}?e=used`);
  back();
}

// ---- Each person's own AI ----

export type Made = { value?: string; error?: string; done?: string };

/** Makes (or replaces) the private AI link. Shown once. */
export async function makeLink(): Promise<Made> {
  const a = await me(), k = newLinkKey();
  const r = await supabaseAdmin().from("evals_connections").upsert({ member_id: a.member.clerk_user_id, key_hash: k.hash }, { onConflict: "member_id" });
  if (r.error) return { error: "Couldn't make the link. Try again." };
  revalidatePath("/evals/connect");
  return { value: `https://www.moonbag.ai/api/evals/mcp/${k.key}` };
}

/** Saves where alerts go, then sends a test so the person knows it works. */
export async function saveHook(_prev: Made, form: FormData): Promise<Made> {
  const a = await me(), key = String(form.get("key") ?? "").trim();
  if (key.length > 500 || /[^\x21-\x7e]/.test(key)) return { error: "That key has spaces or characters that can't be sent. Copy it again." };
  let url: string;
  try { url = await checkUrl(String(form.get("url") ?? "")); } catch (e) { return { error: e instanceof Error ? e.message : "That URL can't be used." }; }
  const r = await supabaseAdmin().from("evals_connections").upsert({ member_id: a.member.clerk_user_id, hook_url: url, hook_key: key || null, last_error: null }, { onConflict: "member_id" });
  if (r.error) return { error: "Couldn't save it. Try again." };
  revalidatePath("/evals/connect");
  return testHook();
}

export async function testHook(): Promise<Made> {
  const a = await me(), c = await getConnection(a.member.clerk_user_id);
  if (!c?.hook_url) return { error: "Add an address first." };
  const bad = await postAlert(c.hook_url, c.hook_key, { kind: "test", text: "TEST: your trade alerts are connected. Nothing to do." });
  return bad ? { error: `Saved, but the test didn't get through. ${bad}` } : { done: "Test sent. Check that your AI received it." };
}

/** Turns off the link and the alerts together. */
export async function disconnectAi() {
  const a = await me();
  await supabaseAdmin().from("evals_connections").delete().eq("member_id", a.member.clerk_user_id);
  revalidatePath("/evals/connect");
}

// ---- Owner only ----

/** Makes one invite link, shown once. Closed until 10K-2 has passed and paid out; two seats. */
export async function createInvite(_prev: { link?: string; error?: string }, form: FormData): Promise<{ link?: string; error?: string }> {
  await owner();
  if (!(await getGate()).open) return { error: "Invites open after 10K-2 passes and its first payout lands." };
  const label = String(form.get("label") ?? "").trim().slice(0, 40);
  if (!label) return { error: "Add a name." };
  const db = supabaseAdmin();
  const n = await db.from("evals_people").select("id", { count: "exact", head: true }).is("revoked_at", null);
  if (n.error || (n.count ?? 0) >= FAMILY_SEATS) return { error: `Both family seats are taken. Remove one first.` };
  const token = newToken();
  const ins = await db.from("evals_people").insert({ label, token_hash: hashToken(token) });
  if (ins.error) return { error: ins.error.message };
  revalidatePath("/evals/admin");
  return { link: `https://www.moonbag.ai/evals/join/${token}` };
}

export async function revokePerson(form: FormData) {
  await owner();
  // member_id is cleared so the same person can be invited again later.
  const db = supabaseAdmin(), id = Number(form.get("id"));
  const p = await db.from("evals_people").select("member_id").eq("id", id).maybeSingle();
  await db.from("evals_people").update({ revoked_at: new Date().toISOString(), member_id: null }).eq("id", id);
  if (p.data?.member_id) await db.from("evals_connections").delete().eq("member_id", p.data.member_id);
  revalidatePath("/evals", "layout");
}

export async function clearPause(form: FormData) {
  await owner();
  const key = String(form.get("key")), db = supabaseAdmin();
  const n = await db.from("prop_signals").select("signal_id", { count: "exact", head: true }).eq("strategy_key", key).eq("is_backtest", false).not("r_net", "is", null);
  if (n.error) throw new Error(n.error.message);
  await db.from("evals_strategy_pause").update({ cleared_at: new Date().toISOString(), cleared_n: n.count ?? 0 }).eq("strategy_key", key).eq("never", false);
  revalidatePath("/evals/admin");
}
