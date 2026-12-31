import { BUCKET, getAccount, getEvalAccess } from "@/lib/evals/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** A stored screenshot, for the owner or the person who sent it. The bucket itself is private. */
export async function GET(_req: Request, { params }: { params: { kind: string; id: string } }) {
  const none = () => new Response("Not found", { status: 404 });
  const a = await getEvalAccess(), id = Number(params.id);
  if (!a?.allowed || !Number.isInteger(id) || !["balance", "fill"].includes(params.kind)) return none();
  const db = supabaseAdmin();
  const r = params.kind === "balance"
    ? await db.from("evals_proofs").select("account_id, path:shot").eq("id", id).maybeSingle()
    : await db.from("evals_cards").select("account_id, path:fill_shot").eq("id", id).maybeSingle();
  if (!r.data?.path) return none();
  if (!a.owner && (await getAccount(a.member.clerk_user_id))?.id !== r.data.account_id) return none();
  const f = await db.storage.from(BUCKET).download(r.data.path as string);
  if (f.error || !f.data) return none();
  return new Response(f.data, { headers: { "Content-Type": f.data.type || "image/jpeg", "Cache-Control": "private, no-store" } });
}
