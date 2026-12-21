import { getSystemState, listTrades } from "@/lib/moonbag/db";
import { load } from "../_components/data";
import { DivergingBars, LineChart, Meter } from "../_components/charts";
import { DataNotice } from "../_components/Notice";
import { PnlCalendar } from "../_components/PnlCalendar";
import { getPnlDays } from "@/lib/moonbag/pnlCalendar";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Card, Delta, Empty, Fold, Id, Money, Mono, Note, PageHeader, Quiet, RMult, Table, TicketField, TicketFoot, TicketRow, Updated, biasGlyph, biasTone, money, num, when, whenShort } from "../_components/ui";
import { requireOwner } from "@/lib/auth/owner";

const VENUE_LABEL: Record<string, string> = { robinhood: "Robinhood", blofin: "BloFin", coinbase: "Coinbase", other: "Other" };

// 2026-12-16 design pass (the 3-second read): Realized P&L is the one big number, with win rate, average R and the two
// scores as instrument cells beside it and the clocks in the panel's footer; closed trades stack as rows on a phone
// (every field kept) and stay a table from tablet up. Display only: same loaders, same sums, same figures.
const SMALL = "text-[12.5px] font-normal tracking-normal text-white/50";
const pnlCls = (v: unknown) => (v == null || Number(v) === 0 || Number.isNaN(Number(v)) ? "text-white/60" : Number(v) > 0 ? "text-accent-green" : "text-rose-300");

export default async function PerformancePage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(async () => {
    const [closed, state] = await Promise.all([listTrades({ status: "closed" }), getSystemState()]);
    return { closed, state };
  });
  // Real money only: prop-firm (breakout) trades are evaluation results and are tracked on the Prop firm page.
  const closed = (data?.closed ?? []).filter((t) => t.venue !== "breakout");
  const pnlDays = await getPnlDays().catch(() => []); // P&L calendar (Stavros 2026-11-01)
  const pnl = closed.reduce((a, t) => a + Number(t.realized_pnl ?? 0), 0);
  const wins = closed.filter((t) => Number(t.realized_pnl ?? 0) > 0).length;
  const rs = closed.map((t) => t.r_multiple).filter((r): r is number => r != null).map(Number);
  const totalR = rs.reduce((a, b) => a + b, 0);
  const avgR = rs.length ? totalR / rs.length : null;
  const ex = closed.map((t) => t.execution_score).filter((x): x is number => x != null).map(Number);
  const execAcc = ex.length ? ex.reduce((a, b) => a + b, 0) / ex.length : null;
  const winRate = closed.length ? (wins / closed.length) * 100 : null;

  const byVenue = ["robinhood", "blofin", "coinbase", "other"].map((v) => {
    const ts = closed.filter((t) => t.venue === v);
    return { venue: v, n: ts.length, pnl: ts.reduce((a, t) => a + Number(t.realized_pnl ?? 0), 0) };
  });

  // Cumulative R over time, oldest → newest, from the same closed trades.
  const closedKey = (t: (typeof closed)[number]) => String(t.closed_at ?? t.updated_at ?? t.created_at);
  const chrono = closed.filter((t) => t.r_multiple != null).sort((a, b) => closedKey(a).localeCompare(closedKey(b)));
  let run = 0;
  const curve = [0, ...chrono.map((t) => (run += Number(t.r_multiple)))];
  const curveLabels = ["start", ...chrono.map((t) => when(t.closed_at ?? t.updated_at))];

  // Display only: the newest close among the trades shown, and when this page was read.
  const lastClose = closed.map((t) => t.closed_at).filter(Boolean).sort().reverse()[0];
  const readAt = new Date().toISOString();
  const venueName = (v: string) => VENUE_LABEL[v] ?? v;

  return (
    <div className="space-y-5">
      <DataNotice error={error} />
      <PageHeader title="Performance" sub="Closed real-money trades on Robinhood, BloFin and Coinbase. The prop account has its own page." right={<Badge tone="gray">{closed.length} closed trade{closed.length === 1 ? "" : "s"}</Badge>} />

      <BookHero
        state={!closed.length || pnl === 0 ? "ok" : pnl > 0 ? "go" : "stop"}
        label="Realized P&L · all closed trades"
        value={<span className="text-[0.85em] sm:text-[1em]"><Delta v={pnl} prefix="$" arrow={false} /></span>}
        sub={
          !data ? "The trades didn't load, so the figures here are blanks, not real zeros."
          : closed.length ? <>{closed.length} closed trade{closed.length === 1 ? "" : "s"} · total <RMult v={totalR} /> over {rs.length} with an R. <span className="whitespace-nowrap">R = one unit of the risk you planned.</span></>
          : "No closed trades yet."
        }
        foot={
          <>
            <Updated label="last close" at={lastClose} cadenceH={24 * 7} verb="" />
            <Updated label="forecast score" at={data?.state?.computed_at} cadenceH={26} verb="computed" />
            <span className="whitespace-nowrap">page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout
          k="Win rate"
          v={winRate == null ? "—" : `${num(winRate, 0)}%`}
          cls={winRate == null ? "text-white/35" : winRate >= 50 ? "text-accent-green" : "text-amber-200"}
          meter={winRate == null ? undefined : <Meter value={winRate} max={100} tone={winRate >= 50 ? "green" : "amber"} limit={50} height={3} />}
          sub={closed.length ? `${wins} won · ${closed.length - wins} not · tick marks 50%` : "No closed trades yet"}
        />
        <Readout
          k="Average R per trade"
          v={avgR == null ? "—" : <Delta v={avgR} unit="R" arrow={false} />}
          cls={avgR == null ? "text-white/35" : "text-white"}
          sub={<>Total <RMult v={totalR} /> over {rs.length} trade{rs.length === 1 ? "" : "s"}</>}
        />
        <Readout
          k="Forecast accuracy"
          v={<>{num(data?.state?.avg_total_score, 0)}<span className={SMALL}> / 100</span></>}
          meter={<Meter value={Number(data?.state?.avg_total_score ?? 0)} max={100} tone="cyan" height={3} />}
          sub="how well the calls graded · 30-day average"
        />
        <Readout
          k="Execution accuracy"
          v={<>{num(execAcc, 0)}<span className={SMALL}> / 100</span></>}
          meter={<Meter value={Number(execAcc ?? 0)} max={100} tone="cyan" height={3} />}
          sub="how closely trades followed the plan · average score"
        />
      </BookHero>

      <Card title="P&L calendar" right={<span>realized $ per day · Phoenix</span>}>
        <PnlCalendar days={pnlDays} readAt={readAt} />
      </Card>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Cumulative R" right={<Mono>{chrono.length} closed trades with an R</Mono>}>
          {curve.length > 1 ? (
            <LineChart series={curve} labels={curveLabels} format={(v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}R`} />
          ) : (
            <Empty>The curve starts with the first closed trade that has an R multiple.</Empty>
          )}
        </Card>
        <Card title="By venue">
          <DivergingBars
            className="mb-4"
            labelWidth="minmax(90px, 36%)"
            format={(v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`}
            items={byVenue.map((v) => ({ label: VENUE_LABEL[v.venue], sub: `${v.n} trade${v.n === 1 ? "" : "s"}`, value: v.n ? v.pnl : null }))}
          />
          <Table
            head={["Venue", "Closed trades", "Realized P&L"]}
            align={["l", "r", "r"]}
            dense
            rows={byVenue.map((v) => [<span key="v" className="text-white/85">{venueName(v.venue)}</span>, v.n, <Money key="p" v={v.pnl} />])}
          />
        </Card>
      </div>

      <Quiet title="Every trade" sub="tap a row to open it">
      <Fold count={rs.length} title="R by trade" right={<Mono>newest first</Mono>}>
        {rs.length ? (
          <DivergingBars
            labelWidth="minmax(120px, 34%)"
            format={(v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}R`}
            items={closed.filter((t) => t.r_multiple != null).slice(0, 20).map((t) => ({ label: `${t.symbol} ${t.direction}`, sub: `${VENUE_LABEL[t.venue] ?? t.venue} · ${when(t.closed_at)}`, value: Number(t.r_multiple) }))}
          />
        ) : (
          <Empty>No closed trades with an R multiple yet.</Empty>
        )}
        {closed.filter((t) => t.r_multiple != null).length > 20 && <Note>Showing the latest 20; the full list is in the table below.</Note>}
      </Fold>

      <Fold count={closed.length} title="Closed trades">
        {/* Phone: one stacked row per trade, every column of the table kept, no sideways scroll. */}
        <div className="md:hidden">
          {closed.length ? (
            <ul className="divide-y divide-white/[0.06]">
              {closed.map((t) => (
                <li key={t.trade_id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <strong className="text-[16px] font-semibold leading-none tracking-tight text-white">{t.symbol}</strong>
                      <Badge tone={biasTone(t.direction)}>{biasGlyph(t.direction)} {t.direction}</Badge>
                      <span className="text-[12px] text-white/50">{venueName(t.venue)}</span>
                    </div>
                    <span className={`fig font-mono text-[16px] font-semibold leading-none ${pnlCls(t.realized_pnl)}`}>{money(t.realized_pnl)}</span>
                  </div>
                  <TicketRow className="mt-3">
                    <TicketField k="Entry" v={num(t.entry)} />
                    <TicketField k="Exit" v={num(t.exit_price)} />
                    <TicketField k="R" v={<RMult v={t.r_multiple} />} />
                    <TicketField k="Execution" v={<>{num(t.execution_score, 0)}<span className="text-[11px] font-normal text-white/40"> / 100</span></>} />
                  </TicketRow>
                  <TicketFoot>
                    <span className="whitespace-nowrap">closed <span className="text-white/75">{when(t.closed_at)}</span></span>
                    <Id>{t.trade_id}</Id>
                  </TicketFoot>
                </li>
              ))}
            </ul>
          ) : <Empty>No closed trades yet.</Empty>}
        </div>
        <div className="hidden md:block">
        <Table
          head={["Trade", "Venue", "Symbol", "Dir", "Entry → Exit", "P&L", "R", "Exec.", "Closed"]}
          align={["l", "l", "l", "l", "r", "r", "r", "r", "l"]}
          minWidth={880}
          rows={closed.map((t) => [
            <Id key="i">{t.trade_id}</Id>, venueName(t.venue), <strong key="s" className="text-white">{t.symbol}</strong>,
            <Badge key="d" tone={biasTone(t.direction)}>{biasGlyph(t.direction)} {t.direction}</Badge>,
            `${num(t.entry)} → ${num(t.exit_price)}`,
            <span key="p" className={pnlCls(t.realized_pnl)}>{money(t.realized_pnl)}</span>,
            <RMult key="r" v={t.r_multiple} />,
            num(t.execution_score, 0),
            <span key="c" className="whitespace-nowrap text-white/60">{when(t.closed_at)}</span>,
          ])}
          empty="No closed trades yet."
        />
        </div>
      </Fold>
      </Quiet>
    </div>
  );
}
