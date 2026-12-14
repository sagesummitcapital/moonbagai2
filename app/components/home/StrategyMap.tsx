"use client";

// Strategy map (website review 2026-12-13, §4): the logo's seed-of-life geometry, one node per real strategy from
// the lab. Live in the centre, testing in the first ring, retired on the outside: all of them selectable.
// Public names only (rows come from maskScorecard). No simulated activity: the only timestamp is the lab's own.
import { useState } from "react";
import { rr } from "@/lib/moonbag/site";

export type MapRow = {
  strategy: string; status: string; graded: number; wins: number; net_r: number | null; avg_r?: number | null;
  info: { description: string | null; market: string; timeframe: string | null; style: string; sides: string | null; hold: string | null; validated: boolean };
};

const ORDER = ["live", "standby", "testing", "retired"] as const;
const R = 46; // spacing of the lattice, matches the logo's circle radius ratio

// Flower-of-life lattice points, centre first, then ring 1 (6), then ring 2 (12).
function lattice(n: number): [number, number][] {
  const pts: [number, number][] = [[0, 0]];
  for (let k = 0; k < 6; k++) { const a = ((-90 + 60 * k) * Math.PI) / 180; pts.push([R * Math.cos(a), R * Math.sin(a)]); }
  // Ring 2: the six outer petals first (evenly spaced), then the six points between them.
  for (let k = 0; k < 6; k++) { const a = ((-90 + 60 * k) * Math.PI) / 180; pts.push([2 * R * Math.cos(a), 2 * R * Math.sin(a)]); }
  for (let k = 0; k < 6; k++) { const b = ((-60 + 60 * k) * Math.PI) / 180; pts.push([Math.sqrt(3) * R * Math.cos(b), Math.sqrt(3) * R * Math.sin(b)]); }
  let ring = 3;
  while (pts.length < n) { // more strategies than 19: keep adding rings
    const m = 6 * ring;
    for (let k = 0; k < m; k++) { const a = (2 * Math.PI * k) / m - Math.PI / 2; pts.push([ring * R * Math.cos(a), ring * R * Math.sin(a)]); }
    ring++;
  }
  return pts.slice(0, n);
}

const STYLE: Record<string, { fill: string; stroke: string; text: string; pill: string }> = {
  live: { fill: "#3EF3A2", stroke: "#3EF3A2", text: "text-accent-green", pill: "bg-accent-green/15 text-accent-green" },
  testing: { fill: "#0C1010", stroke: "#42D9E8", text: "text-[#42D9E8]", pill: "bg-[#42D9E8]/15 text-[#42D9E8]" },
  standby: { fill: "#0C1010", stroke: "#F5B942", text: "text-[#F5B942]", pill: "bg-[#F5B942]/15 text-[#F5B942]" },
  retired: { fill: "#0C1010", stroke: "rgba(255,255,255,0.3)", text: "text-white/45", pill: "bg-white/[0.06] text-white/50" },
};

export function StrategyMap({ rows, updated }: { rows: MapRow[]; updated: string }) {
  const sorted = [...rows].sort((a, b) => ORDER.indexOf(a.status as never) - ORDER.indexOf(b.status as never) || b.graded - a.graded);
  const pts = lattice(sorted.length);
  const [sel, setSel] = useState(0);
  const r = sorted[sel];
  const ext = Math.max(...pts.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y)))) + 30;
  const count = (s: string) => sorted.filter((x) => x.status === s).length;

  if (!r) return null;
  const winPct = r.graded > 0 ? Math.round((100 * r.wins) / r.graded) : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-center">
      <div>
        <svg viewBox={`${-ext} ${-ext} ${2 * ext} ${2 * ext}`} className="mx-auto w-full max-w-[460px]" role="group" aria-label="Strategy map">
          {/* the mark's geometry, faint */}
          {pts.slice(0, 7).map(([x, y], i) => <circle key={`g${i}`} cx={x} cy={y} r={R} fill="none" stroke="rgba(255,255,255,0.06)" />)}
          <circle cx={0} cy={0} r={2 * R} fill="none" stroke="rgba(255,255,255,0.05)" />
          {sorted.map((row, i) => {
            const [x, y] = pts[i];
            const st = STYLE[row.status] ?? STYLE.retired;
            const on = i === sel;
            const size = 9 + Math.min(9, Math.sqrt(row.graded));
            return (
              <g key={i} role="button" tabIndex={0} aria-label={`${row.strategy}, ${row.status}, ${row.graded} graded`} aria-pressed={on}
                onClick={() => setSel(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(i); } }}
                className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-white">
                <circle cx={x} cy={y} r={size + 7} fill="transparent" stroke={on ? "rgba(255,255,255,0.7)" : "transparent"} strokeWidth={1.2} />
                <circle cx={x} cy={y} r={size} fill={st.fill} fillOpacity={row.status === "live" ? 0.9 : 1} stroke={st.stroke} strokeWidth={1.6} />
              </g>
            );
          })}
        </svg>
        <div className="mt-4 flex flex-wrap justify-center gap-2 text-[12.5px]">
          {ORDER.map((s) => <span key={s} className={`rounded-full px-3 py-1 ${STYLE[s].pill}`}>{count(s)} {s}</span>)}
        </div>
        <p className="mt-3 text-center text-[12px] text-white/45">Lab updated {updated}. Node size grows with the number of graded setups.</p>
      </div>

      <div>
        <div className="rounded-3xl bg-white/[0.03] p-6" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${STYLE[r.status]?.pill ?? STYLE.retired.pill}`}>{r.status}</span>
            {r.info.validated && <span className="rounded-full border border-accent-green/40 px-2 text-[11px] text-accent-green">Validated</span>}
          </div>
          <h3 className="mt-3 text-[20px] font-semibold tracking-tight">{r.strategy}</h3>
          {r.info.description && <p className="mt-2 text-[14px] leading-relaxed text-white/65">{r.info.description}</p>}
          <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
            {[["Graded", String(r.graded)], ["Wins", winPct != null ? `${r.wins} (${winPct}%)` : String(r.wins)], ["Net", rr(r.net_r)]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-black/40 py-3"><dt className="text-[11px] text-white/45">{k}</dt><dd className="fig mt-0.5 text-[16px]">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-[13px] text-white/55">
            {[r.info.market, r.info.timeframe, r.info.style, r.info.sides, r.info.hold ? `holds ${r.info.hold}` : null].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-3 text-[11.5px] text-white/40">
            Last 90 days in the lab.{r.graded < 30 ? "Small sample. " : ""}Hypothetical results. Exact rules stay private.
            {" "}Validated means it passed the 4-year re-test and 30+ days of forward trading.
          </p>
        </div>
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {sorted.map((row, i) => (
            <li key={i}>
              <button onClick={() => setSel(i)} aria-pressed={i === sel}
                className={`rounded-full border px-2.5 py-1 text-[12px] transition-colors duration-150 ${i === sel ? "border-white/50 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>
                <span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${row.status === "live" ? "bg-accent-green" : row.status === "testing" ? "bg-[#42D9E8]" : row.status === "standby" ? "bg-[#F5B942]" : "bg-white/30"}`} />
                {row.strategy}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
