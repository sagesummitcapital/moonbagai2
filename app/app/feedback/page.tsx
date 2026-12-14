import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Card, H, PageTitle, when } from "../_components/ui";
import { sendFeedback } from "./actions";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  new: "Received", triaged: "Received", approved: "Planned", skipped: "Not planned", live: "Live",
};

// Member feedback: send a note, see what happened to past ones.
export default async function FeedbackPage({ searchParams }: { searchParams: { sent?: string; error?: string; from?: string } }) {
  const m = await getMember();
  if (!m) return null;
  const mine = await supabaseAdmin().from("member_feedback").select("id,body,status,created_at,live_at")
    .eq("member_id", m.clerk_user_id).order("created_at", { ascending: false }).limit(20);

  return (
    <div className="space-y-4">
      <PageTitle>Feedback</PageTitle>
      <Card>
        <H>Send a note</H>
        <p className="mb-3 text-[14px] text-white/60">
          Something broken, missing or confusing? Tell us. Every note is read, and if yours gets built we&apos;ll email you when it&apos;s live.
        </p>
        {searchParams.sent && <p className="mb-3 rounded-lg bg-accent-green/10 px-3 py-2 text-[14px] text-accent-green">Got it, thank you.</p>}
        {searchParams.error === "short" && <p className="mb-3 text-[14px] text-red-400">Add a few more words.</p>}
        {searchParams.error === "limit" && <p className="mb-3 text-[14px] text-red-400">That&apos;s 10 notes today. Thank you! Send more tomorrow.</p>}
        <form action={sendFeedback} className="space-y-3">
          <input type="hidden" name="page" value={searchParams.from ?? ""} />
          <textarea name="body" required minLength={3} maxLength={2000} rows={5}
            placeholder="What would make Moonbag better for you?"
            className="w-full rounded-2xl border border-white/12 bg-black px-4 py-3 focus:border-white/30 focus:outline-none text-[15px] text-white placeholder:text-white/30" />
          <button className="press w-full rounded-full bg-white px-6 py-3 font-semibold text-black hover:bg-white/90 sm:w-auto">Send</button>
        </form>
      </Card>

      {(mine.data ?? []).length > 0 && (
        <Card>
          <H>Your feedback</H>
          <ul className="divide-y divide-white/[0.06]">
            {(mine.data ?? []).map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="line-clamp-2 text-[14px] text-white/80">{f.body}</p>
                  <p className="mt-0.5 text-[12px] text-white/40">{when(f.created_at)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] ${
                  f.status === "live" ? "bg-accent-green/15 text-accent-green" : f.status === "approved" ? "bg-amber-400/10 text-amber-300" : "bg-white/[0.06] text-white/50"}`}>
                  {STATUS[f.status] ?? f.status}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {m.isOwner && <Link href="/app/feedback/review" className="block text-center text-[14px] text-white/60 hover:text-white">Review all feedback →</Link>}
    </div>
  );
}
