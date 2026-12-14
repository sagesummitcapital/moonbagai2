import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { pubTracker, type TrackerTrade } from "@/lib/member/pub";
import { RISK, START, trackerStats } from "@/lib/member/tracker";
import { fmt, rr, usd } from "@/lib/moonbag/site";
import { Card, Disclaimer, H, More, PageTitle, Stamp, Upgrade, when } from "../_components/ui";
import { EquityCurve } from "../_components/EquityCurve";

export const dynamic = "force-dynamic";

// Hypothetical profit tracker (Stavros 2026-12-11), open to every member, free, Pro and expired alike.
// A $10,000 account that took every A+ setup delivered after this member signed up, $100 risk (1R) per trade.
// Rows come from pub_tracker(), which masks live setups the member's tier doesn't see live yet.
const tone = (v: number | null | undefined) => ((v ?? 0) > 0 ? "text-accent-green" : (v ?? 0) < 0 ? "text-red-300" : "");
const signedUsd = (v: number) => (Math.abs(v) < 0.5 ? usd(0) : `${v > 0 ? "+" : ""}${usd(v)}`);
const signedPct = (v: number) => (Math.abs(v) < 0.05 ? "0.0%" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const SKIP: Record<string, string> = { missed: "Target hit before entry", expired: "Expired unfilled", cancelled: "Cancelled" };
const RESULT: Record<string, string> = { target: "Hit target", stop: "Stopped", breakeven: "Break-even", time_exit: "Timed out" };

export default async function TrackerPage({ searchParams }: { searchParams: { scope?: string; preview?: string } }) {
  const m = await getMember();
  if (!m) return null;
  const btcOnly = searchParams.scope === "btc";
  // Owner-only preview so the desk can see a filled-in tracker before any member has history.
  const previewDays = m.isOwner ? Math.min(3650, Math.max(0, Math.floor(Number(searchParams.preview) || 0))) : 0;
  const since = previewDays > 0 ? new Date(Date.now() - previewDays * 86_400_000).toISOString() : m.created_at;

  const tr = await pubTracker(m.tier, since);
  const trades = tr.trades.filter((t) => !btcOnly || t.symbol === "BTC");
  const s = trackerStats(trades, since);
  const skipped = tr.skipped.filter((k) => !btcOnly || k.symbol === "BTC");
  const lockedOpen = trades.filter((t) => t.locked).length;
  const href = (scope?: string) => `/app/tracker?${new URLSearchParams({ ...(scope ? { scope } : {}), ...(previewDays ? { preview: String(previewDays) } : {}) })}`;
  const pill = (on: boolean) => `rounded-full px-3 py-1 transition ${on ? "bg-white font-medium text-black" : "text-white/60 hover:text-white"}`;
  const sample = s.closed.length;

  return (
    <div className="space-y-4">
      <PageTitle sub={<>Every A+ setup posted since you joined ({when(since)}), taken at ${RISK} risk a trade. Hypothetical.</>}>
        Profit tracker
      </PageTitle>
      {previewDays > 0 && <p className="-mt-3 text-[12px] text-white/40">Owner preview: starting {previewDays} days ago instead of your sign-up date.</p>}

      <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1 text-[13px]">
        <Link href={href()} className={pill(!btcOnly)}>All A+ setups</Link>
        <Link href={href("btc")} className={pill(btcOnly)}>BTC only</Link>
      </div>

      {/* The headline: where the $10,000 stands now */}
      <Card className="relative overflow-hidden">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-white/60">Hypothetical balance</span>
          <Stamp at={tr.as_of} />
        </div>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3">
          <span className="fig text-[42px] font-semibold leading-none">{usd(s.balance)}</span>
          <span className={`fig text-[15px] ${tone(s.netR)}`}>{sample ? rr(s.netR) : "0R"} · {signedUsd(s.pnl)} · {signedPct(s.returnPct)}</span>
        </div>
        <p className="mt-1 text-[13px] text-white/45">Started at {usd(START)} on {day(since)}</p>

        <div className="mt-5"><EquityCurve points={s.curve} start={START} /></div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            ["Net R", sample ? rr(s.netR) : "0R", tone(s.netR)],
            ["Closed trades", String(sample), ""],
            ["Win rate", s.winRate == null ? "—" : `${Math.round(s.winRate)}%`, ""],
          ].map(([k, v, c]) => (
            <div key={k} className="rounded-2xl bg-white/[0.04] px-2 py-4">
              <div className={`fig text-[22px] ${c}`}>{v}</div>
              <div className="mt-0.5 text-[12px] text-white/45">{k}</div>
            </div>
          ))}
        </div>
        {sample > 0 && (
          <p className="mt-3 text-[13px] text-white/50">
            {s.wins} won · {s.losses} lost{s.flat ? ` · ${s.flat} break-even or flat` : ""} · biggest drop from a high {usd(s.maxDrawdown)}
            {sample < 30 ? ". Small sample: a few trades can swing this a lot." : "."}
          </p>
        )}
      </Card>

      {sample === 0 && s.open.length === 0 && (
        <Card>
          <p className="text-[14px] leading-relaxed text-white/60">
            No A+ trade has filled since you joined on {when(since)}
            {skipped.length > 0 ? `. ${skipped.length} A+ ${skipped.length === 1 ? "setup was" : "setups were"} posted but never filled, so ${skipped.length === 1 ? "it isn't a trade" : "they aren't trades"} (listed below)` : ""}.
            A+ is the engine&apos;s highest grade, so it doesn&apos;t come every day. Each one lands here the moment it fills, with its R, losses included.
          </p>
          {m.isOwner && !previewDays && (
            <Link href="/app/tracker?preview=60" className="mt-3 mr-4 inline-block text-[13px] text-white/60 underline decoration-white/25 underline-offset-2 hover:text-white">
              Owner: preview the last 60 days
            </Link>
          )}
          <Link href="/app/scorecard" className="mt-3 inline-block text-[13px] text-white/60 underline decoration-white/25 underline-offset-2 hover:text-white">
            See the full track record meanwhile
          </Link>
        </Card>
      )}

      {/* Stavros 2026-12-14: every trade flows Setup → Active or Invalidated → Closed */}
      <Flow counts={[s.waiting.length, s.open.length, skipped.length, sample]} />

      <Card>
        <H right={<span className="text-[12px] text-white/40">waiting for price to reach entry</span>}><StageDot c="bg-white/40" />Setup</H>
        {s.waiting.length === 0 ? <p className="text-[13px] text-white/45">No A+ setup is waiting for entry right now.</p> : (
          <ul className="divide-y divide-white/[0.06]">{[...s.waiting].reverse().map((t) => <Row key={t.id} t={t} />)}</ul>
        )}
      </Card>

      <Card>
        <H right={<span className="text-[12px] text-white/40">${RISK} at risk each · updates every 15 min</span>}><StageDot c="bg-accent-green" />Active</H>
        {s.open.length === 0 ? <p className="text-[13px] text-white/45">No trade is open right now.</p> : (
          <ul className="divide-y divide-white/[0.06]">{s.open.map((t) => <Row key={t.id} t={t} />)}</ul>
        )}
        {lockedOpen > 0 && m.tier !== "pro" && <Upgrade text="See entries, stops and targets on every open trade as they happen." />}
      </Card>

      {skipped.length > 0 && (
        <Card>
          <More label={<><StageDot c="bg-amber-300" />Invalidated: never filled ({skipped.length})</>}>
            <ul className="divide-y divide-white/[0.06] text-[13.5px]">
              {skipped.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 py-2">
                  <span><span className="font-medium text-white/85">{k.symbol}</span> <span className="text-white/50">{k.direction}</span></span>
                  <span className="text-[12px] text-white/45">{SKIP[k.status]} · posted {when(k.created_at)}</span>
                </li>
              ))}
            </ul>
          </More>
        </Card>
      )}

      {sample > 0 && (
        <Card>
          <H right={<span className="text-[12px] text-white/40">newest first</span>}><StageDot c="bg-white/70" />Closed</H>
          <ul className="divide-y divide-white/[0.06]">{[...s.closed].reverse().map((t) => <Row key={t.id} t={t} />)}</ul>
        </Card>
      )}

      <Card>
        <More label="How this is counted">
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-white/60">
            <li>Every setup graded A+ and posted on or after your sign-up date is taken, at the posted entry, with the posted stop and first target. Nothing is picked after the fact.</li>
            <li>Each trade risks a flat ${RISK} (1R) of a {usd(START)} starting balance, so a trade that makes 2R adds ${2 * RISK} and a stopped trade loses about ${RISK}. No compounding.</li>
            <li>Results are the same R grades as the track record, net of the fees the engine models. Real fills, slippage and funding can be worse.</li>
            <li>Limit setups that never filled are not trades and don&apos;t count: {skipped.length} since you joined{skipped.length ? ", listed under Invalidated" : ""}.</li>
            <li>Profit % is the best move in the trade's favour since it filled, Drawdown % the worst move against it (capped at the stop), Now % where it stands, all as % of the entry price. Open trades update every 15 minutes.</li>
            <li>One position per coin and side: an A+ call on a coin and side the account is already in is the same trade, so its R counts once{s.sameTrade.length ? ` (${s.sameTrade.length} so far)` : ""}.</li>
            <li>Several A+ setups often fire together in one market move, so wins and losses tend to come in clusters.</li>
          </ul>
        </More>
      </Card>

      <Disclaimer>
        Hypothetical results. No real money was traded and no account of yours is shown here. Hypothetical results have
        limits: they are worked out after the fact, don&apos;t include every real-world cost, and don&apos;t reflect the
        decisions you would have made. Educational information, not financial advice. Past results don&apos;t promise future ones.
      </Disclaimer>
    </div>
  );
}

const pc = (v: number | null | undefined) => (v == null ? "—" : `${Number(v).toFixed(2)}%`);
const spc = (v: number | null | undefined) => (v == null ? "—" : `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}%`);

function StageDot({ c }: { c: string }) {
  return <span className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${c}`} />;
}

/** Setup → Active / Invalidated → Closed, with how many are in each stage. */
function Flow({ counts }: { counts: number[] }) {
  const [setup, active, invalid, closed] = counts;
  const box = (label: string, n: number, c: string) => (
    <div className="min-w-0 flex-1 rounded-2xl bg-white/[0.04] px-2 py-3 text-center">
      <div className="fig text-[20px]">{n}</div>
      <div className="mt-0.5 truncate text-[12px] text-white/55"><StageDot c={c} />{label}</div>
    </div>
  );
  const arrow = <span aria-hidden className="shrink-0 px-1 text-white/30">→</span>;
  return (
    <div className="flex items-center">
      {box("Setup", setup, "bg-white/40")}{arrow}
      <div className="flex min-w-0 flex-[2] flex-col gap-1.5">{box("Active", active, "bg-accent-green")}{box("Invalidated", invalid, "bg-amber-300")}</div>{arrow}
      {box("Closed", closed, "bg-white/70")}
    </div>
  );
}

function Row({ t }: { t: TrackerTrade }) {
  const closed = t.outcome_r != null;
  const waiting = t.status === "working";
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{t.symbol}</span>
          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${t.direction === "long" ? "bg-accent-green/15 text-accent-green" : "bg-red-400/15 text-red-300"}`}>{t.direction}</span>
        </div>
        <div className="mt-0.5 truncate text-[12px] text-white/45">
          {t.locked
            ? (waiting ? `Posted ${when(t.created_at)} · details with Pro` : `In a trade since ${when(t.filled_at)} · details with Pro`)
            : waiting
              ? `Posted ${when(t.created_at)} · entry ${fmt(t.entry)} · stop ${fmt(t.stop)} · target ${fmt(t.tp1)}${t.expires_at ? ` · good until ${when(t.expires_at)}` : ""}`
            : closed
              ? `${RESULT[t.status] ?? t.status} · ${when(t.resolved_at)} · entry ${fmt(t.entry)}`
              : `Entered ${when(t.filled_at)} · entry ${fmt(t.entry)} · stop ${fmt(t.stop)} · target ${fmt(t.tp1)}`}
        </div>
        {!waiting && t.mfe_pct != null && (
          <div className="fig mt-0.5 text-[12px] text-white/55">
            {closed ? "Closed" : "Now"} <span className={tone(t.pnl_pct)}>{spc(t.pnl_pct)}</span>
            <span className="text-white/35"> · Profit </span><span className="text-accent-green">{pc(t.mfe_pct)}</span>
            <span className="text-white/35"> · Drawdown </span><span className="text-red-300">{pc(t.mae_pct)}</span>
          </div>
        )}
      </div>
      <div className="shrink-0 text-right">
        {closed ? (
          <>
            <div className={`fig ${tone(t.outcome_r)}`}>{signedUsd((t.outcome_r as number) * RISK)}</div>
            <div className="fig text-[11.5px] text-white/40">{rr(t.outcome_r)}</div>
          </>
        ) : waiting ? (
          <div className="text-[12px] text-white/45">Waiting</div>
        ) : t.r_now != null ? (
          <>
            <div className={`fig ${tone(t.r_now)}`}>{signedUsd(t.r_now * RISK)}</div>
            <div className="fig text-[11.5px] text-white/40"><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-accent-green align-middle" />{rr(t.r_now)} now</div>
          </>
        ) : (
          <div className="text-[12px] text-white/55"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent-green align-middle" />Open</div>
        )}
      </div>
    </li>
  );
}
