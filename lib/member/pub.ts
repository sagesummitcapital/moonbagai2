// Member-safe data layer (launch spec §5). Server only.
//
// The member area reads ONLY these four database functions. They return market data and graded setups,
// never trades, balances, accounts, journals, sizing or anything else from the owner desk, and they apply
// the free/pro split inside the database: free gets BTC only, so a free browser never receives non-BTC data.
// Do not import lib/moonbag/* data helpers into member pages; use these.
//
// Tier comes from getMember() (phase 2). Never take it from the request.

import { supabaseAdmin } from "@/lib/supabase/admin";
import { sideLabel, withSides } from "@/lib/levelLabels";

export type Tier = "free" | "pro";
export type Group = "Crypto" | "Stocks" | "Gold";

export type PubLevel = { label: string; px: number; dist_pct: number | null; src: "time" | "moonbag" };

export type PubAsset = {
  asset: string; group: Group; section: string; tv_symbol: string | null;
  price: number | null; price_at: string | null; chg_24h: number | null;
  levels_day: string; levels_at: string;
  ladder: PubLevel[]; above: PubLevel[]; below: PubLevel[];
  at_level: string | null; status: "TRIGGERED" | "AT LEVEL" | "WAIT";
  trigger: { side: "long" | "short"; px: number } | null;
  delayed: boolean; // always false since the BTC-only free tier (kept for shape stability)
};

export type PubLevels = {
  as_of: string; tier: Tier;
  groups: Record<Group, PubAsset[]>;
  /** Free only: markets Pro covers, names only. */
  locked_assets: { asset: string; group: Group; section: string }[];
  notes: Partial<Record<Group, string>>;
};

export type SetupStatus = "working" | "filled" | "target" | "stop" | "breakeven" | "time_exit" | "missed" | "expired" | "cancelled";

export type PubSetup = {
  id: string; stream: "signal" | "level"; symbol: string; group: Group; direction: "long" | "short";
  grade: string; strategy: string; strategy_status: "live" | "testing" | "standby" | "retired";
  entry: number; stop: number | null; tp1: number | null; tp2: number | null; plan_r: number | null;
  reasoning: string | null; bull_case: string | null; bear_case: string | null; invalid_if: string | null;
  status: SetupStatus; outcome_r: number | null;
  created_at: string; expires_at: string | null; filled_at: string | null; resolved_at: string | null;
  /** Public names of every live strategy calling this same trade (same market and direction), this setup's own first.
   *  Null unless 2+ agree. It is one trade: its R counts once in every record. */
  flagged_by?: string[] | null;
};

export type PubSetups = {
  as_of: string; tier: Tier;
  live: PubSetup[]; recent: PubSetup[];
  /** Free tier only: live setups it cannot see yet, symbol and count only (paywall moment 1). */
  locked: { symbol: string; group: Group; n: number }[];
};

export type PubToday = {
  as_of: string; tier: Tier;
  brief: { date: string; regime: string | null; bias: string | null; scenario: string | null; changes_mind: string | null; updated_at: string } | null;
  red_day: { day: string; red: boolean; events: string | null; updated_at: string } | null;
  btc: PubAsset | null;
  assets: (Pick<PubAsset, "asset" | "group" | "section" | "price" | "price_at" | "chg_24h" | "at_level" | "status"> & {
    above: PubLevel | null; below: PubLevel | null;
  })[];
  locked_assets: PubLevels["locked_assets"];
  setups: PubSetup[];
  locked: PubSetups["locked"];
  engine_7d: { sent: number; graded: number; net_r: number | null };
};

type Tally = { graded: number; wins: number; net_r: number | null; avg_r?: number | null };

export type PubScorecard = {
  as_of: string; days: number; from: string; how_graded: string;
  streams: {
    stream: "signal" | "level"; label: string;
    total: { setups: number; graded: number; target: number; stop: number; breakeven: number; time_exit: number; missed: number; expired: number; open: number; net_r: number | null; avg_r: number | null; win_pct: number | null };
    by_grade: { grade: string; graded: number; target: number; stop: number; breakeven: number; net_r: number | null; avg_r: number | null }[] | null;
    by_strategy: (Tally & { strategy: string; status: string; missed: number; sample_ok: boolean })[] | null;
    by_month: (Tally & { month: string })[] | null;
  }[];
  lab: { note: string; by_strategy: (Tally & { strategy: string; status: string; setups: number })[] | null };
  recent: Pick<PubSetup, "symbol" | "direction" | "grade" | "stream" | "strategy" | "entry" | "stop" | "tp1" | "status" | "outcome_r" | "resolved_at">[] | null;
};

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await supabaseAdmin().rpc(fn, args);
  if (r.error) throw new Error(`${fn}: ${r.error.message}`);
  return r.data as T;
}

export const pubToday = async (tier: Tier): Promise<PubToday> => {
  const t = await call<PubToday>("pub_today", { p_tier: tier });
  const one = (l: PubLevel | null, price: number | null) => (l ? { ...l, label: sideLabel(l.label, l.px, price) } : l);
  return {
    ...t,
    btc: t.btc && withSides<PubLevel, PubAsset>(t.btc),
    assets: t.assets.map((a) => ({ ...a, above: one(a.above, a.price), below: one(a.below, a.price) })),
  };
};
export const pubLevels = async (tier: Tier): Promise<PubLevels> => {
  const l = await call<PubLevels>("pub_levels", { p_tier: tier });
  const fix = (rows: PubAsset[]) => rows.map((a) => withSides<PubLevel, PubAsset>(a));
  return { ...l, groups: { Crypto: fix(l.groups.Crypto), Stocks: fix(l.groups.Stocks), Gold: fix(l.groups.Gold) } };
};
export const pubSetups = (tier: Tier) => call<PubSetups>("pub_setups", { p_tier: tier });
/** Public track record. Same for every visitor. */
export const pubScorecard = (days = 90) => call<PubScorecard>("pub_scorecard", { p_days: days });

export type TrackerTrade = {
  id: string; stream: "signal" | "level"; symbol: string; group: Group; direction: "long" | "short"; strategy: string;
  /** Null when `locked`: a live setup this tier doesn't see live yet. */
  entry: number | null; stop: number | null; tp1: number | null; plan_r: number | null;
  status: "target" | "stop" | "breakeven" | "time_exit" | "working" | "filled";
  outcome_r: number | null; locked: boolean;
  created_at: string; expires_at?: string | null; filled_at: string | null; resolved_at: string | null;
  /** % of entry from the fill: now (open) or at close, signed; best move for it (profit); worst against it (drawdown, capped at the stop). */
  pnl_pct?: number | null; mfe_pct?: number | null; mae_pct?: number | null;
  /** Open trades only, when levels are visible: R where it stands now. */
  r_now?: number | null;
};

export type PubTracker = {
  as_of: string; tier: Tier | "expired"; since: string;
  /** A+ setups since `since` that became trades (or are waiting for entry), oldest first. */
  trades: TrackerTrade[];
  /** A+ setups that never filled (missed, expired, cancelled): not trades. */
  not_filled: number;
  /** Those never-filled A+ setups, newest first (finished, so shown to every tier). */
  skipped: { id: string; symbol: string; direction: "long" | "short"; status: "missed" | "expired" | "cancelled"; created_at: string; resolved_at: string | null }[];
};

/** Hypothetical tracker rows: every A+ setup delivered since `since` (the member's sign-up). */
export const pubTracker = (tier: Tier | "expired", since: string) => call<PubTracker>("pub_tracker", { p_tier: tier, p_since: since });

export type ReplayKind = "target" | "stop" | "unfilled";
export type ReplaySetup = {
  id: string; stream: "signal" | "level"; symbol: string; direction: "long" | "short"; grade: string; strategy: string;
  entry: number; stop: number; tp1: number; plan_r: number | null;
  status: "target" | "stop" | "missed" | "expired"; outcome_r: number | null;
  created_at: string; expires_at: string | null; filled_at: string | null; resolved_at: string | null;
  tf: "1h" | "4h";
  /** Levels marked when the setup was published (nearest two above and below price). */
  levels: { label: string; px: number }[];
  /** [epoch seconds (bar open), open, high, low, close]. */
  candles: [number, number, number, number, number][];
};
export type PubReplay = { as_of: string; default: ReplayKind | null; examples: Partial<Record<ReplayKind, ReplaySetup>> };

/** Homepage replay: the latest finished crypto setup per outcome, with its candles. Strategy is the INTERNAL name: mask it. */
export const pubReplay = () => call<PubReplay>("pub_replay", {});
