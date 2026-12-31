// Called every 5 minutes by the database job evals_tick(), with the secret that job keeps. Sends new trade alerts.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { bearer } from "@/lib/agent/keys";
import { tickAll } from "@/lib/evals/connect";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const r = await supabaseAdmin().from("evals_tick_secret").select("secret").maybeSingle();
  const want = Buffer.from(String(r.data?.secret ?? "")), got = Buffer.from(bearer(req));
  if (want.length < 32 || want.length !== got.length || !timingSafeEqual(want, got)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(await tickAll());
}
