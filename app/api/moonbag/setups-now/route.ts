import { json, withAgent } from "@/lib/moonbag/apiAuth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/moonbag/setups-now — CR-119 (Stavros 2026-12-01: "grok is first - it should always be able to pull setups
 * giving me anything that is setting up, with a ranking of top 3").
 * Live from the database at the moment of the call: the TOP 3 ranked setups (strategy edge x closeness to the level),
 * everything else live or setting up, and the trades in progress. Relay `text` word for word.
 */
export const GET = withAgent(["claude", "grok"], async () => {
  const db = supabaseAdmin();
  const [text, rows] = await Promise.all([
    db.rpc("mb_setups_now"),
    db.from("v_setups_ranked").select("rank, coin, side, entry, stop, tp, strategy, edge, n, win, stage, price, dist_pct, score, valid_until").order("rank"),
  ]);
  if (text.error) return json({ ok: false, error: text.error.message }, 500);
  return json({ ok: true, text: text.data as string, setups: rows.data ?? [] });
});
