import { supabaseAdmin } from "@/lib/supabase/admin";
import type { BoardRow } from "@/lib/moonbag/levelsBoard";
import { computeRangeMap, type Bar, type RangeMap } from "@/lib/moonbag/rangeCalc";

/** The board levels that can be a "next level". Moonbag's own range and the flip lines are left out: this map draws its own 5-day range. */
const USE: Record<string, string> = {
  mo: "Month open", pmo: "Prev month open", mon_h: "Mon high", mon_l: "Mon low", pdh: "Yday high", pdl: "Yday low",
  wo: "Week open", pwh: "Prev wk high", pwl: "Prev wk low",
};

/** Range maps for the coins on the levels board, in board order. Read-only. A coin without 5 days of 4h bars is left out. */
export async function getRangeMaps(rows: BoardRow[]): Promise<RangeMap[]> {
  const db = supabaseAdmin();
  const now = Date.now();
  const bars = async (asset: string, tf: "4h" | "1d"): Promise<Bar[]> => {
    const r = await db.from("candles").select("ts, h, l, c").eq("asset", asset).eq("tf", tf).order("ts", { ascending: false }).limit(185);
    if (r.error) throw new Error(r.error.message);
    return ((r.data ?? []) as Record<string, unknown>[]).map((x) => ({ ts: String(x.ts), h: Number(x.h), l: Number(x.l), c: Number(x.c) }));
  };
  const maps = await Promise.all(rows.map(async (r) => {
    const [bars4h, bars1d] = await Promise.all([bars(r.asset, "4h"), bars(r.asset, "1d")]);
    const levels = Object.entries(USE).flatMap(([k, label]) => (r.levels?.[k] == null ? [] : [{ px: Number(r.levels[k]), label }]));
    return computeRangeMap({ asset: r.asset, price: r.price, price_at: r.price_at, bars4h, bars1d, levels, now });
  }));
  return maps.filter((m): m is RangeMap => m !== null);
}
