"use client";

// Product tour on ONE market example (website review 2026-12-13, §5): Levels, Setup, Ask, Lab, Scorecard all point
// at the same published setup, and the chart stays in view while the visitor switches. The Ask tab is a clearly
// labelled sample conversation written from the setup's published numbers, with the referenced line highlighted.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot } from "lucide-react";
import { fmt, rr } from "@/lib/moonbag/site";
import { ReplayChart, type Mark } from "./ReplayChart";
import { Pill, Swap } from "../motion";
import { invalidation, mergedLevels, outcomeLine, priceAtPublish, sampleQA, timeUTC, type ReplayExample } from "./replay-data";

const TABS = [
  ["levels", "Levels", "Which price levels mattered?"],
  ["setup", "Setup", "Where was the entry, and what cancels it?"],
  ["ask", "Ask", "Why did Moonbag flag this setup?"],
  ["lab", "Lab", "How has this strategy done in testing?"],
  ["record", "Scorecard", "What happened after publication?"],
] as const;
type Tab = (typeof TABS)[number][0];

export function SetupTour({ s, askFree, askPro }: { s: ReplayExample; askFree: number; askPro: number }) {
  const [tab, setTab] = useState<Tab>("ask");
  const qa = sampleQA(s);
  const [q, setQ] = useState(0);

  let highlight: Mark[] = [];
  let levelPx: number | undefined;
  if (tab === "levels") highlight = ["level"];
  if (tab === "setup") highlight = ["entry", "stop", "tp1"];
  if (tab === "ask") { highlight = qa[q].highlight; levelPx = qa[q].levelPx; }
  if (tab === "record") highlight = [s.status === "stop" ? "stop" : "tp1"];
  // "level" highlights every marked level unless a specific one is named.
  const lv = mergedLevels(s);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-start">
      <div className="lg:sticky lg:top-24">
        <ReplayChart s={s} visible={s.candles.length} showLevels showPlan showOutcome={tab === "record" || (tab === "ask" && q === 2)}
          highlight={highlight} levelPx={tab === "levels" ? undefined : levelPx} className="surface rounded-2xl p-2" />
        <p className="mt-2 text-[12px] text-white/45">
          {s.symbol} {s.direction}, published {timeUTC(s.created_at)} · historical, result hypothetical
        </p>
      </div>

      <div>
        <div role="tablist" aria-label="Product tour" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`press relative isolate shrink-0 rounded-full px-3.5 py-2 text-[13.5px] font-medium ${tab === k ? "text-black" : "bg-white/[0.05] text-white/65 hover:text-white"}`}>
              {tab === k && <Pill id="tour-tab" />}
              {label}
            </button>
          ))}
        </div>
        <Swap k={tab} className="mt-5 min-h-[260px]"><div role="tabpanel">
          <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-white/40">{TABS.find((t) => t[0] === tab)![2]}</p>

          {tab === "levels" && (
            <div className="mt-3">
              <p className="text-[15px] leading-relaxed text-white/75">
                Every morning Moonbag marks the opens, the Monday range and yesterday&apos;s high and low for each market. These were the nearest
                to price when this setup went out ({fmt(priceAtPublish(s))}):
              </p>
              <ul className="mt-4 divide-y divide-white/[0.06]">
                {lv.map((l) => (
                  <li key={l.px} className="flex justify-between gap-4 py-2.5 text-[14px]"><span className="text-white/70">{l.label}</span><span className="fig text-[#42D9E8]">{fmt(l.px)}</span></li>
                ))}
              </ul>
              <p className="mt-3 text-[12.5px] text-white/45">Free: BTC levels. Pro: crypto, gold and stocks.</p>
            </div>
          )}

          {tab === "setup" && (
            <div className="mt-3">
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[["Entry", s.entry, "text-white"], ["Stop", s.stop, "text-[#FF687C]"], ["Target", s.tp1, "text-accent-green"]].map(([k, v, c]) => (
                  <div key={String(k)} className="surface rounded-2xl py-3"><dt className="text-[11.5px] text-white/45">{k}</dt><dd className={`fig mt-0.5 text-[16px] ${c}`}>{fmt(Number(v))}</dd></div>
                ))}
              </dl>
              <p className="mt-4 text-[15px] leading-relaxed text-white/75">
                {s.direction === "long" ? "Long" : "Short"} {s.symbol}, grade {s.grade}{s.plan_r != null ? `, ${s.plan_r}R planned` : ""}. {invalidation(s)}
              </p>
              <p className="mt-3 text-[12.5px] text-white/45">Pro sizes every setup to your account and risk, and emails you when one goes live.</p>
            </div>
          )}

          {tab === "ask" && (
            <div className="mt-3">
              <div className="flex flex-wrap gap-2">
                {qa.map((x, i) => (
                  <button key={x.q} onClick={() => setQ(i)} aria-pressed={q === i}
                    className={`press rounded-full border px-3 py-1.5 text-left text-[13px] ${q === i ? "border-white/40 bg-white/[0.08] text-white" : "border-white/10 text-white/60 hover:text-white"}`}>
                    {x.q}
                  </button>
                ))}
              </div>
              <Swap k={q} className="mt-4 space-y-3">
                <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-white px-4 py-2.5 text-[14px] text-black">{qa[q].q}</div>
                <div className="flex gap-2.5">
                  <span className="mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07]"><Bot className="h-4 w-4 text-accent-green" /></span>
                  <div className="rounded-2xl rounded-tl-md bg-white/[0.05] px-4 py-3 text-[14px] leading-relaxed text-white/80" aria-live="polite">
                    {qa[q].a}
                    <Link href="/track-record#recent" className="mt-2 block text-[12px] text-white/45 underline-offset-4 hover:text-white hover:underline">Source: the published setup and its scorecard entry</Link>
                  </div>
                </div>
              </Swap>
              <p className="mt-4 text-[12px] text-white/45">
                Sample conversation, written from this setup&apos;s published data. Members ask live: Free gets {askFree} questions a day on BTC, Pro {askPro} across every market.
              </p>
            </div>
          )}

          {tab === "lab" && (
            <div className="mt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-semibold tracking-tight">{s.strategy}</span>
                {s.lab?.validated && <span className="chip chip-up">Validated</span>}
                {s.lab && <span className={`chip ${s.lab.status === "live" ? "chip-up" : s.lab.status === "testing" ? "chip-level" : s.lab.status === "standby" ? "chip-wait" : ""}`}>{s.lab.status}</span>}
              </div>
              {s.lab ? (
                <p className="mt-3 text-[15px] leading-relaxed text-white/75">
                  {s.lab.graded} graded setups in the last 90 days, {s.lab.wins} reached target, net <span className="fig">{rr(s.lab.net_r)}</span>.
                  {s.lab.graded < 30 ? " A small sample: early evidence, not a promise." : ""}
                </p>
              ) : <p className="mt-3 text-[15px] text-white/60">This strategy&apos;s record is on the scorecard.</p>}
              <p className="mt-3 text-[13.5px] leading-relaxed text-white/55">
                Strategies start on paper, graded exactly like live ones. What holds up is promoted, what fades is retired, and the record stays public either way. Exact rules stay private.
              </p>
              <a href="#lab" className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-medium text-white hover:text-accent-green">See every strategy in the lab <ArrowRight className="h-3.5 w-3.5" /></a>
            </div>
          )}

          {tab === "record" && (
            <div className="mt-3">
              <p className="text-[15px] leading-relaxed text-white/75">{outcomeLine(s)}{s.resolved_at ? ` Resolved ${timeUTC(s.resolved_at)}.` : ""}</p>
              <p className="mt-3 text-[13.5px] leading-relaxed text-white/55">
                Every setup is graded from its entry to its stop or first target, wins and losses alike. One that never filled is listed separately, never counted as a win.
              </p>
              <Link href="/track-record#recent" className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-medium text-white hover:text-accent-green">Open the scorecard <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          )}
        </div></Swap>
      </div>
    </div>
  );
}
