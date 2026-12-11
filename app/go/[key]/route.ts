// Partner link redirect: /go/<key>?p=<placement>. Logs one affiliate_clicks row, then sends the visitor on.
// Public on purpose (landing page links use it too); the member id is recorded when someone is signed in.
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { key: string } }) {
  const key = String(params.key ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
  const placement = (req.nextUrl.searchParams.get("p") ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || null;
  const db = supabaseAdmin();

  const link = await db.from("affiliate_links").select("url").eq("key", key).eq("active", true).maybeSingle();
  const url = link.data?.url as string | undefined;
  if (!url || !url.startsWith("https://")) return NextResponse.redirect(new URL("/", req.url));

  let memberId: string | null = null;
  try {
    memberId = (await auth()).userId ?? null;
  } catch {
    // Clerk not configured: log the click without a member.
  }
  await db.from("affiliate_clicks").insert({ key, member_id: memberId, placement });

  return NextResponse.redirect(url, 302);
}
