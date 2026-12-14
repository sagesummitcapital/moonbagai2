"use client";

// Free vs Pro with a monthly / annual selector and the full charge visible (website review 2026-12-13, §9).
// Prices and seats come from lib/billing/offer.ts getOffer() (pricing change, Stavros 2026-12-13):
//   - Free 30 days for the first 100 sign-ups (Clerk count); after that the Free plan card is replaced.
//   - Pro $49/month until 100 people are paying (Stripe count), kept while subscribed; $99/month after that.
//   - Annual is $399 and is not a founding price.
import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import type { Offer } from "@/lib/billing/offer";
import { AnimatePresence, motion } from "framer-motion";
import { Item, Pill, SOFT, Stagger } from "../motion";

const FALLBACK = { founding: 49, standard: 99, annual: 399 };

export function Pricing({ offer, askFree, askPro, agents }: { offer: Offer | null; askFree: number; askPro: number; agents: boolean }) {
  const [annual, setAnnual] = useState(false);
  const p = offer?.prices ?? FALLBACK;
  const freeOpen = offer?.freeOpen ?? true;
  const founding = offer?.founding ?? true;
  const monthly = founding ? p.founding : p.standard;
  // What 12 months of monthly billing would cost a new member today.
  const save = 12 * monthly - p.annual;
  const proCta = freeOpen ? "Start free, upgrade inside" : "Get Pro";

  const proItems = [
    `Everything${freeOpen ? " in Free" : ""}, on every market: crypto, gold and stocks`,
    "Email alerts when a setup goes live, is invalidated or resolves",
    "Position size on every setup, from your account and risk",
    ...(agents ? [`Ask Moonbag, ${askPro} questions a day`, "Connect Claude, ChatGPT or Grok to your Moonbag data"] : []),
    "Cancel any time from your account",
  ];
  const proNote = annual
    ? `Billed once a year, $${(p.annual / 12).toFixed(2)} a month. $${save} less than 12 monthly payments of $${monthly}.`
    : founding
      ? `Founding price for the first 100 paying members, kept while your subscription stays active. Then $${p.standard} a month for new members.${offer?.foundingLeft != null ? ` ${offer.foundingLeft} of 100 seats left.` : ""}`
      : "The first 100 founding seats are taken.";

  return (
    <div>
      <div className="flex justify-center">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-full bg-white/[0.06] p-1 text-[13.5px]">
          {[[false, "Monthly"], [true, "Annual"]].map(([v, l]) => (
            <button key={String(l)} role="radio" aria-checked={annual === v} onClick={() => setAnnual(v as boolean)}
              className={`press relative isolate rounded-full px-4 py-1.5 font-medium ${annual === v ? "text-black" : "text-white/60 hover:text-white"}`}>{annual === v && <Pill id="billing" />}{l as string}</button>
          ))}
        </div>
      </div>

      <Stagger className="mt-8 grid gap-5 md:grid-cols-2" gap={0.1}>
        {freeOpen ? (
          <Plan name="Free" price="$0" per="for 30 days"
            note={`No card required. For the first 100 sign-ups${offer?.freeLeft != null ? `: ${offer.freeLeft} of 100 spots left` : ""}.`}
            cta="Start free for 30 days" items={[
              "Live BTC levels and setups",
              ...(agents ? [`Ask Moonbag about BTC, ${askFree} questions a day`] : []),
              "See which other markets have a setup right now",
              "A weekly recap, and the public scorecard during and after the trial",
            ]} />
        ) : (
          <Plan name="Track record" price="$0" per="always" note="The 100 free spots are taken. The record stays public."
            cta="See the track record" href="/track-record" items={[
              "Every graded setup, wins and losses",
              "Every strategy in the lab, live or retired",
              "Updated as each setup resolves",
            ]} />
        )}
        <Plan highlight name="Pro"
          price={annual ? `$${p.annual}` : `$${monthly}`} per={annual ? "a year" : "a month"}
          note={proNote} cta={proCta} items={proItems} />
      </Stagger>

      {freeOpen && (
        <div className="surface mx-auto mt-6 max-w-3xl rounded-2xl p-5 text-[14px] leading-relaxed text-white/70">
          <span className="font-semibold text-white">What happens after day 30?</span> Live levels and setups lock. The public scorecard stays open.
          Nothing is charged, because there&apos;s no card on file. Upgrade to Pro whenever you like to unlock every market.
        </div>
      )}
    </div>
  );
}

function Plan({ name, price, per, note, items, cta, href = "/sign-up", highlight = false }: {
  name: string; price: string; per: string; note: string; items: string[]; cta: string; href?: string; highlight?: boolean;
}) {
  return (
    <Item className="flex"><div className={`surface lift relative flex w-full flex-col rounded-3xl p-7 md:p-8 ${highlight ? "!border-white/25" : ""}`}>
      {highlight && <div aria-hidden className="absolute inset-x-8 top-0 h-px bg-accent-gradient" />}
      <div className="text-[15px] font-medium text-white/70">{name}</div>
      <div className="mt-3 flex items-baseline gap-2">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={price} className="fig inline-block text-[48px] font-bold" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={SOFT}>{price}</motion.span>
        </AnimatePresence>
        <span className="text-white/50">{per}</span>
      </div>
      <div className="mt-1 min-h-[40px] text-[13px] text-white/60">{note}</div>
      <ul className="mt-5 flex-1 space-y-3">
        {items.map((i) => (
          <li key={i} className="flex gap-3 text-[15px] text-white/75"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-green" />{i}</li>
        ))}
      </ul>
      <Link href={href} className={`press mt-8 block rounded-full px-5 py-3 text-center text-[15px] font-semibold ${highlight ? "bg-white text-black hover:bg-white/90" : "border border-white/15 text-white hover:bg-white/[0.05]"}`}>
        {cta}
      </Link>
    </div></Item>
  );
}
