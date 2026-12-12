import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// The waitlist closed when public sign-up opened (launch phase 6a); nothing on the site posts here anymore.
// Retired in QA 2026-12-11: the old handler emailed a confirmation to any address it was given, so a bot could use
// it to send mail from moonbag.ai to strangers. sendWaitlist* in lib/email.ts are kept in case it ever comes back.
export function POST() {
  return NextResponse.json({ ok: false, error: "The waitlist is closed. Sign up free at https://www.moonbag.ai/sign-up" }, { status: 410 });
}
