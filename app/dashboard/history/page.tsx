import { listAlerts, listEvaluationDetails, listTheses, listTrades } from "@/lib/moonbag/db";
import type { ReactNode } from "react";
import { load } from "../_components/data";
import { ScoreBar } from "../_components/charts";
import { DataNotice } from "../_components/Notice";
import { Readout } from "../_components/Book";
import { Badge, Empty, Fold, Id, LongText, Mono, PageHeader, Quiet, RMult, Table, TicketField, TicketFoot, TicketRow, ago, biasGlyph, biasTone, money, num, statusTone, when, whenShort } from "../_components/ui";
import { requireOwner } from "@/lib/auth/owner";

// 2026-12-19 design pass (the 3-second read): the four counts sit in the desk's hairline instrument cells, trades first,
// each with the time of its newest record; on a phone every list is stacked rows (every column of the table kept, no
// sideways scroll) and stays a table from tablet up. Display only: same loaders, same counts, same figures.
const scoreTone = (v: number | null | undefined) => (v == null ? "gray" : Number(v) >= 70 ? "green" : Number(v) >= 50 ? "cyan" : "amber");
const VENUE_LABEL: Record<string, string> = { robinhood: "Robinhood", blofin: "BloFin", coinbase: "Coinbase", breakout: "Prop (eval)", other: "Other" };
const venueName = (v: string) => VENUE_LABEL[v] ?? v;
const pnlCls = (v: unknown) => (v == null || Number(v) === 0 || Number.isNaN(Number(v)) ? "text-white/60" : Number(v) > 0 ? "text-accent-green" : "text-rose-300");
const words = (t: string) => t.replace(/_/g, " ");
const arrow = (c: string) => (c === "cross_up" ? "↑ " : c === "cross_down" ? "↓ " : "");

/** A cell's own clock: the newest record behind the count (the lists arrive newest first). */
function Newest({ at, loaded }: { at?: string | null; loaded: boolean }) {
  if (!loaded) return <span className="text-amber-200">didn&apos;t load — a blank, not a zero</span>;
  return <span className="font-mono tabular-nums">newest · <span className="text-white/75">{at ? whenShort(at) : "none yet"}</span>{at ? ` (${ago(at)})` : ""}</span>;
}

/** Phone: stacked rows inside the fold. Tablet and up: the full table. */
function Rows({ n, empty, phone, children }: { n: number; empty: string; phone: ReactNode; children: ReactNode }) {
  if (!n) return <Empty>{empty}</Empty>;
  return (
    <>
      <ul className="max-h-[640px] divide-y divide-white/[0.06] overflow-y-auto md:hidden">{phone}</ul>
      <div className="hidden md:block">{children}</div>
    </>
  );
}
const ROW = "py-3.5 first:pt-1 last:pb-0";
const TOP = "flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5";
const COIN = "text-[16px] font-semibold leading-none tracking-tight text-white";

export default async function HistoryPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(async () => {
    const [theses, evals, trades, alerts] = await Promise.all([
      listTheses({ limit: 300 }), listEvaluationDetails(300), listTrades({ limit: 300 }), listAlerts(),
    ]);
    return { theses, evals, trades, alerts };
  });
  const theses = data?.theses ?? [];
  const evals = data?.evals ?? [];
  const trades = data?.trades ?? [];
  const alerts = data?.alerts ?? [];
  // Display only: the newest record of each kind, and when this page was read.
  const newest = (xs: (string | null | undefined)[]) => xs.filter(Boolean).sort().reverse()[0];
  const loaded = !!data;
  const readAt = new Date().toISOString();
  const count = (n: number) => (loaded ? n : "—");

  return (
    <div className="space-y-5">
      <DataNotice error={error} />
      <PageHeader title="History" sub="The full record: every trade, call, grade and alert. Nothing here is ever rewritten — a correction is saved as a new version." />

      <section aria-label="What is on file" className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
        <div className="overflow-hidden">
          <div className="-ml-px -mt-px grid grid-cols-2 lg:grid-cols-4">
            <Readout k="Trades" v={count(trades.length)} cls={loaded ? "text-white" : "text-white/35"}
              sub={<>{`${trades.filter((t) => t.status === "open").length} open · ${trades.filter((t) => t.status === "closed").length} closed`}<br /><Newest at={newest(trades.map((t) => t.created_at))} loaded={loaded} /></>} />
            <Readout k="Theses & versions" v={count(theses.length)} cls={loaded ? "text-white" : "text-white/35"}
              sub={<>{`${theses.filter((t) => t.status === "active").length} active · ${theses.filter((t) => t.supersedes).length} revisions`}<br /><Newest at={newest(theses.map((t) => t.created_at))} loaded={loaded} /></>} />
            <Readout k="Evaluations" v={count(evals.length)} cls={loaded ? "text-white" : "text-white/35"}
              sub={<>{evals.length ? `avg ${num(evals.reduce((a, e) => a + Number(e.total_score ?? 0), 0) / evals.length, 1)} / 100` : "none yet"}<br /><Newest at={newest(evals.map((e) => e.evaluated_at))} loaded={loaded} /></>} />
            <Readout k="Alerts" v={count(alerts.length)} cls={loaded ? "text-white" : "text-white/35"}
              sub={<>{`${alerts.filter((a) => a.status === "active").length} active · ${alerts.filter((a) => a.status === "triggered").length} triggered`}<br /><Newest at={newest(alerts.map((a) => a.created_at))} loaded={loaded} /></>} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.06] px-4 py-3 font-mono text-[11.5px] tabular-nums text-white/45 md:px-5">
          <span className="whitespace-nowrap">page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          <span>each list holds the newest 300 at most</span>
        </div>
      </section>

      <Quiet title="The record" sub="tap a list to open it">
      <Fold count={trades.length} title="Every trade" right={<Mono>newest first · up to 300</Mono>}>
        <Rows n={trades.length} empty="No trades on file yet." phone={trades.map((t) => (
          <li key={t.trade_id} className={ROW}>
            <div className={TOP}>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <strong className={COIN}>{t.symbol}</strong>
                <Badge tone={biasTone(t.direction)}>{biasGlyph(t.direction)} {t.direction}</Badge>
                <Badge tone={statusTone(t.status)} dot>{t.status}</Badge>
              </div>
              <span className={`fig font-mono text-[16px] font-semibold leading-none ${pnlCls(t.realized_pnl)}`}>{money(t.realized_pnl)}</span>
            </div>
            <TicketFoot className="!mt-2.5 !border-t-0 !pt-0">
              <span className="whitespace-nowrap">{venueName(t.venue)}</span>
              <span className="whitespace-nowrap">R <RMult v={t.r_multiple} /></span>
              <span className="whitespace-nowrap">created <span className="text-white/75">{when(t.created_at)}</span></span>
            </TicketFoot>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5"><Id>{t.trade_id}</Id><Id>{t.thesis_id}</Id></div>
          </li>
        ))}>
        <Table
          head={["Trade", "Thesis", "Venue", "Symbol", "Direction", "Status", "P&L", "R", "Created"]}
          align={["l", "l", "l", "l", "l", "l", "r", "r", "l"]}
          minWidth={900}
          dense
          maxHeight={640}
          rows={trades.map((t) => [
            <Id key="i">{t.trade_id}</Id>, <Id key="t">{t.thesis_id}</Id>, venueName(t.venue), <strong key="s" className="text-white">{t.symbol}</strong>,
            <Badge key="d" tone={biasTone(t.direction)}>{biasGlyph(t.direction)} {t.direction}</Badge>,
            <Badge key="st" tone={statusTone(t.status)} dot>{t.status}</Badge>,
            <span key="p" className={pnlCls(t.realized_pnl)}>{money(t.realized_pnl)}</span>,
            <RMult key="r" v={t.r_multiple} />,
            <span key="c" className="whitespace-nowrap text-white/60">{when(t.created_at)}</span>,
          ])}
        />
        </Rows>
      </Fold>

      <Fold count={theses.length} title="Every thesis & version" right={<Mono>newest first · up to 300</Mono>}>
        <Rows n={theses.length} empty="No theses on file yet." phone={theses.map((t) => (
          <li key={t.thesis_id} className={ROW}>
            <div className={TOP}>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <strong className={COIN}>{t.asset}</strong>
                <Badge tone={biasTone(t.bias)}>{biasGlyph(t.bias)} {t.bias}</Badge>
                <Badge tone={statusTone(t.status)} dot>{t.status}</Badge>
              </div>
              <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-white/60">{t.thesis_date}</span>
            </div>
            <TicketRow className="mt-3">
              <TicketField k="Setup score" v={<>{num(t.setup_score, 1)}{t.setup_grade ? <span className="text-[11px] font-normal text-white/45"> {t.setup_grade}</span> : null}</>} />
              <TicketField k="Decision" v={<span className="font-sans text-[13px] uppercase tracking-wide text-white/80">{t.decision.replace("_", " ")}</span>} />
            </TicketRow>
            {t.supersedes && (
              <div className="mt-2.5 min-w-0 text-[12px] leading-snug text-white/45">
                <span className="text-white/40">replaces </span><Id>{t.supersedes}</Id>
                <LongText text={t.change_reason} max={90} className="text-[12px] leading-snug text-white/45" />
              </div>
            )}
            <TicketFoot>
              <span className="whitespace-nowrap">published <span className="text-white/75">{when(t.created_at)}</span></span>
              <Id>{t.thesis_id}</Id>
            </TicketFoot>
          </li>
        ))}>
        <Table
          head={["Thesis", "Date", "Asset", "Bias", "Setup", "Decision", "Status", "Replaces / reason", "Published"]}
          align={["l", "l", "l", "l", "r", "l", "l", "l", "l"]}
          minWidth={1000}
          dense
          maxHeight={640}
          rows={theses.map((t) => [
            <Id key="i">{t.thesis_id}</Id>, <span key="d" className="whitespace-nowrap">{t.thesis_date}</span>, <strong key="a" className="text-white">{t.asset}</strong>,
            <Badge key="b" tone={biasTone(t.bias)}>{biasGlyph(t.bias)} {t.bias}</Badge>,
            <span key="s" className="whitespace-nowrap">{num(t.setup_score, 1)} <span className="text-white/45">{t.setup_grade ?? ""}</span></span>,
            <span key="dc" className="whitespace-nowrap uppercase text-[12px] tracking-wide text-white/70">{t.decision.replace("_", " ")}</span>, <Badge key="st" tone={statusTone(t.status)} dot>{t.status}</Badge>,
            t.supersedes ? <span key="v" className="block min-w-[220px]"><Id>{t.supersedes}</Id><LongText text={t.change_reason} max={90} className="text-[12px] leading-snug text-white/45" /></span> : "—",
            <span key="p" className="whitespace-nowrap text-white/60">{when(t.created_at)}</span>,
          ])}
        />
        </Rows>
      </Fold>

      <Fold count={evals.length} title="Every evaluation" right={<Mono>component scores out of 100</Mono>}>
        <Rows n={evals.length} empty="No evaluations on file yet. A thesis is graded after it plays out." phone={evals.map((e) => (
          <li key={e.evaluation_id} className={ROW}>
            <div className={TOP}>
              <Id>{e.thesis_id}</Id>
              <span className="whitespace-nowrap font-mono text-[11.5px] tabular-nums text-white/45">graded <span className="text-white/75">{when(e.evaluated_at)}</span></span>
            </div>
            <TicketRow cols={6} className="mt-3">
              <TicketField k="Total" v={<>{num(e.total_score, 1)}<span className="text-[11px] font-normal text-white/40"> / 100</span></>} />
              <TicketField k="Direction" v={num(e.direction_score, 0)} />
              <TicketField k="Levels" v={num(e.levels_score, 0)} />
              <TicketField k="Setup" v={num(e.setup_score, 0)} />
              <TicketField k="Invalidation" v={num(e.invalidation_score, 0)} />
              <TicketField k="Target" v={num(e.target_score, 0)} />
            </TicketRow>
            <div className="mt-2.5"><Id>{e.evaluation_id}</Id></div>
          </li>
        ))}>
        <Table
          head={["Evaluation", "Thesis", "Direction", "Levels", "Setup", "Invalidation", "Target", "Total", "Graded"]}
          align={["l", "l", "r", "r", "r", "r", "r", "l", "l"]}
          minWidth={900}
          dense
          maxHeight={640}
          rows={evals.map((e) => [
            <Id key="i">{e.evaluation_id}</Id>, <Id key="t">{e.thesis_id}</Id>,
            num(e.direction_score, 0), num(e.levels_score, 0), num(e.setup_score, 0), num(e.invalidation_score, 0), num(e.target_score, 0),
            <ScoreBar key="x" value={e.total_score} tone={scoreTone(e.total_score)} label={num(e.total_score, 1)} width="w-[120px]" />,
            <span key="g" className="whitespace-nowrap text-white/60">{when(e.evaluated_at)}</span>,
          ])}
        />
        </Rows>
      </Fold>

      <Fold count={alerts.length} title="Every alert" right={<Mono>newest first · up to 300</Mono>}>
        <Rows n={alerts.length} empty="No price alerts on file yet." phone={alerts.map((a) => (
          <li key={a.alert_id} className={ROW}>
            <div className={TOP}>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <strong className={COIN}>{a.asset}</strong>
                <span className="whitespace-nowrap text-[12.5px] text-white/70">{arrow(a.condition)}{words(a.condition)}</span>
                <Badge tone={statusTone(a.status)} dot>{a.status}</Badge>
              </div>
              <span className="fig font-mono text-[16px] font-semibold leading-none text-white">{num(a.trigger_price)}</span>
            </div>
            <TicketFoot className="!mt-2.5 !border-t-0 !pt-0">
              <span className="whitespace-nowrap">created <span className="text-white/75">{when(a.created_at)}</span></span>
              <Id>{a.alert_id}</Id>
              <Id>{a.thesis_id}</Id>
            </TicketFoot>
          </li>
        ))}>
        <Table
          head={["Alert", "Thesis", "Asset", "Condition", "Trigger", "Status", "Created"]}
          align={["l", "l", "l", "l", "r", "l", "l"]}
          minWidth={820}
          dense
          maxHeight={640}
          rows={alerts.map((a) => [
            <Id key="i">{a.alert_id}</Id>, <Id key="t">{a.thesis_id}</Id>, <strong key="a" className="text-white">{a.asset}</strong>, <span key="c" className="whitespace-nowrap">{arrow(a.condition)}{words(a.condition)}</span>, num(a.trigger_price),
            <Badge key="s" tone={statusTone(a.status)} dot>{a.status}</Badge>, <span key="cr" className="whitespace-nowrap text-white/60">{when(a.created_at)}</span>,
          ])}
        />
        </Rows>
      </Fold>
      </Quiet>
    </div>
  );
}
