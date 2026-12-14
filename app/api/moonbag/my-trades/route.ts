// GET /api/moonbag/my-trades?days=30 — Stavros's own trades in the tracker flow (2026-12-14):
// setup (his limits not filled yet) → active (open trades: now %, profit %, drawdown %, R now, $ now) / invalidated
// (limits cancelled or expired unfilled) → closed (R, $ net of fees, closed / profit / drawdown %). BloFin + prop (Breakout).
// Read-only. Claude or Grok key (Authorization: Bearer <key>). Same data as the Trade tracker page.
import { json, withAgent } from "@/lib/moonbag/apiAuth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export const GET = withAgent(["claude", "grok"], async (req) => {
  const raw = Number(new URL(req.url).searchParams.get("days") ?? 30);
  const days = Number.isFinite(raw) ? Math.max(1, Math.min(365, Math.round(raw))) : 30;
  const { data, error } = await supabaseAdmin().rpc("mb_my_trade_flow", { p_days: days });
  if (error) throw new Error(error.message);
  return json({ ok: true, ...(data as object) });
});
