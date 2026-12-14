import Link from "next/link";
import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import { Card, Expander, KV, Note, PageHeader, Section, StatGrid, Table, Tile } from "../_components/ui";
import { Bars, LineChart } from "../_components/charts";
import { requireOwner } from "@/lib/auth/owner";
import { getGrowthMetrics } from "@/lib/moonbag/growth";

export const dynamic = "force-dynamic";

/**
 * Growth (journal #1621; Stavros 2026-12-13: "i want a full dashboard for metrics that i can review as user count grows").
 * Sign-ups and where they came from, plan split and spots left, activation, conversion, revenue, weekly actives and
 * cohorts. Same numbers as GET /api/moonbag/metrics (RockBot's weekly scoreboard). Owners are not counted.
 */
const WINDOWS = [7, 30, 90];
const usd = (v: number | null | undefined, d = 0) =>
  v == null ? "—" : `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const pc = (v: number | null | undefined) => (v == null ? "—" : `${v}%`);
const n0 = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("en-US"));

function Big({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <Tile>
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/45">{label}</div>
      <div className="mt-1.5 font-mono text-[26px] font-semibold leading-none tabular-nums text-white">{value}</div>
      {sub && <div className="mt-1.5 text-[11.5px] leading-snug text-white/45">{sub}</div>}
    </Tile>
  );
}

/** Daily sign-ups as thin columns; the label row shows the first, middle and last day. */
function Columns({ items }: { items: { day: string; n: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  const lab = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <div>
      <div className="flex h-28 items-end gap-[2px]">
        {items.map((i) => (
          <div key={i.day} className="group relative flex-1" title={`${lab(i.day)}: ${i.n}`}>
            <div className={`w-full rounded-t-sm ${i.n ? "bg-accent-cyan/70" : "bg-white/[0.06]"}`} style={{ height: `${i.n ? Math.max(6, (i.n / max) * 100) : 3}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-white/35">
        <span>{lab(items[0].day)}</span>
        <span>{lab(items[Math.floor(items.length / 2)].day)}</span>
        <span>{lab(items[items.length - 1].day)}</span>
      </div>
    </div>
  );
}

export default async function GrowthPage({ searchParams }: { searchParams?: { days?: string } }) {
  await requireOwner();
  const days = WINDOWS.includes(Number(searchParams?.days)) ? Number(searchParams?.days) : 30;
  const { data: m, error } = await load(() => getGrowthMetrics(days));

  const picker = (
    <div className="flex gap-1.5">
      {WINDOWS.map((w) => (
        <Link key={w} href={`/dashboard/growth?days=${w}`}
          className={`rounded-full border px-3 py-1 text-[12.5px] ${w === days ? "border-accent-cyan/50 bg-accent-cyan/[0.12] text-accent-cyan" : "border-white/10 text-white/60 hover:text-white"}`}>
          {w} days
        </Link>
      ))}
    </div>
  );

  if (error || !m) {
    return (
      <div className="space-y-5">
        <PageHeader title="Growth" right={picker} />
        <DataNotice error={error ?? "No data"} />
      </div>
    );
  }

  let running = m.signups.total - m.signups.daily.reduce((s, d) => s + d.n, 0);
  const cumulative = m.signups.daily.map((d) => (running += d.n));
  const p = m.plans;
  const funnel = [
    { label: "Signed up", value: m.signups.total },
    { label: "Activated (72h)", value: m.activation.activated_total, sub: m.activation.eligible_total ? `of ${m.activation.eligible_total} old enough` : undefined },
    { label: "Paying now", value: p.paying },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Growth"
        kicker="members"
        sub={`Sign-ups, where they came from, who activates, who pays, and who keeps coming back. Owners are not counted. Window: last ${days} days. Updated ${new Date(m.as_of).toLocaleString("en-US", { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" })} Phoenix.`}
        right={picker}
      />

      <StatGrid cols={4}>
        <Big label="Members" value={n0(m.signups.total)} sub={`${n0(m.signups.in_window)} in the last ${days} days · ${n0(m.signups.today)} today`} />
        <Big label="Paying" value={n0(p.paying)} sub={`MRR ${usd(m.revenue.mrr)} · ARR ${usd(m.revenue.arr)}`} />
        <Big label="Activation" value={pc(m.activation.rate_pct)} sub={`finished setup within 72h · came back ${pc(m.activation.returned_72h_pct)}`} />
        <Big label="Weekly actives" value={n0(m.engagement.wau)} sub={`${pc(m.engagement.wau_pct_of_members)} of members · today ${n0(m.engagement.dau)} · 30d ${n0(m.engagement.mau)}`} />
      </StatGrid>

      <StatGrid cols={4}>
        <Big label="Free spots left" value={n0(p.free_spots_left)} sub="of the first 100 sign-ups (Clerk)" />
        <Big label="$49 spots left" value={n0(p.founding_spots_left)} sub={`of 100 paying (Stripe: ${n0(p.paying_in_stripe)} paying)`} />
        <Big label="Free → Pro" value={pc(m.conversion.free_to_pro_pct)} sub={`after the free window ended: ${pc(m.conversion.free_ended_to_pro_pct)} · median ${m.conversion.median_days_to_convert ?? "—"} days to pay`} />
        <Big label={`Net new MRR · ${days}d`} value={usd(m.revenue.net_new_mrr)} sub={`+${usd(m.revenue.new_mrr)} new · −${usd(m.revenue.churned_mrr)} churned`} />
      </StatGrid>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Sign-ups per day" sub={`Last ${days} days, Phoenix time.`}>
          <Columns items={m.signups.daily} />
          {cumulative.length > 1 && (
            <Section title="Members over time" className="mt-4">
              <LineChart series={cumulative} tone="cyan" baseline={null} format={(v) => v.toFixed(0)} />
            </Section>
          )}
        </Card>

        <Card title="Where sign-ups came from" sub="First touch. Tag every link so X accounts show separately.">
          <Table
            dense
            head={["Source", "All", `${days}d`, "Paying", "Pay %"]}
            align={["l", "r", "r", "r", "r"]}
            rows={m.signups.by_source.map((s) => [s.source, s.total, s.in_window, s.paying, pc(s.paying_pct)])}
            empty="No sign-ups yet."
          />
          <Note className="mt-3">
            Links to use — @moonbagai: <code>moonbag.ai/?utm_source=x&amp;utm_campaign=moonbagai</code> · @SageSummitCap:{" "}
            <code>moonbag.ai/?utm_source=x&amp;utm_campaign=sagesummitcap</code>. {pc(m.signups.tagged_pct)} of sign-ups carry a source.
          </Note>
        </Card>

        <Card title="Plans">
          <Bars
            items={[
              { label: "Founding $49/mo", value: p.founding_49, tone: "green" },
              { label: "Standard $99/mo", value: p.standard_99, tone: "green" },
              { label: "Annual $399/yr", value: p.annual_399, tone: "green" },
              ...(p.other_paid ? [{ label: "Other paid price", value: p.other_paid, tone: "green" as const }] : []),
              { label: "Free, in their 30 days", value: p.free_active, tone: "cyan" },
              { label: "Free window ended", value: p.free_expired, tone: "gray" },
              { label: "Signed up after free spots ran out", value: p.no_free_window, tone: "gray" },
            ]}
            labelWidth="minmax(120px, 46%)"
          />
        </Card>

        <Card title="Funnel">
          <Bars items={funnel} labelWidth="minmax(110px, 36%)" />
          <Section title="Revenue" className="mt-5">
            <KV
              cols={2}
              rows={[
                ["MRR", usd(m.revenue.mrr, 2) + (m.revenue.mrr_complete ? "" : " (some prices unknown)")],
                ["ARR", usd(m.revenue.arr)],
                ["ARPU / month", usd(m.revenue.arpu, 2)],
                [`New paying · ${days}d`, n0(m.revenue.new_paying)],
                [`Churned · ${days}d`, `${n0(m.revenue.churn_count)} (${pc(m.revenue.churn_rate_pct)})`],
                ["Upgrades / downgrades", usd(m.revenue.expansion_mrr, 2)],
              ]}
            />
          </Section>
        </Card>
      </div>

      <Card title="Retention by sign-up week" sub="Share of each week's sign-ups who opened the member app in week 0, 1, 2 … after joining.">
        <Table
          dense
          head={["Week of", "Sign-ups", ...Array.from({ length: 9 }, (_, i) => `W${i}`)]}
          align={["l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r"]}
          rows={m.engagement.cohorts.map((c) => [
            c.week_start, c.size,
            ...c.active_pct_by_week.map((v, i) => (v == null ? "" : <span key={i} className={v >= 50 ? "text-accent-green" : v >= 20 ? "text-white/80" : "text-white/45"}>{v}%</span>)),
          ])}
          empty="No sign-ups yet."
        />
      </Card>

      <Card title="Weekly levels email" sub="Opens and clicks for Pro members.">
        <Note>Not built yet (you said skip the email for now). The six weekly levels are on the Levels page; opens and clicks will show here once the email is sending.</Note>
      </Card>

      <Expander summary="How each number is counted">
        <KV rows={Object.entries(m.definitions).map(([k, v]) => [k.replace(/_/g, " "), <span key={k} className="font-sans text-white/70">{v}</span>])} />
        <Note className="mt-3">
          Source, daily activity and billing history are recorded from {m.tracking_since}; earlier sign-ups show as Direct / unknown and have no
          activity before that day. The same numbers are at <code>GET /api/moonbag/metrics?days=7</code> for RockBot.
        </Note>
      </Expander>
    </div>
  );
}
