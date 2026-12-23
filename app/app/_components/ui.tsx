// Shared pieces for the member pages. Server components only; every stored string goes through clean().
// Design rule: the one number that matters is big; everything else is one tap away in a <details>.
import Link from "next/link";
import { ChevronDown, Layers } from "lucide-react";
import { LocalTime } from "./LocalTime";
import { nearLabel } from "@/lib/levelLabels";
import { clean, fmt, rr } from "@/lib/moonbag/site";
import type { PubAsset, PubLevel, PubSetup } from "@/lib/member/pub";

/** A time in the reader's own zone. Returns an element: use it in JSX, never inside a template string. */
export const when = (iso: string | null | undefined) => (iso ? <LocalTime at={iso} /> : <>—</>);

export function Stamp({ at, label = "Updated" }: { at: string | null | undefined; label?: string }) {
  return <span className="text-[12px] text-white/35">{label ? `${label} ` : ""}{when(at)}</span>;
}

export function Card({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`surface rounded-3xl p-5 md:p-6 ${className}`}>{children}</section>;
}

export function H({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-[15px] font-semibold tracking-tight text-white/90">{children}</h2>
      {right}
    </div>
  );
}

/** Page title for member pages. */
export function PageTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[28px] font-bold tracking-[-0.03em] md:text-[32px]">{children}</h1>
      {sub && <p className="mt-1 text-[14px] text-white/50">{sub}</p>}
    </div>
  );
}

/** A disclosure row: label on the left, chevron on the right. Native <details>, so it works without JS. */
export function More({ label, children, open = false, className = "" }: { label: React.ReactNode; children: React.ReactNode; open?: boolean; className?: string }) {
  return (
    <details open={open} className={`group ${className}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[13px] text-white/50 hover:text-white/80 [&::-webkit-details-marker]:hidden">
        {label}
        <ChevronDown className="h-4 w-4 transition-transform duration-500 [transition-timing-function:var(--ease-spring)] group-open:rotate-180" />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

/** One upgrade prompt per section, never per row (spec §8). */
export function Upgrade({ text, cta = "Go Pro" }: { text: string; cta?: string }) {
  return (
    <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-dashed border-white/[0.14] p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[14px] text-white/75">{text}</p>
      <Link href="/app/account#pro" className="press shrink-0 rounded-full bg-white px-4 py-2 text-center text-[14px] font-semibold text-black hover:bg-white/90">{cta}</Link>
    </div>
  );
}

export function LevelPair({ above, below }: { above: PubLevel | null | undefined; below: PubLevel | null | undefined }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {([["Next above", above, "above"], ["Next below", below, "below"]] as const).map(([k, l, side]) => (
        <div key={k} className="rounded-2xl bg-black/40 px-4 py-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
          <div className="text-[12px] text-white/40">{k}</div>
          <div className="fig mt-0.5 text-[18px]">{fmt(l?.px)}</div>
          <div className="text-[12px] leading-snug text-white/45">{l ? nearLabel(l.label, side) : "—"}</div>
        </div>
      ))}
    </div>
  );
}

/**
 * Where price is against the marked levels. A level trigger is a price event, not a trade, so it is worded
 * "Closed back above / below", never long or short (CR-175: it sat next to a live setup pointing the other way).
 */
export function levelState(a: Pick<PubAsset, "status" | "at_level"> & { trigger?: PubAsset["trigger"] }): string {
  if (a.status === "AT LEVEL") return `At ${a.at_level}`;
  if (a.status !== "TRIGGERED") return "Between levels";
  return a.trigger ? `Closed back ${a.trigger.side === "long" ? "above" : "below"} ${fmt(a.trigger.px)}` : "Swept a level";
}

/** One line tying a market's level status to its live strategy setups, so the two never read as one signal. */
export function LevelVsSetup({ a, setups }: { a: Pick<PubAsset, "asset" | "status">; setups: PubSetup[] }) {
  const live = setups.filter((s) => s.symbol === a.asset);
  if (a.status !== "TRIGGERED" && live.length === 0) return null;
  return (
    <p className="mt-3 text-[12.5px] leading-relaxed text-white/50">
      {a.status === "TRIGGERED" && "A 4h candle crossed a marked level and closed back. That is a price alert, not a trade. "}
      {live.length > 0 ? (
        <>
          Active {live.length === 1 ? "setup" : "setups"}, from separate strategies:{" "}
          {live.map((s, i) => (
            <span key={s.id}>{i > 0 && ", "}<span className="text-white/80">{s.direction} from <span className="fig">{fmt(s.entry)}</span></span> ({STATUS[s.status].toLowerCase()})</span>
          ))}
          . <Link href="/app/setups" className="text-white/75 underline decoration-white/25 underline-offset-2 hover:text-white">See setups</Link>
        </>
      ) : "No strategy has a setup here right now."}
    </p>
  );
}

const STATUS: Record<PubSetup["status"], string> = {
  working: "Waiting for entry", filled: "Entered", target: "Hit target", stop: "Stopped", breakeven: "Break-even",
  time_exit: "Timed out", missed: "Missed (target first)", expired: "Expired", cancelled: "Cancelled",
};

export type Sizer = { accountSize: number | null; riskPct: number } | null;

/** Entry card for one setup. Pro passes a sizer; free sees the sizer as a Pro feature (paywall moment 3). */
export function SetupCard({ s, sizer, free }: { s: PubSetup; sizer?: Sizer; free?: boolean }) {
  const long = s.direction === "long";
  const riskPerUnit = s.stop != null ? Math.abs(s.entry - s.stop) : null;
  const riskUsd = sizer?.accountSize ? (sizer.accountSize * sizer.riskPct) / 100 : null;
  const units = riskUsd && riskPerUnit ? riskUsd / riskPerUnit : null;
  const open = s.status === "working" || s.status === "filled";
  const result = s.outcome_r;
  const agree = s.flagged_by && s.flagged_by.length >= 2 ? s.flagged_by : null; // several strategies, one trade
  return (
    <article className="lift rounded-2xl border border-white/[0.08] bg-black/50 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_12px_28px_-18px_rgba(0,0,0,0.9)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[16px] font-semibold">{s.symbol}</span>
          <span className={`chip font-semibold uppercase tracking-wide ${long ? "chip-up" : "chip-down"}`}>{s.direction}</span>
          <span className="chip">{s.grade}</span>
        </div>
        <span className={`text-[12px] ${open ? "text-white/70" : "text-white/45"}`}>
          {open && <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse-dot rounded-full bg-accent-green align-middle" />}
          {STATUS[s.status]}
        </span>
      </div>
      {agree && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2">
          <Layers className="mt-[3px] h-3.5 w-3.5 shrink-0 text-accent-green" aria-hidden />
          <p className="text-[12.5px] leading-snug">
            <span className="font-semibold text-white">{agree.length} strategies agree</span>
            <span className="text-white/50"> · {agree.map((n) => clean(n)).join(" · ")}</span>
          </p>
        </div>
      )}
      <dl className="mt-4 grid grid-cols-4 gap-2">
        <Num k="Entry" v={fmt(s.entry)} />
        <Num k="Stop" v={fmt(s.stop)} />
        <Num k="Target" v={fmt(s.tp1)} />
        <Num k={result != null ? "Result" : "Plan"}
          v={result != null ? rr(result) : s.plan_r != null ? `${s.plan_r}R` : "—"}
          tone={result == null ? "" : result > 0 ? "text-accent-green" : result < 0 ? "text-red-300" : ""} />
      </dl>
      {sizer !== undefined && open && (
        <div className="mt-4 rounded-xl bg-white/[0.03] px-3 py-2.5 text-[13px]">
          {free ? (
            <Link href="/app/account#pro" className="text-white/70 hover:text-white">Size it to my account <span className="text-white/40">· Pro</span></Link>
          ) : units ? (
            <span className="text-white/75">
              Your size: <span className="fig text-white">{fmt(units)} {s.symbol}</span>, risking{" "}
              <span className="fig text-white">${Math.round(riskUsd as number).toLocaleString("en-US")}</span> ({sizer?.riskPct}%)
            </span>
          ) : (
            <Link href="/app/account#sizing" className="text-white/60 underline decoration-white/25 underline-offset-2">Add your account size to see your position</Link>
          )}
        </div>
      )}
      <More label="Details" className="mt-4 border-t border-white/[0.06] pt-3">
        <div className="space-y-2 text-[13.5px] leading-relaxed text-white/70">
          {s.invalid_if && <p><span className="text-white/40">Off if: </span>{clean(s.invalid_if)}</p>}
          {s.bull_case && <p><span className="text-white/40">Bull case: </span>{clean(s.bull_case)}</p>}
          {s.bear_case && <p><span className="text-white/40">Bear case: </span>{clean(s.bear_case)}</p>}
          {agree && <p className="text-[12px] text-white/40">One trade called by {agree.length} strategies. Its result counts once in the record.</p>}
          <p className="text-[12px] text-white/40">{clean(s.strategy)} · posted {when(s.created_at)} · hypothetical, not financial advice</p>
        </div>
      </More>
    </article>
  );
}

function Num({ k, v, tone = "" }: { k: string; v: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[11.5px] text-white/40">{k}</dt>
      <dd className={`fig text-[15px] ${tone}`}>{v}</dd>
    </div>
  );
}

export function Disclaimer({ children }: { children?: React.ReactNode }) {
  return (
    <p className="pt-2 text-[12px] leading-relaxed text-white/35">
      {children ?? "Educational information, not financial advice. Setups are hypothetical until you take them. Past results don't promise future ones."}
    </p>
  );
}
