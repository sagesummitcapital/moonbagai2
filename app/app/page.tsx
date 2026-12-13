import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getMember } from "@/lib/member/member";
import { pubToday, pubTracker } from "@/lib/member/pub";
import { maskSetups } from "@/lib/member/mask";
import { trackerStats } from "@/lib/member/tracker";
import { clean, fmt, pct, rr, usd } from "@/lib/moonbag/site";
import { Card, Disclaimer, H, LevelPair, More, SetupCard, Stamp, Upgrade } from "./_components/ui";
import { Expired } from "./_components/Expired";
import { AgentSlot } from "./_components/AgentSlot";

export const dynamic = "force-dynamic";

// Today (spec §8): what matters first. BTC and its nearest levels, then live setups, then the market read,
// then other markets. Tiering is done in pub_today(): a free member's page never receives non-BTC prices or setups.
export default async function TodayPage() {
  const m = await getMember();
  if (!m) return null; // middleware sends signed-out visitors to /sign-in
  // New free members finish (or skip) the one-minute setup first. Payers and owners go straight in.
  if (!m.onboarded_at && m.tier !== "pro") redirect("/welcome");
  if (m.tier === "expired") return <Expired trial={m.free_trial} />;

  const [t0, tr] = await Promise.all([pubToday(m.tier), pubTracker(m.tier, m.created_at)]);
  const t = { ...t0, setups: await maskSetups(t0.setups) }; // public strategy names only
  const ts = trackerStats(tr.trades, m.created_at);
  const free = t.tier === "free";
  const b = t.btc;
  const lockedSetups = t.locked.reduce((n, l) => n + l.n, 0);
  const sizer = { accountSize: m.account_size, riskPct: Number(m.risk_pct ?? 1) };
  const up = (b?.chg_24h ?? 0) >= 0;
  const state = b?.status === "AT LEVEL" ? `At ${b.at_level}` : b?.status === "TRIGGERED" ? "Triggered at a level" : "Between levels";

  return (
    <div className="space-y-4">
      <AgentSlot />
      {/* BTC, the thing a member opens the app for */}
      <Card className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-accent-green/[0.07] blur-3xl" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-medium text-white/70">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-green" /> BTC
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${b?.status && b.status !== "WAIT" ? "bg-accent-green/15 text-accent-green" : "bg-white/[0.06] text-white/60"}`}>{state}</span>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-3">
          <span className="fig text-[42px] font-semibold leading-none">{fmt(b?.price)}</span>
          <span className={`fig text-[14px] ${up ? "text-accent-green" : "text-red-400"}`}>{pct(b?.chg_24h)} 24h</span>
        </div>
        <div className="mt-5"><LevelPair above={b?.above?.[0]} below={b?.below?.[0]} /></div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <Stamp at={b?.price_at} label="Price" />
          <Link href="/app/levels" className="inline-flex items-center gap-1 text-[13px] text-white/60 hover:text-white">All BTC levels <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      </Card>

      <Card>
        <H right={t.setups.length > 0 ? <span className="text-[12px] text-white/40">{t.setups.length} live</span> : undefined}>Live setups</H>
        {t.setups.length === 0 ? (
          <p className="text-[14px] text-white/55">No live {free ? "BTC " : ""}setups right now. The engine waits for price to reach its levels.</p>
        ) : (
          <div className="space-y-3">{t.setups.map((s) => <SetupCard key={s.id} s={s} sizer={sizer} free={free} />)}</div>
        )}
        {free && lockedSetups > 0 && (
          <Upgrade
            text={`${lockedSetups} more live ${lockedSetups === 1 ? "setup" : "setups"} on ${t.locked.slice(0, 3).map((l) => l.symbol).join(", ")}${t.locked.length > 3 ? " and more" : ""}.`}
            cta={lockedSetups === 1 ? "See it with Pro" : "See them with Pro"}
          />
        )}
      </Card>

      {/* Hypothetical $10k tracker, one line; the detail is on /app/tracker */}
      <Link href="/app/tracker" className="block rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5 transition-colors hover:bg-white/[0.04] md:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[13px] text-white/55">Your $10k A+ tracker <span className="text-white/35">· hypothetical</span></div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="fig text-[22px] font-semibold">{usd(ts.balance)}</span>
              <span className={`fig text-[13px] ${ts.pnl > 0 ? "text-accent-green" : ts.pnl < 0 ? "text-red-300" : "text-white/45"}`}>
                {ts.closed.length ? `${rr(ts.netR)} · ${ts.pnl > 0 ? "+" : ""}${usd(ts.pnl)} · ${ts.closed.length} closed` : "0R · no A+ trade filled yet"}
              </span>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-white/40" />
        </div>
      </Link>

      {t.brief && (
        <Card>
          <H right={<Stamp at={t.brief.updated_at} label="" />}>Market read</H>
          <p className="text-[16px] font-medium leading-snug">{clean(t.brief.regime)}{t.brief.bias ? ` · ${clean(t.brief.bias)}` : ""}</p>
          {t.red_day?.red && <p className="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-[13px] text-red-200">Red-folder day: {clean(t.red_day.events)}</p>}
          {(t.brief.scenario || t.brief.changes_mind) && (
            <More label="The scenario, and what changes it" className="mt-4 border-t border-white/[0.06] pt-3">
              {t.brief.scenario && <p className="text-[14px] leading-relaxed text-white/70">{clean(t.brief.scenario)}</p>}
              {t.brief.changes_mind && <p className="mt-2 text-[13.5px] text-white/50">Changes the view: {clean(t.brief.changes_mind)}</p>}
            </More>
          )}
        </Card>
      )}

      <Card>
        <H right={!free ? <Link href="/app/levels" className="text-[13px] text-white/50 hover:text-white">All levels</Link> : undefined}>Other markets</H>
        {free ? (
          <>
            <p className="text-[14px] leading-relaxed text-white/50">{t.locked_assets.map((a) => (a.asset === "XAU" ? "Gold" : a.asset)).join(" · ")}</p>
            <Upgrade text="Levels and setups for every market, live." />
          </>
        ) : (
          <div className="-my-1 divide-y divide-white/[0.06]">
            {t.assets.map((a) => (
              <div key={a.asset} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-semibold">{a.asset}</div>
                  <div className="text-[12px] text-white/45">{a.status === "AT LEVEL" ? `At ${a.at_level}` : a.status === "TRIGGERED" ? "Triggered" : "Between levels"}</div>
                </div>
                <div className="text-right">
                  <div className="fig">{fmt(a.price)}</div>
                  <div className="fig text-[11.5px] text-white/40">↑ {fmt(a.above?.px)} · ↓ {fmt(a.below?.px)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Disclaimer />
    </div>
  );
}
