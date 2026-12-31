// Private AI link for the prop-eval tool. The key in the URL works like a password; the person can replace it any time.
import { NextResponse } from "next/server";
import { bearer } from "@/lib/agent/keys";
import { handleLink } from "@/lib/evals/mcp";

export const dynamic = "force-dynamic";

export const POST = (req: Request, { params }: { params: { key: string } }) => handleLink(req, bearer(req) || params.key);
export const GET = () => new NextResponse("POST JSON-RPC here.", { status: 405, headers: { Allow: "POST" } });
