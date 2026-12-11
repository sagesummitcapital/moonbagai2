import { getMember } from "@/lib/member/member";
import { pubSetups } from "@/lib/member/pub";
import { Card, H, SetupCard, Stamp, Upgrade } from "../_components/ui";
import { Expired } from "../_components/Expired";

export const dynamic = "force-dynamic";

// Setups: entry card per setup. Pro adds the position sizer. Free gets BTC setups only, plus a count
// of what is live elsewhere (paywall moment 1). Venue links arrive with onboarding (phase 5).
export default async function SetupsPage() {
  const m = await getMember();
  if (!m) return null;
  if (m.tier === "expired") return <Expired />;

  const s = await pubSetups(m.tier);
  const free = s.tier === "free";
  const sizer = { accountSize: m.account_size, riskPct: Number(m.risk_pct ?? 1) };
  const locked = s.locked.reduce((n, l) => n + l.n, 0);

  return (
    <div className="space-y-5">
      <Card>
        <H right={<Stamp at={s.as_of} />}>Live now</H>
        {s.live.length === 0 ? (
          <p className="text-[14px] text-white/55">No live {free ? "BTC " : ""}setups right now.</p>
        ) : (
          <div className="space-y-3">{s.live.map((x) => <SetupCard key={x.id} s={x} sizer={sizer} free={free} />)}</div>
        )}
        {free && locked > 0 && (
          <Upgrade text={`${locked} more live ${locked === 1 ? "setup" : "setups"} on ${s.locked.map((l) => `${l.symbol}${l.n > 1 ? ` (${l.n})` : ""}`).join(", ")}.`} cta="See them with Pro" />
        )}
      </Card>

      <Card>
        <H>Graded, last 14 days</H>
        {s.recent.length === 0 ? (
          <p className="text-[14px] text-white/55">Nothing graded in the last 14 days.</p>
        ) : (
          <div className="space-y-3">{s.recent.map((x) => <SetupCard key={x.id} s={x} />)}</div>
        )}
      </Card>

      <p className="text-[12px] text-white/40">Educational information, not financial advice. Setups are hypothetical until you take them; past results don&apos;t promise future ones.</p>
    </div>
  );
}
