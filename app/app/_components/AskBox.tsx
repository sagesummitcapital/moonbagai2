"use client";
// Ask Moonbag: a prompt box with a short conversation. Answers render through Markdown.tsx as React elements (never HTML).
// The conversation lives in this tab only; nothing is saved except the usage count.
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowUp, Sparkles } from "lucide-react";
import { ask } from "../agent-actions";
import { Markdown } from "./Markdown";

type Turn = { role: "user" | "assistant"; text: string };
const MAX = 1000;

export function AskBox({ tier, left: left0, perDay, suggestions }: { tier: "free" | "pro" | "expired"; left: number; perDay: number; suggestions: string[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState(left0);
  const [pending, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);

  function send(text: string) {
    const question = text.trim().slice(0, MAX);
    if (!question || pending) return;
    setErr(null);
    const history = turns;
    setTurns([...history, { role: "user", text: question }]);
    setQ("");
    start(async () => {
      const r = await ask(question, history);
      if (typeof r.left === "number") setLeft(r.left);
      if (r.ok) setTurns((t) => [...t, { role: "assistant", text: r.answer }]);
      else {
        setErr(r.error);
        setTurns((t) => t.slice(0, -1)); // drop the unanswered question; put it back in the box
        setQ(question);
      }
    });
  }

  const out = left <= 0;
  return (
    <section className="surface rounded-3xl p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-white/90">
          <Sparkles className="h-4 w-4 text-accent-green" /> Ask Moonbag
        </div>
        <span className="text-[12px] text-white/40">{left} of {perDay} left today</span>
      </div>

      {turns.length > 0 && (
        <div className="mb-3 max-h-[420px] space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className={t.role === "user" ? "flex justify-end" : ""}>
              {t.role === "user"
                ? <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-white/[0.07] px-3.5 py-2 text-[14px] leading-relaxed text-white">{t.text}</p>
                : <Markdown text={t.text} />}
            </div>
          ))}
          {pending && <p className="animate-pulse text-[13px] text-white/45">Checking the live data…</p>}
        </div>
      )}

      {turns.length === 0 && !out && (
        <div className="mb-3 flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => send(s)} disabled={pending}
              className="rounded-full border border-white/10 px-3 py-1.5 text-[13px] text-white/65 hover:border-white/25 hover:text-white">
              {s}
            </button>
          ))}
        </div>
      )}

      {out ? (
        <p className="text-[13px] text-white/55">
          You&apos;ve used today&apos;s questions.{" "}
          {tier !== "pro" && <Link href="/app/account#pro" className="text-white underline decoration-white/30 underline-offset-2">Pro gets 25 a day.</Link>}
        </p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex items-end gap-2 rounded-2xl border border-white/12 bg-black px-3 py-2 focus-within:border-white/30">
          <textarea ref={box} value={q} onChange={(e) => setQ(e.target.value.slice(0, MAX))} rows={1} maxLength={MAX}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(q); } }}
            placeholder={tier === "free" ? "Ask about BTC levels, setups or the record…" : "Ask about levels, setups or the record…"}
            aria-label="Ask Moonbag a question"
            className="max-h-32 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[15px] text-white placeholder:text-white/35 focus:outline-none" />
          <button type="submit" disabled={pending || !q.trim()} aria-label="Send"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-black disabled:opacity-30">
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>
      )}
      {err && <p className="mt-2 text-[13px] text-red-400">{err}</p>}
      <p className="mt-2 text-[11px] text-white/30">Answers come only from Moonbag&apos;s live data and can be wrong. Not financial advice.</p>
    </section>
  );
}
