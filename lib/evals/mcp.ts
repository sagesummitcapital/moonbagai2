// The prop-eval tool's private AI link (MCP over HTTP, stateless). Read-only: three tools, no inputs, one person's account.
// Separate from the member link (lib/agent/mcp.ts): different keys, different data, no Pro plan needed.
import { NextResponse } from "next/server";
import { LINK_TOOLS, authLink, runLinkTool } from "./connect";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
type Rpc = { id?: string | number | null; method?: string; params?: Record<string, unknown> };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function answer(m: Rpc, memberId: string) {
  if (!m || typeof m !== "object" || typeof m.method !== "string") return fail(m?.id, -32600, "Invalid request");
  switch (m.method) {
    case "initialize": {
      const asked = String(m.params?.protocolVersion ?? "");
      return ok(m.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[1], capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "moonbag-evals", title: "Moonbag eval helper", version: "1.0.0" },
        instructions: "Read-only view of one person's own Breakout account and trade suggestions. Use the exact numbers given and never resize an order. " +
          "The person places every trade and records it at https://www.moonbag.ai/evals. Never ask for their Breakout login.",
      });
    }
    case "ping": return ok(m.id, {});
    case "tools/list":
      return ok(m.id, { tools: LINK_TOOLS.map((t) => ({ ...t, inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, openWorldHint: false } })) });
    case "tools/call":
      try {
        return ok(m.id, { content: [{ type: "text", text: JSON.stringify(await runLinkTool(memberId, String(m.params?.name ?? ""))) }], isError: false });
      } catch (e) {
        console.error("evals link:", e instanceof Error ? e.message : e);
        return ok(m.id, { content: [{ type: "text", text: "That couldn't be read right now." }], isError: true });
      }
    default: return fail(m.id, -32601, `Method not found: ${m.method}`);
  }
}

export async function handleLink(req: Request, key: string) {
  const a = await authLink(key);
  if (!a.ok) return reply(fail(null, -32001, a.error), a.status);
  let body: unknown;
  try { body = await req.json(); } catch { return reply(fail(null, -32700, "Parse error"), 400); }
  const batch = Array.isArray(body), out = [];
  for (const m of (batch ? (body as Rpc[]) : [body as Rpc]).slice(0, 10)) if (m?.id !== undefined || typeof m?.method !== "string") out.push(await answer(m, a.memberId));
  if (!out.length) return new NextResponse(null, { status: 202 });
  return reply(batch ? out : out[0]);
}
