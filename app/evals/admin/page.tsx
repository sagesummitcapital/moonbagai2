import { notFound } from "next/navigation";
import { Card, H, PageTitle, when } from "@/app/app/_components/ui";
import { clearPause, revokePerson } from "@/lib/evals/actions";
import { FAMILY_SEATS, getEvalAccess, getGate, type CardDb, type Person, type ProofDb } from "@/lib/evals/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Go, InviteForm } from "../_components/client";

export const dynamic = "force-dynamic";

const usd = (v: number) => `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
type Pause = { strategy_key: string; reason: string; never: boolean; cleared_at: string | null };

// Owner page: see the latest balances and open trades, hand out the two family invites, see which strategies the tool is not using.
export default async function EvalsAdmin() {
  const a = await getEvalAccess();
  if (!a?.owner) notFound();
  const db = supabaseAdmin();
  const [gate, people, proofs, fills, pauses, accts] = await Promise.all([
    getGate(),
    db.from("evals_people").select("*").is("revoked_at", null).order("created_at"),
    db.from("evals_proofs").select("*").order("created_at", { ascending: false }).limit(20),
    db.from("evals_cards").select("*").eq("status", "filled").order("filled_at", { ascending: false }),
    db.from("evals_strategy_pause").select("*").order("strategy_key"),
    db.from("evals_accounts").select("id, member_id"),
  ]);
  for (const r of [people, proofs, fills, pauses, accts]) if (r.error) throw new Error(r.error.message);
  const ppl = (people.data ?? []) as Person[];
  const who = (accountId: number) => {
    const m = (accts.data ?? []).find((x) => x.id === accountId)?.member_id;
    return ppl.find((p) => p.member_id === m)?.label ?? (m === a.member.clerk_user_id ? "You" : "Removed person");
  };
  const active = ((pauses.data ?? []) as Pause[]).filter((p) => p.never || !p.cleared_at);

  return (
    <>
      <PageTitle>Family</PageTitle>
      <Card>
        <H>Latest balances</H>
        {(proofs.data ?? []).length === 0 && <p className="text-[14px] text-white/55">Nothing yet.</p>}
        {((proofs.data ?? []) as ProofDb[]).map((p) => (
          <div key={p.id} className="space-y-1 border-t border-white/[0.07] py-3 first:border-0">
            <p className="text-[14px]"><strong>{who(p.account_id)}</strong> <span className="text-white/50">· {p.kind} · {when(p.created_at)}</span></p>
            <p className="fig text-[17px]">Balance {usd(p.balance)} · Equity {usd(p.equity)}</p>
            {p.warn && <p className="text-[13px] text-[#f5b942]">{p.warn}</p>}
            {p.shot && <a href={`/evals/proof/balance/${p.id}`} target="_blank" className="text-[13px] text-white/60 underline">Screenshot</a>}
          </div>
        ))}
      </Card>
      {(fills.data ?? []).length > 0 && (
        <Card>
          <H>Open trades</H>
          <ul className="divide-y divide-white/[0.06]">
            {((fills.data ?? []) as CardDb[]).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                <span>{who(c.account_id)} · {c.coin} {c.side} · {Number(c.filled_qty ?? c.qty)} (card {Number(c.qty)}){c.bracket_ok ? "" : " · no stop confirmed"}</span>
                {c.fill_shot && <a href={`/evals/proof/fill/${c.id}`} target="_blank" className="text-white/60 underline">Screenshot</a>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <H right={<span className="text-[13px] text-white/45">{ppl.length} of {FAMILY_SEATS}</span>}>Family</H>
        {!gate.open && <p className="mb-3 text-[14px] text-white/60">Invites open by themselves when 10K-2 passes ({gate.passed ? "done" : "not yet"}) and its first payout lands ({gate.paid ? "done" : "not yet"}).</p>}
        {ppl.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-3 border-t border-white/[0.07] py-3 text-[14px]">
            <span>{p.label} <span className="text-white/45">· {p.joined_at ? "joined" : "link not used yet"}</span></span>
            <form action={revokePerson}><input type="hidden" name="id" value={p.id} /><button className="text-white/50 hover:text-white">Remove</button></form>
          </div>
        ))}
        {gate.open && ppl.length < FAMILY_SEATS && <InviteForm />}
      </Card>
      <Card>
        <H>Strategies this tool won&apos;t use</H>
        <p className="mb-3 text-[13px] text-white/50">Only for this tool. The desk is not affected.</p>
        <ul className="divide-y divide-white/[0.06]">
          {active.map((p) => (
            <li key={p.strategy_key} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
              <span>{p.strategy_key} <span className="text-white/45">· {p.reason}</span></span>
              {!p.never && <form action={clearPause} className="w-28 shrink-0"><input type="hidden" name="key" value={p.strategy_key} /><Go kind="quiet">Restart</Go></form>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
