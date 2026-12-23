import { notFound } from "next/navigation";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Card, H, when } from "../../_components/ui";
import { decideFeedback } from "../actions";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "triaged", label: "To review" },
  { key: "approved", label: "Approved" },
  { key: "live", label: "Live" },
  { key: "skipped", label: "Skipped" },
] as const;
const PRI: Record<string, number> = { high: 0, medium: 1, low: 2 };

// Owner-only review queue (kept out of /dashboard, which the launch spec freezes).
export default async function ReviewPage({ searchParams }: { searchParams: { tab?: string } }) {
  const m = await getMember();
  if (!m?.isOwner) notFound();
  const tab = TABS.find((t) => t.key === searchParams.tab)?.key ?? "triaged";
  const db = supabaseAdmin();
  const statuses = tab === "triaged" ? ["triaged", "new"] : [tab];
  const r = await db.from("member_feedback").select("*").in("status", statuses).order("created_at", { ascending: false }).limit(100);
  const rows = [...(r.data ?? [])].sort((a, b) =>
    tab === "triaged" ? (a.kind === "noise" ? 1 : 0) - (b.kind === "noise" ? 1 : 0) || (PRI[a.priority] ?? 3) - (PRI[b.priority] ?? 3) : 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-[13px]">
        {TABS.map((t) => (
          <a key={t.key} href={`/app/feedback/review?tab=${t.key}`}
            className={`rounded-full px-3 py-1 ${t.key === tab ? "bg-white text-black" : "border border-white/15 text-white/70"}`}>{t.label}</a>
        ))}
      </div>
      {rows.length === 0 && <p className="text-[14px] text-white/50">Nothing here.</p>}
      {rows.map((f) => (
        <Card key={f.id}>
          <H right={<span className="text-[12px] text-white/40">{when(f.created_at)}</span>}>
            {f.kind ?? "untriaged"}{f.priority ? ` · ${f.priority}` : ""}
          </H>
          {f.summary && <p className="text-[15px] font-medium">{f.summary}</p>}
          <p className="mt-2 whitespace-pre-wrap text-[14px] text-white/65">{f.body}</p>
          <p className="mt-2 text-[12px] text-white/40">{f.email ?? "no email"}{f.page ? ` · from ${f.page}` : ""}</p>
          {f.suggested_reply && <p className="mt-3 rounded-lg bg-white/[0.04] px-3 py-2 text-[13px] text-white/60">Suggested reply: {f.suggested_reply}</p>}
          {f.status === "live" && <p className="mt-2 text-[12px] text-white/45">{f.notified_at ? <>Member emailed {when(f.notified_at)}</> : "Email not sent yet (retries daily)"}</p>}
          {f.status !== "live" && (
            <form action={decideFeedback} className="mt-4 space-y-2">
              <input type="hidden" name="id" value={f.id} />
              <input name="owner_note" defaultValue={f.owner_note ?? ""} placeholder="Optional note (shown to the member when it goes live)"
                className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-[14px] text-white placeholder:text-white/30" />
              <div className="flex flex-wrap gap-2">
                {f.status !== "approved" && <button name="decision" value="approve" className="rounded-full bg-accent-green px-4 py-2 text-[14px] font-semibold text-black">Approve</button>}
                {f.status === "approved" && <button name="decision" value="live" className="rounded-full bg-accent-green px-4 py-2 text-[14px] font-semibold text-black">Mark live and email them</button>}
                {f.status !== "skipped" && <button name="decision" value="skip" className="rounded-full border border-white/15 px-4 py-2 text-[14px]">Skip</button>}
              </div>
            </form>
          )}
        </Card>
      ))}
    </div>
  );
}
