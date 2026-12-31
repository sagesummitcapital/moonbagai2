import { notFound, redirect } from "next/navigation";
import { Card, H, PageTitle, when } from "@/app/app/_components/ui";
import { disconnectAi } from "@/lib/evals/actions";
import { getConnection } from "@/lib/evals/connect";
import { getEvalAccess } from "@/lib/evals/server";
import { Go, HookForm, LinkMaker } from "../_components/client";

export const dynamic = "force-dynamic";

// Each person connects their own Grok or other AI: trade alerts out to it, and a read-only link into their own account.
export default async function ConnectAi() {
  const a = await getEvalAccess();
  if (!a?.allowed) notFound();
  if (!a.owner && !a.person?.ack_at) redirect("/evals");
  const c = await getConnection(a.member.clerk_user_id);
  return (
    <>
      <PageTitle sub="It only sees your own account, and it can't place or change anything.">Connect your AI</PageTitle>
      <Card>
        <H right={c?.hook_url ? <span className={`chip ${c.last_error ? "chip-down" : "chip-up"}`}>{c.last_error ? "Not getting through" : "On"}</span> : undefined}>Trade alerts</H>
        <p className="mb-4 text-[14px] leading-relaxed text-white/65">Your AI gets a message when there is an order to place, when to cancel one, when the price reaches your limit, before an order expires, and when a trade looks finished. It checks every 5 minutes.</p>
        <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-[14px] text-white/65">
          <li>In the app where your Grok or other AI runs, make an automation that starts from a webhook (Cursor, Zapier and n8n have this). It gives you an address, and often a key.</li>
          <li>Tell it: &ldquo;When a message arrives, send me its text as a notification, word for word.&rdquo;</li>
          <li>Paste the address and key here.</li>
        </ol>
        <p className="mb-4 text-[13px] text-white/50">No webhooks in your app? Use the private link below and set a repeating task: &ldquo;Check my Moonbag alerts and tell me anything new.&rdquo;</p>
        {c?.hook_url && <p className="mb-3 text-[13px] text-white/50">Sending to {new URL(c.hook_url).host}. {c.last_error ? c.last_error : `Last alert: ${c.last_sent_at ? when(c.last_sent_at) : "none yet"}.`}</p>}
        <HookForm has={Boolean(c?.hook_url)} />
      </Card>
      <Card>
        <H>Ask your AI about your account</H>
        <p className="mb-4 text-[14px] leading-relaxed text-white/65">Add this private link as a custom connector (MCP) in Grok, Claude or ChatGPT. Then ask things like &ldquo;what should I place now?&rdquo; or &ldquo;how much room do I have today?&rdquo;</p>
        {c?.key_hash && <p className="mb-3 text-[13px] text-white/50">You have a link. Last used: {c.last_used_at ? when(c.last_used_at) : "never"}. Replacing it turns the old one off.</p>}
        <LinkMaker has={Boolean(c?.key_hash)} />
      </Card>
      {c && <Card><form action={disconnectAi}><Go kind="quiet">Disconnect my AI</Go></form></Card>}
    </>
  );
}
