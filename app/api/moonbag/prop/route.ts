import { withAgent, json, readJson, requireFields, BadRequest } from "@/lib/moonbag/apiAuth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getPlanState } from "@/lib/moonbag/propPlan";
import { getPropData, propText, GROK_PROP_PLAYBOOK, getPropToday, getHourlySwing, todayLine, swingLine, getPropCaps, getPreTrade, preTradeLine } from "@/lib/moonbag/prop";

export const dynamic = "force-dynamic";

/**
 * PROP FIRM ACCOUNTS (CR-56, approved by Stavros 11/4). A separate book from BloFin.
 * GET  ?account_id=BRK-PRO-10K-1 (optional)  → status text (incl. what his BloFin record says) + `playbook` (Grok's fixed handling rules)
 *      + accounts, daily log, trades with firm flags, prop journal notes, edge
 *      + `today` (trades/losses today, room in $ and R at 0.5%/1%). Add ?coin=BTC,ETH[&side=long|short] for `swing` (1h ATR(14), 1.5× ATR
 *      minimum stop) and `pre_trade` (CR-57: per-coin firm leverage cap, open BloFin position that would make it a cross-account hedge).
 * POST {action:"snapshot", account_id, balance, equity?, note?}  → record the balance/equity Stavros reads off the firm dashboard
 * POST {action:"payout", account_id, gross, requested_at?, note?}  → log a payout he requested (gross leaves the balance; net = his split)
 * POST {action:"payout_paid", account_id, payout_id}  → the money arrived; counts on the ROI scoreboard
 * POST {action:"stage", account_id, stage, new_account_id?}  (Claude only, after Stavros confirms in chat) → evaluation | passed | funded | breached | closed
 *      funded (CR-169): marks the eval passed and opens a separate funded account (default id "<eval>-F")
 * Trades go through POST /trades with venue "breakout" and prop_account_id.
 */
export const GET = withAgent(["claude", "grok"], async (req) => {
  const q = new URL(req.url).searchParams;
  const id = q.get("account_id")?.trim() || undefined;
  const coins = (q.get("coin") ?? "").split(",").map((c) => c.trim()).filter(Boolean);
  const sideQ = (q.get("side") ?? "").toLowerCase();
  const side = sideQ === "long" || sideQ === "short" ? sideQ : null;
  const d = await getPropData(id);
  const [today, swing, caps] = await Promise.all([
    Promise.all(d.accounts.map(getPropToday)),
    coins.length ? getHourlySwing(coins) : Promise.resolve([]),
    Promise.all(d.accounts.map((a) => getPropCaps(a.account_id))),
  ]);
  const pre = coins.length && d.accounts.length ? await getPreTrade(d.accounts[0].account_id, coins, side, caps[0]) : [];
  const plans = await Promise.all(d.accounts.map((a) => getPlanState(a.account_id).catch(() => null)));
  const planLine = (p: Awaited<ReturnType<typeof getPlanState>> | null) =>
    !p ? "" : p.status === "OPEN" ? `PROP PLAN — OPEN: next trade risks up to $${p.allowed_risk}; ${p.trades_left} trade(s), ${p.losses_left} loss(es) left today. Run GET /prop/check before the trade.` : `PROP PLAN — ${p.status}: ${p.locks.join("; ")}.`;
  const text = d.accounts.length
    ? d.accounts.map((a, i) => [planLine(plans[i]), propText(a, d.trades, d.edge, caps[i]), todayLine(today[i])].filter(Boolean).join("\n")).join("\n\n")
      + (pre.length ? "\n\nPRE-TRADE CHECK\n" + pre.map(preTradeLine).join("\n") : "")
      + (swing.length ? "\n\nSTOP CHECK (1h, heads-up only)\n" + swing.map(swingLine).join("\n") : "")
    : "No prop accounts on file.";
  const withRoi = d.roi ? `${d.roi.text}\n\n${text}` : text;
  return json({ ok: true, text: withRoi, plan: plans, playbook: GROK_PROP_PLAYBOOK, today, swing, pre_trade: pre, caps, ...d });
});

const STAGES = ["evaluation", "passed", "funded", "breached", "closed"];

export const POST = withAgent(["claude", "grok"], async (req, agent) => {
  const body = await readJson(req);
  requireFields(body, ["action", "account_id"]);
  const db = supabaseAdmin();
  const account_id = String(body.account_id);
  const acct = await db.from("prop_accounts").select("account_id, stage").eq("account_id", account_id).maybeSingle();
  if (acct.error) throw new BadRequest(acct.error.message);
  if (!acct.data) throw new BadRequest(`Unknown prop account ${account_id}.`);

  if (body.action === "snapshot") {
    requireFields(body, ["balance"]);
    const balance = Number(body.balance);
    const equity = body.equity == null ? balance : Number(body.equity);
    if (!(balance > 0) || !(equity > 0)) throw new BadRequest("balance and equity must be positive numbers.");
    const r = await db.from("prop_snapshots")
      .insert({ account_id, balance, equity, source: agent, note: body.note ? String(body.note).slice(0, 500) : null })
      .select().single();
    if (r.error) throw new BadRequest(r.error.message);
    const d = await getPropData(account_id);
    return json({ ok: true, snapshot: r.data, text: d.accounts[0] ? propText(d.accounts[0], d.trades) : "" }, 201);
  }

  if (body.action === "payout") {
    requireFields(body, ["gross"]);
    const gross = Number(body.gross);
    if (!(gross > 0)) throw new BadRequest("gross must be a positive number.");
    const at = body.requested_at == null ? new Date() : new Date(String(body.requested_at));
    if (Number.isNaN(at.getTime())) throw new BadRequest("requested_at must be a date and time.");
    const r = await db.rpc("mb_prop_payout", { p_account: account_id, p_gross: gross, p_source: agent, p_note: body.note ? String(body.note) : null, p_at: at.toISOString() });
    if (r.error) throw new BadRequest(r.error.message);
    const roi = await db.rpc("mb_prop_roi");
    return json({ ok: true, payout: r.data, text: (roi.data as { text?: string } | null)?.text ?? "" }, 201);
  }

  if (body.action === "payout_paid") {
    requireFields(body, ["payout_id"]);
    const own = await db.from("prop_payouts").select("id").eq("id", Number(body.payout_id)).eq("account_id", account_id).maybeSingle();
    if (own.error) throw new BadRequest(own.error.message);
    if (!own.data) throw new BadRequest(`No payout ${body.payout_id} on ${account_id}.`);
    const r = await db.rpc("mb_prop_payout_paid", { p_id: own.data.id });
    if (r.error) throw new BadRequest(r.error.message);
    const roi = await db.rpc("mb_prop_roi");
    return json({ ok: true, payout: r.data, text: (roi.data as { text?: string } | null)?.text ?? "" });
  }

  if (body.action === "stage") {
    if (agent !== "claude") throw new BadRequest("Stage changes are Claude-only, after Stavros confirms in chat.");
    const stage = String(body.stage ?? "");
    if (!STAGES.includes(stage)) throw new BadRequest(`stage must be one of ${STAGES.join(", ")}.`);
    if (stage === "funded") {
      const f = await db.rpc("mb_prop_fund", { p_eval: account_id, p_new_id: body.new_account_id ? String(body.new_account_id) : null });
      if (f.error) throw new BadRequest(f.error.message);
      return json({ ok: true, ...(f.data as Record<string, unknown>) });
    }
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { stage };
    if (stage === "breached" || stage === "closed") patch.closed_at = now;
    const r = await db.from("prop_accounts").update(patch).eq("account_id", account_id).select().single();
    if (r.error) throw new BadRequest(r.error.message);
    return json({ ok: true, account: r.data });
  }

  throw new BadRequest('action must be "snapshot", "payout", "payout_paid" or "stage".');
});
