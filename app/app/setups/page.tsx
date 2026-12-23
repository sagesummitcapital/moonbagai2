import { getMember } from "@/lib/member/member";
import { pubSetups } from "@/lib/member/pub";
import { maskSetups } from "@/lib/member/mask";
import { Card, Disclaimer, H, More, PageTitle, SetupCard, Stamp, Upgrade } from "../_components/ui";
import { Expired } from "../_components/Expired";

export const dynamic = "force-dynamic";

// Setups: live first, graded after. Pro adds the position sizer. Free gets BTC setups only, plus a count
// of what is live elsewhere (paywall moment 1).
export default async function SetupsPage() {
  const m = await getMember();
  if (!m) return null;
  if (m.tier === "expired") return <Expired trial={m.free_trial} endedAt={m.free_until} />;

  const s0 = await pubSetups(m.tier);
  const [live, recent] = await Promise.all([maskSetups(s0.live), maskSetups(s0.recent)]); // public strategy names only
  const s = { ...s0, live, recent };
  const free = s.tier === "free";
  const sizer = { accountSize: m.account_size, riskPct: Number(m.risk_pct ?? 1) };
  const locked = s.locked.reduce((n, l) => n + l.n, 0);
  const firstGraded = s.recent.slice(0, 3);
  const moreGraded = s.recent.slice(3);

  return (
    <div className="space-y-4">
      <PageTitle sub={<Stamp at={s.as_of} />}>Setups</PageTitle>
      <Card>
        <H right={s.live.length > 0 ? <span className="text-[12px] text-white/40">{s.live.length} live</span> : undefined}>Live now</H>
        {s.live.length === 0 ? (
          <p className="text-[14px] text-white/55">No live {free ? "BTC " : ""}setups right now. New ones appear when price reaches a level.</p>
        ) : (
          <div className="space-y-3">{s.live.map((x) => <SetupCard key={x.id} s={x} sizer={sizer} free={free} />)}</div>
        )}
        {free && locked > 0 && (
          <Upgrade text={`${locked} more live ${locked === 1 ? "setup" : "setups"} on ${s.locked.map((l) => `${l.symbol}${l.n > 1 ? ` (${l.n})` : ""}`).join(", ")}.`} cta={locked === 1 ? "See it with Pro" : "See them with Pro"} />
        )}
      </Card>

      <Card>
        <H>Graded, last 14 days</H>
        {s.recent.length === 0 ? (
          <p className="text-[14px] text-white/55">Nothing graded in the last 14 days.</p>
        ) : (
          <div className="space-y-3">
            {firstGraded.map((x) => <SetupCard key={x.id} s={x} />)}
            {moreGraded.length > 0 && (
              <More label={`${moreGraded.length} more graded`}>
                <div className="space-y-3">{moreGraded.map((x) => <SetupCard key={x.id} s={x} />)}</div>
              </More>
            )}
          </div>
        )}
      </Card>

      <Disclaimer />
    </div>
  );
}
