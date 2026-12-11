// Moonbag MCP link for members (Pro). Key in the header: Authorization: Bearer <member key>.
// For apps that only take a URL, use /api/mcp/<member key> instead.
import { bearer } from "@/lib/agent/keys";
import { handleMcp, mcpGet } from "@/lib/agent/mcp";

export const dynamic = "force-dynamic";

export const POST = (req: Request) => handleMcp(req, bearer(req));
export const GET = mcpGet;
