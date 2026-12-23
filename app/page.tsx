import Link from "next/link";
import { ArrowRight, Plug } from "lucide-react";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { Eyebrow, LiveDot, PrimaryButton, ctaLabel, offerLine } from "./components/ui";
import { ChatFAQ, type QA } from "./components/ChatFAQ";
import { AGENT_FEATURES_LIVE } from "./components/FeatureTour";
import { pubLevels, pubReplay, pubScorecard, type PubAsset, type ReplayKind } from "@/lib/member/pub";
import { getOfferSafe, type Offer } from "@/lib/billing/offer";
import { maskScorecard, maskSetups, type MaskedScorecard } from "@/lib/member/mask";
import { ASK_LIMITS } from "@/lib/agent/config";
import { AFTER_TRIAL } from "@/lib/billing/plan";
import { fmt, pct, rr } from "@/lib/moonbag/site";
import { Replay } from "./components/home/Replay";
import { SetupTour } from "./components/home/SetupTour";
import { StrategyMap } from "./components/home/StrategyMap";
import { Pricing } from "./components/home/Pricing";
import { StickyCta } from "./components/home/StickyCta";
import { Item, Motion, Reveal, Stagger } from "./components/motion";
import { timeUTC, type ReplayExample } from "./components/home/replay-data";

// Public landing page, rebuilt after the external website review (2026-12-13).
// Order: offer + historical replay, lab activity, public results (losses first-class), one-setup product tour with
// the Ask preview, strategy map, pricing, FAQ, final call. Every number is live from the member-safe pub_* layer
// and carries its time. Copy rules: never lead with a short-sample result; results are always labelled hypothetical;
// strategy internals never reach the page (public names via maskScorecard / maskSetups).
export const revalidate = 60;

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try { return await p; } catch { return null; }
}

const at = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "";

/** Replay examples with public strategy names and the strategy's 90-day record attached. */
async function loadReplay(sc: MaskedScorecard | null) {
  const r = await pubReplay();
  const kinds = Object.keys(r.examples) as ReplayKind[];
  if (!r.default || kinds.length === 0) return null;
  const out: Partial<Record<ReplayKind, ReplayExample>> = {};
  for (const k of kinds) {
    const raw = r.examples[k]!;
    const [m] = await maskSetups([raw]);
    const pool = [...(sc?.streams.find((s) => s.stream === raw.stream)?.by_strategy ?? []), ...(sc?.lab.by_strategy ?? [])];
    const hit = pool.find((x) => x.strategy === m.strategy);
    out[k] = {
      ...m, kind: k,
      entry: Number(m.entry), stop: Number(m.stop), tp1: Number(m.tp1), plan_r: m.plan_r == null ? null : Number(m.plan_r),
      outcome_r: m.outcome_r == null ? null : Number(m.outcome_r),
      levels: m.levels.map((l) => ({ label: l.label, px: Number(l.px) })),
      candles: m.candles.map((c) => c.map(Number) as [number, number, number, number, number]),
      lab: hit ? { graded: hit.graded, wins: hit.wins, net_r: hit.net_r, status: hit.status, validated: hit.info.validated } : null,
    };
  }
  return { examples: out, initial: r.default };
}

export default async function HomePage() {
  const [lv, sc, offer] = await Promise.all([safe(pubLevels("free")), safe(pubScorecard(90).then(maskScorecard)), getOfferSafe()]);
  const replay = await safe(loadReplay(sc));
  const btc = lv?.groups.Crypto.find((a) => a.asset === "BTC") ?? null;
  const markets = ["BTC", ...(lv?.locked_assets ?? []).map((a) => (a.asset === "XAU" ? "Gold" : a.asset))];
  const freeOpen = offer?.freeOpen ?? true;
  const lab = sc?.lab.by_strategy ?? [];
  const count = (s: string) => lab.filter((r) => r.status === s).length;
  const askFree = ASK_LIMITS.free[1], askPro = ASK_LIMITS.pro[1];
  const example = replay ? replay.examples[replay.initial]! : null;

  return (
    <Motion>
    <main className="relative overflow-x-hidden">
      <Navbar freeOpen={freeOpen} />

      {/* 01 Offer + historical replay */}
      <section className="px-5 pb-12 pt-24 md:pb-20 md:pt-36">
        <div className="mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12">
          <div className="mb-stagger">
            <div>
              <h1 className="text-[36px] font-bold leading-[1.04] tracking-[-0.045em] sm:text-[48px] md:text-[64px]">
                Crypto, gold and stock levels. Every trade setup <span className="text-gradient">graded.</span>
              </h1>
            </div>
            <div>
              <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-white/65 md:mt-6 md:text-[18px]">
                Moonbag marks the key price levels every morning. When one of its strategies finds a trade, you get the entry, stop and target, and the result is published, win or lose.
              </p>
            </div>
            <div>
              <div id="hero-cta" className="mt-6 md:mt-8">
                <PrimaryButton href="/sign-up" className="px-7 py-3.5 shadow-[0_10px_30px_-10px_rgba(62,243,162,0.55)]">{ctaLabel(offer)}</PrimaryButton>
                <p className="mt-3 text-[13.5px] text-white/60">{offerLine(offer)}</p>
              </div>
            </div>
            <div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14px] font-medium">
                <a href="#replay" className="group inline-flex items-center gap-1 text-white hover:text-accent-green">Replay a setup <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" /></a>
                <Link href="/track-record" className="group inline-flex items-center gap-1 text-white/70 hover:text-white">See the track record <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" /></Link>
              </div>
            </div>
          </div>
          <div className="mb-stagger">
            {btc?.price != null && <div><BtcChip btc={btc} /></div>}
            <div style={{ animationDelay: "220ms" }}>{replay ? <Replay examples={replay.examples} initial={replay.initial} /> : <BtcCard btc={btc} />}</div>
          </div>
        </div>
      </section>

      {/* 02 Research activity, with its timestamp */}
      {sc && lab.length > 0 && (
        <div className="border-y border-white/[0.06] py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 text-[13px] text-white/60">
            <span className="flex items-center gap-2 font-medium text-white/85"><LiveDot /> The lab</span>
            {count("live") > 0
              ? <span><span className="fig text-accent-green">{count("live")}</span> live</span>
              : <span className="text-white/85">No strategy is live today: waiting for the right market instead of forcing trades</span>}
            {count("standby") > 0 && <span><span className="fig text-[#F5B942]">{count("standby")}</span> on standby until {count("standby") === 1 ? "its" : "their"} market returns</span>}
            <span><span className="fig text-[#42D9E8]">{count("testing")}</span> testing</span>
            <span><span className="fig text-white/80">{count("retired")}</span> retired</span>
            <span className="text-white/45">updated {at(sc.as_of)}</span>
            <a href="#lab" className="inline-flex items-center gap-1 font-medium text-white hover:text-accent-green">Explore all {lab.length} <ArrowRight className="h-3.5 w-3.5" /></a>
          </div>
        </div>
      )}

      {/* 03 Public results */}
      <section id="record" className="scroll-mt-20 px-5 py-20 md:py-28">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <Eyebrow>Public track record</Eyebrow>
            <h2 className="mt-3 text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">We show the losses.</h2>
            <p className="mt-4 max-w-2xl text-[17px] text-white/60">
              Every setup is graded and published, losing weeks included. A record you can&apos;t check isn&apos;t a record.
            </p>
          </Reveal>
          {sc ? <Proof sc={sc} /> : <p className="mt-8 text-white/50">The scorecard is updating. Check back in a minute.</p>}
          <Link href="/track-record" className="mt-8 inline-flex items-center gap-1.5 text-[15px] font-medium text-white hover:text-accent-green">
            Every graded setup, month by month <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* 04 One setup, five views (with the Ask preview) */}
      {example && (
        <section id="tour" className="scroll-mt-20 px-5 pb-20 md:pb-28">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <Eyebrow>What you get</Eyebrow>
              <h2 className="mt-3 max-w-3xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">One setup, start to finish.</h2>
              <p className="mt-4 max-w-2xl text-[17px] text-white/60">
                The levels, the plan, the answer and the record all point at the same event. Here it is for the {example.symbol} {example.direction} from the replay.
              </p>
            </Reveal>
            <Reveal className="mt-10" delay={0.08}><SetupTour s={example} askFree={askFree} askPro={askPro} /></Reveal>
            {AGENT_FEATURES_LIVE && <AgentDemo s={example} />}
          </div>
        </section>
      )}

      {/* 05 Strategy map */}
      <section id="lab" className="scroll-mt-20 px-5 pb-20 md:pb-28">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <Eyebrow>The lab</Eyebrow>
            <h2 className="mt-3 max-w-3xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">Markets change. So do the strategies.</h2>
            <p className="mt-4 max-w-2xl text-[17px] text-white/60">
              Moonbag finds strategies, tests them on live markets, promotes what works and retires what stops working. Every one stays on the map, retired ones included.
            </p>
          </Reveal>
          <Stagger as="ol" className="mt-8 grid grid-cols-2 gap-3 text-[14px] md:grid-cols-4">
            {[
              ["Discover", "New ideas run on paper, with no one's money on them."],
              ["Test", "Every setup is graded from entry to stop or target."],
              ["Promote", "What holds up starts sending setups to members."],
              ["Retire", "What fades is switched off. Its record stays public."],
            ].map(([t, d], i) => (
              <Item as="li" key={t} className="surface rounded-2xl p-4"><span className="chip fig">0{i + 1}</span> <span className="ml-1 font-semibold">{t}</span><p className="mt-2 leading-relaxed text-white/55">{d}</p></Item>
            ))}
          </Stagger>
          {lab.length > 0 && sc && <Reveal className="mt-12"><StrategyMap rows={lab} updated={at(sc.as_of)} /></Reveal>}
        </div>
      </section>

      {markets.length > 1 && (
        <div className="border-y border-white/[0.06] py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 text-[12.5px] font-medium uppercase tracking-[0.16em] text-white/40">
            <span className="text-white/60">Pro covers</span>
            {markets.map((m) => <span key={m}>{m}</span>)}
          </div>
        </div>
      )}

      {/* 06 Pricing */}
      <section id="pricing" className="scroll-mt-20 px-5 py-20 md:py-28">
        <div className="mx-auto max-w-4xl">
          <Reveal className="text-center">
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-3 text-[34px] font-bold tracking-[-0.035em] md:text-[52px]">{freeOpen ? "Start free. Go Pro when it earns it." : "One plan. Every market."}</h2>
          </Reveal>
          <div className="mt-10"><Pricing offer={offer} askFree={askFree} askPro={askPro} agents={AGENT_FEATURES_LIVE} /></div>
        </div>
      </section>

      {/* 07 FAQ, as a conversation */}
      <section id="faq" className="scroll-mt-20 px-5 pb-20 md:pb-28">
        <div className="mx-auto max-w-6xl">
          <Reveal><ChatFAQ items={faq(offer, askFree, askPro)} footer={
            <div>
              <p className="text-[15px] text-white/50">Still have a question?</p>
              <Link href="/contact" className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-medium text-white hover:text-accent-green">Get in touch <ArrowRight className="h-4 w-4" /></Link>
            </div>
          } /></Reveal>
        </div>
      </section>

      {/* 08 Final call */}
      <section data-hide-sticky className="px-5 pb-28 pt-8 text-center">
        <Reveal>
          <h2 className="mx-auto max-w-3xl text-[38px] font-bold leading-[1.05] tracking-[-0.04em] md:text-[64px]">
            Tomorrow&apos;s levels are already marked.
          </h2>
          <div className="mt-10 flex justify-center">
            <PrimaryButton href="/sign-up" className="px-7 py-3.5 shadow-[0_10px_30px_-10px_rgba(62,243,162,0.55)]">{ctaLabel(offer)}</PrimaryButton>
          </div>
          <p className="mt-4 text-[13.5px] text-white/60">{offerLine(offer)}</p>
        </Reveal>
      </section>

      <Footer />
      <StickyCta freeOpen={freeOpen} />
    </main>
    </Motion>
  );
}

function faq(offer: Offer | null, askFree: number, askPro: number): QA[] {
  const freeOpen = offer?.freeOpen ?? true;
  const founding = offer?.founding ?? true;
  const p = offer?.prices ?? { founding: 49, standard: 99, annual: 399 };
  return [
    freeOpen
      ? { q: "What's free?", a: [
        `Live BTC levels and setups${AGENT_FEATURES_LIVE ? `, plus ${askFree} Ask Moonbag questions a day` : ""}, for 30 days. No card required. This is for the first 100 people who sign up.`,
        `After day 30: ${AFTER_TRIAL.stays} ${AFTER_TRIAL.locks} ${AFTER_TRIAL.charge} The app shows your exact end date from day one.`,
      ] }
      : { q: "Is there a free plan?", a: [
        "The 30 free days were for the first 100 people who signed up, and those spots are taken.",
        "The public track record stays open to everyone, with every graded setup, losses included.",
      ] },
    { q: "What does Pro cost?", a: [
      founding
        ? `$${p.founding} a month for the first 100 paying members, and you keep that price for as long as you stay subscribed. After that, new members pay $${p.standard} a month.`
        : `$${p.standard} a month.`,
      `Or $${p.annual} billed once a year (about $${Math.round(p.annual / 12)} a month).`,
      "Cancel any time from your account.",
    ] },
    { q: "How are setups graded?", a: [
      "From the entry price to the stop or the first target, wins and losses alike, after an estimate of exchange fees.",
      "A setup whose target traded before the entry ever filled counts as missed, not as a win. One that expires unfilled isn't a trade at all. Both are listed separately.",
    ] },
    { q: "What does R mean?", a: [
      "1R is the setup's planned risk, the distance from entry to stop.",
      "If a setup risks $100, +2R is a $200 gain and -1R is a $100 loss. Results are hypothetical: setups, not trades on a real account.",
    ] },
    { q: "How does a strategy go live, or get retired?", a: [
      "Every strategy starts in the lab, on paper, graded exactly like the live ones.",
      "If it holds up, it's promoted and starts sending setups to members. When its results fade, it's switched off. Nothing is deleted: the map above shows all of it.",
    ] },
    { q: "Which markets do you cover?", a: [
      "BTC, ETH, SOL and the most active coins, plus gold and major stocks and ETFs like SPY, QQQ, NVDA and TSLA.",
      "Stocks get levels and a market read for now. Stock setups come once a stock strategy passes testing.",
    ] },
    ...(AGENT_FEATURES_LIVE ? [{ q: "Can I use it with Claude, ChatGPT or Grok?", a: [
      `Yes, on Pro. You get a personal MCP link and API key, so your own assistant can read your levels and setups. Pro also includes ${askPro} Ask Moonbag questions a day.`,
      "Add a webhook and Moonbag pings your agent when a new setup goes live.",
    ] }] : []),
    { q: "Is this financial advice?", a: [
      "No. It's educational information.",
      "Setups are hypothetical until you take them, past results don't promise future ones, and you make every trade decision yourself.",
    ] },
    { q: "Do you earn from the links?", a: [
      "Some partner links, like Breakout, BloFin and TradingView, may be affiliate links that earn us a commission at no extra cost to you.",
      "Each one is labelled.",
    ] },
  ];
}

function BtcChip({ btc }: { btc: PubAsset }) {
  const up = (btc.chg_24h ?? 0) >= 0;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[12.5px] text-white/60">
      <span className="flex items-center gap-1.5"><LiveDot /> BTC now</span>
      <span className="fig text-[14px] text-white">${fmt(btc.price)}</span>
      <span className={`fig ${up ? "text-accent-green" : "text-[#FF687C]"}`}>{pct(btc.chg_24h)} 24h</span>
      {btc.above[0] && <span className="fig">next above {fmt(btc.above[0].px)}</span>}
      {btc.below[0] && <span className="fig">below {fmt(btc.below[0].px)}</span>}
    </div>
  );
}

function BtcCard({ btc }: { btc: PubAsset | null }) {
  if (!btc || btc.price == null) return <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 text-white/50">The live BTC card is updating.</div>;
  return (
    <div className="surface rounded-3xl p-6">
      <div className="text-[13px] text-white/60">BTC levels, marked {at(btc.levels_at)}</div>
      <ul className="mt-4 divide-y divide-white/[0.06]">
        {[...btc.above.slice(0, 2).reverse(), ...btc.below.slice(0, 2)].map((l) => (
          <li key={`${l.label}${l.px}`} className="flex justify-between py-2.5 text-[14px]"><span className="text-white/70">{l.label}</span><span className="fig">${fmt(l.px)}</span></li>
        ))}
      </ul>
    </div>
  );
}

/** Both setup streams with every outcome counted, the R definition beside the first number, and clear labels. */
function Proof({ sc }: { sc: MaskedScorecard }) {
  return (
    <Stagger className="mt-10 grid gap-6 lg:grid-cols-[1fr_1fr_0.8fr]" gap={0.09}>
      {sc.streams.map((s) => {
        const t = s.total;
        const anyLive = (s.by_strategy ?? []).some((r) => r.status === "live");
        const about = s.stream === "signal"
          ? "Setups sent by the lab's strategies, with entry, stop and target."
          : `Limit orders at the day's marked levels, grades A and A+.${anyLive ? "" : " None of these strategies has been promoted yet."}`;
        const cells: [string, string | number, string?][] = [
          ["Graded", t.graded], ["Target", t.target, "text-accent-green"], ["Stop", t.stop, "text-[#FF687C]"],
          ...(t.breakeven ? [["Breakeven", t.breakeven] as [string, number]] : []),
          ...(t.time_exit ? [["Time exit", t.time_exit] as [string, number]] : []),
          ["Net", rr(t.net_r)],
        ];
        return (
          <Item key={s.stream} className="surface rounded-3xl p-6">
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-[16px] font-semibold">{s.label}</div>
              <span className="chip">Hypothetical</span>
            </div>
            <p className="mt-1 text-[13px] text-white/55">{about}</p>
            <dl className="mt-5 flex flex-wrap gap-x-5 gap-y-3">
              {cells.map(([k, v, c]) => (
                <div key={k}><dt className="text-[11.5px] text-white/45">{k}</dt><dd className={`fig text-[20px] ${c ?? ""}`}>{v}</dd></div>
              ))}
            </dl>
            <p className="mt-4 text-[12.5px] leading-relaxed text-white/55">
              Not trades, listed separately: {t.missed} never filled because the target traded first{t.expired ? `, ${t.expired} expired before the entry` : ""}{t.open ? `, ${t.open} still open` : ""}.
              {t.graded < 100 ? " Small sample: early evidence, not a promise." : ""}
            </p>
          </Item>
        );
      })}
      <Item className="rounded-3xl border border-dashed border-white/[0.12] p-6 text-[13.5px] leading-relaxed text-white/65">
        <div className="text-[15px] font-semibold text-white">How to read R</div>
        <p className="mt-2">1R is the planned risk, entry to stop. If a setup risks $100, +2R is a $200 gain and -1R a $100 loss.</p>
        <p className="mt-2">Results subtract an estimate of exchange fees. They&apos;re hypothetical: published setups graded at their planned prices, not a real account.</p>
        <p className="mt-3 text-[12px] text-white/45">Last {sc.days} days · updated {at(sc.as_of)}</p>
      </Item>
    </Stagger>
  );
}

/** One question in the member's own assistant, answered from Moonbag data (Pro). */
function AgentDemo({ s }: { s: ReplayExample }) {
  return (
    <div className="surface mt-14 grid gap-6 rounded-3xl p-6 md:grid-cols-[0.9fr_1.1fr] md:p-8">
      <div>
        <div className="flex items-center gap-2">
          <Plug className="h-4 w-4 text-accent-green" />
          <span className="text-[16px] font-semibold">Ask from Claude, ChatGPT or Grok</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-black">Pro</span>
        </div>
        <p className="mt-3 text-[14.5px] leading-relaxed text-white/60">
          Connect your own assistant with a personal MCP link or API key. It reads your Moonbag levels, setups and record, and a webhook can ping it when a new setup goes live.
        </p>
      </div>
      <div className="space-y-3 text-[14px]">
        <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-white/[0.1] px-4 py-2.5">What did Moonbag publish on {s.symbol} around {timeUTC(s.created_at)}?</div>
        <div className="rounded-2xl rounded-tl-md bg-white/[0.04] px-4 py-3 leading-relaxed text-white/75">
          <span className="text-[11.5px] text-white/40">Your assistant, using Moonbag</span>
          <p className="mt-1">
            {/^[AEF]/.test(s.grade ?? "") ? "An" : "A"} {s.grade} {s.direction} on {s.symbol}: entry <span className="fig">{fmt(s.entry)}</span>, stop <span className="fig">{fmt(s.stop)}</span>, target <span className="fig">{fmt(s.tp1)}</span>
            {s.plan_r != null ? ` (${s.plan_r}R planned)` : ""}, from the {s.strategy} strategy. Status: {s.status === "target" ? `hit target, ${rr(s.outcome_r)}` : s.status === "stop" ? `stopped, ${rr(s.outcome_r)}` : "never filled"}.
          </p>
        </div>
        <p className="text-[11.5px] text-white/40">Illustration built from the published setup above. Your assistant words its own answers.</p>
      </div>
    </div>
  );
}
