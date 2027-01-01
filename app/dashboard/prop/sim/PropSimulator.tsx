"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Card, Note, Section, StatGrid, Table, Tile } from "../../_components/ui";
import { Bars } from "../../_components/charts";
import { MIN_POOL, economics, poolStats, riskSweep, simulate, type SimParams, type SimRules } from "@/lib/moonbag/propSim";

type Strat = { key: string; name: string; status: string; validation: string | null; rt: number[]; rt_days: number | null; fwd: number[]; fwd_days: number | null };
type Account = {
  account_id: string; program: string | null; stage: string | null; starting_balance: number; profit_target_pct: number;
  max_daily_loss_pct: number | null; daily_loss_basis: string | null; max_drawdown_pct: number | null; drawdown_type: string | null;
  min_trading_days: number | null; time_limit_days: number | null; profit_split_pct: number | null; fee_paid: number | null;
};
export type SimPools = { as_of: string; strategies: Strat[]; my_prop: { r: number[]; days: number | null }; accounts: Account[] };

type Source = "rt" | "fwd" | "both";
const SOURCE_LABEL: Record<Source, string> = { rt: "4-year re-test", fwd: "Forward (live signals)", both: "Both" };

const pct = (v: number | null | undefined, d = 0) => (v == null || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(d)}%`);
const usd = (v: number | null | undefined) =>
  v == null || Number.isNaN(v) ? "—" : `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const r2 = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}R`;

function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/45">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-0.5 block text-[11px] leading-snug text-white/35">{hint}</span>}
    </label>
  );
}
const INPUT = "w-full rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 min-h-[40px] font-mono text-[13px] text-white outline-none focus:border-accent-cyan/50";

function NumIn({ v, on, step = 1, min }: { v: number; on: (n: number) => void; step?: number; min?: number }) {
  return <input type="number" className={INPUT} value={Number.isFinite(v) ? v : ""} step={step} min={min} onChange={(e) => on(Number(e.target.value))} />;
}

function Big({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "green" | "red" | "amber" }) {
  const c = tone === "green" ? "text-accent-green" : tone === "red" ? "text-rose-300" : tone === "amber" ? "text-amber-200" : "text-white";
  return (
    <Tile>
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/45">{label}</div>
      <div className={`mt-1.5 font-mono text-[24px] font-semibold leading-none tabular-nums ${c}`}>{value}</div>
      {sub && <div className="mt-1.5 text-[11.5px] leading-snug text-white/45">{sub}</div>}
    </Tile>
  );
}

function rulesFrom(a: Account | undefined): SimRules {
  return {
    start: Number(a?.starting_balance ?? 10_000),
    targetPct: Number(a?.profit_target_pct ?? 10),
    dailyLossPct: Number(a?.max_daily_loss_pct ?? 3),
    dailyBasis: a?.daily_loss_basis ?? "prior_day_balance",
    maxDdPct: Number(a?.max_drawdown_pct ?? 6),
    ddType: a?.drawdown_type ?? "static",
    maxLossesPerDay: 2,
    maxTradesPerDay: 3,
    minTradingDays: Number(a?.min_trading_days ?? 0),
    fee: Number(a?.fee_paid ?? 85),
  };
}

export default function PropSimulator({ pools }: { pools: SimPools }) {
  const accounts = pools.accounts;
  const firstAcct = accounts.find((a) => a.stage === "evaluation") ?? accounts[0];
  const [acctId, setAcctId] = useState(firstAcct?.account_id ?? "custom");
  const [rules, setRules] = useState<SimRules>(rulesFrom(firstAcct));
  const [source, setSource] = useState<Source>("rt");
  const [useMine, setUseMine] = useState(false);
  const [picked, setPicked] = useState<string[]>(pools.strategies.filter((s) => s.status === "live" && s.rt.length >= MIN_POOL).map((s) => s.key));
  const [riskPct, setRiskPct] = useState(rules.start ? Math.round((60 / rules.start) * 10000) / 100 : 0.6);
  const [riskMode, setRiskMode] = useState<SimParams["riskMode"]>("fixed");
  const [tradesPerDay, setTradesPerDay] = useState(1);
  const [costR, setCostR] = useState(0);
  const [horizon, setHorizon] = useState(60);
  const [runs, setRuns] = useState(5000);
  const [split, setSplit] = useState(Number(firstAcct?.profit_split_pct ?? 80));
  const [payoutPct, setPayoutPct] = useState(5);
  const [ran, setRan] = useState<{ key: string } | null>(null);
  const set = <K extends keyof SimRules>(k: K) => (v: SimRules[K]) => setRules((r) => ({ ...r, [k]: v }));

  const pickAccount = (id: string) => {
    setAcctId(id);
    const a = accounts.find((x) => x.account_id === id);
    if (a) { setRules(rulesFrom(a)); setSplit(Number(a.profit_split_pct ?? 80)); }
  };

  const rOf = (s: Strat) => (source === "rt" ? s.rt : source === "fwd" ? s.fwd : [...s.rt, ...s.fwd]);
  const pool = useMemo(() => {
    const out: number[] = [];
    for (const s of pools.strategies) if (picked.includes(s.key)) out.push(...rOf(s));
    if (useMine) out.push(...pools.my_prop.r);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, source, useMine, pools]);
  const stats = poolStats(pool, costR);
  const passValue = rules.start * (payoutPct / 100) * (split / 100);

  const params: SimParams = { riskPct, riskMode, tradesPerDay, costR, horizon, runs, seed: 1213 };
  const key = JSON.stringify({ params, rules, picked, source, useMine, passValue });
  const result = useMemo(() => {
    if (!ran || ran.key !== key || stats.tooFew) return null;
    const main = simulate(pool, rules, params);
    const sweep = riskSweep(pool, rules, { ...params, runs: Math.min(runs, 2000) }, passValue);
    return { main, sweep, econ: economics(main.passH, rules.fee, passValue) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ran, key]);
  const stale = ran != null && ran.key !== key;

  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const target = rules.start * (rules.targetPct / 100);
  const asOf = new Date(pools.as_of).toLocaleString("en-US", { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-5">
      {/* The clock for every result on this page: when the trade pools were read. Always on screen, not only after a run. */}
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11.5px] leading-[18px] tabular-nums text-white/45">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-cyan" aria-hidden />
        <span>Data: trade results as of <span className="text-white/80">{asOf}</span> Phoenix</span>
        <span className="text-white/35">· research only, changes nothing on the live account</span>
      </p>
      <Card title="1 · The account and its rules" sub="Filled from the prop account on file. Change any number to test a different program (for example the 50K eval).">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Account">
            <select className={INPUT} value={acctId} onChange={(e) => pickAccount(e.target.value)}>
              {accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.account_id}{a.stage ? ` (${a.stage})` : ""}</option>)}
              <option value="custom">Custom</option>
            </select>
          </Field>
          <Field label="Starting balance $"><NumIn v={rules.start} on={set("start")} step={1000} /></Field>
          <Field label="Profit target %" hint={`= ${usd(target)}`}><NumIn v={rules.targetPct} on={set("targetPct")} step={0.5} /></Field>
          <Field label="Max drawdown %" hint={rules.ddType === "trailing" ? "trailing from the high" : "static, from the start"}><NumIn v={rules.maxDdPct} on={set("maxDdPct")} step={0.5} /></Field>
          <Field label="Daily loss limit %" hint={rules.dailyBasis === "start" ? "of the starting balance" : "of the prior day's balance"}><NumIn v={rules.dailyLossPct} on={set("dailyLossPct")} step={0.5} /></Field>
          <Field label="Drawdown type">
            <select className={INPUT} value={rules.ddType} onChange={(e) => set("ddType")(e.target.value)}>
              <option value="static">Static</option><option value="trailing">Trailing</option>
            </select>
          </Field>
          <Field label="Losses that end the day" hint="his rule: 2"><NumIn v={rules.maxLossesPerDay} on={set("maxLossesPerDay")} min={0} /></Field>
          <Field label="Max new trades a day" hint="his rule: 3"><NumIn v={rules.maxTradesPerDay} on={set("maxTradesPerDay")} min={1} /></Field>
          <Field label="Min trading days"><NumIn v={rules.minTradingDays} on={set("minTradingDays")} min={0} /></Field>
          <Field label="Eval fee $" hint="what one attempt costs (or a reset)"><NumIn v={rules.fee} on={set("fee")} step={5} /></Field>
          <Field label="Profit split %"><NumIn v={split} on={setSplit} step={5} /></Field>
          <Field label="First payout at +%" hint={`a pass is worth ≈ ${usd(passValue)} (the first payout × split)`}><NumIn v={payoutPct} on={setPayoutPct} step={0.5} /></Field>
        </div>
      </Card>

      <Card title="2 · Which trades to draw from" sub="Each simulated trade is drawn from these real results. The 4-year re-test uses realistic fills on 23 coins; forward results are live signals graded since late November.">
        <div className="mb-3 flex flex-wrap gap-2">
          {(Object.keys(SOURCE_LABEL) as Source[]).map((s) => (
            <button key={s} type="button" onClick={() => setSource(s)}
              className={`inline-flex min-h-[40px] items-center rounded-full border px-3.5 text-[12.5px] ${source === s ? "border-accent-cyan/50 bg-accent-cyan/[0.12] text-accent-cyan" : "border-white/10 text-white/60 hover:text-white"}`}>
              {SOURCE_LABEL[s]}
            </button>
          ))}
        </div>
        <Table
          dense
          head={["", "Strategy", "Status", "Trades", "Avg R", "Win %", "Per day"]}
          align={["l", "l", "l", "r", "r", "r", "r"]}
          rows={[
            ...pools.strategies.map((s) => {
              const r = rOf(s);
              const st = poolStats(r, costR);
              const days = source === "fwd" ? s.fwd_days : source === "rt" ? s.rt_days : null;
              return [
                <input key="c" type="checkbox" checked={picked.includes(s.key)} onChange={() => toggle(s.key)} aria-label={`Use ${s.name}`} />,
                <span key="n" className="text-white/85">{s.name}</span>,
                <span key="s" className={s.status === "live" ? "text-accent-green" : s.status === "standby" ? "text-amber-300" : "text-white/45"}>{s.status}</span>,
                st.n,
                st.tooFew ? <span key="a" className="text-white/35">too few trades</span> : r2(st.avg),
                st.tooFew ? "—" : pct(st.win),
                days && r.length ? (r.length / days).toFixed(2) : "—",
              ];
            }),
            [
              <input key="c" type="checkbox" checked={useMine} onChange={() => setUseMine(!useMine)} aria-label="Use my real prop trades" />,
              <span key="n" className="text-amber-200">My real prop trades (all accounts)</span>,
              <span key="s" className="text-white/45">real</span>,
              pools.my_prop.r.length,
              poolStats(pools.my_prop.r, costR).tooFew ? <span key="a" className="text-white/35">too few trades</span> : r2(poolStats(pools.my_prop.r, costR).avg),
              pct(poolStats(pools.my_prop.r, costR).win),
              pools.my_prop.days ? (pools.my_prop.r.length / pools.my_prop.days).toFixed(2) : "—",
            ],
          ]}
        />
        <Note className="mt-3">
          &quot;Per day&quot; for the re-test counts every coin it scanned, so it is far more than he would be sent. Set the trade rate below
          from what actually reaches him. A strategy with fewer than {MIN_POOL} trades shows &quot;too few trades&quot; instead of a result.
        </Note>
      </Card>

      <Card title="3 · How he trades it">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Field label="Risk per trade %" hint={`${usd((riskPct / 100) * rules.start)} on ${usd(rules.start)}`}><NumIn v={riskPct} on={setRiskPct} step={0.05} /></Field>
          <Field label="Sizing">
            <select className={INPUT} value={riskMode} onChange={(e) => setRiskMode(e.target.value as SimParams["riskMode"])}>
              <option value="fixed">Fixed $ (of start)</option><option value="compound">% of current balance</option>
            </select>
          </Field>
          <Field label="Trades a day (avg)" hint={pools.my_prop.days ? `his real rate: ${(pools.my_prop.r.length / pools.my_prop.days).toFixed(2)}` : undefined}><NumIn v={tradesPerDay} on={setTradesPerDay} step={0.1} min={0} /></Field>
          <Field label="Extra cost per trade (R)" hint="re-test R is already net of fees"><NumIn v={costR} on={setCostR} step={0.01} /></Field>
          <Field label="Days per attempt"><NumIn v={horizon} on={(n) => setHorizon(Math.max(1, Math.min(365, Math.round(n))))} step={15} /></Field>
          <Field label="Simulated attempts"><NumIn v={runs} on={(n) => setRuns(Math.max(200, Math.min(20000, Math.round(n))))} step={1000} /></Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" disabled={stats.tooFew} onClick={() => setRan({ key })}
            className="min-h-[40px] rounded-lg bg-accent-cyan px-4 py-2 text-[13.5px] font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40">
            Run simulation
          </button>
          <span className="text-[12.5px] text-white/55">
            Pool: {stats.n.toLocaleString()} trades · {stats.tooFew ? "too few trades to simulate" : `${r2(stats.avg)} avg after costs · ${pct(stats.win)} winners`}
          </span>
          {stale && <span className="text-[12.5px] text-amber-200">Inputs changed — run again.</span>}
        </div>
      </Card>

      {result && !stale && (
        <>
          <StatGrid cols={4}>
            <Big label="Pass in 30 days" value={pct(result.main.pass30)} tone={result.main.pass30 >= 0.5 ? "green" : undefined} />
            <Big label="Pass in 60 days" value={horizon >= 60 ? pct(result.main.pass60) : "—"} sub={horizon < 60 ? "set days per attempt to 60+" : undefined} />
            <Big label={`Blown in ${horizon} days`} value={pct(result.main.breachH)} tone={result.main.breachH >= 0.4 ? "red" : result.main.breachH >= 0.2 ? "amber" : undefined}
              sub={`daily limit ${pct(result.main.breachDaily)} · drawdown ${pct(result.main.breachDd)} · still open ${pct(result.main.openH)}`} />
            <Big label="Median days to pass" value={result.main.medianDaysToPass ?? "—"}
              sub={result.main.p25DaysToPass != null ? `half pass between day ${result.main.p25DaysToPass} and ${result.main.p75DaysToPass}` : "no attempt passed"} />
          </StatGrid>
          <StatGrid cols={4}>
            <Big label="EV per attempt" value={usd(result.econ.evPerAttempt)} tone={result.econ.evPerAttempt > 0 ? "green" : "red"}
              sub={`${pct(result.main.passH)} pass × ${usd(passValue)} − ${usd(rules.fee)} fee`} />
            <Big label="Fees per pass" value={usd(result.econ.costPerPass)} sub={result.econ.attemptsPerPass ? `≈ ${result.econ.attemptsPerPass.toFixed(1)} attempts per pass` : undefined} />
            {result.sweep.best.econ.evPerAttempt > 0 ? (
              <Big label="Best risk per trade" value={`${result.sweep.best.riskPct}%`} tone="green"
                sub={`${usd((result.sweep.best.riskPct / 100) * rules.start)} risk · EV ${usd(result.sweep.best.econ.evPerAttempt)} · blown ${pct(result.sweep.best.res.breachH)}`} />
            ) : (
              <Big label="Best risk per trade" value="None" tone="red"
                sub="No risk size from 0.25% to 2% earns back the fee with these trades. The edge, not the size, is the problem." />
            )}
            <Big label="Balance at the end" value={usd(result.main.endBalance.p50)} sub={`1 in 10 below ${usd(result.main.endBalance.p10)} · 1 in 10 above ${usd(result.main.endBalance.p90)}`} />
          </StatGrid>

          <Card title="Risk per trade: pass odds vs blow-up odds" sub={`Same trades and rules at each size (${Math.min(runs, 2000).toLocaleString()} attempts each). Best = highest expected value per attempt.`}>
            <Table
              dense
              head={["Risk", "$ risk", "Pass 30d", `Pass ${horizon}d`, "Blown", "Median days", "EV / attempt", "Fees per pass"]}
              align={["l", "r", "r", "r", "r", "r", "r", "r"]}
              rows={result.sweep.rows.map((row) => [
                <span key="r" className={row === result.sweep.best && row.econ.evPerAttempt > 0 ? "font-semibold text-accent-green" : ""}>{row.riskPct}%{row === result.sweep.best && row.econ.evPerAttempt > 0 ? " ★" : ""}{row.riskPct === riskPct ? " (yours)" : ""}</span>,
                usd((row.riskPct / 100) * rules.start),
                pct(row.res.pass30),
                pct(row.res.passH),
                pct(row.res.breachH),
                row.res.medianDaysToPass ?? "—",
                <span key="e" className={row.econ.evPerAttempt > 0 ? "text-accent-green" : "text-rose-300"}>{usd(row.econ.evPerAttempt)}</span>,
                usd(row.econ.costPerPass),
              ])}
            />
          </Card>

          <Card title="When the passes happen" sub="Share of all attempts that passed in each week.">
            <Bars
              items={result.main.passByWeek.map((n, i) => ({ label: `Week ${i + 1}`, value: (n / result.main.runs) * 100 }))}
              format={(v) => `${v.toFixed(1)}%`}
              tone="green"
            />
            <Section title="How to read this" className="mt-5">
              <Note>
                Each attempt draws its trades at random from the pool above, so results assume the future looks like these trades.
                Trades are treated as closed results: swings inside an open trade are not modelled, which makes daily-limit breaches look rarer
                than they are. Losing streaks in real markets cluster more than random draws. Research only — any risk size here needs your
                own call and changes nothing on the live account. Data as of {new Date(pools.as_of).toLocaleString("en-US", { timeZone: "America/Phoenix", dateStyle: "medium", timeStyle: "short" })} Phoenix.
              </Note>
            </Section>
          </Card>
        </>
      )}
    </div>
  );
}
