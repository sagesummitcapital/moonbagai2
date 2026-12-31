import { redirect } from "next/navigation";
import { Card, PageTitle } from "@/app/app/_components/ui";
import { joinInvite } from "@/lib/evals/actions";
import { getEvalAccess, getGate } from "@/lib/evals/server";
import { Go } from "../../_components/client";

export const dynamic = "force-dynamic";

export default async function JoinPage({ params, searchParams }: { params: { token: string }; searchParams: { e?: string } }) {
  const a = await getEvalAccess();
  if (!a) return null;
  if (a.owner || a.person) redirect("/evals");
  const open = (await getGate()).open;
  return (
    <Card>
      <PageTitle>You&apos;re invited</PageTitle>
      {searchParams.e ? <p className="text-[15px] text-[#ff8798]">This link was already used or has been removed. Ask for a new one.</p>
        : !open ? <p className="text-[15px] text-white/65">This isn&apos;t open yet.</p>
        : <form action={joinInvite}><input type="hidden" name="token" value={params.token} /><p className="mb-4 text-[15px] text-white/65">This link works for one person. Continue only with your own Moonbag login.</p><Go kind="main">Join</Go></form>}
    </Card>
  );
}
