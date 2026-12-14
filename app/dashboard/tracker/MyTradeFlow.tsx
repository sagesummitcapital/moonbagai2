// Stavros 2026-12-14: "i want a tracker for trades i actually take, which i will send to grok as i have been".
// His own BloFin + prop (Breakout) trades in the same flow as the member Profit tracker:
// Setup → Active / Invalidated → Closed. Data: mb_my_trade_flow() (limits + trades Grok logs; % from 15m candles).
import { Badge, Card, Empty, Id, money, px2, when } from "../_components/ui";

export type FlowTrade = {
  id: string; venue: string; account?: string | null; symbol: string; side: "long" | "short"; origin?: string | null;
  entry: number | null; stop: number | null; first_stop?: number | null; target: number | null;
  opened_at?: string | null; closed_at?: string | null; exit?: number | null; exit_reason?: string | null; price?: number | null;
  pnl_pct?: number | null; mfe_pct?: number | null; mae_pct?: number | null; r?: number | null; usd?: number | null; risk_usd?: number | null;
};
export type FlowLimit = {
  id: string; venue: string; symbol: string; side: "long" | "short"; origin: string; entry: number; stop: number | null; target: number | null;
  plan_r?: number | null; grade?: string | null; created_at: string; expires_at?: string | null; status: string; notes?: string | null; why?: string | null; price?: number | null;
};
export type MyFlow = { as_of: string; days: number; setup: FlowLimit[]; active: FlowTrade[]; invalidated: FlowLimit[]; closed: FlowTrade[] };

const tone = (v: number | null | undefined) => (v == null || v === 0 ? "text-white/70" : v > 0 ? "text-accent-green" : "text-rose-300");
const pc = (v: number | null | undefined) => (v == null ? "—" : `${Number(v).toFixed(2)}%`);
const spc = (v: number | null | undefined) => (v == null ? "—" : `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}%`);
const sr = (v: number | null | undefined) => (v == null ? "—" : `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}R`);
const venueName = (t: { venue: string; account?: string | null }) => (t.venue === "breakout" ? `Breakout${t.account ? ` · ${t.account}` : ""}` : t.venue === "blofin" ? "BloFin" : t.venue);
const Side = ({ s }: { s: string }) => <span className={`text-[12px] font-semibold uppercase ${s === "short" ? "text-rose-300" : "text-accent-green"}`}>{s}</span>;
const Dot = ({ c }: { c: string }) => <span className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${c}`} />;

function Stage({ label, n, c }: { label: string; n: number; c: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5 text-center">
      <div className="fig font-mono text-[20px] text-white">{n}</div>
      <div className="mt-0.5 truncate text-[12px] text-white/55"><Dot c={c} />{label}</div>
    </div>
  );
}

function PctLine({ t, closed }: { t: FlowTrade; closed: boolean }) {
  if (t.pnl_pct == null && t.mfe_pct == null) return null;
  return (
    <div className="fig mt-1 font-mono text-[12px] tabular-nums text-white/55">
      {closed ? "closed" : "now"} <span className={tone(t.pnl_pct)}>{spc(t.pnl_pct)}</span>
      <span className="text-white/35"> · profit </span><span className="text-accent-green">{pc(t.mfe_pct)}</span>
      <span className="text-white/35"> · drawdown </span><span className="text-rose-300">{pc(t.mae_pct)}</span>
    </div>
  );
}

function TradeRow({ t, closed }: { t: FlowTrade; closed: boolean }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-white">{t.symbol}</span><Side s={t.side} />
          <span className="text-[12px] text-white/40">{venueName(t)}</span>
          {t.origin === "moonbag" && <Badge tone="cyan">Moonbag call</Badge>}
        </div>
        <div className="mt-0.5 font-mono text-[12px] tabular-nums text-white/60">
          entry {px2(t.entry)} · stop {px2(t.stop)}{t.target != null ? ` · target ${px2(t.target)}` : ""}
          {closed ? (t.exit != null ? ` · exit ${px2(t.exit)}` : "") : t.price != null ? ` · price ${px2(t.price)}` : ""}
        </div>
        <PctLine t={t} closed={closed} />
        <div className="mt-0.5 text-[11.5px] text-white/40">
          {closed ? `closed ${when(t.closed_at)}${t.exit_reason ? ` · ${t.exit_reason}` : ""}` : `open since ${when(t.opened_at)}`} · <Id>{t.id}</Id>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`fig font-mono text-[15px] font-semibold ${tone(t.usd)}`}>{t.usd == null ? "—" : money(Number(t.usd))}</div>
        <div className={`fig font-mono text-[12px] ${tone(t.r)}`}>{sr(t.r)}{closed ? "" : " now"}</div>
      </div>
    </li>
  );
}

function LimitRow({ o, dead }: { o: FlowLimit; dead: boolean }) {
  const away = o.price != null && o.entry ? (Math.abs(o.price - o.entry) / o.entry) * 100 : null;
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-white">{o.symbol}</span><Side s={o.side} />
          <span className="text-[12px] text-white/40">{venueName(o)}</span>
          {o.origin === "moonbag" && <Badge tone="cyan">Moonbag pick</Badge>}
          {o.grade && <Badge tone={o.grade === "A+" ? "green" : "gray"}>{o.grade}</Badge>}
        </div>
        <div className="mt-0.5 font-mono text-[12px] tabular-nums text-white/60">
          limit {px2(o.entry)} · stop {px2(o.stop)}{o.target != null ? ` · target ${px2(o.target)}` : ""}
          {!dead && away != null ? ` · ${away.toFixed(2)}% away` : ""}
        </div>
        <div className="mt-0.5 text-[11.5px] text-white/40">
          {dead ? `${o.why ?? o.status} · placed ${when(o.created_at)}` : `placed ${when(o.created_at)}${o.expires_at ? ` · good until ${when(o.expires_at)}` : ""}`} · <Id>{o.id}</Id>
        </div>
      </div>
      <div className="shrink-0 text-right text-[12px] text-white/45">{dead ? "not filled" : "waiting"}</div>
    </li>
  );
}

export function MyTradeFlow({ flow }: { flow: MyFlow | null }) {
  if (!flow) return null;
  const closedR = flow.closed.reduce((a, t) => a + Number(t.r ?? 0), 0);
  const closedUsd = flow.closed.reduce((a, t) => a + Number(t.usd ?? 0), 0);
  const openUsd = flow.active.reduce((a, t) => a + Number(t.usd ?? 0), 0);
  return (
    <Card
      title="Your trades: Setup → Active / Invalidated → Closed"
      right={<span className="font-mono text-[12px] text-white/45">BloFin + prop · from what you send Grok · last {flow.days} days</span>}
      sub="Setup = a limit you placed, not filled yet. Active = in the trade. Invalidated = the limit was cancelled or expired. Closed = done. Profit % is the best move for you since entry, drawdown % the worst against you (capped at the stop), as % of entry; open trades update every 15 minutes."
    >
      <div className="flex items-center gap-1.5">
        <Stage label="Setup" n={flow.setup.length} c="bg-white/40" />
        <span aria-hidden className="text-white/30">→</span>
        <div className="flex min-w-0 flex-[2] flex-col gap-1.5">
          <Stage label="Active" n={flow.active.length} c="bg-accent-green" />
          <Stage label="Invalidated" n={flow.invalidated.length} c="bg-amber-300" />
        </div>
        <span aria-hidden className="text-white/30">→</span>
        <Stage label="Closed" n={flow.closed.length} c="bg-white/70" />
      </div>

      <div className="mt-4 space-y-4">
        <section>
          <h3 className="text-[13px] font-medium text-white/80"><Dot c="bg-white/40" />Setup</h3>
          {flow.setup.length ? <ul className="divide-y divide-white/[0.05]">{flow.setup.map((o) => <LimitRow key={o.id} o={o} dead={false} />)}</ul> : <Empty>No limit waiting. Tell Grok when you place one and it shows here.</Empty>}
        </section>
        <section>
          <h3 className="flex items-center justify-between text-[13px] font-medium text-white/80">
            <span><Dot c="bg-accent-green" />Active</span>
            {flow.active.length > 0 && <span className={`font-mono text-[12px] ${tone(openUsd)}`}>{money(openUsd)} open</span>}
          </h3>
          {flow.active.length ? <ul className="divide-y divide-white/[0.05]">{flow.active.map((t) => <TradeRow key={t.id} t={t} closed={false} />)}</ul> : <Empty>No open trade.</Empty>}
        </section>
        {flow.invalidated.length > 0 && (
          <details>
            <summary className="cursor-pointer text-[13px] font-medium text-white/80"><Dot c="bg-amber-300" />Invalidated ({flow.invalidated.length})</summary>
            <ul className="divide-y divide-white/[0.05]">{flow.invalidated.map((o) => <LimitRow key={o.id} o={o} dead />)}</ul>
          </details>
        )}
        <details open={flow.closed.length <= 8}>
          <summary className="cursor-pointer text-[13px] font-medium text-white/80">
            <Dot c="bg-white/70" />Closed ({flow.closed.length}) · <span className={tone(closedR)}>{sr(closedR)}</span> · <span className={tone(closedUsd)}>{money(closedUsd)}</span>
          </summary>
          {flow.closed.length ? <ul className="divide-y divide-white/[0.05]">{flow.closed.map((t) => <TradeRow key={t.id} t={t} closed />)}</ul> : <Empty>Nothing closed in the last {flow.days} days.</Empty>}
        </details>
      </div>
    </Card>
  );
}
