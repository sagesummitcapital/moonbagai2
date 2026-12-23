import { parseMarkdown, type Span } from "@/lib/agent/markdown";

const Spans = ({ spans }: { spans: Span[] }) => (
  <>
    {spans.map((s, i) =>
      s.style === "bold" ? <strong key={i} className="font-semibold text-white">{s.text}</strong>
      : s.style === "italic" ? <em key={i}>{s.text}</em>
      : s.style === "code" ? <span key={i} className="fig text-white">{s.text}</span>
      : <span key={i}>{s.text}</span>)}
  </>
);

/** An Ask Moonbag answer: bold, bullets, numbered lists and short headings, as React elements (never HTML). */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-2 text-[14px] leading-relaxed text-white/85">
      {parseMarkdown(text).map((b, i) => {
        if (b.type === "ul") return <ul key={i} className="list-disc space-y-1 pl-5 marker:text-white/35">{b.items.map((s, k) => <li key={k}><Spans spans={s} /></li>)}</ul>;
        if (b.type === "ol") return <ol key={i} start={b.start} className="list-decimal space-y-1 pl-5 marker:text-white/45">{b.items.map((s, k) => <li key={k}><Spans spans={s} /></li>)}</ol>;
        if (b.type === "h") return <p key={i} className="font-semibold text-white"><Spans spans={b.spans} /></p>;
        return <p key={i} className="whitespace-pre-wrap"><Spans spans={b.spans} /></p>;
      })}
    </div>
  );
}
