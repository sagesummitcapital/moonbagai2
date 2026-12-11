// Minimal MCP server (Streamable HTTP, stateless, JSON responses) for members' outside agents. Server only.
// Methods: initialize, ping, tools/list, tools/call (+ notifications, acknowledged with 202).
// Tools are the same read-only member tools as Ask Moonbag (lib/agent/data.ts), at the key owner's tier.
import { NextResponse } from "next/server";
import { authKey } from "./keys";
import { runTool, toolsFor } from "./data";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handleMcp(req: Request, key: string) {
  const a = await authKey(key, "mcp");
  if (!a.ok) return reply(fail(null, -32001, a.error), a.status);

  let body: unknown;
  try { body = await req.json(); } catch { return reply(fail(null, -32700, "Parse error"), 400); }
  const batch = Array.isArray(body);
  const msgs = (batch ? (body as unknown[]) : [body]).slice(0, 10) as Rpc[];

  const results = [];
  for (const m of msgs) {
    if (!m || typeof m !== "object" || typeof m.method !== "string") { results.push(fail(m?.id, -32600, "Invalid request")); continue; }
    if (m.id === undefined) continue; // notification
    const p = m.params ?? {};
    switch (m.method) {
      case "initialize": {
        const asked = String(p.protocolVersion ?? "");
        results.push(ok(m.id, {
          protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[1],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "moonbag", title: "Moonbag", version: "1.0.0" },
          instructions: "Read-only Moonbag data: levels, graded setups, the market brief and the public track record. " +
            "Always quote the as_of time. Moonbag data is not financial advice.",
        }));
        break;
      }
      case "ping":
        results.push(ok(m.id, {}));
        break;
      case "tools/list":
        results.push(ok(m.id, {
          tools: toolsFor(a.tier).map((t) => ({ name: t.name, description: t.description, inputSchema: t.input_schema, annotations: { readOnlyHint: true, openWorldHint: false } })),
        }));
        break;
      case "tools/call": {
        const name = String(p.name ?? "");
        const args = p.arguments && typeof p.arguments === "object" && !Array.isArray(p.arguments) ? (p.arguments as Record<string, unknown>) : {};
        try {
          const data = await runTool({ tier: a.tier, since: a.since }, name, args);
          results.push(ok(m.id, { content: [{ type: "text", text: JSON.stringify(data) }], isError: false }));
        } catch (e) {
          results.push(ok(m.id, { content: [{ type: "text", text: e instanceof Error ? e.message : "Tool failed" }], isError: true }));
        }
        break;
      }
      default:
        results.push(fail(m.id, -32601, `Method not found: ${m.method}`));
    }
  }
  if (results.length === 0) return new NextResponse(null, { status: 202 });
  return reply(batch ? results : results[0]);
}

export const mcpGet = () => new NextResponse("Moonbag MCP: POST JSON-RPC here. Streaming over GET is not offered.", { status: 405, headers: { Allow: "POST" } });
