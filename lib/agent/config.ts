// Member agent settings. Change the model or the limits here (or with the env var), nowhere else.
import type { MemberTier } from "@/lib/member/member";

/** Ask Moonbag model. Override with MOONBAG_AGENT_MODEL (e.g. claude-sonnet-5-5) without a code change. */
export const AGENT_MODEL = process.env.MOONBAG_AGENT_MODEL || "claude-opus-5-5";

/** $ per million tokens, for the cost log only: [input, output, cache read, cache write]. */
const PRICES: Record<string, [number, number, number, number]> = {
  "claude-opus-5-5": [4, 20, 0.2, 5],
  "claude-sonnet-5-5": [2, 10, 0.1, 2.5],
  "claude-haiku-5-5": [0.1, 0.5, 0.01, 0.125],
};

export function costUsd(model: string, u: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }) {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return ((u.input_tokens ?? 0) * p[0] + (u.output_tokens ?? 0) * p[1] + (u.cache_read_input_tokens ?? 0) * p[2] + (u.cache_creation_input_tokens ?? 0) * p[3]) / 1e6;
}

/** Ask Moonbag questions: [per minute, per day]. */
export const ASK_LIMITS: Record<MemberTier, [number, number]> = { pro: [5, 25], free: [3, 5], expired: [2, 3] };

/** Member API and MCP calls (Pro only): [per minute, per day]. */
export const API_LIMITS: [number, number] = [60, 2000];

export const MAX_QUESTION_CHARS = 1000;
export const MAX_HISTORY_TURNS = 8;
