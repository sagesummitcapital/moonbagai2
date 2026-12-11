import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { pubScorecard } from "@/lib/member/pub";
import { ScorecardView } from "../_components/ScorecardView";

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
  const sc = await pubScorecard(days);
  const href = (d: number, s?: string) => `/app/scorecard?days=${d}${s ? `&stream=${s}` : ""}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-[13px]">
        {DAYS.map((d) => (
          <Link key={d} href={href(d, stream)} className={`rounded-full px-3 py-1 ${d === days ? "bg-white text-black" : "border border-white/15 text-white/70"}`}>{d} days</Link>
        ))}
        <span className="mx-1 text-white/20">|</span>
        {STREAMS.map((s) => (
          <Link key={s.key} href={href(days, s.key || undefined)} className={`rounded-full px-3 py-1 ${(stream ?? "") === s.key ? "bg-white text-black" : "border border-white/15 text-white/70"}`}>{s.label}</Link>
        ))}
      </div>
      <ScorecardView sc={sc} stream={stream} />
    </div>
  );
}
