// Feedback emails. Server only. Best-effort: a failed email never blocks the flow, and the item
// keeps notified_at empty so the daily job retries it.
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ownerEmails } from "@/lib/auth/owner";

const from = () => process.env.RESEND_FROM_EMAIL ?? "Moonbag.ai <hello@moonbag.ai>";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function shell(title: string, paragraphs: string[], cta?: { href: string; label: string }) {
  return `<!doctype html><html><body style="margin:0;padding:40px 16px;background:#000;font-family:Inter,Arial,sans-serif;color:#fff;">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f0f10;border:1px solid rgba(255,255,255,0.08);border-radius:16px;">
<tr><td style="padding:32px 36px 8px 36px;font-size:13px;letter-spacing:0.18em;text-transform:uppercase;color:#3EF3A2;font-weight:600;">moonbag.ai</td></tr>
<tr><td style="padding:8px 36px 0 36px;"><h1 style="margin:0 0 16px 0;font-size:24px;line-height:1.2;color:#fff;">${esc(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:rgba(255,255,255,0.75);">${esc(p)}</p>`).join("")}
${cta ? `<p style="margin:22px 0 0 0;"><a href="${cta.href}" style="display:inline-block;background:#3EF3A2;color:#000;font-weight:600;text-decoration:none;padding:12px 20px;border-radius:999px;">${esc(cta.label)}</a></p>` : ""}
</td></tr><tr><td style="padding:28px 36px 32px 36px;font-size:12px;color:rgba(255,255,255,0.35);">You get this because you sent feedback on moonbag.ai.</td></tr>
</table></td></tr></table></body></html>`;
}

async function send(to: string | string[], subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const { error } = await new Resend(key).emails.send({ from: from(), to, subject, html, text });
  if (error) { console.error("feedback email:", error.message); return false; }
  return true;
}

const SITE = "https://www.moonbag.ai";

/** Tells the member their request is live, then stamps notified_at. */
export async function notifyLive(id: number) {
  const db = supabaseAdmin();
  const r = await db.from("member_feedback").select("id,email,body,summary,owner_note,status,notified_at").eq("id", id).single();
  if (r.error || r.data.status !== "live" || r.data.notified_at || !r.data.email) return false;
  const asked = (r.data.summary as string | null) ?? (r.data.body as string).slice(0, 160);
  const note = (r.data.owner_note as string | null)?.trim();
  const paragraphs = [`You asked for: "${asked}"`, "It's now live on Moonbag. Thank you for helping build it."];
  if (note) paragraphs.splice(1, 0, note);
  const ok = await send(r.data.email as string, "Your Moonbag feedback is live",
    shell("You asked. It's live.", paragraphs, { href: `${SITE}/app`, label: "Open Moonbag" }),
    `${paragraphs.join("\n\n")}\n\n${SITE}/app`);
  if (ok) await db.from("member_feedback").update({ notified_at: new Date().toISOString() }).eq("id", id);
  return ok;
}

/** Daily digest to the owners: what's waiting for approve or skip. */
export async function sendOwnerDigest() {
  const r = await supabaseAdmin().from("member_feedback").select("kind,priority,summary").eq("status", "triaged")
    .order("created_at", { ascending: false }).limit(30);
  const rows = (r.data ?? []).filter((x) => x.kind !== "noise");
  const to = ownerEmails();
  if (rows.length === 0 || to.length === 0) return 0;
  const lines = rows.map((x) => `[${x.priority} ${x.kind}] ${x.summary}`);
  await send(to, `Moonbag feedback: ${rows.length} waiting for you`,
    shell(`${rows.length} feedback ${rows.length === 1 ? "item" : "items"} to review`, lines, { href: `${SITE}/app/feedback/review`, label: "Approve or skip" }),
    `${lines.join("\n")}\n\n${SITE}/app/feedback/review`);
  return rows.length;
}
