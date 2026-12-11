// Shared pieces for the member pages. Server components only; every stored string goes through clean().
import Link from "next/link";
import { clean, fmt, rr } from "@/lib/moonbag/site";
import type { PubLevel, PubSetup } from "@/lib/member/pub";

export const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })
    : "—";

export function Stamp({ at, label = "updated" }: { at: string | null | undefined; label?: string }) {
  return <span className="text-[12px] text-white/40">{label} {when(at)}</span>;
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`}>{children}</section>;
}

export function H({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[13px] font-medium uppercase tracking-[0.2em] text-white/50">{children}</h2>
      {right}
    </div>
  );
}

/** One upgrade button per section, never per row (spec §8). */
export function Upgrade({ text, cta = "Go Pro" }: { text: string; cta?: string }) {
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-accent-green/25 bg-accent-green/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[14px] text-white/80">{text}</p>
      <Link href="/app/account#pro" className="shrink-0 rounded-full bg-accent-green px-4 py-2 text-center text-[14px] font-semibold text-black">{cta}</Link>
    </div>
  );
}

export function LevelPair({ above, below }: { above: PubLevel | null | undefined; below: PubLevel | null | undefined }) {
  return (
    <div className="grid grid-cols-2 gap-2 text-[13px]">
      <div className="rounded-lg bg-white/[0.04] px-3 py-2">
        <div className="text-white/45">Above</div>
        <div className="font-mono">{fmt(above?.px)}</div>
        <div className="truncate text-[11px] text-white/45">{above?.label ?? "—"}</div>
      </div>
      <div className="rounded-lg bg-white/[0.04] px-3 py-2">
        <div className="text-white/45">Below</div>
        <div className="font-mono">{fmt(below?.px)}</div>
        <div className="truncate text-[11px] text-white/45">{below?.label ?? "—"}</div>
      </div>
    </div>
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
  return (
    <article className="rounded-xl border border-white/10 bg-black/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{s.symbol}</span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${long ? "bg-accent-green/15 text-accent-green" : "bg-red-400/15 text-red-300"}`}>{s.direction}</span>
          <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px]">{s.grade}</span>
        </div>
        <span className="text-[12px] text-white/50">{STATUS[s.status]}</span>
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-2 text-[13px]">
        <div><dt className="text-white/45">Entry</dt><dd className="font-mono">{fmt(s.entry)}</dd></div>
        <div><dt className="text-white/45">Stop</dt><dd className="font-mono">{fmt(s.stop)}</dd></div>
        <div><dt className="text-white/45">Target</dt><dd className="font-mono">{fmt(s.tp1)}</dd></div>
        <div><dt className="text-white/45">{s.outcome_r != null ? "Result" : "Plan"}</dt><dd className="font-mono">{s.outcome_r != null ? rr(s.outcome_r) : s.plan_r != null ? `${s.plan_r}R` : "—"}</dd></div>
      </dl>
      <details className="mt-3 text-[13px] text-white/70">
        <summary className="cursor-pointer text-white/50">Why, and when it&apos;s off</summary>
        {s.reasoning && <p className="mt-2">{clean(s.reasoning)}</p>}
        {s.invalid_if && <p className="mt-2"><span className="text-white/45">Off if: </span>{clean(s.invalid_if)}</p>}
        {s.bull_case && <p className="mt-2"><span className="text-white/45">Bull case: </span>{clean(s.bull_case)}</p>}
        {s.bear_case && <p className="mt-2"><span className="text-white/45">Bear case: </span>{clean(s.bear_case)}</p>}
        <p className="mt-2 text-white/45">{clean(s.strategy)} · posted {when(s.created_at)}</p>
      </details>
      {sizer !== undefined && (s.status === "working" || s.status === "filled") && (
        <div className="mt-3 border-t border-white/[0.06] pt-3 text-[13px]">
          {free ? (
            <Link href="/app/account" className="text-accent-green">Size it for my account (Pro)</Link>
          ) : units ? (
            <span>
              Size for your account: <span className="font-mono">{fmt(units)}</span> {s.symbol} risks{" "}
              <span className="font-mono">${Math.round(riskUsd as number).toLocaleString("en-US")}</span> ({sizer?.riskPct}%).
            </span>
          ) : (
            <Link href="/app/account" className="text-white/60 underline">Set your account size to see the position size</Link>
          )}
        </div>
      )}
      <p className="mt-3 text-[11px] text-white/35">Hypothetical setup, not financial advice.</p>
    </article>
  );
}
