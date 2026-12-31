// Rate limits and the usage/cost log for the member agent, API and MCP link. Server only.
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Records one call if the member is under both caps. Returns the usage row id, or null when a cap is hit. */
export async function takeQuota(memberId: string, channel: "ask" | "api" | "mcp" | "evals", perMin: number, perDay: number): Promise<number | null> {
  const r = await supabaseAdmin().rpc("member_agent_take", { p_member: memberId, p_channel: channel, p_per_min: perMin, p_per_day: perDay });
  if (r.error) throw new Error(`member_agent_take: ${r.error.message}`);
  return r.data == null ? null : Number(r.data);
}

export async function logUsage(id: number, u: { tokensIn?: number; tokensOut?: number; cost?: number; ok: boolean }) {
  await supabaseAdmin().from("member_agent_usage")
    .update({ tokens_in: u.tokensIn ?? null, tokens_out: u.tokensOut ?? null, cost_usd: u.cost ?? null, ok: u.ok })
    .eq("id", id);
}

/** Questions used in the last 24 hours (for the "n left today" line). Failed calls don't count. */
export async function usedToday(memberId: string, channel: "ask" | "api" | "mcp") {
  const r = await supabaseAdmin().from("member_agent_usage").select("id", { count: "exact", head: true })
    .eq("member_id", memberId).eq("channel", channel).eq("ok", true).gt("created_at", new Date(Date.now() - 86_400_000).toISOString());
  return r.count ?? 0;
}
