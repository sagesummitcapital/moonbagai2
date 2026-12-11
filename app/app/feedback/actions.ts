"use server";
// Feedback actions. Members can only add notes and mark their own "live" notes as seen.
// Only owners can approve, skip or mark live; the live email goes out automatically.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { triageFeedback } from "@/lib/feedback/triage";
import { notifyLive } from "@/lib/feedback/notify";

export async function sendFeedback(form: FormData) {
  const m = await getMember();
  if (!m) redirect("/sign-in");
  const body = String(form.get("body") ?? "").trim().slice(0, 2000);
  const page = String(form.get("page") ?? "").replace(/[^a-zA-Z0-9/_?=&.-]/g, "").slice(0, 120) || null;
  if (body.length < 3) redirect("/app/feedback?error=short");

  // Light rate limit: 10 notes per member per day.
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const recent = await supabaseAdmin().from("member_feedback").select("id", { count: "exact", head: true })
    .eq("member_id", m.clerk_user_id).gte("created_at", since);
  if ((recent.count ?? 0) >= 10) redirect("/app/feedback?error=limit");

  const ins = await supabaseAdmin().from("member_feedback")
    .insert({ member_id: m.clerk_user_id, email: m.email, page, body }).select("id").single();
  if (!ins.error) await triageFeedback(ins.data.id as number); // triage right away; the daily job catches misses
  revalidatePath("/app/feedback");
  redirect("/app/feedback?sent=1");
}

async function owner() {
  const m = await getMember();
  if (!m?.isOwner) throw new Error("owners only");
  return m;
}

export async function decideFeedback(form: FormData) {
  await owner();
  const id = Number(form.get("id"));
  const decision = String(form.get("decision"));
  const note = String(form.get("owner_note") ?? "").trim().slice(0, 500) || null;
  const now = new Date().toISOString();
  const db = supabaseAdmin();
  if (decision === "approve") await db.from("member_feedback").update({ status: "approved", decided_at: now, owner_note: note }).eq("id", id);
  if (decision === "skip") await db.from("member_feedback").update({ status: "skipped", decided_at: now, owner_note: note }).eq("id", id);
  if (decision === "live") {
    await db.from("member_feedback").update({ status: "live", live_at: now, ...(note ? { owner_note: note } : {}) }).eq("id", id);
    await notifyLive(id);
  }
  revalidatePath("/app/feedback/review");
}

export async function markSeen() {
  const m = await getMember();
  if (!m) return;
  await supabaseAdmin().from("member_feedback").update({ seen_at: new Date().toISOString() })
    .eq("member_id", m.clerk_user_id).eq("status", "live").is("seen_at", null);
  revalidatePath("/app", "layout");
}
