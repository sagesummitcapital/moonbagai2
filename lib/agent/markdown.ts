// Small Markdown parser for Ask Moonbag answers (CR-175). It returns plain data that AskBox renders as React
// elements: never HTML, and links keep only their text, so an answer can't inject markup or send anyone off-site.

export type Span = { text: string; style?: "bold" | "italic" | "code" };
export type Block =
  | { type: "p"; spans: Span[] } | { type: "h"; spans: Span[] }
  | { type: "ul"; items: Span[][] } | { type: "ol"; items: Span[][]; start?: number };

const INLINE = /\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|`([^`\n]+)`|(?<![\w*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\w*])/g;

export function inline(raw: string): Span[] {
  const s = raw.replace(/!?\[([^\]\n]+)\]\([^)\s]*\)/g, "$1");
  const out: Span[] = [];
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index! > at) out.push({ text: s.slice(at, m.index) });
    if (m[1] ?? m[2]) out.push({ text: (m[1] ?? m[2])!, style: "bold" });
    else if (m[3]) out.push({ text: m[3], style: "code" });
    else out.push({ text: m[4]!, style: "italic" });
    at = m.index! + m[0].length;
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  // An unmatched ** (a cut-off answer) should not show either.
  return out.map((x) => (x.style ? x : { text: x.text.replace(/\*\*/g, "") })).filter((x) => x.text);
}

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let gap = false;
  const flush = () => {
    if (para.length) blocks.push({ type: "p", spans: inline(para.join("\n")) });
    para = [];
  };
  for (const line of src.replace(/\r\n?/g, "\n").split("\n")) {
    const t = line.trim();
    if (!t) { flush(); gap = true; continue; }
    if (/^([-*_])(\s*\1){2,}$/.test(t) || /^```/.test(t)) { flush(); continue; } // rules and code fences
    const h = /^#{1,6}\s+(.*)$/.exec(t);
    const ul = /^[-*•]\s+(.*)$/.exec(t);
    const ol = /^(\d{1,3})[.)]\s+(.*)$/.exec(t);
    const last = blocks[blocks.length - 1];
    if (h) { flush(); blocks.push({ type: "h", spans: inline(h[1].replace(/\*\*/g, "")) }); }
    else if (ul || ol) {
      flush();
      const type = ul ? "ul" : "ol";
      const item = inline(ul ? ul[1] : ol![2]);
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === type) prev.items.push(item);
      else if (type === "ul") blocks.push({ type, items: [item] });
      else blocks.push({ type, items: [item], start: Number(ol![1]) });
    } else if (!para.length && !gap && /^\s{2,}/.test(line) && last && (last.type === "ul" || last.type === "ol")) {
      last.items[last.items.length - 1].push({ text: " " }, ...inline(t)); // wrapped list item
    } else para.push(t);
    gap = false;
  }
  flush();
  return blocks.filter((b) => ("items" in b ? b.items.length : b.spans.length) > 0);
}
