// Member API (Pro): read-only Moonbag data for outside agents and scripts.
//   GET /api/v1/today | /levels?asset=BTC | /setups?which=live&symbol=BTC | /scorecard?days=90
//   Authorization: Bearer <member key from Account → Connect your agent>
// Same member-safe tools as Ask Moonbag and the MCP link (lib/agent/data.ts). Never the owner API (/api/moonbag/*).
import { NextResponse } from "next/server";
import { authKey, bearer } from "@/lib/agent/keys";
import { runTool } from "@/lib/agent/data";

export const dynamic = "force-dynamic";

const ROUTES: Record<string, (q: URLSearchParams) => [string, Record<string, unknown>]> = {
  today: () => ["get_today", {}],
  levels: (q) => ["get_levels", { asset: q.get("asset") ?? "" }],
  setups: (q) => ["get_setups", { which: q.get("which") ?? "live", symbol: q.get("symbol") ?? "" }],
  scorecard: (q) => ["get_scorecard", { days: Number(q.get("days") ?? 90) }],
  tracker: () => ["get_tracker", {}],
};

const out = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, { params }: { params: { tool: string } }) {
  const route = ROUTES[params.tool];
  if (!route) return out({ ok: false, error: "Unknown endpoint. Use /api/v1/today, /levels, /setups, /scorecard or /tracker." }, 404);
  const a = await authKey(bearer(req), "api");
  if (!a.ok) return out({ ok: false, error: a.error }, a.status);
  const [name, input] = route(new URL(req.url).searchParams);
  try {
    return out({ ok: true, data: await runTool({ tier: a.tier, since: a.since }, name, input), note: "Moonbag data. Not financial advice." });
  } catch (e) {
    console.error("[api v1]", e instanceof Error ? e.message : e);
    return out({ ok: false, error: "Unexpected error" }, 500);
  }
}
