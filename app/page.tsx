import Link from "next/link";
import { ArrowRight, Check, Crosshair, LineChart, ScrollText } from "lucide-react";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { Eyebrow, LiveDot, PrimaryButton, SecondaryButton } from "./components/ui";
import { ChatFAQ, type QA } from "./components/ChatFAQ";
import { pubLevels, pubScorecard, type PubAsset, type PubScorecard } from "@/lib/member/pub";
import { foundingSeatsLeft } from "@/lib/member/member";
import { fmt, pct, rr } from "@/lib/moonbag/site";

// Public landing page (launch spec §8). One job: "Get BTC levels for free".
// Every number on it is live, read from the member-safe data layer, and shown with its time. Copy rule (spec §7):
// the track record is shown whole, losses included, and the page never leads with a short-sample result.
export const revalidate = 60;

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try { return await p; } catch { return null; }
}

const at = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "";

export default async function HomePage() {
  const [lv, sc, seats] = await Promise.all([safe(pubLevels("free")), safe(pubScorecard(90)), safe(foundingSeatsLeft())]);
  const btc = lv?.groups.Crypto.find((a) => a.asset === "BTC") ?? null;
  const markets = ["BTC", ...(lv?.locked_assets ?? []).map((a) => (a.asset === "XAU" ? "Gold" : a.asset))];
  const founding = seats != null && seats > 0;

  return (
    <main className="relative overflow-x-hidden">
      <Navbar />

      {/* Hero */}
      <section className="px-5 pb-16 pt-28 md:pb-24 md:pt-40">
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            {founding && (
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12.5px] text-white/70">
                <LiveDot /> Founding access · {seats} of 100 seats left
              </div>
            )}
            <h1 className="text-[44px] font-bold leading-[1.02] tracking-[-0.045em] md:text-[72px]">
              The trading system that never stops <span className="text-gradient">testing.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/60 md:text-[19px]">
              Moonbag finds strategies, tests them on live markets, promotes what works and retires what stops working.
              You get what&apos;s live today: the levels, the setups and the plan.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <PrimaryButton href="/sign-up" className="px-7 py-3.5">Get BTC levels for free</PrimaryButton>
              <SecondaryButton href="/track-record">See the track record</SecondaryButton>
            </div>
            <p className="mt-4 text-[13px] text-white/40">Free for 30 days. No card needed.</p>
          </div>
          <BtcCard btc={btc} />
        </div>
      </section>

      {markets.length > 1 && (
        <div className="border-y border-white/[0.06] py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 text-[12.5px] font-medium uppercase tracking-[0.16em] text-white/35">
            <span className="text-white/55">Covered</span>
            {markets.map((m) => <span key={m}>{m}</span>)}
          </div>
        </div>
      )}

      {/* The engine */}
      <section id="how-it-works" className="scroll-mt-20 px-5 py-24 md:py-32">
        <div className="mx-auto max-w-6xl">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-3 max-w-3xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">
            Markets change. So do the strategies.
          </h2>
          <p className="mt-4 max-w-2xl text-[17px] text-white/55">
            Most systems find one idea and ride it until it breaks. Moonbag keeps a lab running, always.
          </p>
          <ol className="mt-14 grid gap-px overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Discover", "New strategy ideas run on live market data, on paper, with no one's money on them."],
              ["Test", "Every setup is graded from entry to stop or target. The record decides."],
              ["Promote", "Strategies that hold up start sending setups to members, with entry, stop and target."],
              ["Retire", "When results fade, the strategy is switched off. Its record stays public."],
            ].map(([t, d], i) => (
              <li key={t} className="bg-black p-7">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-[13px] font-medium text-white/70">{i + 1}</div>
                <div className="mt-5 text-[20px] font-semibold tracking-tight">{t}</div>
                <p className="mt-2 text-[14.5px] leading-relaxed text-white/55">{d}</p>
              </li>
            ))}
          </ol>
          {sc?.lab?.by_strategy && sc.lab.by_strategy.length > 0 && <Lab sc={sc} />}
        </div>
      </section>

      {/* What you get */}
      <section className="px-5 pb-24 md:pb-32">
        <div className="mx-auto max-w-6xl">
          <Eyebrow>What you get</Eyebrow>
          <h2 className="mt-3 max-w-2xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">
            The plan, every morning.
          </h2>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            <Feature icon={<LineChart className="h-5 w-5" />} title="Levels"
              text="Monthly and weekly opens, the Monday range, yesterday's high and low. Marked every morning." />
            <Feature icon={<Crosshair className="h-5 w-5" />} title="Setups"
              text="Side, entry, stop, target and when it's off. Pro sizes each one to your account." />
            <Feature icon={<ScrollText className="h-5 w-5" />} title="Scorecard"
              text="Every setup graded from entry to stop or target. Wins and losses. Nothing deleted." />
          </div>
        </div>
      </section>

      {/* Proof */}
      <section className="px-5 pb-24 md:pb-32">
        <div className="mx-auto max-w-6xl rounded-[28px] border border-white/[0.08] bg-white/[0.02] p-7 md:p-14">
          <Eyebrow>Proof</Eyebrow>
          <h2 className="mt-3 text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">We show the losses.</h2>
          <p className="mt-4 max-w-2xl text-[17px] text-white/55">
            Every setup is graded and published, losing weeks included. A record you can&apos;t check isn&apos;t a record.
          </p>
          {sc ? <Proof sc={sc} /> : <p className="mt-8 text-white/50">The scorecard is updating. Check back in a minute.</p>}
          <Link href="/track-record" className="mt-8 inline-flex items-center gap-1.5 text-[15px] font-medium text-white hover:text-accent-green">
            See the full track record <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 px-5 pb-24 md:pb-32">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-3 text-[34px] font-bold tracking-[-0.035em] md:text-[52px]">Start free. Go Pro when it earns it.</h2>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <Plan name="Free" price="$0" per="for 30 days" cta="Get BTC levels for free" href="/sign-up" items={[
              "Live BTC levels and setups",
              "See which markets have a setup right now",
              "The full public scorecard",
            ]} />
            <Plan highlight name="Pro" price={founding ? "$49" : "$99"} per="a month"
              note={founding ? `Founding price, locked for life · ${seats} of 100 seats left` : "Your first 3 months at $49"}
              cta="Start free, upgrade inside" href="/sign-up" items={[
                "Every market: crypto, gold and stocks",
                "Email alerts when a setup goes live",
                "Position size on every setup",
                "Or $399 a year. Cancel any time.",
              ]} />
          </div>
        </div>
      </section>

      {/* FAQ, as a conversation */}
      <section id="faq" className="scroll-mt-20 px-5 pb-24 md:pb-32">
        <div className="mx-auto max-w-6xl">
          <ChatFAQ items={FAQ} footer={
            <div>
              <p className="text-[15px] text-white/50">Still have a question?</p>
              <Link href="/contact" className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-medium text-white hover:text-accent-green">Get in touch <ArrowRight className="h-4 w-4" /></Link>
            </div>
          } />
        </div>
      </section>

      {/* Final call */}
      <section className="px-5 pb-28 pt-8 text-center">
        <h2 className="mx-auto max-w-3xl text-[40px] font-bold leading-[1.05] tracking-[-0.04em] md:text-[64px]">
          Tomorrow&apos;s levels are already marked.
        </h2>
        <div className="mt-10 flex justify-center">
          <PrimaryButton href="/sign-up" className="px-7 py-3.5">Get BTC levels for free</PrimaryButton>
        </div>
        <p className="mt-4 text-[13px] text-white/40">Free for 30 days. No card needed.</p>
      </section>

      <Footer />
    </main>
  );
}

const FAQ: QA[] = [
  { q: "How does a strategy go live, or get retired?", a: [
    "Every strategy starts in the lab, on paper, graded exactly like the live ones.",
    "If it holds up, it's promoted and starts sending setups to members.",
    "When its results fade, it's switched off. Nothing is deleted: the lab list above shows all of it.",
  ] },
  { q: "What's free?", a: [
    "Live BTC levels and setups for 30 days. No card needed.",
    "The public scorecard stays open to you after that.",
  ] },
  { q: "What does Pro cost?", a: [
    "Founding members pay $49 a month, locked for life, while the first 100 seats last.",
    "After that it's $99 a month with your first 3 months at $49, or $399 a year.",
    "Cancel any time from your account.",
  ] },
  { q: "Which markets do you cover?", a: [
    "BTC, ETH, SOL and the most active coins, plus gold and major stocks and ETFs like SPY, QQQ, NVDA and TSLA.",
    "Stocks get levels and a market read for now. Stock setups come once a stock strategy passes testing.",
  ] },
  { q: "Is this financial advice?", a: [
    "No. It's educational information.",
    "Setups are hypothetical until you take them, past results don't promise future ones, and you make every trade decision yourself.",
  ] },
  { q: "Do you earn from the links?", a: [
    "Some partner links, like Breakout, BloFin and TradingView, may be affiliate links that earn us a commission at no extra cost to you.",
    "Each one is labelled.",
  ] },
  { q: "Why show the losses?", a: ["Because a record you can't check isn't a record."] },
];

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-7">
      <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white">{icon}</div>
      <h3 className="mt-5 text-[20px] font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-white/55">{text}</p>
    </div>
  );
}

function BtcCard({ btc }: { btc: PubAsset | null }) {
  if (!btc || btc.price == null) {
    return <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 text-white/50">The live BTC card is updating.</div>;
  }
  const up = (btc.chg_24h ?? 0) >= 0;
  const above = btc.above[0];
  const below = btc.below[0];
  const state = btc.status === "WAIT" ? "Between levels" : btc.status === "AT LEVEL" ? `At ${btc.at_level}` : "Triggered at a level";
  return (
    <div className="relative">
      <div aria-hidden className="absolute -inset-8 rounded-[48px] bg-accent-green/[0.07] blur-3xl" />
      <div className="relative rounded-3xl border border-white/10 bg-ink-100/90 p-6 shadow-2xl md:p-7">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-medium text-white/70"><LiveDot /> BTC · live</div>
          <span className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${btc.status === "WAIT" ? "bg-white/[0.06] text-white/60" : "bg-accent-green/15 text-accent-green"}`}>
            {state}
          </span>
        </div>
        <div className="mt-6 flex flex-wrap items-baseline gap-x-3">
          <div className="fig text-[44px] font-semibold leading-none">${fmt(btc.price)}</div>
          <div className={`fig text-[15px] ${up ? "text-accent-green" : "text-red-400"}`}>{pct(btc.chg_24h)} 24h</div>
        </div>
        <div className="mt-7 space-y-2">
          {above && <LevelRow side="Next level above" l={above.label} px={above.px} d={above.dist_pct} />}
          {below && <LevelRow side="Next level below" l={below.label} px={below.px} d={below.dist_pct} />}
        </div>
        <div className="mt-6 border-t border-white/[0.06] pt-4 text-[12px] text-white/35">
          Price {at(btc.price_at)} · levels marked {at(btc.levels_at)}
        </div>
      </div>
    </div>
  );
}

function LevelRow({ side, l, px, d }: { side: string; l: string; px: number; d: number | null }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-white/[0.035] px-4 py-3.5">
      <div>
        <div className="text-[12px] text-white/40">{side}</div>
        <div className="mt-0.5 text-[14px] text-white/85">{l}</div>
      </div>
      <div className="text-right">
        <div className="fig text-[16px]">${fmt(px)}</div>
        <div className="fig text-[12px] text-white/40">{pct(d)}</div>
      </div>
    </div>
  );
}

function Proof({ sc }: { sc: PubScorecard }) {
  return (
    <div className="mt-10 grid gap-4 md:grid-cols-2">
      {sc.streams.map((s) => (
        <div key={s.stream} className="rounded-2xl border border-white/[0.07] bg-black/50 p-6">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[15px] font-medium">{s.label}</div>
            <div className="text-[12px] text-white/40">last {sc.days} days</div>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2 text-center">
            {[["Graded", s.total.graded], ["Target", s.total.target], ["Stopped", s.total.stop], ["Net", rr(s.total.net_r)]].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl bg-white/[0.04] py-3">
                <div className="fig text-[18px]">{v}</div>
                <div className="text-[11px] text-white/45">{k}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[12.5px] text-white/45">
            {s.total.missed} more never filled (price hit the target first).
            {s.total.graded < 100 ? " Small sample: read it as early evidence, not a promise." : ""}
          </p>
        </div>
      ))}
      <p className="text-[12px] text-white/35 md:col-span-2">Updated {at(sc.as_of)}. R is the setup&apos;s risk, entry to stop.</p>
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  live: "bg-accent-green/15 text-accent-green",
  testing: "bg-white/[0.08] text-white/75",
  retired: "bg-white/[0.04] text-white/40",
};

// The strategy lab, straight from pub_scorecard().lab: counts up front, every strategy one tap away.
function Lab({ sc }: { sc: PubScorecard }) {
  const order = ["live", "testing", "retired"];
  const rows = [...(sc.lab.by_strategy ?? [])].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.graded - a.graded);
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  return (
    <details className="group mt-6 rounded-3xl border border-white/[0.08] bg-white/[0.02]">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-4 p-6 md:px-8 [&::-webkit-details-marker]:hidden">
        <div>
          <div className="flex items-center gap-2 text-[17px] font-semibold"><LiveDot /> The lab right now</div>
          <p className="mt-1 text-[13.5px] text-white/50">Every strategy from the last {sc.days} days, on paper. Updated {at(sc.as_of)}.</p>
        </div>
        <div className="flex items-center gap-2 text-[13px]">
          {order.map((s) => (
            <span key={s} className={`rounded-full px-3 py-1 ${STATUS_STYLE[s]}`}>{count(s)} {s}</span>
          ))}
          <span className="ml-1 text-white/40 transition-transform group-open:rotate-180">⌄</span>
        </div>
      </summary>
      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06] px-6 md:px-8">
        {rows.map((r) => (
          <div key={r.strategy} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <div className="truncate text-[14.5px] text-white/85">{r.strategy}</div>
              <div className="text-[12px] text-white/40">{r.graded} graded · {r.wins} wins{r.graded < 30 ? " · small sample" : ""}</div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className={`fig text-[14px] ${(r.net_r ?? 0) >= 0 ? "text-white/85" : "text-red-400/90"}`}>{rr(r.net_r)}</span>
              <span className={`w-[68px] rounded-full py-0.5 text-center text-[11px] font-medium ${STATUS_STYLE[r.status] ?? STATUS_STYLE.retired}`}>{r.status}</span>
            </div>
          </div>
        ))}
        <p className="py-4 text-[12px] text-white/35">Hypothetical, shown for transparency. R is the setup&apos;s risk, entry to stop.</p>
      </div>
    </details>
  );
}

function Plan({ name, price, per, note, items, cta, href, highlight = false }: {
  name: string; price: string; per: string; note?: string; items: string[]; cta: string; href: string; highlight?: boolean;
}) {
  return (
    <div className={`relative flex flex-col rounded-3xl border p-8 ${highlight ? "border-white/25 bg-white/[0.04]" : "border-white/[0.08] bg-white/[0.015]"}`}>
      {highlight && <div aria-hidden className="absolute inset-x-8 top-0 h-px bg-accent-gradient" />}
      <div className="text-[15px] font-medium text-white/70">{name}</div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="fig text-[48px] font-bold">{price}</span>
        <span className="text-white/45">{per}</span>
      </div>
      <div className="mt-1 min-h-[20px] text-[13px] text-white/55">{note}</div>
      <ul className="mt-6 flex-1 space-y-3">
        {items.map((i) => (
          <li key={i} className="flex gap-3 text-[15px] text-white/75"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-green" />{i}</li>
        ))}
      </ul>
      <Link href={href} className={`mt-8 block rounded-full px-5 py-3 text-center text-[15px] font-semibold transition ${highlight ? "bg-white text-black hover:bg-white/90" : "border border-white/15 text-white hover:bg-white/[0.05]"}`}>
        {cta}
      </Link>
    </div>
  );
}
