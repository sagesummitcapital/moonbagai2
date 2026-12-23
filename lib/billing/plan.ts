// One source for what Free and Pro include, used by the landing page, the Account Pro card and Stripe Checkout
// (CR-175). Pure: safe in client components and tests. List only what works today: member email alerts and the
// weekly recap are not built yet (nothing sends them), so they are not sold here.

export const ASK_FALLBACK = { free: 5, pro: 25 };

type Limits = { askFree: number; askPro: number; agents?: boolean };

export const freeFeatures = ({ askFree, agents = true }: Limits): string[] => [
  "Live BTC levels and setups",
  ...(agents ? [`Ask Moonbag about BTC, ${askFree} questions a day`] : []),
  "See which other markets have a setup right now",
  "The public track record, during and after the 30 days",
];

export const proFeatures = ({ askPro, agents = true }: Limits, freeOpen = true): string[] => [
  `Everything${freeOpen ? " in Free" : ""}, on every market: levels for crypto, gold and stocks, setups wherever a strategy finds one`,
  "Position size on every setup, from your account and risk",
  ...(agents
    ? [
        `Ask Moonbag, ${askPro} questions a day`,
        "Connect Claude, ChatGPT or Grok to your Moonbag data (MCP link and API key)",
        "A webhook that pings your agent when a new setup goes live",
      ]
    : []),
  "Cancel any time from your account",
];

/** The day-30 terms, worded the same everywhere. */
export const AFTER_TRIAL = {
  stays: "The full track record and your hypothetical $10k tracker stay free.",
  locks: "Live BTC levels, live setups, the market read and Ask Moonbag lock.",
  charge: "Nothing is charged, because there's no card on file.",
};

/**
 * "Jan 20, 2027". UTC so the server and every page agree.
 * With `time`, "Jan 20, 2027, 1:04 PM UTC": the exact moment free access ends.
 */
export function endDate(iso: string, time = false): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return time ? `${day}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })} UTC` : day;
}

/** Spots or seats left, only once at least half are gone: an untouched "100 of 100" says nobody has joined. */
export const scarcity = (left: number | null | undefined, total = 100): number | null =>
  left != null && left > 0 && left <= total / 2 ? left : null;

const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/**
 * Copy for Stripe Checkout. `submit` shows beside the Subscribe button (custom_text, max 1,200 characters, bold
 * allowed); `description` is stored on the subscription for the billing portal (max 500).
 */
export function checkoutCopy(o: {
  interval: "month" | "year"; founding: boolean; prices: { founding: number; standard: number; annual: number }; askPro: number;
}): { submit: string; description: string } {
  const { interval, founding, prices, askPro } = o;
  const price =
    interval === "year"
      ? `**Moonbag Pro, ${usd(prices.annual)} a year.** Billed once a year.`
      : founding
        ? `**Founding price: ${usd(prices.founding)} a month, locked in for as long as you stay subscribed.** New members pay ${usd(prices.standard)} a month once the first 100 seats are gone.`
        : `**Moonbag Pro, ${usd(prices.standard)} a month.**`;
  const what = `You get levels on every market (crypto, gold and stocks), every live setup with entry, stop and target, position sizing, ${askPro} Ask Moonbag questions a day, and a connection for Claude, ChatGPT or Grok.`;
  const cancel = "**Cancel any time** from your account. You keep Pro until the end of the period you paid for.";
  return {
    submit: `${price} ${what} ${cancel}`,
    description:
      interval === "year"
        ? `Moonbag Pro, yearly. Every market. Cancel any time.`
        : founding
          ? `Moonbag Pro, founding price: ${usd(prices.founding)} a month while your subscription stays active. Every market. Cancel any time.`
          : `Moonbag Pro, monthly. Every market. Cancel any time.`,
  };
}
