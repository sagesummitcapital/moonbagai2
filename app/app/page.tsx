import Link from "next/link";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/member/member";
import { pubToday } from "@/lib/member/pub";
import { clean, fmt, pct } from "@/lib/moonbag/site";
import { Card, H, LevelPair, SetupCard, Stamp, Upgrade } from "./_components/ui";
import { Expired } from "./_components/Expired";

export const dynamic = "force-dynamic";

// Today (spec §8): market read in three lines, BTC card, live setups, then other assets.
// Tiering is done in pub_today(): a free member's page never receives non-BTC prices or setups.
export default async function TodayPage() {
  const m = await getMember();
  if (!m) return null; // middleware sends signed-out visitors to /sign-in
  // New free members finish (or skip) the one-minute setup first. Payers and owners go straight in.
  if (!m.onboarded_at && m.tier !== "pro") redirect("/welcome");
  if (m.tier === "expired") return <Expired />;

  const t = await pubToday(m.tier);
  const free = t.tier === "free";
  const b = t.btc;
  const lockedSetups = t.locked.reduce((n, l) => n + l.n, 0);
  const sizer = { accountSize: m.account_size, riskPct: Number(m.risk_pct ?? 1) };

  return (
    <div className="space-y-5">
      {t.brief && (
        <Card>
          <H right={<Stamp at={t.brief.updated_at} />}>Market read</H>
          <p className="text-[15px] font-medium">{clean(t.brief.regime)}{t.brief.bias ? ` · ${clean(t.brief.bias)}` : ""}</p>
          {t.brief.scenario && <p className="mt-2 text-[14px] text-white/70">{clean(t.brief.scenario)}</p>}
          {t.brief.changes_mind && <p className="mt-2 text-[13px] text-white/50">Changes the view: {clean(t.brief.changes_mind)}</p>}
          {t.red_day?.red && <p className="mt-3 rounded-lg bg-red-400/10 px-3 py-2 text-[13px] text-red-200">Red-folder day: {clean(t.red_day.events)}</p>}
        </Card>
      )}

      <Card>
        <H right={<Stamp at={b?.price_at} />}>BTC</H>
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-4xl font-semibold">{fmt(b?.price)}</span>
          <span className="text-[13px] text-white/50">{pct(b?.chg_24h)} 24h</span>
        </div>
        <div className="mt-1 text-[13px] text-white/60">{b?.status === "AT LEVEL" ? `At ${b.at_level}` : b?.status === "TRIGGERED" ? "Triggered at a level" : "Between levels"}</div>
        <div className="mt-4"><LevelPair above={b?.above?.[0]} below={b?.below?.[0]} /></div>
        <p className="mt-2 text-[11px] text-white/35">Levels as of <Stamp at={b?.levels_at} label="" /></p>
      </Card>

      <Card>
        <H>Live setups</H>
        {t.setups.length === 0 ? (
          <p className="text-[14px] text-white/55">No live {free ? "BTC " : ""}setups right now. The engine waits for its levels.</p>
        ) : (
          <div className="space-y-3">{t.setups.map((s) => <SetupCard key={s.id} s={s} sizer={sizer} free={free} />)}</div>
        )}
        {free && lockedSetups > 0 && (
          <Upgrade
            text={`${lockedSetups} live ${lockedSetups === 1 ? "setup" : "setups"} on ${t.locked.slice(0, 3).map((l) => l.symbol).join(", ")}${t.locked.length > 3 ? " and more" : ""}. See ${lockedSetups === 1 ? "it" : "them"} now with Pro.`}
          />
        )}
      </Card>

      <Card>
        <H right={<Link href="/app/levels" className="text-[13px] text-white/50 hover:text-white">All levels</Link>}>Other markets</H>
        {free ? (
          <>
            <p className="text-[14px] text-white/60">{t.locked_assets.map((a) => a.asset).join(", ")}.</p>
            <Upgrade text="Levels and setups for every market, live." />
          </>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {t.assets.map((a) => (
              <div key={a.asset} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-semibold">{a.asset}</div>
                  <div className="text-[12px] text-white/45">{a.status === "AT LEVEL" ? `At ${a.at_level}` : a.status === "TRIGGERED" ? "Triggered" : "Between levels"}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono">{fmt(a.price)}</div>
                  <div className="text-[11px] text-white/45">↑ {fmt(a.above?.px)} · ↓ {fmt(a.below?.px)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="text-[12px] text-white/40">Educational information, not financial advice. Setups are hypothetical until you take them.</p>
    </div>
  );
}
