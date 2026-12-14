import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { fmtPx } from "@/lib/moonbag/levelsBoard";
import { Card, Note } from "../_components/ui";

/**
 * Weekly levels (journal #1609 / CR-148). Stavros 2026-12-13: skip the Sunday email for now, "but i do want those numbers
 * available in the tool somewhere". The six levels for BTC, ETH and SOL from mb_levels, top to bottom, in the 6-line
 * format the email and the @moonbagai post would use. Display only.
 *
 * Proposed mapping (not confirmed yet, CR-148): Range High/Low = the 4h range (res/sup); Internal High/Low = the
 * Monday range; Supply / Demand zone = the prior week's high / low ± half a 4h ATR.
 */
type Row = { asset: string; day: string; levels: Record<string, number | string | null> | null; atr_4h: number | null; last_close: number | null; computed_at: string | null };
type Line = { name: string; lo: number; hi?: number; kind: "range" | "internal" | "supply" | "demand" };

const ASSETS = ["BTC", "ETH", "SOL"];
const STYLE: Record<Line["kind"], string> = {
  range: "text-white",
  internal: "text-white/70",
  supply: "text-rose-300/90",
  demand: "text-accent-cyan",
};

function sixLines(r: Row): Line[] {
  const L = r.levels ?? {};
  const v = (k: string) => (L[k] == null ? null : Number(L[k]));
  const half = r.atr_4h != null ? Number(r.atr_4h) / 2 : 0;
  const out: Line[] = [];
  const add = (name: string, x: number | null, kind: Line["kind"], band = false) => {
    if (x == null || Number.isNaN(x)) return;
    out.push(band && half ? { name, lo: x - half, hi: x + half, kind } : { name, lo: x, kind });
  };
  add("Supply zone", v("pwh"), "supply", true);
  add("Range High", v("res"), "range");
  add("Internal High", v("mon_h"), "internal");
  add("Internal Low", v("mon_l"), "internal");
  add("Range Low", v("sup"), "range");
  add("Demand zone", v("pwl"), "demand", true);
  return out.sort((a, b) => (b.hi ?? b.lo) - (a.hi ?? a.lo));
}

const px = (l: Line) => (l.hi != null ? `${fmtPx(l.lo)}–${fmtPx(l.hi)}` : fmtPx(l.lo));

export default async function WeeklyLevels() {
  if (!isSupabaseConfigured()) return null;
  const r = await supabaseAdmin()
    .from("mb_levels")
    .select("asset, day, levels, atr_4h, last_close, computed_at")
    .in("asset", ASSETS)
    .order("day", { ascending: false })
    .limit(12)
    .then((x) => x, () => null);
  if (!r || r.error || !r.data?.length) return null;
  const latest = ASSETS.map((a) => (r.data as Row[]).find((x) => x.asset === a)).filter((x): x is Row => Boolean(x));

  return (
    <Card
      title="Weekly levels"
      sub="The six levels for the Sunday email and @moonbagai post, top to bottom. The email is on hold; the numbers live here until it is built."
    >
      <div className="grid gap-4 md:grid-cols-3">
        {latest.map((row) => {
          const lines = sixLines(row);
          const text = [`$${row.asset} weekly levels`, ...lines.map((l) => `${l.name}: ${px(l)}`)].join("\n");
          return (
            <div key={row.asset} className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[14px] font-semibold text-white">{row.asset}</span>
                <span className="font-mono text-[11.5px] text-white/40">last {fmtPx(row.last_close)}</span>
              </div>
              <div className="mt-2 space-y-1">
                {lines.map((l) => (
                  <div key={l.name} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 text-[12.5px]">
                    <span className="text-white/45">{l.name}</span>
                    <span className={`text-right font-mono tabular-nums ${STYLE[l.kind]}`}>{px(l)}</span>
                  </div>
                ))}
              </div>
              <details className="mt-2.5">
                <summary className="cursor-pointer text-[11.5px] text-white/40 hover:text-white/70">Post text</summary>
                <pre className="mt-1.5 whitespace-pre-wrap rounded-lg bg-black/40 p-2 font-mono text-[11.5px] leading-relaxed text-white/75">{text}</pre>
              </details>
            </div>
          );
        })}
      </div>
      <Note className="mt-3">
        Proposed mapping, waiting on your OK: Range High/Low = the 4h range · Internal High/Low = the Monday range · Supply / Demand zone =
        last week&apos;s high / low ± half a 4h ATR. Levels as of {latest[0]?.day}.
      </Note>
    </Card>
  );
}
