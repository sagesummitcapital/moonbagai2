"use client";

// Motion kit (design pass 2026-12-14, after the "static UI is dead" reference): the interface moves the way a
// stack of real cards would. Springs instead of fixed-time easing, shared pills that slide between choices,
// content that rises into place once as it scrolls into view, and panels that grow instead of popping.
// Everything respects prefers-reduced-motion through <MotionConfig reducedMotion="user"> (transforms are
// dropped, opacity changes stay), and nothing here changes a number or a word on the page.
import { MotionConfig, motion, type Variants } from "framer-motion";

/** Layout and shared-pill spring: quick, settles without a visible bounce. */
export const SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.8 } as const;
/** Entrance spring for cards: a touch softer, so stacks feel like they land. */
export const SOFT = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 } as const;

const rise: Variants = {
  hidden: { opacity: 0, y: 14, filter: "blur(4px)" },
  shown: { opacity: 1, y: 0, filter: "blur(0px)", transition: SOFT },
};

export function Motion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

type Tag = "div" | "section" | "ul" | "ol" | "li" | "dl";

/** Rises into place once, when it first scrolls into view. */
export function Reveal({ children, className, delay = 0, as = "div" }: { children: React.ReactNode; className?: string; delay?: number; as?: Tag }) {
  const M = motion[as];
  return (
    <M className={className} initial="hidden" whileInView="shown" viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      variants={{ hidden: rise.hidden, shown: { ...(rise.shown as object), transition: { ...SOFT, delay } } }}>
      {children}
    </M>
  );
}

/** A group whose <Item> children rise one after another (60 ms apart). */
export function Stagger({ children, className, as = "div", gap = 0.06, onLoad = false }: { children: React.ReactNode; className?: string; as?: Tag; gap?: number; onLoad?: boolean }) {
  const M = motion[as];
  const when = onLoad ? { animate: "shown" } : { whileInView: "shown", viewport: { once: true, margin: "0px 0px -10% 0px" } };
  return (
    <M className={className} initial="hidden" {...when} variants={{ hidden: {}, shown: { transition: { staggerChildren: gap } } }}>
      {children}
    </M>
  );
}

export function Item({ children, className, as = "div" }: { children: React.ReactNode; className?: string; as?: Tag }) {
  const M = motion[as];
  return <M className={className} variants={rise}>{children}</M>;
}

/** The pill that slides between the selected tab / option. Put it inside the selected button (relative). */
export function Pill({ id, className = "bg-white" }: { id: string; className?: string }) {
  return <motion.span layoutId={id} transition={SPRING} aria-hidden className={`absolute inset-0 -z-10 rounded-full ${className}`} />;
}

/** Swaps content with a short cross-rise when `k` changes (tab panels, answers). */
export function Swap({ k, children, className }: { k: string | number; children: React.ReactNode; className?: string }) {
  return (
    <motion.div key={k} className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={SOFT}>
      {children}
    </motion.div>
  );
}
