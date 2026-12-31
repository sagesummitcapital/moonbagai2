// Each person's own AI connection for the prop-eval tool. Server only.
//   Private link: read-only, reaches only the key owner's account (app/api/evals/mcp).
//   Alerts: worked out every 5 minutes (app/api/evals/tick) and posted to the person's own Grok or other AI.
// Strategy names and keys never leave the server in either one.
import { createHash, randomBytes } from "node:crypto";
import { ownerEmails } from "@/lib/auth/owner";
import { API_LIMITS } from "@/lib/agent/config";
import { takeQuota } from "@/lib/agent/usage";
import { checkUrl } from "@/lib/agent/webhook";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { buildAlerts, planOf, type Alert } from "./engine";
import { getAccount, getGate, getOffers, getWatch, loadBook } from "./server";

export type Connection = { member_id: string; key_hash: string | null; hook_url: string | null; hook_key: string | null; last_used_at: string | null; last_sent_at: string | null; last_error: string | null };

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
export function newLinkKey() {
  const key = `mbe_${randomBytes(32).toString("base64url")}`;
  return { key, hash: hash(key) };
}

export async function getConnection(memberId: string): Promise<Connection | null> {
  const r = await supabaseAdmin().from("evals_connections").select("*").eq("member_id", memberId).maybeSingle();
  if (r.error) throw new Error(`evals connection: ${r.error.message}`);
  return r.data as Connection | null;
}

/** Same rule as getEvalAccess(), for calls with no signed-in user: the owner, or accepted family while the gate is open. */
async function stillAllowed(memberId: string): Promise<boolean> {
  const db = supabaseAdmin();
  const m = await db.from("members").select("email").eq("clerk_user_id", memberId).maybeSingle();
  if (m.data?.email && ownerEmails().includes(String(m.data.email).toLowerCase())) return true;
  const p = await db.from("evals_people").select("ack_at").eq("member_id", memberId).is("revoked_at", null).maybeSingle();
  return Boolean(p.data?.ack_at) && (await getGate()).open;
}

export async function authLink(key: string): Promise<{ ok: true; memberId: string } | { ok: false; status: 401 | 429; error: string }> {
  const no = { ok: false as const, status: 401 as const, error: "This link is not valid." };
  if (!/^mbe_[A-Za-z0-9_-]{43}$/.test(key)) return no;
  const db = supabaseAdmin();
  const c = await db.from("evals_connections").select("member_id").eq("key_hash", hash(key)).maybeSingle();
  if (c.error || !c.data || !(await stillAllowed(c.data.member_id))) return no;
  if ((await takeQuota(c.data.member_id, "mcp", API_LIMITS[0], API_LIMITS[1])) == null) return { ok: false, status: 429, error: "Too many calls. Try again shortly." };
  await db.from("evals_connections").update({ last_used_at: new Date().toISOString() }).eq("member_id", c.data.member_id);
  return { ok: true, memberId: c.data.member_id };
}

export const LINK_TOOLS = [
  { name: "my_account", description: "The person's own Breakout account: plan, balance, target, loss limits, room left today and what they need to do next." },
  { name: "my_trades", description: "The order to place now (exact size, stop and target), if there is one, plus their working and recent trades." },
  { name: "my_alerts", description: "Their trade alerts from the last 48 hours, newest first." },
] as const;

export async function runLinkTool(memberId: string, name: string): Promise<unknown> {
  if (!LINK_TOOLS.some((x) => x.name === name)) throw new Error(`Unknown tool: ${name}`);
  const acct = await getAccount(memberId), as_of = new Date().toISOString();
  if (!acct) return { as_of, message: "No Breakout account has been added yet. Add it at https://www.moonbag.ai/evals" };
  if (name === "my_alerts") {
    const r = await supabaseAdmin().from("evals_alerts").select("kind,text,trade,created_at").eq("account_id", acct.id)
      .gt("created_at", new Date(Date.now() - 48 * 3_600_000).toISOString()).order("created_at", { ascending: false }).limit(50);
    if (r.error) throw new Error("Alerts couldn't be read.");
    return { as_of, alerts: (r.data ?? []).map((x) => ({ at: x.created_at, kind: x.kind, text: x.text, trade: publicTrade(x.trade) })) };
  }
  const { state: s, cards } = await loadBook(acct);
  if (name === "my_account") {
    return {
      as_of, plan: planOf(acct).name, stage: acct.stage, status: s.status, note: s.reason, balance: s.balance, equity: s.equity,
      target: acct.stage === "evaluation" ? s.target : null, to_target: acct.stage === "evaluation" ? s.toTarget : null,
      daily_limit_at: s.dailyFloor, account_limit_at: s.floor, room_today: s.roomDay, room_total: s.roomFloor, at_risk_now: s.openWorst, new_day_starts: s.resetsAt,
      payout_ready: s.payoutReady, payout_share: s.payoutShare,
    };
  }
  const o = (await getOffers(acct, s, cards))[0];
  return {
    as_of, note: s.reason,
    place_now: o ? { coin: o.coin, side: o.side, limit: o.size.entry, qty: o.size.qty, stop: o.size.stop, target: o.size.tp, risk_usd: o.size.riskUsd, win_usd: o.size.winUsd, good_until: o.good_until, record: o.record } : null,
    trades: cards.filter((c) => c.status !== "skipped").slice(0, 20).map((c) => ({
      coin: c.coin, side: c.side, status: c.status, limit: c.entry, qty: c.filled_qty ?? c.qty, stop: c.stop, target: c.tp, good_until: c.good_until, closed_at: c.closed_at, result_usd: c.pnl,
    })),
  };
}

/** What a trade looks like outside the server: the internal signal id contains the strategy key, so it is dropped. */
function publicTrade(trade: unknown) {
  if (!trade || typeof trade !== "object") return null;
  const { signal_id: _private, ...rest } = trade as Record<string, unknown>;
  return rest;
}

/** Posts one alert to the person's AI. Returns null when it was accepted, or what went wrong. */
export async function postAlert(url: string, hookKey: string | null, a: { kind: string; text: string; trade?: unknown }): Promise<string | null> {
  let safe: string;
  try { safe = await checkUrl(url); } catch (e) { return e instanceof Error ? e.message : "That URL can't be used."; }
  try {
    const r = await fetch(safe, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", ...(hookKey ? { Authorization: `Bearer ${hookKey}` } : {}) },
      body: JSON.stringify({ event: "trade.alert", kind: a.kind, text: a.text, trade: publicTrade(a.trade), sent_at: new Date().toISOString(), app: "https://www.moonbag.ai/evals", note: "Suggestion only. You decide on and place every trade yourself." }),
    });
    return r.status >= 200 && r.status < 300 ? null : `Their server replied ${r.status}.`;
  } catch (e) {
    return e instanceof Error && e.name === "TimeoutError" ? "No reply within 5 seconds." : "Couldn't reach that URL.";
  }
}

const HOUR = 3_600_000;

/** Works out and sends one person's new alerts. */
async function tickOne(c: Connection): Promise<number> {
  if (!(await stillAllowed(c.member_id))) return 0;
  const acct = await getAccount(c.member_id);
  if (!acct || (acct.stage !== "evaluation" && acct.stage !== "funded")) return 0;
  const db = supabaseAdmin(), now = Date.now();
  const { state, cards } = await loadBook(acct, now);
  const past = await db.from("evals_alerts").select("key,trade").eq("account_id", acct.id).gt("created_at", new Date(now - 14 * 24 * HOUR).toISOString());
  if (past.error) throw new Error(past.error.message);
  const placed = new Map<string, { signal_id: string; coin: string; good_until: string }>();
  for (const p of past.data ?? []) if (String(p.key).startsWith("place:") && p.trade) placed.set(p.trade.signal_id, p.trade);
  const sent = [...placed.values()];
  const [offers, watch] = await Promise.all([getOffers(acct, state, cards), getWatch(cards, sent.map((s) => s.signal_id))]);
  const known = new Set((past.data ?? []).map((p) => p.key));
  const fresh: Alert[] = buildAlerts(acct, state, cards, offers[0] ?? null, sent, watch, now).filter((a) => !known.has(a.key));
  for (const a of fresh) {
    const ins = await db.from("evals_alerts").insert({ account_id: acct.id, key: a.key, kind: a.kind, text: a.text, trade: a.trade ?? null });
    if (ins.error && ins.error.code !== "23505") throw new Error(ins.error.message); // 23505: another run already added it
  }
  if (!c.hook_url) return 0;
  // Up to three tries, and never an old one: a late "place" is worse than none.
  const due = await db.from("evals_alerts").select("id,kind,text,trade,attempts").eq("account_id", acct.id).is("delivered_at", null).lt("attempts", 3)
    .gt("created_at", new Date(now - HOUR / 2).toISOString()).order("created_at").limit(10);
  if (due.error) throw new Error(due.error.message);
  let n = 0;
  for (const a of due.data ?? []) {
    const mine = await db.from("evals_alerts").update({ attempts: a.attempts + 1 }).eq("id", a.id).eq("attempts", a.attempts).select("id");
    if (!mine.data?.length) continue;
    const bad = await postAlert(c.hook_url, c.hook_key, a), at = new Date().toISOString();
    if (!bad) { n++; await db.from("evals_alerts").update({ delivered_at: at }).eq("id", a.id); }
    await db.from("evals_connections").update(bad ? { last_error: bad } : { last_sent_at: at, last_error: null }).eq("member_id", c.member_id);
  }
  return n;
}

export async function tickAll(): Promise<{ people: number; sent: number; failed: number }> {
  const r = await supabaseAdmin().from("evals_connections").select("*");
  if (r.error) throw new Error(r.error.message);
  const all = await Promise.allSettled(((r.data ?? []) as Connection[]).map(tickOne));
  for (const x of all) if (x.status === "rejected") console.error("evals tick:", x.reason instanceof Error ? x.reason.message : x.reason);
  return { people: all.length, sent: all.reduce((s, x) => s + (x.status === "fulfilled" ? x.value : 0), 0), failed: all.filter((x) => x.status === "rejected").length };
}
