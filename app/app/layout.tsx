import Link from "next/link";
import { ClerkProvider, UserButton } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Logo } from "@/app/components/Logo";
import { endDate } from "@/lib/billing/plan";
import { BottomTabs, TopTabs } from "./_components/MemberNav";
import { markSeen } from "./feedback/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "moonbag.ai", robots: { index: false, follow: false } };

// Member area shell. Phone first: logo and account up top, six tabs at the bottom (in the header on desktop).
// Plan checks always go through getMember().
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const m = await getMember();
  // In-app note when a member's feedback went live (the email goes out too).
  const shipped = m
    ? (await supabaseAdmin().from("member_feedback").select("summary,body").eq("member_id", m.clerk_user_id)
        .eq("status", "live").is("seen_at", null).order("live_at", { ascending: false }).limit(3)).data ?? []
    : [];
  return (
    <ClerkProvider appearance={clerkAppearance} afterSignOutUrl="/">
      <div className="relative min-h-screen text-white">
        <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-black/85 backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
            <Link href="/app" aria-label="moonbag.ai, Today"><Logo size="sm" /></Link>
            <TopTabs />
            <div className="flex items-center gap-3">
              {m?.isOwner && (
                <Link href="/app/account" className="hidden rounded-full border border-accent-green/30 bg-accent-green/[0.08] px-2.5 py-1 text-[12px] font-medium text-accent-green sm:inline">Admin access</Link>
              )}
              {m?.isOwner && <Link href="/dashboard" className="text-[13px] text-white/50 hover:text-white">Desk</Link>}
              {m && m.tier !== "pro" && (
                <Link href="/app/account#pro" className="press rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-black hover:bg-white/90">Go Pro</Link>
              )}
              <UserButton />
            </div>
          </div>
          {m?.tier === "free" && (
            <div className="border-t border-white/[0.06] px-4 py-2 text-center text-[13px] text-white/60">
              Live BTC free until {endDate(m.free_until)} ({m.freeDaysLeft} {m.freeDaysLeft === 1 ? "day" : "days"} left) ·{" "}
              <Link href="/app/account#pro" className="font-medium text-white underline decoration-white/30 underline-offset-2 hover:decoration-white">Unlock every market</Link>
            </div>
          )}
          {shipped.length > 0 && (
            <form action={markSeen} className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-accent-green/[0.07] px-4 py-2 text-[13px]">
              <span>You asked, it&apos;s live: {shipped.map((s) => s.summary ?? s.body.slice(0, 60)).join(" · ")}</span>
              <button className="shrink-0 text-white/60 hover:text-white">Got it</button>
            </form>
          )}
        </header>
        <main className="mx-auto max-w-2xl px-4 pb-28 pt-6 md:pb-16 md:pt-8">{children}</main>
        <BottomTabs />
      </div>
    </ClerkProvider>
  );
}
