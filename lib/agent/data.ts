// Member agent data tools. Server only.
//
// One set of read-only tools shared by Ask Moonbag (in-app), the member API (/api/v1/*) and the MCP link
// (/api/mcp). Every tool reads ONLY the member-safe pub_* functions (lib/member/pub.ts). The tier is always
// passed in by the server from getMember() or the member's key, never taken from the model or the request,
// so a free member's agent can only ever see BTC, exactly like the free pages.
// Nothing here can reach trades, balances, accounts, journals, sizing or the owner desk.

import { pubLevels, pubScorecard, pubSetups, pubToday, type Tier } from "@/lib/member/pub";
import type { MemberTier } from "@/lib/member/member";

export type ToolName = "get_today" | "get_levels" | "get_setups" | "get_scorecard";

type JsonSchema = { type: "object"; properties: Record<string, unknown>; required: string[]; additionalProperties: false };

export type ToolDef = { name: ToolName; description: string; input_schema: JsonSchema };

export const TOOLS: ToolDef[] = [
  {
    name: "get_today",
    description:
      "Today's snapshot: BTC price and nearest levels, the market brief (regime, bias, scenario, what changes our mind), " +
      "red-folder news day flag, each covered market's price and nearest levels, live setups, and the signal engine's last 7 days.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "get_levels",
    description:
      "Full level ladders (prices above and below, distance in %), status (WAIT / AT LEVEL / TRIGGERED) and trigger for each market. " +
      "Pass an asset symbol such as BTC, ETH, SOL, GOLD, SPY or NVDA to get just that market, or an empty string for all.",
    input_schema: {
      type: "object",
      properties: { asset: { type: "string", description: "Symbol, e.g. BTC. Empty string for all markets." } },
      required: ["asset"],
      additionalProperties: false,
    },
  },
  {
    name: "get_setups",
    description:
      "Graded trade setups: entry, stop, targets, grade, strategy and its status, reasoning, what invalidates it, and the outcome. " +
      "`which` = live (working now), recent (recently resolved) or all. Optional symbol filter (empty string for all).",
    input_schema: {
      type: "object",
      properties: {
        which: { type: "string", enum: ["live", "recent", "all"] },
        symbol: { type: "string", description: "Symbol, e.g. BTC. Empty string for all." },
      },
      required: ["which", "symbol"],
      additionalProperties: false,
    },
  },
  {
    name: "get_scorecard",
    description:
      "The public track record: every graded setup by stream, grade, strategy and month (net R, win %, missed), " +
      "plus the strategy lab (strategies being tested, promoted or retired). days = 30, 90 or 365.",
    input_schema: {
      type: "object",
      properties: { days: { type: "integer", enum: [30, 90, 365] } },
      required: ["days"],
      additionalProperties: false,
    },
  },
];

/** Tools a member may use. Expired members keep the public scorecard only, like the app. */
export function toolsFor(tier: MemberTier): ToolDef[] {
  return tier === "expired" ? TOOLS.filter((t) => t.name === "get_scorecard") : TOOLS;
}

const sym = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, "").slice(0, 12);

/** Run one tool for a member. Unknown tools and tier violations throw; the caller turns that into an error result. */
export async function runTool(tier: MemberTier, name: string, input: Record<string, unknown>): Promise<unknown> {
  if (!toolsFor(tier).some((t) => t.name === name)) throw new Error(`Tool not available on this plan: ${name}`);
  const t: Tier = tier === "pro" ? "pro" : "free";
  switch (name as ToolName) {
    case "get_today":
      return pubToday(t);
    case "get_levels": {
      const L = await pubLevels(t);
      const a = sym(input.asset);
      if (!a) return L;
      const hits = Object.values(L.groups).flat().filter((x) => x.asset.toUpperCase() === a);
      const locked = L.locked_assets.some((x) => x.asset.toUpperCase() === a);
      return { as_of: L.as_of, tier: L.tier, assets: hits, ...(hits.length ? {} : { note: locked ? `${a} is a Pro market.` : `No levels for ${a}.` }) };
    }
    case "get_setups": {
      const S = await pubSetups(t);
      const which = ["live", "recent", "all"].includes(String(input.which)) ? String(input.which) : "live";
      const s = sym(input.symbol);
      const f = <T extends { symbol: string }>(rows: T[]) => (s ? rows.filter((r) => r.symbol.toUpperCase() === s) : rows);
      return {
        as_of: S.as_of, tier: S.tier,
        ...(which !== "recent" ? { live: f(S.live) } : {}),
        ...(which !== "live" ? { recent: f(S.recent) } : {}),
        locked: S.locked,
      };
    }
    case "get_scorecard": {
      const d = Number(input.days);
      return pubScorecard([30, 90, 365].includes(d) ? d : 90);
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
