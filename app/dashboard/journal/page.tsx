import { getDeskJournal, type JournalRow } from "@/lib/moonbag/deskJournal";
import { load } from "../_components/data";
import { DataNotice } from "../_components/Notice";
import { Readout } from "../_components/Book";
import { Badge, Card, Empty, PageHeader, TicketField, TicketRow, ago, whenShort } from "../_components/ui";
import { requireOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

// Desk journal (Stavros, 2026-10-18): one shared journal — his trade ideas (through Grok), Grok's take, Moonbag's instant view and
// WHERE WE'RE OFF, his decision, the outcome, and a weekly scorecard of whose version was better. Display only.
// 2026-12-16 design pass: the scorecard sits in the desk's hairline instrument cells; each thread is one card whose closed
// row reads coin, side, decision and each version's result; an entry's prices are ticket fields (Entry / Stop / TP1 / TP2)
// and its own clock and "price then" are always on its first line. Same loader, same values.
const who: Record<string, { label: string; tone: string }> = {
  stavros: { label: "You", tone: "cyan" }, grok: { label: "Grok", tone: "amber" }, moonbag: { label: "Moonbag", tone: "green" }, claude: { label: "Claude", tone: "gray" },
};
const verName: Record<string, string> = { stavros: "Your version", grok: "Grok", moonbag_live: "Moonbag now", moonbag_limit: "Moonbag limit" };
const fmt = (v: number | null) => (v == null ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: Number(v) >= 1 ? 2 : 5 }));

const rTone = (v: number | null | undefined) => (v == null || Number(v) === 0 ? "text-white/60" : Number(v) > 0 ? "text-accent-green" : "text-rose-300");
const words = (t: string) => t.replace(/_/g, " ");

function Entry({ r }: { r: JournalRow }) {
  const w = who[r.author] ?? who.claude;
  return (
    <div className="min-w-0 py-3.5 first:pt-1 last:pb-0">
      {/* who, what, and the entry's own clocks: when it was written and the price at that moment */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <Badge tone={w.tone}>{w.label}</Badge>
        <span className="text-[12px] capitalize text-white/55">{words(r.kind)}</span>
        <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11.5px] tabular-nums text-white/45">
          <span className="whitespace-nowrap">written <span className="text-white/75">{whenShort(r.created_at)}</span></span>
          {r.price_at != null && <span className="whitespace-nowrap">price then <span className="text-white/75">{fmt(r.price_at)}</span></span>}
        </span>
      </div>
      {r.entry != null && r.kind !== "moonbag_view" && (
        <TicketRow className="mt-3">
          <TicketField k="Entry" v={fmt(r.entry)} sub={r.at_market ? "at market" : undefined} />
          <TicketField k="Stop" v={fmt(r.stop)} cls="text-rose-300" />
          <TicketField k="TP1" v={fmt(r.tp1)} cls="text-accent-green" />
          <TicketField k="TP2" v={r.tp2 ? fmt(r.tp2) : "—"} cls={r.tp2 ? "text-accent-green" : "text-white/35"} />
        </TicketRow>
      )}
      {r.body && <p className="mt-2.5 max-w-[72ch] whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-white/85">{r.body}</p>}
    </div>
  );
}

export default async function JournalPage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(() => getDeskJournal(30));
  if (!data) return <DataNotice error={error} />;
  const { threads, tally } = data;
  const board = Object.entries(tally).sort((a, b) => b[1].r - a[1].r);
  // Display only: the newest entry on the page, so the journal carries its own clock.
  const newest = threads.flatMap(({ root, replies }) => [root.created_at, ...replies.map((x) => x.created_at)]).sort().reverse()[0];
  return (
    <div className="space-y-5">
      <DataNotice error={error} />
      <PageHeader
        title="Desk journal"
        kicker="You · Grok · Moonbag"
        sub="Send Grok a trade idea and it lands here with Moonbag's view and where the two differ. After 72 hours every version is scored in R (one R = the risk planned on the trade)."
        right={
          <>
            <Badge tone="gray">{threads.length} thread{threads.length === 1 ? "" : "s"} · 30 days</Badge>
            <span className="whitespace-nowrap font-mono text-[11.5px] tabular-nums text-white/45">newest entry · <span className="text-white/75">{newest ? whenShort(newest) : "none yet"}</span>{newest ? ` (${ago(newest)})` : ""}</span>
          </>
        }
      />

      <Card title="Whose version won" sub="Ideas at least 72 hours old, each version replayed on 15-minute bars: hitting TP1 is a win at its R, hitting the stop is −1R, still open is marked at 72 hours. Limits that never filled are left out.">
        {board.length ? (
          <div className="overflow-hidden rounded-lg border border-white/[0.06]">
            <div className="-ml-px -mt-px grid grid-cols-2 sm:grid-cols-4">
              {board.map(([k, v]) => (
                <Readout
                  key={k}
                  k={verName[k] ?? k}
                  v={`${v.r >= 0 ? "+" : ""}${v.r.toFixed(1)}R`}
                  cls={rTone(v.r)}
                  sub={<><span className="font-mono tabular-nums text-white/75">{v.n}</span> trade{v.n === 1 ? "" : "s"} · <span className="font-mono tabular-nums text-white/75">{v.wins}</span> win{v.wins === 1 ? "" : "s"}</>}
                />
              ))}
            </div>
          </div>
        ) : <Empty>No scored ideas yet. The first ones are scored 72 hours after you send them.</Empty>}
      </Card>

      {threads.length === 0 && <Card title="No entries yet"><p className="text-[13.5px] text-white/60">Send Grok a trade idea, e.g. &quot;BTC long 80,150 sl 79,800, thoughts?&quot;, and it opens the first thread.</p></Card>}

      <div className="space-y-2">
      {threads.map(({ root, replies }) => {
        const dec = replies.filter((x) => x.kind === "decision").pop();
        return (
          <details key={root.id} className="group min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.025]" open={root === threads[0]?.root}>
            <summary className="flex min-h-[48px] cursor-pointer list-none flex-col gap-2 px-4 py-3 md:px-5 [&::-webkit-details-marker]:hidden">
              {/* line 1: which idea, which way, when */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="inline-block w-2.5 text-white/40 transition group-open:rotate-90" aria-hidden>›</span>
                <span className="font-mono text-[12px] tabular-nums text-white/40">#{root.id}</span>
                <strong className="text-[16px] font-semibold leading-none tracking-tight text-white">{root.coin ? root.coin : words(root.kind)}</strong>
                {root.side && <span className={`text-[12.5px] font-semibold tracking-wide ${root.side === "long" ? "text-accent-green" : "text-rose-300"}`}>{root.side === "long" ? "▲ LONG" : "▼ SHORT"}</span>}
                <span className="ml-auto whitespace-nowrap font-mono text-[11.5px] tabular-nums text-white/55">{whenShort(root.created_at)}</span>
              </div>
              {/* line 2: what you decided, and how each version played out */}
              {(dec || root.score) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pl-5">
                  {dec && <span className="min-w-0 text-[12.5px] leading-snug text-white/75"><span className="text-white/40">Decision </span><span className="text-accent-cyan">{dec.body?.split(/[.—\n]/)[0]?.slice(0, 40)}</span></span>}
                  {root.score && Object.entries(root.score).map(([k, v]) => (
                    <span key={k} className={`chip ${v.r == null || Number(v.r) === 0 ? "" : Number(v.r) > 0 ? "chip-up" : "chip-down"}`}>
                      <span className="opacity-70">{verName[k] ?? k}</span>
                      <span className="font-mono tabular-nums">{words(v.result)}{v.r != null ? ` ${Number(v.r) > 0 ? "+" : ""}${v.r}R` : ""}</span>
                    </span>
                  ))}
                </div>
              )}
            </summary>
            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06] px-4 pb-4 pt-2.5 md:px-5">
              <Entry r={root} />
              {replies.map((r) => <Entry key={r.id} r={r} />)}
            </div>
          </details>
        );
      })}
      </div>
    </div>
  );
}
