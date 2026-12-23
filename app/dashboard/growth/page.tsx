import Link from "next/link";
import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import type { ReactNode } from "react";
import { BookHero, Readout } from "../_components/Book";
import { Card, Empty, Fold, KV, Note, PageHeader, Quiet, Section, Table, TicketField, TicketRow } from "../_components/ui";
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

// 2026-12-22 design pass (the 3-second read): Members is the one big number, with paying, net new revenue, activation
// and weekly actives beside it as instrument cells and the clocks in the panel's footer; the offer counts sit in one
// hairline row under it. On a phone the source and retention tables are stacked rows (every column kept, no sideways
// scroll). Display only: same loader, same figures.
/** Grey for a figure that is missing, so a blank never reads like a real number. */
const dim = (v: unknown) => (v == null ? "text-white/35" : "text-white");
const signCls = (v: number | null | undefined) => (v == null || v === 0 || Number.isNaN(Number(v)) ? "text-white/60" : v > 0 ? "text-accent-green" : "text-rose-300");
const cohortCls = (v: number) => (v >= 50 ? "text-accent-green" : v >= 20 ? "text-white/80" : "text-white/45");

/** Phone: stacked rows. Tablet and up: the full table. */
function Rows({ n, empty, phone, children }: { n: number; empty: string; phone: ReactNode; children: ReactNode }) {
  if (!n) return <Empty>{empty}</Empty>;
  return (
    <>
      <ul className="divide-y divide-white/[0.06] md:hidden">{phone}</ul>
      <div className="hidden md:block">{children}</div>
    </>
  );
}
const ROW = "py-3.5 first:pt-1 last:pb-0";
const TOP = "flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5";

/** Daily sign-ups as thin columns; the label row shows the first, middle and last day. */
function Columns({ items }: { items: { day: string; n: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  const lab = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  if (!items.length) return <Empty>No days to show yet.</Empty>;
  return (
    <div>
      <div className="flex h-28 items-end gap-[2px]">
        {items.map((i) => (
          <div key={i.day} className="group relative flex-1" title={`${lab(i.day)}: ${i.n}`}>
            <div className={`w-full rounded-t-sm ${i.n ? "bg-accent-cyan/70" : "bg-white/[0.06]"}`} style={{ height: `${i.n ? Math.max(6, (i.n / max) * 100) : 3}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums text-white/45">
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
          className={`inline-flex min-h-[40px] items-center rounded-full border px-3.5 text-[12.5px] ${w === days ? "border-accent-cyan/50 bg-accent-cyan/[0.12] text-accent-cyan" : "border-white/10 text-white/60 hover:text-white"}`}>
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
    { label: "Finished setup (72h)", value: m.activation.activated_total, sub: m.activation.eligible_total ? `of ${m.activation.eligible_total} old enough` : undefined },
    { label: "Paying now", value: p.paying },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Growth"
        kicker="members"
        sub="Sign-ups, where they came from, who activates, who pays, and who keeps coming back. Owners are not counted."
        right={picker}
      />

      <BookHero
        label="Members"
        value={<span className={dim(m.signups.total)}>{n0(m.signups.total)}</span>}
        sub={`${n0(m.signups.in_window)} in the last ${days} days · ${n0(m.signups.today)} today`}
        foot={
          <>
            <span className="whitespace-nowrap">figures as of · <span className="text-white/80">{new Date(m.as_of).toLocaleString("en-US", { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" })}</span> Phoenix</span>
            <span className="whitespace-nowrap">window · <span className="text-white/80">last {days} days</span></span>
            <span className="whitespace-nowrap">source and activity recorded since · <span className="text-white/80">{m.tracking_since}</span></span>
          </>
        }
      >
        <Readout
          k="Paying"
          v={n0(p.paying)}
          cls={p.paying == null ? "text-white/35" : p.paying > 0 ? "text-accent-green" : "text-white/60"}
          sub={`monthly revenue (MRR) ${usd(m.revenue.mrr)} · yearly run rate (ARR) ${usd(m.revenue.arr)}`}
        />
        <Readout
          k={`Net new monthly revenue · ${days}d`}
          v={usd(m.revenue.net_new_mrr)}
          cls={signCls(m.revenue.net_new_mrr)}
          sub={`+${usd(m.revenue.new_mrr)} new · −${usd(m.revenue.churned_mrr)} churned`}
        />
        <Readout
          k="Activation"
          v={pc(m.activation.rate_pct)}
          cls={dim(m.activation.rate_pct)}
          sub={`finished setup within 72h · came back ${pc(m.activation.returned_72h_pct)}`}
        />
        <Readout
          k="Active this week"
          v={n0(m.engagement.wau)}
          cls={dim(m.engagement.wau)}
          sub={`${pc(m.engagement.wau_pct_of_members)} of members · today ${n0(m.engagement.dau)} · 30d ${n0(m.engagement.mau)}`}
        />
      </BookHero>

      <section aria-label="The offer" className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
        <div className="-ml-px -mt-px grid grid-cols-2 sm:grid-cols-3">
          <Readout k="Free spots left" v={n0(p.free_spots_left)} cls={dim(p.free_spots_left)} sub="of the first 100 sign-ups (Clerk)" />
          <Readout k="$49 spots left" v={n0(p.founding_spots_left)} cls={dim(p.founding_spots_left)} sub={`of 100 paying (Stripe: ${n0(p.paying_in_stripe)} paying)`} />
          <Readout
            className="col-span-2 sm:col-span-1"
            k="Free → Pro"
            v={pc(m.conversion.free_to_pro_pct)}
            cls={dim(m.conversion.free_to_pro_pct)}
            sub={`after the free window ended: ${pc(m.conversion.free_ended_to_pro_pct)} · median ${m.conversion.median_days_to_convert ?? "—"} days to pay`}
          />
        </div>
      </section>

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
          <Rows
            n={m.signups.by_source.length}
            empty="No sign-ups yet."
            phone={m.signups.by_source.map((s) => (
              <li key={s.source} className={ROW}>
                <div className="break-words text-[14px] font-semibold leading-snug text-white">{s.source}</div>
                <TicketRow className="mt-2.5">
                  <TicketField k="All" v={s.total} />
                  <TicketField k={`Last ${days}d`} v={s.in_window} />
                  <TicketField k="Paying" v={s.paying} cls={s.paying > 0 ? "text-accent-green" : "text-white/60"} />
                  <TicketField k="Pay %" v={pc(s.paying_pct)} cls={dim(s.paying_pct)} />
                </TicketRow>
              </li>
            ))}
          >
            <Table
              dense
              head={["Source", "All", `${days}d`, "Paying", "Pay %"]}
              align={["l", "r", "r", "r", "r"]}
              rows={m.signups.by_source.map((s) => [s.source, s.total, s.in_window, s.paying, pc(s.paying_pct)])}
              empty="No sign-ups yet."
            />
          </Rows>
          <Note className="mt-3">
            Links to use — @moonbagai: <code className="break-all">moonbag.ai/?utm_source=x&amp;utm_campaign=moonbagai</code> · @SageSummitCap:{" "}
            <code className="break-all">moonbag.ai/?utm_source=x&amp;utm_campaign=sagesummitcap</code>. {pc(m.signups.tagged_pct)} of sign-ups carry a source.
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
                ["Monthly revenue (MRR)", usd(m.revenue.mrr, 2) + (m.revenue.mrr_complete ? "" : " (some prices unknown)")],
                ["Yearly run rate (ARR)", usd(m.revenue.arr)],
                ["Per paying member / month", usd(m.revenue.arpu, 2)],
                [`New paying · ${days}d`, n0(m.revenue.new_paying)],
                [`Churned · ${days}d`, `${n0(m.revenue.churn_count)} (${pc(m.revenue.churn_rate_pct)})`],
                ["Upgrades / downgrades", usd(m.revenue.expansion_mrr, 2)],
              ]}
            />
          </Section>
        </Card>
      </div>

      <Card title="Who keeps coming back" sub="By sign-up week: the share of that week's sign-ups who opened the member app in week 0, 1, 2 … after joining (W0 = the week they joined). “—” = that week hasn't happened yet.">
        <Rows
          n={m.engagement.cohorts.length}
          empty="No sign-ups yet."
          phone={m.engagement.cohorts.map((c) => (
            <li key={c.week_start} className={ROW}>
              <div className={TOP}>
                <span className="whitespace-nowrap font-mono text-[13.5px] font-semibold tabular-nums text-white">week of {c.week_start}</span>
                <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-white/55">{c.size} sign-ups</span>
              </div>
              <div className="mt-2.5 grid grid-cols-5 gap-x-1.5 gap-y-2">
                {c.active_pct_by_week.map((v, i) => (
                  <div key={i} className="min-w-0 border-l border-white/[0.1] pl-2">
                    <div className="text-[10.5px] uppercase leading-tight tracking-[0.1em] text-white/40">W{i}</div>
                    <div className={`mt-0.5 font-mono text-[13px] font-semibold tabular-nums ${v == null ? "text-white/30" : cohortCls(v)}`}>{v == null ? "—" : `${v}%`}</div>
                  </div>
                ))}
              </div>
            </li>
          ))}
        >
          <Table
            dense
            head={["Week of", "Sign-ups", ...Array.from({ length: 9 }, (_, i) => `W${i}`)]}
            align={["l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r"]}
            rows={m.engagement.cohorts.map((c) => [
              c.week_start, c.size,
              ...c.active_pct_by_week.map((v, i) => (v == null ? <span key={i} className="text-white/30">—</span> : <span key={i} className={v >= 50 ? "text-accent-green" : v >= 20 ? "text-white/80" : "text-white/45"}>{v}%</span>)),
            ])}
            empty="No sign-ups yet."
          />
        </Rows>
        <Note>Green = half or more came back · white = a fifth or more · grey = fewer.</Note>
      </Card>

      <Quiet title="Everything else" sub="tap any row to open it">
        <Fold title="Weekly levels email" right={<span>not built yet</span>} sub="Opens and clicks for Pro members.">
          <Note>Not built yet (you said skip the email for now). The six weekly levels are on the Levels page; opens and clicks will show here once the email is sending.</Note>
        </Fold>

        <Fold title="How each number is counted">
          <KV rows={Object.entries(m.definitions).map(([k, v]) => [k.replace(/_/g, " "), <span key={k} className="font-sans text-white/70">{v}</span>])} />
          <Note className="mt-3">
            Source, daily activity and billing history are recorded from {m.tracking_since}; earlier sign-ups show as Direct / unknown and have no
            activity before that day. The same numbers are at <code className="break-all">GET /api/moonbag/metrics?days=7</code> for RockBot.
          </Note>
        </Fold>
      </Quiet>
    </div>
  );
}
