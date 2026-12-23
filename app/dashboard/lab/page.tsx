import { getLab } from "@/lib/moonbag/lab";
import type { ReactNode } from "react";
import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Card, Empty, Fold, PageHeader, Quiet, Table, TicketField, TicketFoot, TicketRow, ago, toneText, whenShort } from "../_components/ui";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

// 2026-12-22 design pass (the 3-second read): "waiting for your OK" is the one big number, with the idea and change
// counts beside it as instrument cells and the clocks in the panel's footer. On a phone every table is stacked rows
// (every column kept, no sideways scroll). Display only: same loader, same filters, same figures.
const verdictTone = (v: string) => (/^adopted/i.test(v) ? "green" : /proposed|watch|re-test|too few/i.test(v) ? "amber" : /already/i.test(v) ? "cyan" : "red");
const statusTone = (s: string) => (s === "adopted" ? "green" : s === "proposed" ? "amber" : s === "rejected" ? "red" : "gray");
const r = (v?: number | null) => (v == null ? "—" : `${v > 0 ? "+" : ""}${Number(v).toFixed(2)}R`);
const rCls = (v?: number | null) => (v == null || Number.isNaN(Number(v)) || Number(v) === 0 ? "text-white/50" : Number(v) > 0 ? "text-accent-green" : "text-rose-300");
const words = (t: string) => t.replace(/_/g, " ");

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
const STAMP = "whitespace-nowrap font-mono text-[11.5px] tabular-nums text-white/50";

export default async function LabPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(getLab);
  if (!data) return (
    <div className="space-y-5">
      <PageHeader title="Strategy lab" kicker="Ideas → backtest → layer in or reject" />
      <DataNotice error={error} />
    </div>
  );
  const { ideas, changes, league } = data;
  const proposed = changes.filter((c) => c.status === "proposed");
  // Display only: the page-read time. Both lists arrive newest first, so [0] is the newest record.
  const readAt = new Date().toISOString();
  return (
    <div className="space-y-5">
      <DataNotice error={error} />
      <PageHeader
        title="Strategy lab"
        kicker="Ideas → backtest → layer in or reject"
        sub="Every idea you send is tested against what we run live. Nothing changes live without evidence; the change log below records every change and why."
      />

      <BookHero
        state={proposed.length ? "caution" : "ok"}
        label="Waiting for your OK"
        value={<span className={proposed.length ? "text-amber-200" : "text-white/60"}>{proposed.length}</span>}
        sub={proposed.length
          ? "Ideas that can't be backtested but look sensible. Nothing happens until you say yes — they are listed right below."
          : "Nothing needs a decision from you right now. Nothing changes live without evidence."}
        foot={
          <>
            <span className="whitespace-nowrap">newest idea · <span className="text-white/80">{ideas[0] ? whenShort(ideas[0].received_at) : "none yet"}</span>{ideas[0] ? ` (${ago(ideas[0].received_at)})` : ""}</span>
            <span className="whitespace-nowrap">newest change · <span className="text-white/80">{changes[0] ? whenShort(changes[0].created_at) : "none yet"}</span>{changes[0] ? ` (${ago(changes[0].created_at)})` : ""}</span>
            <span className="whitespace-nowrap">page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        <Readout k="Ideas logged" v={ideas.length} sub="every idea you sent · newest first" />
        <Readout
          k="Not tested yet"
          v={ideas.filter((i) => i.status === "received").length}
          cls={ideas.some((i) => i.status === "received") ? "text-accent-cyan" : "text-white/60"}
          sub="in the queue for a backtest"
        />
        <Readout k="Changes logged" v={changes.length} sub="to how we trade — live, paper or process" />
        <Readout
          k="Newest idea"
          text
          v={ideas[0]?.title ?? "—"}
          cls={ideas[0] ? "text-white" : "text-white/35"}
          sub={ideas[0] ? <>{words(ideas[0].status)} · {ideas[0].source ?? "—"}</> : "no ideas logged yet"}
        />
      </BookHero>

      {proposed.length > 0 && (
        <Card tone="warn" title="Waiting for your OK" sub="Ideas that can't be backtested but look sensible. Nothing happens until you say yes.">
          <ul className="divide-y divide-white/[0.06]">
            {proposed.map((c) => (
              <li key={c.change_id} className={ROW}>
                <p className="text-[14px] font-medium leading-snug text-white">{c.change.replace(/^PROPOSED:\s*/, "")}</p>
                <p className="mt-1 text-[12.5px] leading-snug text-white/55"><span className="text-white/40">Why:</span> {c.reason}{c.evidence ? <> <span className="text-white/40">· Evidence:</span> {c.evidence}</> : ""}</p>
                <div className={`mt-1.5 ${STAMP}`}>proposed <span className="text-white/75">{whenShort(c.created_at)}</span> ({ago(c.created_at)})</div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {ideas.some((i) => i.status === "received") && (
        <Card tone="info" title="In the queue" sub="Ideas you gave Grok (or me) that haven't been tested yet.">
          <ul className="divide-y divide-white/[0.06]">
            {ideas.filter((i) => i.status === "received").map((i) => (
              <li key={i.idea_id} className={ROW}>
                <p className="text-[14px] font-medium leading-snug text-white">{i.title}</p>
                <div className={`mt-1 flex flex-wrap gap-x-3 gap-y-0.5 ${STAMP}`}>
                  <span>from {i.source ?? "—"}</span>
                  <span>received <span className="text-white/75">{whenShort(i.received_at)}</span> ({ago(i.received_at)})</span>
                  <span>{i.idea_id}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Ideas tested" sub="Newest first. Each part of an idea gets its own verdict. R = one unit of the risk you planned.">
        <div className="space-y-2">
          {ideas.filter((i) => i.status !== "received").map((i) => (
            <details key={i.idea_id} className="group rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5" open={i === ideas[0]}>
              <summary className="flex min-h-[44px] cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="inline-block text-white/40 transition group-open:rotate-90">›</span>
                <span className="min-w-0 text-[14px] font-semibold leading-snug text-white">{i.title}</span>
                <Badge tone={i.status === "partly_adopted" || i.status === "adopted" ? "green" : i.status === "rejected" ? "red" : "gray"}>{i.status.replace("_", " ")}</Badge>
                <span className={`ml-auto ${STAMP}`}>{whenShort(i.received_at)} · {i.source}</span>
              </summary>
              <div className="border-t border-white/[0.06] pb-3 pt-3">
              {i.verdict && <p className="mb-3 text-[13.5px] leading-snug text-white/85"><span className="mr-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-white/45">Verdict</span>{i.verdict}</p>}
              <Rows
                n={i.elements.length}
                empty="No parts recorded for this idea."
                phone={i.elements.map((e, k) => (
                  <li key={k} className={ROW}>
                    <p className="text-[13.5px] font-medium leading-snug text-white/90">{e.element}</p>
                    {e.note ? <p className="mt-0.5 text-[12px] leading-snug text-white/45">{e.note}</p> : null}
                    {e.result ? <p className="mt-0.5 text-[12px] leading-snug text-white/45">{e.result}</p> : null}
                    <TicketRow cols={3} className="mt-2.5">
                      <TicketField k="Trades" v={e.n ?? "—"} cls={e.n == null ? "text-white/35" : "text-white"} />
                      <TicketField k="Avg R" v={r(e.avg_r)} cls={Number(e.avg_r) > 0 ? "text-accent-green" : Number(e.avg_r) < 0 ? "text-rose-300" : "text-white/50"} />
                    </TicketRow>
                    <p className={`mt-2 text-[12.5px] font-medium leading-snug ${toneText(verdictTone(e.verdict))}`}><span className="mr-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-white/40">Verdict</span>{e.verdict}</p>
                  </li>
                ))}
              >
              <Table
                head={["Part of the idea", "Trades", "Avg R", "Verdict"]}
                align={["l", "r", "r", "l"]}
                minWidth={640}
                rows={i.elements.map((e, k) => [
                  <span key={`e${k}`} className="text-white/85">{e.element}{e.note ? <span className="block text-[12px] text-white/45">{e.note}</span> : null}{e.result ? <span className="block text-[12px] text-white/45">{e.result}</span> : null}</span>,
                  <span key={`n${k}`} className="font-mono tabular-nums text-white/70">{e.n ?? "—"}</span>,
                  <span key={`r${k}`} className={`font-mono tabular-nums ${Number(e.avg_r) > 0 ? "text-accent-green" : Number(e.avg_r) < 0 ? "text-rose-300" : "text-white/50"}`}>{r(e.avg_r)}</span>,
                  <Badge key={`v${k}`} tone={verdictTone(e.verdict)}>{e.verdict}</Badge>,
                ])}
                empty="—"
              />
              </Rows>
              {i.next_test && <p className="mt-2 text-[12.5px] leading-snug text-amber-200">Still testing: {i.next_test}</p>}
              </div>
            </details>
          ))}
          {!ideas.some((i) => i.status !== "received") && <Empty>No idea has been tested yet.</Empty>}
        </div>
      </Card>

      <Quiet title="Records" sub="tap any row to open it">
      <Fold count={changes.length} title="Strategy change log" sub="Every change to how we trade — live, paper or process — with the reason and the evidence.">
        <Rows
          n={changes.length}
          empty="No changes logged yet."
          phone={changes.map((c) => (
            <li key={c.change_id} className={ROW}>
              <div className={TOP}>
                <span className={STAMP}><span className="text-white/75">{whenShort(c.created_at)}</span></span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="gray">{c.applied_to}{c.strategy_doc_version ? ` · v${c.strategy_doc_version}` : ""}</Badge>
                  <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                </span>
              </div>
              <p className="mt-2 text-[13.5px] font-medium leading-snug text-white/90">{c.change.replace(/^PROPOSED:\s*/, "")}</p>
              <p className="mt-1 text-[12.5px] leading-snug text-white/65"><span className="text-white/40">Why:</span> {c.reason ?? "—"}</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-white/55"><span className="text-white/40">Evidence:</span> {c.evidence ?? "—"}</p>
            </li>
          ))}
        >
        <Table
          head={["Date", "Change", "Why", "Evidence", "Where", "Status"]}
          align={["l", "l", "l", "l", "l", "l"]}
          minWidth={900}
          rows={changes.map((c) => [
            <span key="d" className="whitespace-nowrap text-white/60">{whenShort(c.created_at)}</span>,
            <span key="c" className="text-white/90">{c.change.replace(/^PROPOSED:\s*/, "")}</span>,
            <span key="w" className="text-white/65">{c.reason ?? "—"}</span>,
            <span key="e" className="text-white/55">{c.evidence ?? "—"}</span>,
            <Badge key="a" tone="gray">{c.applied_to}{c.strategy_doc_version ? ` · v${c.strategy_doc_version}` : ""}</Badge>,
            <Badge key="s" tone={statusTone(c.status)}>{c.status}</Badge>,
          ])}
          empty="No changes logged yet."
        />
        </Rows>
      </Fold>

      {league.length > 0 && (
        <Fold count={league.length} title="Strategy league" sub="What is actually working, week by week. The Saturday review picks one winner from this. R = one unit of the risk you planned.">
          <Rows
            n={league.length}
            empty="—"
            phone={league.map((l, k) => (
              <li key={k} className={ROW}>
                <div className={TOP}>
                  <span className="min-w-0 text-[14px] font-semibold leading-snug text-white">{l.strategy}</span>
                  <span className={STAMP}>week {l.week}</span>
                </div>
                <TicketRow className="mt-2.5">
                  <TicketField k="Trades" v={l.n} />
                  <TicketField k="Avg R" v={r(l.avg_r)} cls={rCls(l.avg_r)} />
                  <TicketField k="Total R" v={r(l.total_r)} cls={l.total_r == null ? "text-white/35" : "text-white"} />
                  <TicketField k="Win %" v={l.win_pct == null ? "—" : <>{l.win_pct}%</>} cls={l.win_pct == null ? "text-white/35" : "text-white"} />
                </TicketRow>
              </li>
            ))}
          >
          <Table
            head={["Week", "Strategy", "Trades", "Avg R", "Total R", "Win %"]}
            align={["l", "l", "r", "r", "r", "r"]}
            minWidth={560}
            rows={league.map((l, k) => [
              <span key={`w${k}`} className="text-white/60">{l.week}</span>,
              <span key={`s${k}`} className="text-white/85">{l.strategy}</span>,
              <span key={`n${k}`} className="font-mono">{l.n}</span>,
              <span key={`a${k}`} className={`font-mono ${rCls(l.avg_r)}`}>{r(l.avg_r)}</span>,
              <span key={`t${k}`} className="font-mono">{r(l.total_r)}</span>,
              <span key={`p${k}`} className={`font-mono ${l.win_pct == null ? "text-white/40" : ""}`}>{l.win_pct == null ? "—" : <>{l.win_pct}%</>}</span>,
            ])}
            empty="—"
          />
          </Rows>
        </Fold>
      )}
      </Quiet>
    </div>
  );
}
