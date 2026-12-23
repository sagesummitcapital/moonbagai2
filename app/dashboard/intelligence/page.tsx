import { accuracyBy, getSystemState, listEvaluationDetails, listSystemStates } from "@/lib/moonbag/db";
import type { ReactNode } from "react";
import { GRADING_WEIGHTS } from "@/lib/moonbag/scoring";
import { load } from "../_components/data";
import { LineChart, Meter, ScoreBar } from "../_components/charts";
import { DataNotice } from "../_components/Notice";
import { BookHero, Readout } from "../_components/Book";
import { Badge, Empty, Fold, Id, LongText, Mono, Note, PageHeader, Quiet, Table, Updated, ago, num, toneText, whenShort } from "../_components/ui";
import { requireOwner } from "@/lib/auth/owner";

// 2026-12-22 design pass (the 3-second read): System confidence is the one big number, the five graded parts sit beside
// it as instrument cells with their weights, and the clocks are in the panel's footer. On a phone every list is stacked
// rows (every column of the table kept, no sideways scroll). Display only: same loaders, same scores, same thresholds.
const scoreTone = (v: number | null | undefined) => (v == null ? "gray" : v >= 70 ? "green" : v >= 50 ? "cyan" : "amber");
const RAIL = { green: "go", cyan: "ok", amber: "caution", gray: "ok" } as const;
const SMALL = "text-[12.5px] font-normal tracking-normal text-white/50";
/** What each graded part asks, in plain words. */
const MEANS: Record<string, string> = {
  Direction: "did price go the way we called",
  "Key levels": "did price react at our levels",
  Setup: "did the entry plan play out",
  Invalidation: "was the “we’re wrong if” level right",
  Targets: "did price reach the targets",
};
const words = (t: string) => t.replace(/_/g, " ");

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
const SIDE = "whitespace-nowrap font-mono text-[12px] tabular-nums text-white/55";

export default async function IntelligencePage() {
  await requireOwner(); // owner gate per page, not just the layout (audit 2026-12-11)
  const { data, error } = await load(async () => {
    const [state, history, evals] = await Promise.all([getSystemState(), listSystemStates(30), listEvaluationDetails(500)]);
    return { state, history, evals };
  });
  const s = data?.state;
  const evals = data?.evals ?? [];
  const history = data?.history ?? [];
  const components: [string, number | null | undefined, number][] = [
    ["Direction", s?.direction_accuracy, GRADING_WEIGHTS.direction],
    ["Key levels", s?.level_accuracy, GRADING_WEIGHTS.levels],
    ["Setup", s?.setup_accuracy, GRADING_WEIGHTS.setup],
    ["Invalidation", s?.invalidation_accuracy, GRADING_WEIGHTS.invalidation],
    ["Targets", s?.target_accuracy, GRADING_WEIGHTS.target],
  ];
  const conf = Number(s?.system_confidence ?? 0);
  const confSeries = history.slice().reverse().map((h) => Number(h.system_confidence));
  const confLabels = history.slice().reverse().map((h) => h.state_date);
  const flagged = evals.filter((e) => e.methodology_change_warranted).length;

  // Display only: is there a score on file at all, the newest grade (the list arrives newest first), and the page-read time.
  const hasConf = s?.system_confidence != null;
  const confTone = hasConf ? scoreTone(conf) : "gray";
  const newestGrade = evals[0]?.evaluated_at;
  const readAt = new Date().toISOString();

  const accTable = (rows: ReturnType<typeof accuracyBy>) => (
    <Rows
      n={rows.length}
      empty="No graded forecasts yet."
      phone={rows.map((r) => (
        <li key={r.key} className={ROW}>
          <div className={TOP}>
            <LongText text={r.key} max={60} className="min-w-0 text-[14px] font-medium leading-snug text-white" />
            <span className={SIDE}>{r.graded} graded</span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="w-[92px] shrink-0 text-[11px] uppercase tracking-[0.12em] text-white/40">Avg score</span>
            <ScoreBar value={r.avgScore} tone={scoreTone(r.avgScore)} label={num(r.avgScore, 1)} />
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="w-[92px] shrink-0 text-[11px] uppercase tracking-[0.12em] text-white/40">Direction</span>
            <span className="font-mono text-[12.5px] tabular-nums text-white/75">{num(r.directionAvg, 1)}<span className="text-white/35"> / 100 avg</span></span>
          </div>
        </li>
      ))}
    >
      <Table
        head={["", "Graded", "Avg score", "Direction avg"]}
        align={["l", "r", "l", "r"]}
        minWidth={0}
        dense
        rows={rows.map((r) => [
          <LongText key="k" text={r.key} max={60} className="min-w-[120px] max-w-[260px] text-[13px] font-medium leading-snug text-white" />,
          r.graded,
          <ScoreBar key="s" value={r.avgScore} tone={scoreTone(r.avgScore)} label={num(r.avgScore, 1)} width="w-[150px]" />,
          num(r.directionAvg, 1),
        ])}
        empty="No graded forecasts yet."
      />
    </Rows>
  );

  return (
    <div className="space-y-5">
      <DataNotice error={error} />
      <PageHeader title="Intelligence" sub="How good the forecasts have been, graded afterwards against what price actually did." right={<Badge tone="gray">{evals.length} graded forecasts</Badge>} />

      <BookHero
        state={RAIL[confTone]}
        label="System confidence · last 30 days"
        value={
          hasConf
            ? <span className={toneText(confTone)}>{num(conf, 0)}<span className={SMALL}> / 100</span></span>
            : <span className="text-white/35">—</span>
        }
        sub={
          <>
            {hasConf && <Meter value={conf} max={100} tone={scoreTone(conf)} height={3} className="mb-3 max-w-[420px]" />}
            {!data ? "The scores didn't load, so the figures here are blanks, not real zeros."
              : !hasConf ? "No score on file yet. It appears after the first forecasts are graded."
              : <>How much to trust the forecasts right now. {s?.forecasts_graded ?? 0} graded · reaches full weight at 20 graded forecasts. <span className="whitespace-nowrap">Green ≥ 70 · cyan ≥ 50 · amber below 50.</span></>}
          </>
        }
        foot={
          <>
            <Updated label="confidence" at={s?.computed_at} cadenceH={26} verb="computed" />
            <span className="whitespace-nowrap">score for · <span className="text-white/80">{s?.state_date ?? "—"}</span></span>
            <span className="whitespace-nowrap">newest grade · <span className="text-white/80">{newestGrade ? whenShort(newestGrade) : "none yet"}</span>{newestGrade ? ` (${ago(newestGrade)})` : ""}</span>
            <span className="whitespace-nowrap">page read · <span className="text-white/80">{whenShort(readAt, true)}</span> Phoenix</span>
          </>
        }
      >
        {components.map(([label, v, w]) => (
          <Readout
            key={label}
            k={<>{label} <span className="tracking-normal text-white/30">· {w * 100}%</span></>}
            v={v == null ? "—" : <>{num(Number(v), 0)}<span className={SMALL}> / 100</span></>}
            cls={v == null ? "text-white/35" : toneText(scoreTone(v == null ? null : Number(v)))}
            meter={v == null ? undefined : <Meter value={Number(v)} max={100} tone={scoreTone(v == null ? null : Number(v))} height={3} />}
            sub={MEANS[label]}
          />
        ))}
        <Readout
          k="Method changes flagged"
          v={data ? flagged : "—"}
          cls={!data ? "text-white/35" : flagged ? "text-amber-200" : "text-white/60"}
          sub={flagged ? "graded forecasts that say the method should change · see Lessons below" : "no graded forecast asks for a method change"}
        />
      </BookHero>
      <p className="-mt-2 px-1 text-[11.5px] leading-snug text-white/40">The % beside each part is its weight in the total score. 30-day averages.</p>

      <Quiet title="The record" sub="tap any row to open it">
      <Fold count={history.length} title="Confidence history" right={<Mono>{history.length} days</Mono>}>
        {confSeries.length > 1 ? (
          <LineChart series={confSeries} labels={confLabels} baseline={null} format={(v) => num(v, 0)} tone="cyan" height={130} />
        ) : (
          <Empty>The history line starts after the second graded day.</Empty>
        )}
        <div className="mt-4">
          <Rows
            n={history.length}
            empty="No daily scores on file yet."
            phone={history.map((h) => (
              <li key={h.state_date} className={ROW}>
                <div className={TOP}>
                  <span className="whitespace-nowrap font-mono text-[13.5px] font-semibold tabular-nums text-white">{h.state_date}</span>
                  <span className={SIDE}>{h.forecasts_graded} graded · avg {num(h.avg_total_score, 1)}</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="w-[92px] shrink-0 text-[11px] uppercase tracking-[0.12em] text-white/40">Confidence</span>
                  <ScoreBar value={h.system_confidence} tone={scoreTone(Number(h.system_confidence))} label={num(h.system_confidence, 0)} />
                </div>
                <LongText text={h.current_regime ?? "—"} max={70} label="Market:" className="mt-1.5 text-[12.5px] leading-snug text-white/65" />
              </li>
            ))}
          >
            <Table
              head={["Date", "Confidence", "Graded", "Avg score", "Market regime"]}
              align={["l", "l", "r", "r", "l"]}
              dense
              maxHeight={360}
              rows={history.map((h) => [
                <span key="d" className="whitespace-nowrap">{h.state_date}</span>,
                <ScoreBar key="c" value={h.system_confidence} tone={scoreTone(Number(h.system_confidence))} label={num(h.system_confidence, 0)} width="w-[140px]" />,
                h.forecasts_graded,
                num(h.avg_total_score, 1),
                <LongText key="r" text={h.current_regime ?? "—"} max={70} className="min-w-[200px] text-[12.5px] leading-snug text-white/65" />,
              ])}
            />
          </Rows>
        </div>
      </Fold>

      <div className="space-y-2">
        <Fold title="Accuracy by asset">{accTable(accuracyBy(evals, (e) => e.asset))}</Fold>
        <Fold title="Accuracy by market regime">{accTable(accuracyBy(evals, (e) => e.market_regime))}</Fold>
        <Fold title="Accuracy by setup grade">{accTable(accuracyBy(evals, (e) => e.setup_grade))}</Fold>
        <Fold title="Accuracy by direction">{accTable(accuracyBy(evals, (e) => e.planned_direction ?? e.bias))}</Fold>
      </div>

      <Fold title="Lessons from graded forecasts" right={flagged ? <Badge tone="amber">{flagged} method change{flagged === 1 ? "" : "s"} flagged</Badge> : undefined}>
        <Rows
          n={evals.filter((e) => e.lesson).slice(0, 50).length}
          empty="Lessons appear here after forecasts are graded."
          phone={evals.filter((e) => e.lesson).slice(0, 50).map((e) => (
            <li key={e.evaluation_id} className={ROW}>
              <div className={TOP}>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <strong className="text-[16px] font-semibold leading-none tracking-tight text-white">{e.asset}</strong>
                  {e.error_type && e.error_type !== "none" ? <Badge tone="amber">{words(e.error_type)}</Badge> : <span className="text-[12px] text-white/40">{e.error_type ? "no error" : "—"}</span>}
                </div>
                <ScoreBar value={e.total_score} tone={scoreTone(e.total_score == null ? null : Number(e.total_score))} label={num(e.total_score, 0)} width="w-[120px]" />
              </div>
              <LongText text={e.lesson} max={150} className="mt-2 text-[13px] leading-snug text-white/75" />
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <Id>{e.thesis_id}</Id>
                {e.methodology_change_warranted && <span className="text-[12px] text-amber-200">method change flagged</span>}
              </div>
            </li>
          ))}
        >
          <Table
            head={["Forecast", "Asset", "Score", "Error type", "Lesson"]}
            align={["l", "l", "l", "l", "l"]}
            dense
            maxHeight={640}
            rows={evals.filter((e) => e.lesson).slice(0, 50).map((e) => [
              <Id key="i">{e.thesis_id}</Id>,
              <strong key="a" className="text-white">{e.asset}</strong>,
              <ScoreBar key="s" value={e.total_score} tone={scoreTone(e.total_score == null ? null : Number(e.total_score))} label={num(e.total_score, 0)} width="w-[110px]" />,
              e.error_type && e.error_type !== "none" ? <Badge key="e" tone="amber">{words(e.error_type)}</Badge> : <span key="e" className="text-white/40">{e.error_type ? "no error" : "—"}</span>,
              <span key="l" className="block min-w-[260px]">
                <LongText text={e.lesson} max={150} className="text-[13px] leading-snug text-white/75" />
                {e.methodology_change_warranted && <span className="mt-1 inline-block text-[12px] text-amber-200">· method change flagged</span>}
              </span>,
            ])}
            empty="Lessons appear here after forecasts are graded."
          />
        </Rows>
        <Note>Scores: green ≥ 70 · cyan ≥ 50 · amber below 50. Showing the latest 50 lessons at most.</Note>
      </Fold>
      </Quiet>
    </div>
  );
}
