"use client";

// Plain SVG candle chart for the replay and the setup tour. No chart library: ~50 candles and a few lines,
// so a dependency would cost more page weight than it saves. Candles stay neutral; colour is reserved for the plan
// (mint target, coral stop, white entry) and the marked levels (cyan).
import { useEffect, useRef, useState } from "react";
import { fmt } from "@/lib/moonbag/site";
import { mergedLevels, publishedIndex, timeUTC, type ReplaySetup } from "./replay-data";

export type Mark = "entry" | "stop" | "tp1" | "level";

const PL = 6, PT = 14, PB = 24;
const MINT = "#3EF3A2", CORAL = "#FF687C", CYAN = "#36D1DC";

export function ReplayChart({
  s, visible, showLevels, showPlan, showOutcome, highlight = [], levelPx, className = "",
}: {
  s: ReplaySetup; visible: number; showLevels: boolean; showPlan: boolean; showOutcome: boolean;
  highlight?: Mark[]; levelPx?: number; className?: string;
}) {
  // Drawn at the container's real pixel width so labels stay readable on phones (text is never scaled down).
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = Math.round(Math.min(320, Math.max(230, W * 0.52)));
  const PR = W < 420 ? 112 : 150;
  const cs = s.candles;
  const n = Math.max(cs.length, 1);
  const pubI = publishedIndex(s);
  const levels = mergedLevels(s);

  // Fixed scale across the whole replay so nothing jumps as candles appear.
  const lows = cs.map((c) => c[3]), highs = cs.map((c) => c[2]);
  let lo = Math.min(...lows, s.entry, s.stop, s.tp1), hi = Math.max(...highs, s.entry, s.stop, s.tp1);
  const range = hi - lo || hi * 0.01;
  const shown = levels.filter((l) => l.px >= lo - range * 0.25 && l.px <= hi + range * 0.25);
  lo = Math.min(lo, ...shown.map((l) => l.px)); hi = Math.max(hi, ...shown.map((l) => l.px));
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;

  const step = (W - PL - PR) / n;
  const x = (i: number) => PL + (i + 0.5) * step;
  const y = (p: number) => PT + ((hi - p) / (hi - lo)) * (H - PT - PB);
  const pubX = PL + (pubI + 1) * step;
  const xEnd = W - PR;

  const any = highlight.length > 0;
  const op = (m: Mark, px?: number) => (!any ? 1 : highlight.includes(m) && (m !== "level" || levelPx == null || px === levelPx) ? 1 : 0.28);

  // Right-hand labels, nudged apart so they never overlap.
  type L = { key: string; y: number; text: string; color: string; o: number; bold: boolean };
  const labels: L[] = [];
  if (showLevels) shown.forEach((l) => labels.push({ key: `l${l.px}`, y: y(l.px), text: W < 420 ? fmt(l.px) : `${l.label.split(" · ")[0]} ${fmt(l.px)}`, color: CYAN, o: op("level", l.px), bold: any && op("level", l.px) === 1 }));
  if (showPlan) {
    labels.push({ key: "tp", y: y(s.tp1), text: `Target ${fmt(s.tp1)}`, color: MINT, o: op("tp1"), bold: highlight.includes("tp1") });
    labels.push({ key: "en", y: y(s.entry), text: `Entry ${fmt(s.entry)}`, color: "#FFFFFF", o: op("entry"), bold: highlight.includes("entry") });
    labels.push({ key: "st", y: y(s.stop), text: `Stop ${fmt(s.stop)}`, color: CORAL, o: op("stop"), bold: highlight.includes("stop") });
  }
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 12) labels[i].y = labels[i - 1].y + 12;

  const fillI = s.filled_at ? cs.findIndex((c) => c[0] * 1000 >= new Date(s.filled_at!).getTime() - 1) : -1;
  const endI = s.resolved_at ? Math.max(pubI + 1, cs.findIndex((c) => c[0] * 1000 >= new Date(s.resolved_at!).getTime() - 1)) : -1;

  return (
    // The box has its final height from the first paint (same formula as H), so nothing below it moves when the real
    // width is measured after load (CR-175).
    <div className={className} style={{ containerType: "inline-size" }}>
    <div ref={wrap} style={{ height: "clamp(230px, 52cqw, 320px)" }}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block h-full w-full select-none" role="img"
      aria-label={`${s.symbol} ${s.tf} chart, ${s.direction} setup published ${timeUTC(s.created_at)}: entry ${fmt(s.entry)}, stop ${fmt(s.stop)}, target ${fmt(s.tp1)}.`}>
      {/* grid */}
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={PL} x2={xEnd} y1={PT + f * (H - PT - PB)} y2={PT + f * (H - PT - PB)} stroke="rgba(255,255,255,0.05)" />)}

      {/* future area, before it is revealed */}
      <rect x={pubX} y={PT} width={Math.max(0, xEnd - pubX)} height={H - PT - PB} fill="rgba(255,255,255,0.015)" />

      {/* plan zones */}
      <g className="mb-fade" style={{ opacity: showPlan ? 1 : 0 }}>
        <rect x={pubX} width={Math.max(0, xEnd - pubX)} y={Math.min(y(s.entry), y(s.stop))} height={Math.abs(y(s.entry) - y(s.stop))} fill={CORAL} opacity={0.08 * op("stop")} />
        <rect x={pubX} width={Math.max(0, xEnd - pubX)} y={Math.min(y(s.entry), y(s.tp1))} height={Math.abs(y(s.entry) - y(s.tp1))} fill={MINT} opacity={0.07 * op("tp1")} />
      </g>

      {/* levels */}
      <g className="mb-fade" style={{ opacity: showLevels ? 1 : 0 }}>
        {shown.map((l) => (
          <line key={l.px} x1={PL} x2={xEnd} y1={y(l.px)} y2={y(l.px)} stroke={CYAN} strokeDasharray="4 4"
            strokeWidth={any && op("level", l.px) === 1 ? 1.6 : 1} opacity={0.7 * op("level", l.px)} />
        ))}
      </g>

      {/* candles */}
      {cs.map((c, i) => {
        if (i >= visible) return null;
        const up = c[4] >= c[1];
        const bw = Math.max(1.5, step * 0.62);
        const top = y(Math.max(c[1], c[4])), bot = y(Math.min(c[1], c[4]));
        const col = up ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.38)";
        return (
          <g key={c[0]}>
            <line x1={x(i)} x2={x(i)} y1={y(c[2])} y2={y(c[3])} stroke={col} strokeWidth={1} />
            <rect x={x(i) - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} fill={up ? "#000" : col} stroke={col} strokeWidth={up ? 1 : 0} />
          </g>
        );
      })}

      {/* plan lines */}
      <g className="mb-fade" style={{ opacity: showPlan ? 1 : 0 }}>
        <line x1={pubX} x2={xEnd} y1={y(s.tp1)} y2={y(s.tp1)} stroke={MINT} strokeWidth={highlight.includes("tp1") ? 2 : 1.3} opacity={op("tp1")} />
        <line x1={pubX} x2={xEnd} y1={y(s.entry)} y2={y(s.entry)} stroke="#fff" strokeWidth={highlight.includes("entry") ? 2 : 1.3} opacity={op("entry")} />
        <line x1={pubX} x2={xEnd} y1={y(s.stop)} y2={y(s.stop)} stroke={CORAL} strokeWidth={highlight.includes("stop") ? 2 : 1.3} opacity={op("stop")} />
      </g>

      {/* publication marker */}
      <line x1={pubX} x2={pubX} y1={PT - 4} y2={H - PB} stroke="rgba(255,255,255,0.35)" strokeDasharray="2 3" />
      <text x={pubX > W / 2 ? pubX - 4 : pubX + 4} y={H - 8} textAnchor={pubX > W / 2 ? "end" : "start"} fontSize="11" fill="rgba(255,255,255,0.6)" className="fig">Published {timeUTC(s.created_at)}</text>

      {/* fill and result markers */}
      {showOutcome && fillI >= 0 && fillI < visible && <circle cx={x(fillI)} cy={y(s.entry)} r={4} fill="#fff" />}
      {showOutcome && endI >= 0 && endI < visible && (s.status === "target" || s.status === "stop") && (
        <circle cx={x(endI)} cy={y(s.status === "target" ? s.tp1 : s.stop)} r={5} fill={s.status === "target" ? MINT : CORAL} stroke="#000" strokeWidth={1.5} />
      )}

      {/* right labels */}
      {labels.map((l) => (
        <text key={l.key} x={xEnd + 6} y={l.y + 3.5} fontSize="11" fill={l.color} opacity={l.o} fontWeight={l.bold ? 700 : 500} className="fig mb-fade">{l.text}</text>
      ))}
    </svg>
    </div>
    </div>
  );
}
