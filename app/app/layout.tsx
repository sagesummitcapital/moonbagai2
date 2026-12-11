import Link from "next/link";
import { ClerkProvider, UserButton } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { markSeen } from "./feedback/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moonbag", robots: { index: false, follow: false } };

// Member area shell. Pages are filled in phase 3; plan checks always go through getMember().
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const m = await getMember();
  // In-app note when a member's feedback went live (the email goes out too).
  const shipped = m
    ? (await supabaseAdmin().from("member_feedback").select("summary,body").eq("member_id", m.clerk_user_id)
        .eq("status", "live").is("seen_at", null).order("live_at", { ascending: false }).limit(3)).data ?? []
    : [];
  return (
    <ClerkProvider appearance={clerkAppearance} afterSignOutUrl="/">
      <div className="relative min-h-screen bg-black text-white">
        <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-black/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-[52px] max-w-3xl items-center justify-between gap-3 px-4">
            <Link href="/app" className="text-[15px] font-semibold tracking-tight">
              moonbag<span className="text-white/40">.ai</span>
            </Link>
            <div className="flex items-center gap-3">
              {m && m.tier !== "pro" && (
                <Link href="/app/account#pro" className="rounded-full bg-accent-green px-3.5 py-1.5 text-[13px] font-semibold text-black">Go Pro</Link>
              )}
              <UserButton />
            </div>
          </div>
          {/* Phone first: one scrollable row of tabs under the logo. */}
          <nav className="mx-auto flex max-w-3xl gap-5 overflow-x-auto px-4 pb-2 text-[14px] text-white/60">
            <Link href="/app" className="shrink-0 hover:text-white">Today</Link>
            <Link href="/app/levels" className="shrink-0 hover:text-white">Levels</Link>
            <Link href="/app/setups" className="shrink-0 hover:text-white">Setups</Link>
            <Link href="/app/scorecard" className="shrink-0 hover:text-white">Scorecard</Link>
            <Link href="/app/account" className="shrink-0 hover:text-white">Account</Link>
            <Link href="/app/feedback" className="shrink-0 hover:text-white">Feedback</Link>
            {m?.isOwner && <Link href="/dashboard" className="shrink-0 hover:text-white">Desk</Link>}
          </nav>
          {m?.tier === "free" && (
            <div className="border-t border-white/[0.06] bg-accent-green/[0.06] px-4 py-2 text-center text-[13px] text-white/75">
              Free BTC access: {m.freeDaysLeft} {m.freeDaysLeft === 1 ? "day" : "days"} left.{" "}
              <Link href="/app/account#pro" className="font-medium text-accent-green">Go Pro for every market</Link>
            </div>
          )}
          {shipped.length > 0 && (
            <form action={markSeen} className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-accent-green/[0.08] px-4 py-2 text-[13px]">
              <span>You asked, it&apos;s live: {shipped.map((s) => s.summary ?? s.body.slice(0, 60)).join(" · ")}</span>
              <button className="shrink-0 text-white/60 hover:text-white">Got it</button>
            </form>
          )}
        </header>
        <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
      </div>
    </ClerkProvider>
  );
}
