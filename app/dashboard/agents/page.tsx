import { getAgentsBoard } from "@/lib/moonbag/agents";
import { getAgentUsage } from "@/lib/moonbag/usage";
import { load } from "../_components/data";
import { DivergingBars, Legend } from "../_components/charts";
import { DataNotice } from "../_components/Notice";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Card, Empty, Fold, Id, LongText, Mono, Note, PageHeader, Quiet, Table, Tile, Updated, ago, num, when, whenShort } from "../_components/ui";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

const HEALTH = {
  live: { dot: "bg-accent-green", label: "active", tone: "green" },
  late: { dot: "bg-amber-300", label: "late", tone: "amber" },
  idle: { dot: "bg-white/30", label: "idle", tone: "gray" },
} as const;

const BOOK_TONE: Record<string, string> = { leverage: "cyan", robinhood: "green", coinbase: "amber", both: "gray" };
const MODE_TONE: Record<string, string> = { work: "green", quiet: "gray", error: "red" };

// 2026-12-25 design pass (the 3-second health read): "Agents running late" is the one big number, with errors, active,
// idle and the 24h run counts beside it as instrument cells and the clocks in the panel's footer. Every agent card says
// its status in words and when it was last seen. Display only: same loaders, same counts, same late / idle rule.
const SMALL = "text-[12.5px] font-normal tracking-normal text-white/50";
/** "every 2h", "every 8d" — the gap an agent is expected to log inside (already on the board). */
const every = (h: number) => (h >= 48 ? `${Math.round(h / 24)}d` : `${h}h`);

type Board = NonNullable<Awaited<ReturnType<typeof getAgentsBoard>>>;
type A = Board["agents"][number];

export default async function AgentsPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getAgentsBoard);
  if (!data) return <DataNotice error={error} />;

  const byId = new Map(data.agents.map((a) => [a.agent_id, a]));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const heads = data.agents.filter((a) => !a.parent_id && a.agent_id !== "stavros");
  const kids = (id: string) => data.agents.filter((a) => a.parent_id === id);
  const you = byId.get("stavros");
  const work = data.agents.reduce((s, a) => s + a.runs_24h.work, 0);
  const quiet = data.agents.reduce((s, a) => s + a.runs_24h.quiet, 0);
  const errors = data.agents.reduce((s, a) => s + a.runs_24h.error, 0);
  const counts = { live: 0, late: 0, idle: 0 };
  for (const a of data.agents) counts[a.health]++;
  const lateAgents = data.agents.filter((a) => a.health === "late");
  const newestRun = data.runs[0]?.started_at; // both lists arrive newest first
  const newestEvent = data.recent[0]?.at;
  const rotation = data.universe.filter((u) => u.tier !== "core" && u.rs_1m_vs_btc != null);
  // CR-51 (2026-11-01): weekly usage across agents — Grok as % of his limit, Claude as runs. Two measures, two tables.
  const usage = await getAgentUsage(8).catch(() => ({ usage: [], claude: [] }));
  const grokWeeks = [...new Set(usage.usage.filter((u) => u.source === "grok").map((u) => u.week_start))].sort().reverse();
  const grokLatest = usage.usage.filter((u) => u.source === "grok" && u.week_start === grokWeeks[0] && u.agent !== "ALL").sort((x, y) => Number(y.share_pct ?? 0) - Number(x.share_pct ?? 0));
  const grokTrend = grokWeeks.map((w) => ({ w, pct: usage.usage.find((u) => u.source === "grok" && u.week_start === w && u.agent === "ALL")?.limit_used_pct ?? null }));
  const claudeWeeks = [...new Set(usage.claude.map((c) => c.week_start))].sort().reverse().slice(0, 4);
  const claudeAgents = [...new Set(usage.claude.filter((c) => c.week_start === claudeWeeks[0]).sort((x, y) => y.runs - x.runs).map((c) => c.agent))];
  const runsOf = (agent: string, w: string) => usage.claude.find((c) => c.agent === agent && c.week_start === w)?.runs ?? 0;

  return (
    <div className="space-y-5">
      <DataNotice error={error} />

      <PageHeader
        title="Agents"
        sub="Is every agent running, which are late, and when each was last seen. Heads route the work, agents each own a few tasks, and every run is logged."
      />

      <BookHero
        state={errors ? "stop" : counts.late ? "caution" : counts.live ? "go" : "ok"}
        label="Agents running late"
        value={<span className={counts.late ? "text-amber-200" : "text-white/60"}>{counts.late}<span className={SMALL}> of {data.agents.length}</span></span>}
        sub={
          counts.late ? (
            <ul className="space-y-1.5 text-amber-100">
              {lateAgents.map((a) => (
                <li key={a.agent_id} className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" aria-hidden />
                  <span className="min-w-0">
                    <span className="font-semibold">{a.name}</span>: last seen {a.last_at ? <>{whenShort(a.last_at)} <span className="text-amber-200/70">({ago(a.last_at)})</span></> : "never in the last 7 days"}{a.expected_hours != null ? ` · expected every ${every(a.expected_hours)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : "Every agent with a schedule has logged inside its expected window."
        }
        foot={
          <>
            <span className="whitespace-nowrap">newest run · <span className="text-white/80">{newestRun ? whenShort(newestRun) : "none in 7 days"}</span>{newestRun ? ` (${ago(newestRun)})` : ""}</span>
            <span className="whitespace-nowrap">newest activity · <span className="text-white/80">{newestEvent ? whenShort(newestEvent) : "none in 7 days"}</span>{newestEvent ? ` (${ago(newestEvent)})` : ""}</span>
            <span className="whitespace-nowrap">page read · <span className="text-white/80">{whenShort(data.generated_at, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout k="Errors · 24h" v={errors} cls={errors ? "text-rose-300" : "text-white/60"} sub={errors ? "runs that failed · see the run log below" : "no run failed"} />
        <Readout k="Active" v={<>{counts.live}<span className={SMALL}> of {data.agents.length}</span></>} sub="logged on time, or in the last 24h" />
        <Readout k="Work runs · 24h" v={work} sub="runs that did something" />
        <Readout k="Quiet runs · 24h" v={quiet} cls="text-white/60" sub="checked, nothing to do, stopped early" />
        <Readout k="Idle" v={counts.idle} cls="text-white/60" sub="no fixed schedule and nothing logged in 24h" />
        <Readout
          k="Strategy file"
          v={data.strategy ? `v${data.strategy.version}` : "—"}
          cls={data.strategy ? "text-white" : "text-white/35"}
          sub={data.strategy ? `in force since ${whenShort(data.strategy.created_at)}` : "no active strategy file"}
        />
      </BookHero>

      {/* Org chart: head → agents → tasks */}
      <div className={`grid gap-3 ${heads.length >= 3 ? "lg:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2"}`}>
        {heads.map((h) => (
          <section key={h.agent_id} className="min-w-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
            <AgentHeader a={h} head />
            <TaskList a={h} />
            <LastSeen a={h} />
            <div className="mt-4 space-y-2.5 border-l border-white/[0.08] pl-3">
              {kids(h.agent_id).map((k) => (
                <Tile key={k.agent_id} className="p-3">
                  <AgentHeader a={k} />
                  <TaskList a={k} />
                  <LastSeen a={k} />
                </Tile>
              ))}
              {!kids(h.agent_id).length && <p className="text-[12px] text-white/40">No agents report to this head.</p>}
            </div>
          </section>
        ))}
      </div>

      {you && (
        <section className="rounded-2xl border border-accent-cyan/25 bg-accent-cyan/[0.03] p-4">
          <AgentHeader a={you} />
          <TaskList a={you} />
          <LastSeen a={you} />
        </section>
      )}

      {/* ------------------------------------------------ weekly usage (CR-51) */}
      <Card title="Weekly usage" right={<Mono>Grok = % of his weekly limit · Claude = runs (different measures)</Mono>}>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="mb-2 text-[12px] uppercase tracking-[0.12em] text-white/45">Grok bots · week of {grokWeeks[0] ?? "—"}</div>
            {grokLatest.length ? (
              <Table head={["Agent", "Share of week"]} align={["l", "r"]} rows={grokLatest.map((u) => [u.agent, u.share_pct == null ? "—" : `${num(u.share_pct, u.share_pct < 1 ? 1 : 0)}%`])} />
            ) : <Empty>No Grok usage posted yet. Grok posts weekly (POST /agent-usage).</Empty>}
            {grokTrend.length > 0 && (
              <div className="mt-2 text-[12.5px] text-white/55">Limit used: {grokTrend.map((t) => `${t.w} ${t.pct == null ? "—" : `${num(t.pct, 1)}%`}`).join(" · ")}</div>
            )}
          </div>
          <div className="min-w-0">
            <div className="mb-2 text-[12px] uppercase tracking-[0.12em] text-white/45">Claude runs per agent · last {claudeWeeks.length} weeks</div>
            {claudeAgents.length ? (
              <Table minWidth={0} head={["Agent", ...claudeWeeks.map((w) => w.slice(5))]} align={["l", ...claudeWeeks.map(() => "r" as const)]}
                rows={claudeAgents.map((a) => [nameOf(a), ...claudeWeeks.map((w) => String(runsOf(a, w)))])} />
            ) : <Empty>No runs logged yet.</Empty>}
            <div className="mt-2 text-[12px] text-white/40">Scheduled runs don&apos;t report tokens or cost, so Claude shows runs, not usage.</div>
          </div>
        </div>
      </Card>

      <Quiet title="Logs & detail" sub="tap any row to open it">
      <Fold title="How the work flows" right={<Legend items={[{ tone: "green", label: "active" }, { tone: "amber", label: "late" }, { tone: "gray", label: "idle" }]} />}>
        <div className="space-y-2">
          {data.pipelines.map((p) => (
            <div key={p.when} className="grid gap-2 rounded-xl border border-white/[0.06] bg-white/[0.015] p-3 md:grid-cols-[170px_minmax(0,1fr)]">
              <div className="text-[12.5px] font-semibold uppercase tracking-[0.1em] text-white/70">{p.when}</div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {p.steps.map((id, i) => {
                    const h = HEALTH[byId.get(id)?.health ?? "idle"];
                    return (
                      <span key={`${p.when}-${id}`} className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[12.5px] text-white">
                          <span className={`h-1.5 w-1.5 rounded-full ${h.dot}`} />
                          {nameOf(id)}
                        </span>
                        {i < p.steps.length - 1 && <span className="text-white/30">→</span>}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-1.5 max-w-[80ch] text-[12.5px] leading-snug text-white/50">{p.note}</div>
              </div>
            </div>
          ))}
        </div>
      </Fold>

      <Fold count={data.universe.length} title="Coins the Scout watches" right={<><Mono>BTC/ETH always · top 5 rotation · max 2 in play</Mono><Updated label="ranked" at={data.universe.map((u) => u.updated_at).filter(Boolean).sort().reverse()[0]} cadenceH={26} verb="" /></>}>
        {rotation.length > 0 && (
          <DivergingBars
            className="mb-4"
            labelWidth="minmax(90px, 26%)"
            format={(v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`}
            items={rotation.map((u) => ({ label: <>{u.asset}{u.in_play ? <span className="ml-1 text-accent-green">★</span> : null}</>, sub: u.rank != null ? `#${u.rank}` : u.tier, value: Number(u.rs_1m_vs_btc) }))}
          />
        )}
        {rotation.length > 0 && <Note className="mb-3 mt-0">1-month performance relative to BTC · ★ in play</Note>}
        <ul className="divide-y divide-white/[0.06] md:hidden">
          {data.universe.map((u) => (
            <li key={u.asset} className="py-3 first:pt-1 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                <span className="flex min-w-0 items-center gap-2">
                  <strong className="text-[14px] text-white">{u.asset}</strong>
                  <Badge tone={u.tier === "core" ? "cyan" : u.tier === "rotation" ? "green" : "gray"}>{u.tier}</Badge>
                  {u.tier === "core" ? <Badge tone="cyan">always</Badge> : u.in_play ? <Badge tone="green" dot>in play</Badge> : null}
                </span>
                <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-white/55">rank {u.rank ?? "—"} · max {num(u.max_leverage, 0)}x</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12.5px] tabular-nums">
                <span><span className="text-white/40">1M vs BTC </span><span className={Number(u.rs_1m_vs_btc) > 0 ? "text-accent-green" : Number(u.rs_1m_vs_btc) < 0 ? "text-rose-300" : "text-white/60"}>{u.rs_1m_vs_btc == null ? "—" : `${Number(u.rs_1m_vs_btc) > 0 ? "+" : ""}${num(u.rs_1m_vs_btc, 1)}%`}</span></span>
                <span><span className="text-white/40">3M vs BTC </span><span className="text-white/70">{u.rs_3m_vs_btc == null ? "—" : `${Number(u.rs_3m_vs_btc) > 0 ? "+" : ""}${num(u.rs_3m_vs_btc, 1)}%`}</span></span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] tabular-nums text-white/55">
                <span>BloFin <Id>{u.blofin_symbol}</Id></span>
                <span className="whitespace-nowrap">updated {when(u.updated_at)}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="hidden md:block">
        <Table
          head={["Coin", "Tier", "Rank", "1M vs BTC", "3M vs BTC", "In play", "Max lev", "BloFin", "Updated"]}
          align={["l", "l", "r", "r", "r", "l", "r", "l", "l"]}
          dense
          rows={data.universe.map((u) => [
            <strong key="a" className="text-white">{u.asset}</strong>,
            <Badge key="t" tone={u.tier === "core" ? "cyan" : u.tier === "rotation" ? "green" : "gray"}>{u.tier}</Badge>,
            u.rank ?? "—",
            <span key="r1" className={Number(u.rs_1m_vs_btc) > 0 ? "text-accent-green" : Number(u.rs_1m_vs_btc) < 0 ? "text-rose-300" : "text-white/60"}>{u.rs_1m_vs_btc == null ? "—" : `${Number(u.rs_1m_vs_btc) > 0 ? "+" : ""}${num(u.rs_1m_vs_btc, 1)}%`}</span>,
            <span key="r3" className="text-white/70">{u.rs_3m_vs_btc == null ? "—" : `${Number(u.rs_3m_vs_btc) > 0 ? "+" : ""}${num(u.rs_3m_vs_btc, 1)}%`}</span>,
            u.tier === "core" ? <Badge key="p" tone="cyan">always</Badge> : u.in_play ? <Badge key="p" tone="green" dot>in play</Badge> : <span key="p" className="text-white/40">—</span>,
            `${num(u.max_leverage, 0)}x`,
            <Id key="b">{u.blofin_symbol}</Id>,
            <span key="u" className="whitespace-nowrap text-white/60">{when(u.updated_at)}</span>,
          ])}
        />
        </div>
      </Fold>

      <div className="space-y-2">
        <Fold title="Run log" right={<Legend items={[{ tone: "green", label: "work" }, { tone: "gray", label: "quiet" }, { tone: "red", label: "error" }]} />}>
          {data.runs.length ? (
            <ul className="max-h-[640px] divide-y divide-white/[0.05] overflow-y-auto pr-1">
              {data.runs.map((r, i) => (
                <li key={`${r.agent_id}-${r.started_at}-${i}`} className="grid gap-x-3 gap-y-1 py-2 text-[12.5px] md:grid-cols-[112px_minmax(0,1fr)]">
                  <span className="whitespace-nowrap font-mono text-[11.5px] tabular-nums text-white/60">{when(r.started_at)}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={MODE_TONE[r.mode]} dot>{r.mode}</Badge>
                      <span className="font-medium text-white/85">{nameOf(r.agent_id)}</span>
                      {r.coins?.length ? <span className="text-white/45">{r.coins.join(", ")}</span> : null}
                      {r.handed_to?.length ? <span className="text-white/45">→ {r.handed_to.map(nameOf).join(", ")}</span> : null}
                    </span>
                    {r.summary && <LongText text={r.summary} max={120} className="mt-0.5 text-[12.5px] leading-snug text-white/65" />}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No runs logged yet. Each scheduled agent logs one line per run from now on.</Empty>
          )}
        </Fold>

        <Fold title="Latest activity" right={<Mono>last 7 days</Mono>}>
          {data.recent.length ? (
            <ul className="max-h-[640px] divide-y divide-white/[0.05] overflow-y-auto pr-1">
              {data.recent.map((e, i) => (
                <li key={`${e.agent_id}-${e.at}-${i}`} className="grid gap-x-3 gap-y-1 py-2 text-[12.5px] md:grid-cols-[112px_minmax(0,1fr)]">
                  <span className="whitespace-nowrap font-mono text-[11.5px] tabular-nums text-white/60">{when(e.at)}</span>
                  <span className="min-w-0">
                    <span className="font-medium text-white/85">{nameOf(e.agent_id)}{e.subject ? <span className="font-normal text-white/45"> · {e.subject}</span> : null}</span>
                    <LongText text={e.detail} max={120} className="mt-0.5 text-[12.5px] leading-snug text-white/65" />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No activity in the last 7 days.</Empty>
          )}
        </Fold>
      </div>
      </Quiet>

      {data.strategy && (
        <p className="text-[12px] text-white/40">
          Source of truth: MOONBAG_STRATEGY.md v{data.strategy.version} ({when(data.strategy.created_at)}). Also served to agents at /api/moonbag/strategy and /api/moonbag/agents.
        </p>
      )}
    </div>
  );
}

function AgentHeader({ a, head = false }: { a: A; head?: boolean }) {
  const h = HEALTH[a.health];
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className={`${head ? "text-[16px]" : "text-[14px]"} font-semibold text-white`}>{a.name}</h3>
          <Badge tone={h.tone} dot>{h.label}</Badge>
          {head && <Badge tone="gray">head</Badge>}
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={BOOK_TONE[a.book]}>{a.book}</Badge>
          {(a.runs_24h.work > 0 || a.runs_24h.quiet > 0 || a.runs_24h.error > 0) && (
            <Badge tone={a.runs_24h.error ? "red" : "gray"}>24h · {a.runs_24h.work} work · {a.runs_24h.quiet} quiet{a.runs_24h.error ? ` · ${a.runs_24h.error} ${a.runs_24h.error === 1 ? "error" : "errors"}` : ""}</Badge>
          )}
        </div>
      </div>
      <LongText text={a.role} max={120} className="mt-1.5 text-[12.5px] leading-snug text-white/65" />
      <p className="mt-1 text-[12px] text-white/40">{a.cadence}{a.scheduled_task ? ` · scheduled task "${a.scheduled_task}"` : ` · runs in ${a.runs_in}`}</p>
    </div>
  );
}

function TaskList({ a }: { a: A }) {
  if (!a.tasks?.length) return null;
  return (
    <ul className="mt-2 space-y-1">
      {a.tasks.map((t, i) => (
        <li key={i} className="flex gap-2 text-[12.5px] leading-snug">
          <span className="text-white/30">•</span>
          <span className="min-w-0 flex-1 text-white/80">{t.task}</span>
          <span className="max-w-[42%] shrink-0 text-right text-white/35">{t.when}</span>
        </li>
      ))}
    </ul>
  );
}

function LastSeen({ a }: { a: A }) {
  const h = HEALTH[a.health];
  const late = a.health === "late";
  return (
    <div className={`mt-2.5 border-l-2 pl-2.5 ${late ? "border-amber-300" : "border-white/[0.1]"}`}>
      <div className={`flex flex-wrap gap-x-1.5 font-mono text-[11.5px] leading-[18px] tabular-nums ${late ? "text-amber-200" : "text-white/45"}`}>
        <span className="whitespace-nowrap">last seen · <span className={late ? "" : "text-white/80"}>{a.last_at ? whenShort(a.last_at) : "never in the last 7 days"}</span>{a.last_at ? ` (${ago(a.last_at)})` : ""}</span>
        <span className="whitespace-nowrap">· {h.label}{a.expected_hours != null ? ` · expected every ${every(a.expected_hours)}` : ""}</span>
      </div>
      <LongText text={a.last_detail || "No activity recorded yet."} max={110} className="mt-0.5 text-[12px] leading-snug text-white/70" />
    </div>
  );
}
