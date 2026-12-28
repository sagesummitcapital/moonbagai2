import Link from "next/link";
import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import type { ReactNode } from "react";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Card, Empty, PageHeader, Updated, ago, whenShort } from "../_components/ui";
import { clean, getSystemPage } from "@/lib/moonbag/site";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

/**
 * SYSTEM (CR-78, Stavros 2026-11-13): how the tool runs and how it gets better.
 * Flow: he analyses → tells Grok → Grok writes the journal → Claude works off the journal (features, change requests) → he reviews → push.
 * Improvement loop: a weekly coach scores every agent, fixes instructions within his rules, and lists what it changed here.
 */
const ARCHIVE: { href: string; label: string }[] = [
  { href: "/dashboard/agents", label: "Agent map (detail)" },
  { href: "/dashboard/lab", label: "Strategy lab" },
  { href: "/dashboard/command", label: "Old home" },
  { href: "/dashboard/leverage", label: "Old leverage desk" },
  { href: "/dashboard/positions", label: "Positions" },
  { href: "/dashboard/opportunities", label: "Opportunities" },
  { href: "/dashboard/audit", label: "Monthly audit" },
  { href: "/dashboard/history", label: "History" },
  { href: "/dashboard/intelligence", label: "Intelligence" },
  { href: "/dashboard/gauge", label: "Retail gauge" },
  { href: "/dashboard/entropy", label: "Macro map" },
  { href: "/dashboard/mentors", label: "Research notes" },
];

const STEPS = [
  { t: "You", d: "Analyse charts and markets" },
  { t: "Grok", d: "Takes your view, levels and trades" },
  { t: "Journal", d: "One shared record" },
  { t: "Claude", d: "Builds features and change requests" },
  { t: "You", d: "Review, then push" },
];

const short = (s: string) => clean(s).replace(/^(PROPOSED|APPROVED — TO BUILD|BUILT[^:]*):\s*/i, "");

// 2026-12-25 design pass (the 3-second health read): "Key jobs running late" is the one big number, with what is waiting
// on him, errors, the coach and the last ship beside it as instrument cells, and the clocks in the panel's footer.
// Lists are hairline rows with the time in its own column. Display only: same loader, same counts, same late-job list.
const newest = (xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort().reverse()[0] ?? null;
const SMALL = "text-[12.5px] font-normal tracking-normal text-white/50";

/** One dated line in a list: the time in its own mono column (above the text on a phone). */
function Line({ at, children }: { at: ReactNode; children: ReactNode }) {
  return (
    <li className="grid gap-x-4 gap-y-0.5 py-2.5 text-[13px] leading-snug first:pt-0 last:pb-0 sm:grid-cols-[128px_minmax(0,1fr)]">
      <span className="font-mono text-[11.5px] leading-[18px] tabular-nums text-white/55">{at}</span>
      <span className="min-w-0 break-words text-white/80">{children}</span>
    </li>
  );
}
const LINES = "divide-y divide-white/[0.06]";

export default async function SystemPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getSystemPage);
  const agents = data?.agents ?? [];
  const proposed = data?.proposed ?? [];
  const shipped = data?.shipped ?? [];
  const errors = agents.filter((a) => a.errors_7d > 0).length;

  // Display only: counts and newest times read off the lists the page already has.
  const missed = data?.missed; // null/undefined = the late-job check did not report (a blank, not "all on time")
  const late = missed?.length ?? 0;
  const checked = !!data && missed != null;
  const others = data?.other_runs ?? [];
  const otherErrors = others.filter((o) => o.errors_7d > 0).length;
  const neverRan = agents.filter((a) => !a.last_run).length;
  const errorNames = agents.filter((a) => a.errors_7d > 0).map((a) => clean(a.name)).join(", ");
  const newestRun = newest(agents.map((a) => a.last_run?.at));
  const lastCoach = newest((data?.coach ?? []).map((r) => r.started_at));
  const lastShip = newest(shipped.map((c) => c.created_at));
  const readAt = new Date().toISOString();
  const bad = (a: (typeof agents)[number]) => (a.last_run?.mode === "error" || a.errors_7d > 0 ? 1 : 0);
  const ordered = [...agents].sort((x, y) => bad(y) - bad(x)); // agents with errors first, otherwise the usual order

  return (
    <div className="space-y-6">
      <PageHeader title="System" sub="Is everything running, what is waiting on you, and how Moonbag is getting better." />
      <DataNotice error={error} />

      <BookHero
        state={late ? "stop" : errors || otherErrors || proposed.length ? "caution" : checked ? "go" : "ok"}
        label="Key jobs running late"
        value={!checked ? <span className="text-white/35">—</span> : late ? <span className="text-rose-300">{late}<span className={SMALL}> late</span></span> : <span className="text-white/60">0</span>}
        sub={
          !data ? "The system status didn't load, so the figures here are blanks, not real zeros."
          : missed == null ? "The late-job check didn't report, so this is a blank, not a zero."
          : late ? (
            <ul className="space-y-1.5 text-rose-100">
              {missed.map((m) => (
                <li key={m.agent_id} className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400 motion-safe:animate-pulse-dot" aria-hidden />
                  <span className="min-w-0">
                    <span className="font-semibold">{m.label}</span>: last logged {m.last_at ? <>{whenShort(m.last_at)} <span className="text-rose-200/70">({ago(m.last_at)})</span></> : "never"} · expected within {Math.round(m.max_gap_min / 60)}h
                  </span>
                </li>
              ))}
            </ul>
          ) : "Every key job has logged inside its expected window."
        }
        foot={
          <>
            <Updated at={data?.as_of} label="system" verb="as of" cadenceH={1} />
            <span className="whitespace-nowrap">newest agent run · <span className="text-white/80">{newestRun ? whenShort(newestRun) : "none on file"}</span>{newestRun ? ` (${ago(newestRun)})` : ""}</span>
            <span className="whitespace-nowrap">page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout
          k="Waiting on you"
          v={data ? proposed.length : "—"}
          cls={!data ? "text-white/35" : proposed.length ? "text-amber-200" : "text-white/60"}
          sub={proposed.length ? "change requests that need your yes · listed below" : "nothing needs a decision from you"}
        />
        <Readout
          k="Agents with errors · 7 days"
          v={data ? <>{errors}<span className={SMALL}> of {agents.length}</span></> : "—"}
          cls={!data ? "text-white/35" : errors ? "text-rose-300" : "text-white/60"}
          sub={errors ? errorNames : neverRan ? `no errors logged · ${neverRan} never ran` : "no errors logged"}
        />
        <Readout
          k="Scheduled jobs with errors · 7 days"
          v={data ? <>{otherErrors}<span className={SMALL}> of {others.length}</span></> : "—"}
          cls={!data ? "text-white/35" : otherErrors ? "text-rose-300" : "text-white/60"}
          sub={otherErrors ? "open Scheduled jobs under Agents to see which" : "no errors logged"}
        />
        <Readout
          k="Agents that never ran"
          v={data ? neverRan : "—"}
          cls={!data ? "text-white/35" : "text-white/60"}
          sub={neverRan ? "no run on file · grey dot in the list below" : "every agent has a run on file"}
        />
        <Readout
          k="Last coach report"
          text
          v={lastCoach ? whenShort(lastCoach) : "—"}
          cls={lastCoach ? "text-white" : "text-white/35"}
          sub={lastCoach ? `${ago(lastCoach)} · scores every agent on Sundays` : "the coach has not run yet"}
        />
        <Readout
          k="Last change shipped"
          text
          v={lastShip ? whenShort(lastShip) : "—"}
          cls={lastShip ? "text-white" : "text-white/35"}
          sub={lastShip ? ago(lastShip) : "nothing shipped yet"}
        />
      </BookHero>

      <Card title="Waiting on you" tone={proposed.length ? "warn" : undefined} sub="Change requests that need your yes before they are built. Tell Claude in Cowork.">
        {proposed.length === 0 ? <Empty>Nothing is waiting on you.</Empty> : (
          <ul className={LINES}>
            {proposed.map((c) => <Line key={c.change_id} at={whenShort(c.created_at)}>{short(c.change)}</Line>)}
          </ul>
        )}
      </Card>

      <Card title="Agents" right={<span className="font-mono tabular-nums">{agents.length} agents · <span className={errors ? "text-rose-300" : ""}>{errors} with errors this week</span></span>} sub="Agents with errors are listed first. Tap a row for its job, last run and coach notes.">
        {agents.length === 0 ? <Empty>No agents on file.</Empty> : (
          <div className={LINES}>
            {ordered.map((a) => {
              const mode = a.last_run?.mode;
              const rv = a.review;
              const isBad = mode === "error" || a.errors_7d > 0;
              return (
                <details key={a.agent_id} className="group">
                  <summary className="grid min-h-[48px] cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${isBad ? "bg-rose-400" : a.last_run ? "bg-accent-green" : "bg-white/25"}`} aria-hidden />
                      <span className="truncate text-[14px] font-medium text-white group-open:whitespace-normal">{clean(a.name)}</span>
                    </span>
                    <span className={`whitespace-nowrap text-right font-mono text-[12px] tabular-nums ${a.last_run ? "text-white/80" : "text-white/45"}`}>
                      {a.last_run ? <>{whenShort(a.last_run.at)} <span className="text-white/40">({ago(a.last_run.at)})</span></> : "never ran"}
                    </span>
                    <span className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-3.5 font-mono text-[11.5px] tabular-nums text-white/45">
                      {mode === "error" && <span className="text-rose-300">last run failed</span>}
                      {a.errors_7d > 0 && <span className="text-rose-300">{a.errors_7d} {a.errors_7d === 1 ? "error" : "errors"} / 7d</span>}
                      <span>{a.runs_7d} runs / 7d</span>
                      {rv?.score != null && <Badge tone={rv.score >= 70 ? "green" : rv.score >= 40 ? "amber" : "red"}>coach {rv.score}/100 · {rv.verdict}</Badge>}
                      <span className="min-w-0 font-sans text-[12px] text-white/40">{clean(a.cadence)}</span>
                    </span>
                  </summary>
                  <div className="space-y-1.5 pb-3 pl-3.5 text-[12.5px] leading-snug text-white/70">
                    <p><span className="text-white/40">Job: </span>{clean(a.role)}</p>
                    {a.last_run?.summary && <p><span className="text-white/40">Last run: </span>{clean(a.last_run.summary)}</p>}
                    {rv?.evidence && <p><span className="text-white/40">Coach: </span>{clean(rv.evidence)}{rv.change_made ? ` Changed: ${clean(rv.change_made)}` : ""}</p>}
                  </div>
                </details>
              );
            })}
          </div>
        )}
        {others.length > 0 && (
          <details className="mt-3 border-t border-white/[0.06] pt-1">
            <summary className="cursor-pointer py-3 text-[12.5px] text-white/55 hover:text-white">
              Scheduled jobs ({others.length}){otherErrors > 0 && <span className="font-mono text-[11.5px] text-rose-300"> · {otherErrors} with errors</span>}
            </summary>
            <ul className={LINES}>
              {others.map((o) => (
                <li key={o.agent_id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-[12.5px]">
                  <span className="min-w-0 text-white/80">{clean(o.agent_id.replace(/_/g, " "))} <span className="text-white/40">— {clean(o.summary)}</span></span>
                  <span className={`whitespace-nowrap font-mono text-[11.5px] tabular-nums ${o.errors_7d > 0 ? "text-rose-300" : "text-white/55"}`}>{o.runs_7d} runs{o.errors_7d > 0 ? ` · ${o.errors_7d} errors` : ""} · {whenShort(o.last_at)} ({ago(o.last_at)})</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <Card title="Improvement loop" sub="Every Sunday a coach scores each agent on its record (was it right, was it used, did it waste your attention), fixes its instructions within your rules, and lists the change here. It never touches a risk number.">
        {(data?.coach ?? []).length === 0 ? <Empty>The coach has not run yet. Its first report lands Sunday.</Empty> : (
          <ul className={LINES}>
            {data!.coach!.map((r, i) => <Line key={i} at={whenShort(r.started_at)}>{clean(r.summary)}</Line>)}
          </ul>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recently shipped">
          {shipped.length === 0 ? <Empty>Nothing shipped yet.</Empty> : (
            <ul className={LINES}>
              {shipped.map((c) => <Line key={c.change_id} at={whenShort(c.created_at)}>{short(c.change).slice(0, 200)}</Line>)}
            </ul>
          )}
        </Card>
        <Card title="Journal · latest" right={<Link href="/dashboard/journal" className="inline-flex min-h-[40px] items-center text-white/70 hover:text-white">Open journal →</Link>}>
          {(data?.journal ?? []).length === 0 ? <Empty>Journal is empty.</Empty> : (
            <ul className={LINES}>
              {data!.journal!.map((j) => <Line key={j.id} at={<><span className="mr-2 inline-block whitespace-nowrap text-white/40">#{j.id} {j.author}</span><span className="inline-block whitespace-nowrap">{whenShort(j.created_at)}</span></>}>{clean(j.body).slice(0, 200)}</Line>)}
            </ul>
          )}
        </Card>
      </div>

      <Card title="How the work flows" sub="From your read of the market to a shipped change.">
        <ol className="-ml-px grid grid-cols-2 gap-y-3 sm:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={i} className="min-w-0 border-l border-white/[0.08] px-3">
              <div className="font-mono text-[11px] tabular-nums text-white/35">{i + 1}</div>
              <div className="mt-0.5 text-[13.5px] font-semibold text-white">{s.t}</div>
              <div className="text-[12px] leading-snug text-white/50">{s.d}</div>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Archive" sub="Older pages, kept while the new layout settles. Tell Claude which ones you still use and the rest get retired.">
        <div className="flex flex-wrap gap-2">
          {ARCHIVE.map((a) => (
            <Link key={a.href} href={a.href} className="inline-flex min-h-[40px] items-center rounded-full border border-white/10 px-3 text-[12.5px] text-white/70 hover:border-white/25 hover:text-white">{a.label}</Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
