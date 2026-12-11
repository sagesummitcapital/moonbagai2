// Ask Moonbag prompt box, at the top of Today above the BTC card (slot reserved by the redesign).
// Server part: reads the plan and today's remaining questions; the box itself is a client component.
import { getMember } from "@/lib/member/member";
import { ASK_LIMITS } from "@/lib/agent/config";
import { usedToday } from "@/lib/agent/usage";
import { AskBox } from "./AskBox";

export async function AgentSlot() {
  const m = await getMember();
  if (!m) return null;
  const perDay = ASK_LIMITS[m.tier][1];
  const left = Math.max(0, perDay - (await usedToday(m.clerk_user_id, "ask").catch(() => 0)));
  const suggestions =
    m.tier === "pro"
      ? ["What's setting up right now?", "Where are BTC's nearest levels?", "How has the system done this month?"]
      : m.tier === "free"
        ? ["Where are BTC's nearest levels?", "Is there a live BTC setup?", "What does the R in the record mean?"]
        : ["How has the system done over 90 days?", "Which strategies are being tested?"];
  return <AskBox tier={m.tier} left={left} perDay={perDay} suggestions={suggestions} />;
}
