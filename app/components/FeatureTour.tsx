import { Bell, Bot, Calculator, Crosshair, FlaskConical, LineChart, MessageSquareHeart, Plug, ScrollText, Timer } from "lucide-react";

// Every feature, for prospects: one line each, details and Free vs Pro on tap.
// Flip to true when Ask Moonbag and agent access ship (thread "Add Ask Moonbag agent and Grok access").
// While false they show as "Coming soon", and pricing/FAQ lines about them stay hidden.
export const AGENT_FEATURES_LIVE = true;

type Plan = "Free" | "Pro" | "Free + Pro" | "Public" | "All members";
type Feature = { icon: React.ElementType; title: string; line: string; plan: Plan; free?: string; pro?: string; more: string; agent?: boolean };

export const FEATURES: Feature[] = [
  { icon: FlaskConical, title: "Strategy lab", plan: "Public", line: "New strategies tested on live markets, promoted or retired by their record.",
    more: "Every idea starts on paper and is graded exactly like a live setup. What holds up starts sending setups to members. What fades is switched off. The whole lab, retired strategies included, is public." },
  { icon: LineChart, title: "Levels", plan: "Free + Pro", line: "Crypto, gold and stocks, marked every morning.",
    free: "BTC", pro: "Every market: BTC, ETH, SOL and top coins, gold, SPY, QQQ, NVDA, TSLA and more",
    more: "Monthly and weekly opens, the Monday range, yesterday's high and low, with exact prices and distance from price. Draw them on any chart." },
  { icon: Crosshair, title: "Setups", plan: "Free + Pro", line: "Side, entry, stop, target, and when it's off.",
    free: "BTC setups", pro: "Setups on every market",
    more: "Each setup comes with its grade, its reasoning, the bull and bear case, and the condition that cancels it. Then it's graded in public." },
  { icon: Calculator, title: "Position sizer", plan: "Pro", line: "Every setup sized to your account and risk.",
    more: "Set your account size and risk per trade once. Each live setup then shows how much to trade and how many dollars it risks." },
  { icon: Bell, title: "Alerts", plan: "Free + Pro", line: "Know when a setup goes live.",
    free: "A weekly recap of graded setups", pro: "An email when a setup goes live, is invalidated or resolves",
    more: "Turn alerts on or off from your account at any time." },
  { icon: Bot, title: "Ask Moonbag", plan: "Free + Pro", agent: true, line: "Ask about today's levels, setups and the record in plain English.",
    free: "BTC only, 5 questions a day", pro: "Every market, 25 questions a day",
    more: "Answers come only from Moonbag's live data, never guesses from the web. It can't see your account, and every answer carries the not-financial-advice line." },
  { icon: Plug, title: "Connect your agent", plan: "Pro", agent: true, line: "Plug Grok, Claude or ChatGPT into Moonbag.",
    more: "Get a personal MCP link and API key so your own agent can read your levels and setups, plus a signed webhook when a new setup goes live. Keys can be revoked any time." },
  { icon: ScrollText, title: "Scorecard", plan: "Public", line: "Every setup graded. Wins and losses. Nothing deleted.",
    more: "Filter by 30, 90 or 180 days and by engine. Break it down by strategy, grade and month. The same numbers members see, open to everyone." },
  { icon: MessageSquareHeart, title: "You ask, we ship", plan: "All members", line: "Tell us what to build. We tell you when it's live.",
    more: "Send a note from your account. Every note is read, you can see its status, and if it ships you get an email and a note in the app." },
  { icon: Timer, title: "One-minute setup", plan: "All members", line: "Where you trade, your charts, your size, your alerts.",
    more: "Four short steps on your phone, each one skippable. Then today's plan is waiting." },
];

const PLAN_STYLE: Record<Plan, string> = {
  Free: "bg-white/[0.08] text-white/75",
  Pro: "bg-white text-black",
  "Free + Pro": "bg-white/[0.08] text-white/75",
  Public: "border border-white/15 text-white/60",
  "All members": "bg-white/[0.08] text-white/75",
};

export function FeatureTour() {
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      {FEATURES.map((f) => {
        const soon = f.agent && !AGENT_FEATURES_LIVE;
        return (
          <details key={f.title} className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] transition-colors open:bg-white/[0.04] hover:border-white/15">
            <summary className="flex cursor-pointer list-none items-start gap-4 p-5 [&::-webkit-details-marker]:hidden">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                <f.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] font-semibold tracking-tight">{f.title}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PLAN_STYLE[f.plan]}`}>{f.plan}</span>
                  {soon && <span className="rounded-full border border-accent-green/40 px-2 py-0.5 text-[11px] font-medium text-accent-green">Coming soon</span>}
                </span>
                <span className="mt-1 block text-[14.5px] leading-relaxed text-white/55">{f.line}</span>
              </span>
              <span aria-hidden className="mt-1 text-[20px] leading-none text-white/35 transition-transform group-open:rotate-45">+</span>
            </summary>
            <div className="-mt-1 px-5 pb-5 pl-[76px]">
              <p className="text-[14px] leading-relaxed text-white/70">{f.more}</p>
              {(f.free || f.pro) && (
                <dl className="mt-3 space-y-1.5 text-[13.5px]">
                  {f.free && <div className="flex gap-2"><dt className="w-10 shrink-0 text-white/40">Free</dt><dd className="text-white/75">{f.free}</dd></div>}
                  {f.pro && <div className="flex gap-2"><dt className="w-10 shrink-0 text-white/40">Pro</dt><dd className="text-white/75">{f.pro}</dd></div>}
                </dl>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
