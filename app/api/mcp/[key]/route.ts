// Moonbag MCP link with the member key in the URL, for connector screens that only take a URL
// (e.g. Grok custom connectors). The URL works like a password; members can revoke the key any time.
import { bearer } from "@/lib/agent/keys";
import { handleMcp, mcpGet } from "@/lib/agent/mcp";

export const dynamic = "force-dynamic";

export const POST = (req: Request, { params }: { params: { key: string } }) => handleMcp(req, bearer(req) || params.key);
export const GET = mcpGet;
