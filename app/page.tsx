import Link from "next/link";
import { ArrowRight, Check, Crosshair, LineChart, ScrollText } from "lucide-react";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { pubLevels, pubScorecard, type PubAsset, type PubScorecard } from "@/lib/member/pub";
import { foundingSeatsLeft } from "@/lib/member/member";
import { fmt, pct, rr } from "@/lib/moonbag/site";

// Public landing page (launch spec §8). Every number on it is live, read from the member-safe data layer,
// and shown with its time. Copy rule (spec §7): the track record is shown whole, losses included, and the
// page never leads with the signal engine's short-sample result.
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
      <section className="relative px-5 pb-20 pt-32 md:pt-40">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            {founding && (
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-accent-green/25 bg-accent-green/[0.06] px-3 py-1 text-[12px] font-medium text-accent-green">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-accent-green" />
                Founding access · {seats} of 100 seats left
              </div>
            )}
            <h1 className="text-[44px] font-bold leading-[1.02] tracking-[-0.045em] text-white md:text-[76px]">
              The trading system
              <br />
              that <span className="text-gradient">tests itself.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/60 md:text-[19px]">
              Moonbag runs a lab of strategies on live markets. It keeps trying new ones, promotes what holds up,
              retires what stops working, and grades every setup in public, losses included. You get what&apos;s live
              today: the levels, the setups and the plan.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/sign-up" className="group inline-flex items-center justify-center gap-2 rounded-full bg-accent-gradient px-7 py-3.5 text-[15px] font-semibold text-black shadow-[0_0_50px_-10px_rgba(62,243,162,0.7)] transition-transform hover:scale-[1.02]">
                Get BTC free for 30 days
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href="/sign-in" className="inline-flex items-center justify-center rounded-full border border-white/12 px-6 py-3.5 text-[15px] text-white/80 transition hover:bg-white/[0.05] hover:text-white">
                Log in
              </Link>
            </div>
            <p className="mt-4 text-[13px] text-white/40">
              No card needed.{founding ? " Founding members lock $49 a month for life." : " Pro from $49 for your first 3 months."}
            </p>
          </div>

          <BtcCard btc={btc} />
        </div>
      </section>

      {/* Markets marquee */}
      {markets.length > 1 && (
        <section id="markets" className="border-y border-white/[0.06] bg-white/[0.015] py-5">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 font-mono text-[12.5px] uppercase tracking-[0.18em] text-white/40">
            <span className="text-white/60">Covered</span>
            {markets.map((m) => <span key={m}>{m}</span>)}
          </div>
        </section>
      )}

      {/* The engine */}
      <section id="how-it-works" className="px-5 py-24 md:py-32">
        <div className="mx-auto max-w-6xl">
          <Eyebrow>How the engine works</Eyebrow>
          <h2 className="mt-3 max-w-3xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">
            Markets change. The strategies should too.
          </h2>
          <p className="mt-4 max-w-2xl text-[16px] text-white/60">
            Most systems find one idea and ride it until it stops working. Moonbag never stops looking.
          </p>
          <div className="mt-14 grid gap-px overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.06] md:grid-cols-4">
            {[
              ["01", "Discover", "New strategy ideas run on live market data, on paper, with no one's money on them."],
              ["02", "Test", "Every setup is graded from entry to stop or target. The record decides, not the story."],
              ["03", "Promote", "Strategies that hold up start sending setups to members, with entry, stop and target."],
              ["04", "Retire", "When results fade, the strategy is switched off. Its record stays public."],
            ].map(([n, t, d]) => (
              <div key={n} className="bg-black/80 p-7">
                <div className="font-mono text-[13px] text-accent-green">{n}</div>
                <div className="mt-4 text-[22px] font-semibold tracking-tight">{t}</div>
                <p className="mt-2 text-[14.5px] leading-relaxed text-white/55">{d}</p>
              </div>
            ))}
          </div>
          {sc?.lab?.by_strategy && <Lab sc={sc} />}
        </div>
      </section>

      {/* What you get */}
      <section className="px-5 py-24 md:py-28">
        <div className="mx-auto max-w-6xl">
          <Eyebrow>What you get</Eyebrow>
          <h2 className="mt-3 max-w-2xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">
            What&apos;s live today, every morning.
          </h2>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            <Feature icon={<LineChart className="h-5 w-5" />} title="Levels"
              text="Monthly open, weekly open, Monday range, prior day high and low. Marked every morning on every market we cover." />
            <Feature icon={<Crosshair className="h-5 w-5" />} title="Setups"
              text="Side, entry, stop, target and when it's off. Pro sizes every setup to your account and risk." />
            <Feature icon={<ScrollText className="h-5 w-5" />} title="Scorecard"
              text="Every setup graded from entry to stop or target. Wins and losses. Nothing deleted." />
          </div>
        </div>
      </section>

      {/* Proof */}
      <section className="px-5 py-24 md:py-32">
        <div className="mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-7 md:p-14">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent-green/60 to-transparent" />
            <Eyebrow>Proof</Eyebrow>
            <h2 className="mt-3 text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">We show the losses.</h2>
            <p className="mt-4 max-w-2xl text-[16px] text-white/60">
              Most trading accounts post their wins. We grade every setup and publish all of it, including the losing weeks.
            </p>
            {sc ? <Proof sc={sc} /> : <p className="mt-8 text-white/50">The scorecard is updating. Check back in a minute.</p>}
            <Link href="/track-record" className="mt-8 inline-flex items-center gap-1.5 text-[15px] font-medium text-accent-green hover:underline">
              See the full track record <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="px-5 py-20">
        <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-3">
          {[
            ["01", "Sign up free", "Under a minute. No card."],
            ["02", "Set your account", "Size and risk per trade, so every setup is sized for you."],
            ["03", "Get the plan", "Levels and setups every morning, graded in public after."],
          ].map(([n, t, d]) => (
            <div key={n} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">
              <div className="font-mono text-[13px] text-accent-green">{n}</div>
              <div className="mt-3 text-[19px] font-semibold">{t}</div>
              <p className="mt-1.5 text-[14.5px] text-white/55">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="px-5 py-24 md:py-32">
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-3 text-[34px] font-bold tracking-[-0.035em] md:text-[52px]">Start free. Go Pro when it earns it.</h2>
          </div>
          <div className="mt-14 grid gap-5 md:grid-cols-2">
            <Plan name="Free" price="$0" per="for 30 days" cta="Get BTC free" href="/sign-up" items={[
              "BTC levels and setups, live",
              "See which markets have a setup right now",
              "Public scorecard",
            ]} />
            <Plan highlight name="Pro" price={founding ? "$49" : "$99"} per="a month"
              note={founding ? `Founding price, locked for life. ${seats} of 100 seats left.` : "First 3 months at $49. Or $399 a year."}
              cta="Start free, upgrade inside" href="/sign-up" items={[
                "Everything live: crypto, gold and stocks",
                "Email alerts when a setup goes live",
                "Position sizer on every setup",
                founding ? "Or $399 a year" : "Cancel any time",
              ]} />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="px-5 py-20">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-[34px] font-bold tracking-[-0.035em] md:text-[44px]">Questions</h2>
          <div className="mt-10 divide-y divide-white/[0.07] rounded-2xl border border-white/[0.07] bg-white/[0.02]">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium">
                  {q}
                  <span className="text-white/40 transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-white/60">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final call */}
      <section className="px-5 pb-28 pt-10 text-center">
        <h2 className="text-[40px] font-bold leading-[1.05] tracking-[-0.04em] md:text-[68px]">
          Tomorrow&apos;s levels are <span className="text-gradient">already marked.</span>
        </h2>
        <div className="mt-10 flex justify-center">
          <Link href="/sign-up" className="group inline-flex items-center gap-2 rounded-full bg-accent-gradient px-7 py-3.5 text-[15px] font-semibold text-black shadow-[0_0_50px_-10px_rgba(62,243,162,0.7)]">
            Get BTC free for 30 days <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-[12px] leading-relaxed text-white/35">
          Educational information, not financial advice. Setups are hypothetical until you take them. Past results do not
          promise future ones. You make every trade decision yourself.
        </p>
      </section>

      <Footer />
    </main>
  );
}

const FAQ: [string, string][] = [
  ["How does a strategy go live or get retired?", "Every strategy starts in the lab on paper. Its setups are graded the same way as live ones. Strategies that hold up are promoted and start sending setups to members. When a live strategy's results fade, it is switched off. Nothing is deleted: the lab table above shows all of it."],
  ["What markets do you cover?", "BTC, ETH, SOL and the most active coins, plus gold and major stocks and ETFs (SPY, QQQ, NVDA, TSLA and more). Stocks get levels and a market read for now. Stock setups come once a stock strategy passes testing."],
  ["What happens after 30 days?", "You keep the public scorecard. Live levels and setups need Pro."],
  ["Is this financial advice?", "No. It's educational information. Setups are hypothetical until you take them, past results don't promise future ones, and you make every trade decision yourself."],
  ["Can I cancel?", "Any time, from your account. Pro stays on until the end of the period you paid for."],
  ["Do you earn from the links?", "Some links to partners like Breakout, BloFin and TradingView may become affiliate links, which can earn us a commission at no extra cost to you. Each one is labelled."],
  ["Why show the losses?", "Because a record you can't check isn't a record."],
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div className="font-mono text-[12px] uppercase tracking-[0.22em] text-accent-green">{children}</div>;
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-7 transition hover:border-accent-green/30">
      <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-accent-green/10 blur-3xl transition-opacity group-hover:opacity-100 md:opacity-0" />
      <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-accent-green/25 bg-accent-green/[0.08] text-accent-green">{icon}</div>
      <h3 className="mt-5 text-[22px] font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-white/60">{text}</p>
    </div>
  );
}

function BtcCard({ btc }: { btc: PubAsset | null }) {
  if (!btc || btc.price == null) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 text-white/50 backdrop-blur-xl">Live BTC card is updating.</div>
    );
  }
  const up = (btc.chg_24h ?? 0) >= 0;
  const above = btc.above[0];
  const below = btc.below[0];
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[40px] bg-accent-green/10 blur-3xl" />
      <div className="relative rounded-3xl border border-white/10 bg-ink-100/80 p-7 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] text-white/55">
            <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-accent-green" /> Live · BTC
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide ${
            btc.status === "WAIT" ? "bg-white/[0.06] text-white/60" : "bg-accent-green/15 text-accent-green"}`}>
            {btc.status === "WAIT" ? "WAITING FOR A LEVEL" : btc.status}
          </span>
        </div>
        <div className="mt-5 flex items-baseline gap-3">
          <div className="font-mono text-[40px] font-semibold tracking-tight">${fmt(btc.price)}</div>
          <div className={`font-mono text-[14px] ${up ? "text-accent-green" : "text-red-400"}`}>{pct(btc.chg_24h)} 24h</div>
        </div>
        {btc.at_level && <div className="mt-1 text-[13px] text-accent-green">At {btc.at_level}</div>}
        <div className="mt-6 space-y-2">
          {above && <LevelRow side="Next above" l={above.label} px={above.px} d={above.dist_pct} />}
          {below && <LevelRow side="Next below" l={below.label} px={below.px} d={below.dist_pct} />}
        </div>
        <div className="mt-6 text-[12px] text-white/35">Price {at(btc.price_at)} · levels marked {at(btc.levels_at)}</div>
      </div>
    </div>
  );
}

function LevelRow({ side, l, px, d }: { side: string; l: string; px: number; d: number | null }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
      <div>
        <div className="text-[11px] uppercase tracking-[0.14em] text-white/40">{side}</div>
        <div className="text-[14px] text-white/80">{l}</div>
      </div>
      <div className="text-right">
        <div className="font-mono text-[15px]">${fmt(px)}</div>
        <div className="font-mono text-[11.5px] text-white/40">{pct(d)}</div>
      </div>
    </div>
  );
}

function Proof({ sc }: { sc: PubScorecard }) {
  return (
    <div className="mt-10 grid gap-4 md:grid-cols-2">
      {sc.streams.map((s) => (
        <div key={s.stream} className="rounded-2xl border border-white/[0.07] bg-black/40 p-6">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[15px] font-medium">{s.label}</div>
            <div className="text-[12px] text-white/40">last {sc.days} days</div>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2 text-center">
            {[["Graded", s.total.graded], ["Target", s.total.target], ["Stopped", s.total.stop], ["Net", rr(s.total.net_r)]].map(([k, v]) => (
              <div key={String(k)} className="rounded-lg bg-white/[0.04] py-3">
                <div className="font-mono text-[18px]">{v}</div>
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
      <p className="text-[12px] text-white/35 md:col-span-2">Updated {at(sc.as_of)}. R = the setup&apos;s risk, entry to stop.</p>
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  live: "bg-accent-green/15 text-accent-green",
  testing: "bg-amber-400/10 text-amber-300",
  retired: "bg-white/[0.06] text-white/45",
};

// The strategy lab, straight from pub_scorecard().lab: every strategy, its status and its graded record.
function Lab({ sc }: { sc: PubScorecard }) {
  const rows = [...(sc.lab.by_strategy ?? [])].sort(
    (a, b) => ["live", "testing", "retired"].indexOf(a.status) - ["live", "testing", "retired"].indexOf(b.status) || b.graded - a.graded,
  );
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  return (
    <div className="mt-10 rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[19px] font-semibold">The lab, in public</div>
          <p className="mt-1 text-[13.5px] text-white/50">Every strategy that ran in the last {sc.days} days, on paper. Hypothetical, shown for transparency.</p>
        </div>
        <div className="flex gap-2 text-[13px]">
          {(["live", "testing", "retired"] as const).map((s) => (
            <span key={s} className={`rounded-full px-3 py-1 ${STATUS_STYLE[s]}`}>{count(s)} {s}</span>
          ))}
        </div>
      </div>
      <div className="mt-6 divide-y divide-white/[0.06]">
        {rows.map((r) => (
          <div key={r.strategy} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <div className="truncate text-[14.5px] text-white/85">{r.strategy}</div>
              <div className="text-[12px] text-white/40">{r.graded} graded · {r.wins} wins{r.graded < 30 ? " · small sample" : ""}</div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className={`font-mono text-[14px] ${(r.net_r ?? 0) >= 0 ? "text-white/85" : "text-red-400/90"}`}>{rr(r.net_r)}</span>
              <span className={`w-[68px] rounded-full py-0.5 text-center text-[11px] font-medium ${STATUS_STYLE[r.status] ?? STATUS_STYLE.retired}`}>{r.status}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12px] text-white/35">Updated {at(sc.as_of)}. R = the setup&apos;s risk, entry to stop.</p>
    </div>
  );
}

function Plan({ name, price, per, note, items, cta, href, highlight = false }: {
  name: string; price: string; per: string; note?: string; items: string[]; cta: string; href: string; highlight?: boolean;
}) {
  return (
    <div className={`relative rounded-3xl border p-8 ${highlight ? "border-accent-green/35 bg-accent-green/[0.04] shadow-[0_0_80px_-30px_rgba(62,243,162,0.5)]" : "border-white/[0.08] bg-white/[0.02]"}`}>
      <div className="text-[15px] font-medium text-white/70">{name}</div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-[48px] font-bold tracking-tight">{price}</span>
        <span className="text-white/45">{per}</span>
      </div>
      {note && <div className="mt-1 text-[13px] text-accent-green">{note}</div>}
      <ul className="mt-6 space-y-3">
        {items.map((i) => (
          <li key={i} className="flex gap-3 text-[15px] text-white/75"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-green" />{i}</li>
        ))}
      </ul>
      <Link href={href} className={`mt-8 block rounded-full px-5 py-3 text-center text-[15px] font-semibold ${highlight ? "bg-accent-gradient text-black" : "border border-white/15 text-white hover:bg-white/[0.05]"}`}>
        {cta}
      </Link>
    </div>
  );
}
