"use server";
// Member-editable settings. Never plan, status or billing fields: those belong to the Stripe webhook.
import { revalidatePath } from "next/cache";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";

const VENUES = ["prop", "exchange", "ready"];

/** Quick start on Today, step 1 (CR-175). */
export async function saveVenue(form: FormData) {
  const m = await getMember();
  const venue = String(form.get("venue") ?? "");
  if (!m || !VENUES.includes(venue)) return;
  await supabaseAdmin().from("members").update({ venue_choice: venue, updated_at: new Date().toISOString() })
    .eq("clerk_user_id", m.clerk_user_id);
  revalidatePath("/app");
}

/** Quick start finished or hidden: it doesn't come back. */
export async function finishOnboarding() {
  const m = await getMember();
  if (!m) return;
  const now = new Date().toISOString();
  await supabaseAdmin().from("members").update({ onboarded_at: now, updated_at: now }).eq("clerk_user_id", m.clerk_user_id);
  revalidatePath("/app");
}

// Sizing and alerts are Pro: the page locks the fields, and these check again (CR-175).
export async function saveSizing(form: FormData) {
  const m = await getMember();
  if (!m || m.tier !== "pro") return;
  const size = Number(String(form.get("account_size") ?? "").replace(/[$,\s]/g, ""));
  const risk = Number(form.get("risk_pct") ?? 1);
  await supabaseAdmin().from("members").update({
    account_size: Number.isFinite(size) && size > 0 && size < 1e9 ? size : null,
    risk_pct: Number.isFinite(risk) && risk >= 0.1 && risk <= 5 ? risk : 1,
    updated_at: new Date().toISOString(),
  }).eq("clerk_user_id", m.clerk_user_id);
  revalidatePath("/app", "layout");
}

export async function saveAlertPref(form: FormData) {
  const m = await getMember();
  if (!m || m.tier !== "pro") return;
  await supabaseAdmin().from("members").update({
    alert_email: form.get("alert_email") === "on",
    updated_at: new Date().toISOString(),
  }).eq("clerk_user_id", m.clerk_user_id);
  revalidatePath("/app/account");
}
