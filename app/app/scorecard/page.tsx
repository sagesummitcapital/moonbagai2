import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { pubScorecard } from "@/lib/member/pub";
import { maskScorecard } from "@/lib/member/mask";
import { ScorecardView } from "../_components/ScorecardView";
import { PageTitle } from "../_components/ui";

export const dynamic = "force-dynamic";

const DAYS = [30, 90, 180];
const STREAMS = [
  { key: "", label: "All" },
  { key: "signal", label: "Signal engine" },
  { key: "level", label: "Level limits" },
] as const;

// Scorecard: the public track record plus filters. Open to every member, expired ones included.
export default async function ScorecardPage({ searchParams }: { searchParams: { days?: string; stream?: string } }) {
  const m = await getMember();
  if (!m) return null;
  const days = DAYS.includes(Number(searchParams.days)) ? Number(searchParams.days) : 90;
  const stream = searchParams.stream === "signal" || searchParams.stream === "level" ? searchParams.stream : undefined;
  const sc = await maskScorecard(await pubScorecard(days));
  const href = (d: number, s?: string) => `/app/scorecard?days=${d}${s ? `&stream=${s}` : ""}`;
  const pill = (on: boolean) => `rounded-full px-3 py-1 transition ${on ? "bg-white font-medium text-black" : "text-white/60 hover:text-white"}`;

  return (
    <div>
      <PageTitle sub="Every setup graded from entry to stop or target. Losses included.">Track record</PageTitle>
      <div className="mb-5 flex flex-wrap gap-2 text-[13px]">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
          {DAYS.map((d) => <Link key={d} href={href(d, stream)} className={pill(d === days)}>{d}d</Link>)}
        </div>
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
          {STREAMS.map((s) => <Link key={s.key} href={href(days, s.key || undefined)} className={pill((stream ?? "") === s.key)}>{s.label}</Link>)}
        </div>
      </div>
      <ScorecardView sc={sc} stream={stream} />
    </div>
  );
}
