// Level labels that depend on which side of price the level is on (CR-175 follow-up, 2026-12-23). Pure.
// The database names each level once ("Bias flip (4h close above)", "Range low"), which reads backwards after price
// moves through it. The level is right; only its wording needs the side.

type L = { label: string; px: number };
const FLIP = /^Bias flip \(4h close (?:above|below)\)$/;

/** Price under the line: a 4h close above flips the bias up. Price over it: a 4h close below flips it down. */
export function sideLabel(label: string, px: number, price: number | null | undefined): string {
  if (!FLIP.test(label) || price == null) return label;
  return `Bias flip (4h close ${Number(px) < Number(price) ? "below" : "above"})`;
}

/** For "next above" / "next below": says so when a low sits above price, or a high below it. */
export function nearLabel(label: string, where: "above" | "below"): string {
  if (where === "above" && /\blow\b/i.test(label)) return `${label}, now above price`;
  if (where === "below" && /\bhigh\b/i.test(label)) return `${label}, now below price`;
  return label;
}

type Row<T extends L> = { price: number | null; ladder?: T[] | null; above?: T[] | null; below?: T[] | null; at_level?: string | null };

/** The same row with its flip line worded for the side price is on, everywhere the label appears. */
export function withSides<T extends L, R extends Row<T>>(r: R): R {
  const fix = (ls: T[] | null | undefined) => ls?.map((l) => ({ ...l, label: sideLabel(l.label, l.px, r.price) }));
  const flip = r.ladder?.find((l) => FLIP.test(l.label));
  return {
    ...r,
    ...(r.ladder ? { ladder: fix(r.ladder) } : {}),
    ...(r.above ? { above: fix(r.above) } : {}),
    ...(r.below ? { below: fix(r.below) } : {}),
    ...(r.at_level && flip && FLIP.test(r.at_level) ? { at_level: sideLabel(r.at_level, flip.px, r.price) } : {}),
  };
}
