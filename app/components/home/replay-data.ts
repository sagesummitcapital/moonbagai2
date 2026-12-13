// Shared, pure helpers for the homepage replay and setup tour (website review 2026-12-13).
// Everything here is built from public numbers only: symbol, side, entry, stop, target, levels, times, outcome.
// Never pass engine reasoning text through here (QA rule 2026-12-11).
import { fmt, rr } from "@/lib/moonbag/site";
import type { ReplayKind, ReplaySetup } from "@/lib/member/pub";

export type { ReplayKind, ReplaySetup };

/** A replay example after masking: `strategy` is the PUBLIC name. */
export type ReplayExample = ReplaySetup & { kind: ReplayKind; lab: { graded: number; wins: number; net_r: number | null; status: string; validated: boolean } | null };

export const KIND_LABEL: Record<ReplayKind, string> = { target: "Hit target", stop: "Hit stop", unfilled: "Never filled" };

export const timeUTC = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }) + " UTC" : "";

const barSeconds = (s: ReplaySetup) => (s.tf === "4h" ? 4 * 3600 : 3600);

/** Index of the last candle that had CLOSED when the setup was published. */
export function publishedIndex(s: ReplaySetup): number {
  const pub = new Date(s.created_at).getTime() / 1000;
  let k = -1;
  s.candles.forEach((c, i) => { if (c[0] + barSeconds(s) <= pub) k = i; });
  return Math.max(0, k);
}

/** Price at publication: close of the last closed candle. */
export const priceAtPublish = (s: ReplaySetup) => s.candles[publishedIndex(s)]?.[4] ?? s.entry;

/** Levels that share a price are merged into one line ("Prior day high · Range high"). */
export function mergedLevels(s: ReplaySetup): { label: string; px: number }[] {
  const m = new Map<number, string[]>();
  for (const l of s.levels) {
    const k = Number(l.px);
    const short = l.label.replace(/\s*\(.*?\)\s*/g, "").trim();
    m.set(k, [...new Set([...(m.get(k) ?? []), short])]);
  }
  return [...m.entries()].map(([px, labels]) => ({ px, label: labels.join(" · ") })).sort((a, b) => b.px - a.px);
}

/** The marked level closest to the entry, if it is within 1%. */
export function levelNearEntry(s: ReplaySetup) {
  const best = mergedLevels(s).map((l) => ({ ...l, d: Math.abs(l.px - s.entry) / s.entry })).sort((a, b) => a.d - b.d)[0];
  return best && best.d <= 0.01 ? best : null;
}

export const outcomeLine = (s: ReplaySetup) =>
  s.status === "target" ? `Hit the target. ${rr(s.outcome_r)} (hypothetical).`
  : s.status === "stop" ? `Hit the stop. ${rr(s.outcome_r)} (hypothetical).`
  : s.status === "missed" ? "Never filled. Price reached the target before the entry, so it counts as missed, not a win."
  : "Never filled. Price didn't reach the entry before the setup expired.";

const side = (s: ReplaySetup) => (s.direction === "long" ? "long" : "short");
const kindWord = (s: ReplaySetup) => (s.stream === "level" ? "limit setup" : "setup");

export function invalidation(s: ReplaySetup): string {
  const through = s.direction === "long" ? "below" : "above";
  const base = `Price trading ${through} ${fmt(s.stop)} after the entry fills ends it at the stop, about -1R.`;
  if (s.stream === "level")
    return `${base} If ${fmt(s.entry)} isn't reached${s.expires_at ? ` by ${timeUTC(s.expires_at)}` : ""}, it expires. If the target trades first, it's recorded as missed.`;
  return base;
}

export type QA = { q: string; a: string; highlight: ("entry" | "stop" | "tp1" | "level")[]; levelPx?: number };

/** A sample conversation written from the setup's published numbers (not a live model answer: labelled as such). */
export function sampleQA(s: ReplayExample): QA[] {
  const lvl = levelNearEntry(s);
  const px = priceAtPublish(s);
  const why = [
    `The ${s.strategy} strategy published a ${side(s)} ${kindWord(s)} on ${s.symbol} at ${timeUTC(s.created_at)}, graded ${s.grade}.`,
    lvl
      ? `The entry, ${fmt(s.entry)}, sits ${lvl.d < 0.0005 ? "at" : `just ${s.entry < lvl.px ? "below" : "above"}`} a level marked before publication: ${lvl.label} (${fmt(lvl.px)}).`
      : `The entry was ${fmt(s.entry)} with price at ${fmt(px)} when it was published.`,
    `Stop ${fmt(s.stop)}, target ${fmt(s.tp1)}${s.plan_r != null ? `, ${s.plan_r}R planned` : ""}.`,
  ].join(" ");
  const ended =
    s.status === "target" || s.status === "stop"
      ? `${s.status === "target" ? "It hit the target" : "It hit the stop"}${s.resolved_at ? ` at ${timeUTC(s.resolved_at)}` : ""}: ${rr(s.outcome_r)} after estimated fees. It's graded on the public scorecard with every other setup.`
      : outcomeLine(s) + " Never-filled setups are listed separately on the scorecard.";
  return [
    { q: "Why did Moonbag flag this setup?", a: why, highlight: lvl ? ["level", "entry"] : ["entry"], levelPx: lvl?.px },
    { q: "What would cancel it?", a: invalidation(s), highlight: ["stop"] },
    { q: "How did it end?", a: ended, highlight: [s.status === "stop" ? "stop" : "tp1"] },
  ];
}
