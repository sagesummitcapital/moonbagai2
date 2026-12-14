import { load } from "../../_components/data";
import { DataNotice } from "../../_components/Notice";
import { PageHeader } from "../../_components/ui";
import { requireOwner } from "@/lib/auth/owner";
import { supabaseAdmin } from "@/lib/supabase/admin";
import PropSimulator, { type SimPools } from "./PropSimulator";

export const dynamic = "force-dynamic";

/**
 * Prop eval simulator (CR-147, journal #1604; Stavros 2026-12-13: "i want a prop eval simulator").
 * Monte Carlo over Moonbag's own R-multiples (4-year re-test and forward-graded live signals, plus his real prop
 * trades) through the Breakout rules. Research only: nothing here changes prop rules, sizing or orders.
 */
async function getPools(): Promise<SimPools> {
  const r = await supabaseAdmin().rpc("mb_sim_pools");
  if (r.error) throw new Error(`mb_sim_pools: ${r.error.message}`);
  return r.data as SimPools;
}

export default async function PropSimPage() {
  await requireOwner();
  const { data, error } = await load(getPools);
  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Prop account"
        title="Prop eval simulator"
        sub="Thousands of simulated evaluation attempts using Moonbag's own trade results and the Breakout rules: pass odds, blow-up odds, days to pass, the risk size with the best expected value, and what it costs after fees. Research only — it changes nothing on the live account."
      />
      {error || !data ? <DataNotice error={error ?? "No data"} /> : <PropSimulator pools={data} />}
    </div>
  );
}
