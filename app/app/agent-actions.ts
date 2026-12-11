"use server";
// Ask Moonbag + agent connections (keys, webhook). Plan checks go through getMember(); the tier is never
// taken from the browser. Keys and the webhook secret are returned once and stored hashed / server-side.
import { revalidatePath } from "next/cache";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { askMoonbag, type Turn } from "@/lib/agent/ask";
import { ASK_LIMITS } from "@/lib/agent/config";
import { logUsage, takeQuota, usedToday } from "@/lib/agent/usage";
import { MAX_KEYS, newKey } from "@/lib/agent/keys";
import { checkUrl, newSecret, sendTest } from "@/lib/agent/webhook";

export type AskReply = { ok: true; answer: string; left: number } | { ok: false; error: string; left?: number };

export async function ask(question: string, history: Turn[]): Promise<AskReply> {
  const m = await getMember();
  if (!m) return { ok: false, error: "Sign in again to ask." };
  if (typeof question !== "string" || !Array.isArray(history)) return { ok: false, error: "Bad request." };
  if (!question.trim()) return { ok: false, error: "Type a question first." };
  // Not configured: say so without using up a question.
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "Ask Moonbag is not switched on yet." };
  const [perMin, perDay] = ASK_LIMITS[m.tier];
  const id = await takeQuota(m.clerk_user_id, "ask", perMin, perDay);
  if (id == null) {
    const used = await usedToday(m.clerk_user_id, "ask");
    return used >= perDay
      ? { ok: false, error: m.tier === "pro" ? `That's all ${perDay} questions for today. More tomorrow.` : `That's your ${perDay} free questions for today. Pro gets ${ASK_LIMITS.pro[1]} a day.`, left: 0 }
      : { ok: false, error: "Slow down a little: try again in a minute." };
  }
  const r = await askMoonbag({ tier: m.tier, since: m.created_at }, question, history.slice(-16));
  await logUsage(id, r.ok ? { tokensIn: r.tokensIn, tokensOut: r.tokensOut, cost: r.cost, ok: true } : { ok: false });
  const left = Math.max(0, perDay - (await usedToday(m.clerk_user_id, "ask")));
  return r.ok ? { ok: true, answer: r.answer, left } : { ok: false, error: r.error, left };
}

async function proMember() {
  const m = await getMember();
  if (!m || m.tier !== "pro") throw new Error("Agent connections are part of Pro.");
  return m;
}

export type Once = { ok: true; value: string } | { ok: false; error: string };

export async function createKey(name: string): Promise<Once> {
  try {
    const m = await proMember();
    const db = supabaseAdmin();
    const live = await db.from("member_api_keys").select("id", { count: "exact", head: true }).eq("member_id", m.clerk_user_id).is("revoked_at", null);
    if ((live.count ?? 0) >= MAX_KEYS) return { ok: false, error: `You can have ${MAX_KEYS} keys. Revoke one first.` };
    const k = newKey();
    const ins = await db.from("member_api_keys").insert({
      member_id: m.clerk_user_id, name: String(name ?? "").trim().slice(0, 40) || "My agent", key_hash: k.hash, prefix: k.prefix,
    });
    if (ins.error) return { ok: false, error: "Couldn't create the key. Try again." };
    revalidatePath("/app/account");
    return { ok: true, value: k.key };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't create the key." };
  }
}

export async function revokeKey(form: FormData) {
  const m = await getMember();
  if (!m) return;
  await supabaseAdmin().from("member_api_keys").update({ revoked_at: new Date().toISOString() })
    .eq("id", Number(form.get("id"))).eq("member_id", m.clerk_user_id).is("revoked_at", null);
  revalidatePath("/app/account");
}

export async function saveWebhook(url: string): Promise<Once> {
  try {
    const m = await proMember();
    const clean = await checkUrl(String(url ?? ""));
    const secret = newSecret();
    const now = new Date().toISOString();
    const r = await supabaseAdmin().from("member_webhooks").upsert(
      { member_id: m.clerk_user_id, url: clean, secret, enabled: true, is_owner: m.isOwner, created_at: now, updated_at: now },
      { onConflict: "member_id" },
    );
    if (r.error) return { ok: false, error: "Couldn't save the webhook. Try again." };
    revalidatePath("/app/account");
    return { ok: true, value: secret };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save the webhook." };
  }
}

export async function deleteWebhook() {
  const m = await getMember();
  if (!m) return;
  await supabaseAdmin().from("member_webhooks").delete().eq("member_id", m.clerk_user_id);
  revalidatePath("/app/account");
}

export async function testWebhook(): Promise<{ ok: boolean; message: string }> {
  try {
    const m = await proMember();
    const w = await supabaseAdmin().from("member_webhooks").select("url,secret").eq("member_id", m.clerk_user_id).maybeSingle();
    if (!w.data) return { ok: false, message: "Save a webhook URL first." };
    const r = await sendTest(w.data.url, w.data.secret);
    return r.ok ? { ok: true, message: `Sent. Your endpoint replied ${r.status}.` } : { ok: false, message: r.error ?? `Your endpoint replied ${r.status}.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Test failed." };
  }
}
