"use client";

import { useState } from "react";

// FAQ as a conversation: questions are the visitor's chat bubbles; tapping one reveals our reply as bubbles.
// Each answer is a list of short lines, one bubble each. Works with the keyboard (every question is a button).
export type QA = { q: string; a: string[] };

export function ChatFAQ({ items, footer }: { items: QA[]; footer?: React.ReactNode }) {
  const [open, setOpen] = useState<number>(0);
  return (
    <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
      <div className="flex flex-col justify-between gap-8">
        <div>
          <h2 className="text-[34px] font-bold leading-[1.05] tracking-[-0.035em] md:text-[48px]">Questions, answered straight.</h2>
          <p className="mt-4 max-w-sm text-[17px] text-white/55">Pick a question to see our reply.</p>
        </div>
        {footer}
      </div>

      <div className="flex flex-col gap-3" role="list">
        {items.map((it, i) => {
          const on = open === i;
          return (
            <div key={it.q} role="listitem" className="flex flex-col gap-2">
              <button
                onClick={() => setOpen(on ? -1 : i)}
                aria-expanded={on}
                className={`press ml-auto max-w-[85%] rounded-[22px] rounded-br-md px-5 py-3 text-left text-[15px] ${
                  on ? "bg-white/[0.14] text-white" : "bg-white/[0.06] text-white/80 hover:bg-white/[0.1] hover:text-white"
                }`}
              >
                {it.q}
              </button>
              {on && (
                <div className="flex flex-col items-start gap-2 pb-2" aria-live="polite">
                  {it.a.map((line, j) => (
                    <p
                      key={j}
                      style={{ animationDelay: `${j * 140}ms`, transformOrigin: "left top" }}
                      className="max-w-[85%] animate-[bubbleIn_0.5s_var(--ease-spring)_both] rounded-[22px] rounded-bl-md bg-white px-5 py-3 text-[15px] leading-relaxed text-black"
                    >
                      {line}
                    </p>
                  ))}
                  <span className="pl-1 text-[11px] text-white/30">Delivered</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
