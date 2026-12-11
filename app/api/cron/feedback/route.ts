// Daily feedback job (Vercel Cron, vercel.json): triage anything missed, retry live emails that failed,
// then email the owners a digest of what's waiting. Protected by CRON_SECRET.
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { triagePending } from "@/lib/feedback/triage";
import { notifyLive, sendOwnerDigest } from "@/lib/feedback/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const triaged = await triagePending();
  const pending = await supabaseAdmin().from("member_feedback").select("id").eq("status", "live").is("notified_at", null).limit(50);
  let emailed = 0;
  for (const r of pending.data ?? []) if (await notifyLive(r.id as number)) emailed++;
  const digest = await sendOwnerDigest();
  return NextResponse.json({ triaged, emailed, digest });
}
