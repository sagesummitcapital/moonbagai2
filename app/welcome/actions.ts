"use server";
// Onboarding answers (spec §8). Only member-editable fields: never plan, status or billing.
import { redirect } from "next/navigation";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";

const VENUES = ["prop", "exchange", "ready"] as const;

async function update(fields: Record<string, unknown>) {
  const m = await getMember();
  if (!m) redirect("/sign-in");
  await supabaseAdmin().from("members")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("clerk_user_id", m.clerk_user_id);
}

export async function saveVenue(form: FormData) {
  const v = String(form.get("venue") ?? "");
  if ((VENUES as readonly string[]).includes(v)) await update({ venue_choice: v });
  redirect("/welcome?step=2");
}

export async function saveAccount(form: FormData) {
  const size = Number(String(form.get("account_size") ?? "").replace(/[$,\s]/g, ""));
  const risk = Number(form.get("risk_pct") ?? 1);
  await update({
    account_size: Number.isFinite(size) && size > 0 && size < 1e9 ? size : null,
    risk_pct: Number.isFinite(risk) && risk >= 0.1 && risk <= 5 ? risk : 1,
  });
  redirect("/welcome?step=4");
}

export async function saveAlerts(form: FormData) {
  await update({ alert_email: form.get("alert_email") === "on" });
  redirect("/welcome?step=done");
}

/** Last step, and every "skip setup": marks onboarding done and opens the app. */
export async function finishOnboarding() {
  await update({ onboarded_at: new Date().toISOString() });
  redirect("/app");
}
