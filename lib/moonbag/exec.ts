import { createHmac, randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addToBook, bracketProblem, limitsFrom, preTradeCheck, sizeOrder, type Book, type RiskConfig } from "./portfolio-risk";

/**
 * BLOFIN EXECUTION BRIDGE (CR-101, Stavros 2026-11-26 in Cowork: "Build and go live").
 * Takes trades from Moonbag's LIVE, gate-passed prop-engine strategies (v_exec_queue) and places them on his PERSONAL BloFin account:
 * a limit order at the signal's entry with the stop-loss and 2R take-profit attached to the order.
 *
 * Safety:
 *  - Only BloFin. There is no code path to Breakout / prop accounts, and his own plans (my_plans) are never auto-traded.
 *  - LIVE needs BOTH: a trade-enabled key in Vercel (BLOFIN_TRADE_API_* or, as Stavros set up 11/26, the existing BLOFIN_API_* key with Trade added —
 *    never a key with withdraw permission) AND BLOFIN_LIVE=true. Anything missing → the order is recorded as PAPER, nothing is sent.
 *  - His BloFin rules are checked before every order: 1% risk (BLOFIN_RISK_PCT, capped at 2%), stop for the day after −2% or two losses,
 *    one trade per coin, leverage capped so liquidation sits well beyond the stop.
 *  - Portfolio limits (2026-12-13, lib/moonbag/portfolio-risk.ts): from risk_config under hard ceilings — combined open risk ≤ 6%,
 *    ≤ 3 trades, ≤ 2 on one side (crypto moves together), halt when equity falls drawdown_stop_pct below its 30-day peak.
 *  - v_exec_queue only lists strategies the owner approved for real money (prop_strategies.exec_approved).
 *  - Each signal is handled once (exec_orders.signal_id is the primary key).
 * CR-107 (Stavros 11/29: "make it live - use it with blofin"): the limit-ladder strategy places RESTING limits (valid 5 days);
 * the bridge cancels any that expire or run to target unfilled. A resting order keeps its coin busy and counts toward open risk.
 * Fills, partials and closes come back through the existing read-only BloFin sync (blofin_* tables, v_blofin_reconcile).
 */
const BASE = "https://openapi.blofin.com";
const env = (n: string) => (process.env[n] ?? "").trim().replace(/^["']|["']$/g, "").trim();
/** Trade key: BLOFIN_TRADE_* if set, otherwise the existing BLOFIN_API_* key (Stavros 11/26: "i added trade permission to existing blofin api"). */
const key = (part: "KEY" | "SECRET" | "PASSPHRASE") => env(`BLOFIN_TRADE_API_${part}`) || env(`BLOFIN_API_${part === "KEY" ? "KEY" : part}`);

export function tradeKeyConfigured() {
  return Boolean(key("KEY") && key("SECRET") && key("PASSPHRASE"));
}
export function liveOn() {
  return env("BLOFIN_LIVE").toLowerCase() === "true" && tradeKeyConfigured();
}

function sign(prehash: string, secret: string) {
  const hex = createHmac("sha256", secret).update(prehash).digest("hex");
  return Buffer.from(hex, "utf8").toString("base64");
}

async function call(method: "GET" | "POST", path: string, body?: Record<string, unknown>, auth = true) {
  const payload = body ? JSON.stringify(body) : "";
  const headers: Record<string, string> = { "Content-Type": "application/json", "User-Agent": "moonbag.ai exec bridge" };
  if (auth) {
    const ts = String(Date.now());
    const nonce = randomUUID();
    headers["ACCESS-KEY"] = key("KEY");
    headers["ACCESS-PASSPHRASE"] = key("PASSPHRASE");
    headers["ACCESS-TIMESTAMP"] = ts;
    headers["ACCESS-NONCE"] = nonce;
    headers["ACCESS-SIGN"] = sign(path + method + ts + nonce + payload, key("SECRET"));
  }
  const res = await fetch(BASE + path, { method, headers, body: payload || undefined, cache: "no-store" });
  const json = (await res.json().catch(() => null)) as { code?: string; msg?: string; data?: unknown } | null;
  if (!res.ok || !json || String(json.code) !== "0") throw new Error(`BloFin ${path}: ${res.status} ${json?.msg ?? "no body"}`);
  return json.data;
}

type Inst = { instId: string; contractValue: string; lotSize: string; minSize: string; tickSize: string; maxLeverage: string };
async function instrument(instId: string): Promise<Inst | null> {
  const d = (await call("GET", `/api/v1/market/instruments?instId=${encodeURIComponent(instId)}`, undefined, false)) as Inst[];
  return Array.isArray(d) && d[0] ? d[0] : null;
}

const decimals = (step: string) => (step.includes(".") ? step.split(".")[1].replace(/0+$/, "").length : 0);
const roundTo = (x: number, step: number) => Math.round(x / step) * step;

type Q = { signal_id: string; strategy_key: string; coin: string; side: "long" | "short"; entry: number; stop: number; tp: number; strategy_name: string };
type Ctx = {
  equity: number | null; equity_at: string | null; day_pnl: number; day_losses: number; open_coins: string[]; open_risk_usd: number; pending_live_coins: string[];
  peak_equity_30d?: number | null; open_sides?: { long?: number; short?: number } | null;
};

export async function runBridge() {
  const db = supabaseAdmin();
  const live = liveOn();
  const { data: queue, error } = await db.from("v_exec_queue").select("*");
  if (error) throw new Error(error.message);
  const ctxRes = await db.rpc("mb_exec_context");
  if (ctxRes.error) throw new Error(ctxRes.error.message);
  const ctx = ctxRes.data as Ctx;
  const cfgRes = await db.from("risk_config").select("max_open_risk_pct, max_open_positions, daily_loss_stop_pct, losing_streak_len, drawdown_stop_pct").eq("venue", "blofin").maybeSingle();
  const lim = limitsFrom((cfgRes.data ?? null) as RiskConfig | null, env("BLOFIN_RISK_PCT"));
  const riskPct = lim.riskPct;
  const out: Record<string, unknown>[] = [];
  const equity = Number(ctx.equity ?? 0);
  const book: Book = {
    equity,
    peakEquity: ctx.peak_equity_30d == null ? null : Number(ctx.peak_equity_30d),
    dayPnl: Number(ctx.day_pnl ?? 0),
    dayLosses: Number(ctx.day_losses ?? 0),
    busyCoins: new Set<string>([...(ctx.open_coins ?? []), ...(ctx.pending_live_coins ?? [])]),
    sides: { long: Number(ctx.open_sides?.long ?? 0), short: Number(ctx.open_sides?.short ?? 0) },
    openRiskUsd: Number(ctx.open_risk_usd ?? 0),
  };

  for (const q of (queue ?? []) as Q[]) {
    const entry = Number(q.entry), stop = Number(q.stop), tp = Number(q.tp);
    const instId = `${q.coin}-USDT`;
    const base = { signal_id: q.signal_id, coin: q.coin, side: q.side, inst_id: instId, entry, stop, tp, equity, risk_pct: riskPct, mode: live ? "live" : "paper" };
    // claim the signal first so it is never sent twice
    const claim = await db.from("exec_orders").insert({ ...base, status: "sending" });
    if (claim.error) {
      // retry only an order BloFin rejected for a key/setup problem (v_exec_queue lists those); anything else was already handled
      const retry = await db.from("exec_orders").update({ ...base, status: "sending", updated_at: new Date().toISOString() })
        .eq("signal_id", q.signal_id).eq("status", "error").select("signal_id");
      if (retry.error || !retry.data?.length) continue;
    }
    const done = async (patch: Record<string, unknown>) => {
      await db.from("exec_orders").update({ ...patch, updated_at: new Date().toISOString() }).eq("signal_id", q.signal_id);
      out.push({ signal_id: q.signal_id, ...patch });
    };
    try {
      // his rules + portfolio limits (lib/moonbag/portfolio-risk.ts, unit-tested)
      const skip = bracketProblem(q.side, entry, stop, tp) ?? preTradeCheck(book, lim, q.coin, q.side);
      if (skip) { await done({ status: "skipped", reason: skip }); continue; }

      const inst = await instrument(instId);
      if (!inst) { await done({ status: "skipped", reason: `${instId} not listed on BloFin` }); continue; }
      const tick = Number(inst.tickSize);
      const sz = sizeOrder(equity, riskPct, entry, stop, {
        contractValue: Number(inst.contractValue), lotSize: Number(inst.lotSize), minSize: Number(inst.minSize), maxLeverage: Number(inst.maxLeverage),
      });
      if (!sz.ok) { await done({ status: "skipped", reason: `${q.coin}: ${sz.reason}` }); continue; }
      const { riskUsd, contracts, leverage } = sz;
      const px = (x: number) => roundTo(x, tick).toFixed(decimals(inst.tickSize));
      const order = {
        instId, marginMode: "isolated", positionSide: "net", side: q.side === "long" ? "buy" : "sell", orderType: "limit",
        price: px(entry), size: contracts.toFixed(decimals(inst.lotSize)),
        tpTriggerPrice: px(tp), tpOrderPrice: "-1", slTriggerPrice: px(stop), slOrderPrice: "-1",
        clientOrderId: q.signal_id.replace(/[^A-Za-z0-9]/g, "").slice(-32),
      };
      const sizing = { risk_usd: Number(riskUsd.toFixed(2)), contracts, leverage };
      if (!live) { await done({ status: "paper", ...sizing, reason: "paper: live switch off", response: { order } }); addToBook(book, q.coin, q.side, riskUsd); continue; }
      await call("POST", "/api/v1/account/set-leverage", { instId, leverage: String(leverage), marginMode: "isolated" });
      const res = (await call("POST", "/api/v1/trade/order", order)) as { orderId?: string }[] | { orderId?: string };
      const orderId = Array.isArray(res) ? res[0]?.orderId : res?.orderId;
      await done({ status: "placed", ...sizing, blofin_order_id: orderId ?? null, reason: `${q.strategy_name}`, response: { order, res } });
      addToBook(book, q.coin, q.side, riskUsd);
    } catch (e) {
      await done({ status: "error", reason: e instanceof Error ? e.message.slice(0, 300) : "unknown error" });
    }
  }
  // CR-107: cancel resting limits whose window ended or that ran to target without filling (v_exec_cancel).
  const cancelled: Record<string, unknown>[] = [];
  if (live) {
    const { data: stale } = await db.from("v_exec_cancel").select("signal_id, inst_id, blofin_order_id, signal_status");
    for (const s of (stale ?? []) as { signal_id: string; inst_id: string; blofin_order_id: string; signal_status: string }[]) {
      try {
        await call("POST", "/api/v1/trade/cancel-order", { instId: s.inst_id, orderId: s.blofin_order_id });
        await db.from("exec_orders").update({ status: "cancelled", reason: `cancelled unfilled: ${s.signal_status}`, updated_at: new Date().toISOString() }).eq("signal_id", s.signal_id);
        cancelled.push({ signal_id: s.signal_id, status: "cancelled" });
      } catch (e) {
        // already filled or already gone on BloFin: stop retrying; the BloFin sync records any position
        await db.from("exec_orders").update({ status: "closed_out", reason: `cancel refused (${e instanceof Error ? e.message.slice(0, 120) : "error"}) — filled or already gone`, updated_at: new Date().toISOString() }).eq("signal_id", s.signal_id);
        cancelled.push({ signal_id: s.signal_id, status: "closed_out" });
      }
    }
  }
  return { live, trade_key: tradeKeyConfigured(), risk_pct: riskPct, handled: out, cancelled };
}
