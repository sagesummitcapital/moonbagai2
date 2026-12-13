import type { Metadata } from "next";
import { Mail, MessageCircle, Shield } from "lucide-react";
import { PageShell } from "../components/PageShell";
import { getOfferSafe } from "@/lib/billing/offer";

export const metadata: Metadata = {
  title: "Contact — Moonbag.ai",
  description: "Get in touch with the Moonbag.ai team.",
};

const channels = [
  {
    icon: Mail,
    label: "General & partnerships",
    value: "hello@moonbag.ai",
    href: "mailto:hello@moonbag.ai",
  },
  {
    icon: Shield,
    label: "Privacy requests",
    value: "privacy@moonbag.ai",
    href: "mailto:privacy@moonbag.ai",
  },
  {
    icon: MessageCircle,
    label: "Follow on X",
    value: "@moonbagai",
    href: "https://x.com/moonbagai",
  },
];

export const revalidate = 300;

export default async function ContactPage() {
  const offer = await getOfferSafe();
  const freeOpen = offer?.freeOpen ?? true;
  return (
    <PageShell
      eyebrow="Contact"
      title="Let's talk."
      lead="Questions, partnerships or press. We read everything."
    >
      <div className="space-y-3">
        {channels.map((c) => (
          <a
            key={c.label}
            href={c.href}
            target={c.href.startsWith("http") ? "_blank" : undefined}
            rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
            className="group flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 transition-all hover:border-white/20 hover:bg-white/[0.04]"
          >
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] transition-colors group-hover:border-white/25">
              <c.icon className="h-[18px] w-[18px] text-white/80" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] font-medium uppercase tracking-[0.14em] text-white/40">
                {c.label}
              </div>
              <div className="mt-1 truncate text-[16px] font-medium text-white transition-colors">
                {c.value}
              </div>
            </div>
            <div className="text-[14px] text-white/35 transition-colors group-hover:text-white">
              →
            </div>
          </a>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-6">
        <div className="text-[13px] font-medium text-white/80">
          Ready to try it?
        </div>
        <p className="mt-1 text-[14px] leading-relaxed text-white/55">
          {freeOpen
            ? "BTC levels are free for 30 days for the first 100 sign-ups."
            : `Pro is $${offer!.monthly} a month for every market.`}
          {offer?.founding !== false && ` The first 100 paying members lock in the $${offer?.prices.founding ?? 49} founding price.`}
        </p>
        <a
          href="/sign-up"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent-gradient px-4 py-2 text-[13px] font-semibold text-black transition-transform hover:scale-[1.02]"
        >
          {freeOpen ? "Start free for 30 days" : "Get Pro"} →
        </a>
      </div>
    </PageShell>
  );
}
