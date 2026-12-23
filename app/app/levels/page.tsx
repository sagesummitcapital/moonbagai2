import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { pubLevels, pubSetups, type Group } from "@/lib/member/pub";
import { nearLabel } from "@/lib/levelLabels";
import { clean, fmt, pct } from "@/lib/moonbag/site";
import { Card, Disclaimer, LevelVsSetup, levelState, More, PageTitle, Stamp, Upgrade } from "../_components/ui";
import { Expired } from "../_components/Expired";

export const dynamic = "force-dynamic";
const TABS: Group[] = ["Crypto", "Stocks", "Gold"];

// Levels board: Crypto, Stocks, Gold. Each market shows its nearest level up front and the full ladder on tap.
// Free gets BTC only (pub_levels returns nothing else).
export default async function LevelsPage({ searchParams }: { searchParams: { tab?: string } }) {
  const m = await getMember();
  if (!m) return null;
  if (m.tier === "expired") return <Expired trial={m.free_trial} endedAt={m.free_until} />;

  const tab: Group = TABS.includes(searchParams.tab as Group) ? (searchParams.tab as Group) : "Crypto";
  const [l, live] = await Promise.all([pubLevels(m.tier), pubSetups(m.tier).then((s) => s.live)]);
  const rows = l.groups[tab];
  const lockedHere = l.locked_assets.filter((a) => a.group === tab);

  return (
    <div>
      <PageTitle sub="Marked every morning. Exact prices to draw on any chart.">Levels</PageTitle>
      <nav className="mb-5 inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1" aria-label="Market">
        {TABS.map((g) => (
          <Link key={g} href={`/app/levels?tab=${g}`} aria-current={g === tab ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-[14px] transition ${g === tab ? "bg-white font-medium text-black" : "text-white/60 hover:text-white"}`}>{g}</Link>
        ))}
      </nav>
      {l.notes[tab] && <p className="mb-4 text-[13px] text-white/50">{clean(l.notes[tab])}</p>}

      <div className="space-y-3">
        {rows.map((a) => {
          const above = a.above[0];
          const below = a.below[0];
          return (
            <Card key={a.asset}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-[18px] font-semibold">{a.asset === "XAU" ? "Gold" : a.asset}</span>
                  <span className="fig text-[18px]">{fmt(a.price)}</span>
                  <span className={`fig text-[12px] ${(a.chg_24h ?? 0) >= 0 ? "text-accent-green" : "text-red-400"}`}>{pct(a.chg_24h)}</span>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] ${a.status === "WAIT" ? "bg-white/[0.06] text-white/55" : "bg-accent-green/15 text-accent-green"}`}>
                  {levelState(a)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                <div className="rounded-xl bg-white/[0.04] px-3 py-2"><span className="text-white/40">Above </span><span className="fig">{fmt(above?.px)}</span><div className="text-[11.5px] leading-snug text-white/40">{above ? nearLabel(above.label, "above") : "—"}</div></div>
                <div className="rounded-xl bg-white/[0.04] px-3 py-2"><span className="text-white/40">Below </span><span className="fig">{fmt(below?.px)}</span><div className="text-[11.5px] leading-snug text-white/40">{below ? nearLabel(below.label, "below") : "—"}</div></div>
              </div>
              <LevelVsSetup a={a} setups={live} />
              <More label={`All ${a.ladder.length} levels`} open={rows.length === 1} className="mt-3">
                <ul className="divide-y divide-white/[0.05] text-[13.5px]">
                  {a.ladder.map((x) => (
                    <li key={`${x.label}-${x.px}`} className={`flex justify-between py-2 ${a.at_level === x.label ? "text-accent-green" : ""}`}>
                      <span className={a.at_level === x.label ? "" : "text-white/70"}>{x.label}</span>
                      <span className="fig">{fmt(x.px)} <span className="text-white/35">{pct(x.dist_pct)}</span></span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2"><Stamp at={a.levels_at} label="Levels marked" /> · <Stamp at={a.price_at} label="Price" /></p>
              </More>
            </Card>
          );
        })}

        {rows.length === 0 && lockedHere.length === 0 && (
          <Card><p className="text-[14px] text-white/55">{tab === "Crypto" ? "No levels yet today." : `${tab} levels are on the way.`}</p></Card>
        )}
        {lockedHere.length > 0 && (
          <Card>
            <p className="text-[14px] text-white/50">{lockedHere.map((a) => (a.asset === "XAU" ? "Gold" : a.asset)).join(" · ")}</p>
            <Upgrade text={`Live levels for every ${tab === "Gold" ? "gold" : tab.toLowerCase()} market come with Pro.`} />
          </Card>
        )}
      </div>
      <div className="mt-4"><Disclaimer>Educational information, not financial advice.</Disclaimer></div>
    </div>
  );
}
