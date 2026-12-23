"use client";

// Hero replay (website review 2026-12-13): a real, timestamped, finished setup, revealed in the order the
// information existed. Defaults to whichever outcome finished most recently (no cherry-picking).
// Motion: user controlled, paused outside the viewport, and a finished static view for reduced motion.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pause, Play, RotateCcw, FastForward, ArrowRight } from "lucide-react";
import { fmt } from "@/lib/moonbag/site";
import { ReplayChart } from "./ReplayChart";
import { Pill } from "../motion";
import { invalidation, KIND_LABEL, mergedLevels, outcomeLine, publishedIndex, timeUTC, type ReplayExample, type ReplayKind } from "./replay-data";

// Step start times (ms): chart to publication, levels, plan, what cancels it, outcome, scorecard link.
const STEPS = [0, 3000, 5000, 8000, 11000, 15000];
const END = 15000;
const STEP_NAMES = ["Chart", "Levels", "Plan", "Cancel", "Outcome", "Record"];

export function Replay({ examples, initial }: { examples: Partial<Record<ReplayKind, ReplayExample>>; initial: ReplayKind }) {
  const kinds = (["target", "stop", "unfilled"] as ReplayKind[]).filter((k) => examples[k]);
  const [kind, setKind] = useState<ReplayKind>(initial);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [inView, setInView] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const s = examples[kind]!;

  // Reduced motion: start on the finished view, steps by hand.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setT(END); setPlaying(false); }
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView) return;
    let last = performance.now(), raf = 0;
    const tick = (now: number) => {
      const dt = now - last; last = now;
      setT((v) => Math.min(END, v + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, inView]);
  useEffect(() => { if (t >= END) setPlaying(false); }, [t]);

  const step = STEPS.reduce((a, st, i) => (t >= st ? i : a), 0);
  const pubI = publishedIndex(s);
  const frac = Math.min(1, Math.max(0, (t - STEPS[4]) / 3500));
  const visible = pubI + 1 + Math.round(frac * (s.candles.length - pubI - 1));

  const choose = (k: ReplayKind) => { setKind(k); setT(0); setPlaying(true); };
  const captions = [
    <>The chart as it stood when the setup was published, {timeUTC(s.created_at)}. Nothing after this line was known.</>,
    <>Levels already marked: {mergedLevels(s).map((l) => `${l.label} ${fmt(l.px)}`).join(", ") || "none near price"}.</>,
    <>The plan: {s.direction} {s.symbol} at <b className="fig text-white">{fmt(s.entry)}</b>, stop <b className="fig text-[#FF687C]">{fmt(s.stop)}</b>, target <b className="fig text-accent-green">{fmt(s.tp1)}</b>{s.plan_r != null ? ` (${s.plan_r}R planned)` : ""}.</>,
    <>What cancels it: {invalidation(s)}</>,
    <>{outcomeLine(s)}</>,
    <>{outcomeLine(s)} <Link href="/track-record#recent" className="inline-flex items-center gap-1 font-medium text-white underline-offset-4 hover:underline">See it on the scorecard <ArrowRight className="h-3.5 w-3.5" /></Link></>,
  ];

  return (
    <div ref={box} id="replay" className="surface scroll-mt-24 rounded-3xl p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-[12.5px]">
          <span className="chip">Historical replay</span>
          <span className="fig text-white/55">{s.symbol} {s.direction} · {s.tf.toUpperCase()} · {s.grade}</span>
        </div>
        {kinds.length > 1 && (
          <div role="group" aria-label="Choose an example" className="flex gap-1">
            {kinds.map((k) => (
              <button key={k} onClick={() => choose(k)} aria-pressed={k === kind}
                className={`press relative isolate rounded-full px-2.5 py-1 text-[11.5px] font-medium ${k === kind ? "text-black" : "text-white/55 hover:text-white"}`}>
                {k === kind && <Pill id="replay-kind" />}
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-2">
        <ReplayChart s={s} visible={visible} showLevels={step >= 1} showPlan={step >= 2} showOutcome={step >= 4} />
      </div>

      {/* Every caption shares one grid cell, so the card keeps the height of the longest and never jumps (CR-175). */}
      <div className="grid px-1 text-[13.5px] leading-relaxed text-white/70">
        {captions.map((c, i) => <p key={i} aria-hidden={i !== step} className={`col-start-1 row-start-1 ${i === step ? "" : "invisible"}`}>{c}</p>)}
      </div>
      <p aria-live="polite" className="sr-only">{captions[step]}</p>

      <div data-hide-sticky className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-1 pt-3">
        <div className="flex items-center gap-1">
          <Ctl label={playing ? "Pause" : "Play"} onClick={() => { if (t >= END) setT(0); setPlaying((p) => !p); }}>
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </Ctl>
          <Ctl label="Replay" onClick={() => { setT(0); setPlaying(true); }}><RotateCcw className="h-3.5 w-3.5" /></Ctl>
          <Ctl label="Show outcome" onClick={() => { setT(END); setPlaying(false); }}><FastForward className="h-3.5 w-3.5" /></Ctl>
        </div>
        <ol className="flex items-center gap-1" aria-label="Replay steps">
          {STEP_NAMES.map((n, i) => (
            <li key={n}>
              <button onClick={() => { setT(STEPS[i] + (i === 4 ? 3600 : 0)); setPlaying(false); }} aria-label={`Step ${i + 1}: ${n}`} aria-current={i === step ? "step" : undefined}
                className={`h-1.5 rounded-full transition-all duration-500 [transition-timing-function:var(--ease-spring)] ${i === step ? "w-6 bg-white" : i < step ? "w-3 bg-white/50" : "w-3 bg-white/15"}`} />
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-2 px-1 text-[11.5px] text-white/45">Published setup, real prices. Result is hypothetical: graded from entry to stop or target after estimated fees, not a real account.</p>
    </div>
  );
}

function Ctl({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="press inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1.5 text-[12px] font-medium text-white/75 hover:border-white/25 hover:text-white">
      {children}{label}
    </button>
  );
}
