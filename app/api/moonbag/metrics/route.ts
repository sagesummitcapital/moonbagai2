// GET /api/moonbag/metrics?days=7 — growth metrics for the weekly conversion scoreboard (journal #1621).
// Read-only. Claude or Grok key (Authorization: Bearer <key>). Moonbag members only; owners excluded.
// Real data only: anything not tracked yet is null. Field definitions ride along in `definitions`.
import { json, withAgent } from "@/lib/moonbag/apiAuth";
import { getGrowthMetrics } from "@/lib/moonbag/growth";

export const dynamic = "force-dynamic";

export const GET = withAgent(["claude", "grok"], async (req) => {
  const raw = Number(new URL(req.url).searchParams.get("days") ?? 7);
  const days = Number.isFinite(raw) ? Math.max(1, Math.min(365, Math.round(raw))) : 7;
  const metrics = await getGrowthMetrics(days);
  return json({ ok: true, ...metrics });
});
