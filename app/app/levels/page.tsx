import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { pubLevels, type Group } from "@/lib/member/pub";
import { clean, fmt, pct } from "@/lib/moonbag/site";
import { Card, Stamp, Upgrade } from "../_components/ui";
import { Expired } from "../_components/Expired";

export const dynamic = "force-dynamic";
const TABS: Group[] = ["Crypto", "Stocks", "Gold"];

// Levels board: tabs for Crypto, Stocks, Gold. Free gets BTC only (pub_levels returns nothing else).
export default async function LevelsPage({ searchParams }: { searchParams: { tab?: string } }) {
  const m = await getMember();
  if (!m) return null;
  if (m.tier === "expired") return <Expired />;

  const tab: Group = TABS.includes(searchParams.tab as Group) ? (searchParams.tab as Group) : "Crypto";
  const l = await pubLevels(m.tier);
  const rows = l.groups[tab];
  const lockedHere = l.locked_assets.filter((a) => a.group === tab);

  return (
    <div className="space-y-4">
      <nav className="flex gap-2">
        {TABS.map((g) => (
          <Link key={g} href={`/app/levels?tab=${g}`}
            className={`rounded-full px-4 py-1.5 text-[14px] ${g === tab ? "bg-white text-black" : "border border-white/15 text-white/70"}`}>{g}</Link>
        ))}
      </nav>
      {l.notes[tab] && <p className="text-[13px] text-white/50">{clean(l.notes[tab])}</p>}

      {rows.map((a) => (
        <Card key={a.asset}>
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <span className="text-lg font-semibold">{a.asset}</span>
              <span className="font-mono text-lg">{fmt(a.price)}</span>
              <span className="text-[12px] text-white/50">{pct(a.chg_24h)}</span>
            </div>
            <Stamp at={a.price_at} />
          </div>
          <p className="mt-1 text-[13px] text-white/55">{a.status === "AT LEVEL" ? `At ${a.at_level}` : a.status === "TRIGGERED" ? `Triggered ${a.trigger?.side} at ${fmt(a.trigger?.px)}` : "Between levels"}</p>
          <details className="mt-3" open={rows.length <= 2}>
            <summary className="cursor-pointer text-[13px] text-white/50">All {a.ladder.length} levels</summary>
            <ul className="mt-2 divide-y divide-white/[0.05] text-[13px]">
              {a.ladder.map((x) => (
                <li key={`${x.label}-${x.px}`} className={`flex justify-between py-1.5 ${a.at_level === x.label ? "text-accent-green" : ""}`}>
                  <span className="text-white/70">{x.label}</span>
                  <span className="font-mono">{fmt(x.px)} <span className="text-white/40">{pct(x.dist_pct)}</span></span>
                </li>
              ))}
            </ul>
          </details>
          <p className="mt-2 text-[11px] text-white/35">Levels computed <Stamp at={a.levels_at} label="" /></p>
        </Card>
      ))}

      {rows.length === 0 && lockedHere.length === 0 && (
        <Card><p className="text-[14px] text-white/55">{tab === "Crypto" ? "No levels yet today." : `${tab} levels are on the way.`}</p></Card>
      )}
      {lockedHere.length > 0 && (
        <Card>
          <p className="text-[14px] text-white/60">{lockedHere.map((a) => a.asset).join(", ")}</p>
          <Upgrade text={`Live levels for every ${tab.toLowerCase()} market come with Pro.`} />
        </Card>
      )}
    </div>
  );
}
