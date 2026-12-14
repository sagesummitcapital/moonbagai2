// Account: "Connect your agent" (Pro). Personal keys for Grok / Claude / ChatGPT / scripts, the MCP link,
// and one push webhook for new live setups. Server part reads the member's keys; the forms are client.
import Link from "next/link";
import { getMember } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revokeKey, deleteWebhook } from "../agent-actions";
import { Card, H, More, when } from "./ui";
import { NewKey, WebhookForm, TestWebhook } from "./ConnectForms";

const SITE = "https://www.moonbag.ai";

export async function ConnectCard() {
  const m = await getMember();
  if (!m) return null;
  if (m.tier !== "pro") {
    return (
      <Card>
        <H>Connect your agent</H>
        <p className="text-[14px] text-white/60">Plug Grok, Claude or ChatGPT into Moonbag with a personal MCP link or API key, and get a signed webhook when a new setup goes live. Part of Pro.</p>
        <Link href="/app/account#pro" className="press mt-4 inline-block rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-black hover:bg-white/90">Go Pro</Link>
      </Card>
    );
  }
  const db = supabaseAdmin();
  const [keys, hook] = await Promise.all([
    db.from("member_api_keys").select("id,name,prefix,created_at,last_used_at").eq("member_id", m.clerk_user_id).is("revoked_at", null).order("created_at"),
    db.from("member_webhooks").select("url,created_at,last_sent_at,sent_total").eq("member_id", m.clerk_user_id).maybeSingle(),
  ]);
  const rows = keys.data ?? [];
  const w = hook.data;
  const code = "rounded-lg bg-black px-2 py-1 font-mono text-[12px] text-white/80 break-all";

  return (
    <Card>
      <H>Connect your agent</H>
      <p className="text-[14px] text-white/60">Let Grok, Claude, ChatGPT or your own scripts read your Moonbag levels, setups and record. Read-only, and keys can be revoked any time.</p>

      <div className="mt-5 space-y-2">
        <div className="text-[13px] font-medium text-white/80">Keys</div>
        {rows.length === 0 && <p className="text-[13px] text-white/45">No keys yet.</p>}
        {rows.map((k) => (
          <form key={k.id} action={revokeKey} className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] px-3.5 py-2.5">
            <input type="hidden" name="id" value={k.id} />
            <span className="min-w-0">
              <span className="block truncate text-[14px]">{k.name} <span className="font-mono text-[12px] text-white/40">{k.prefix}…</span></span>
              <span className="block text-[12px] text-white/40">Last used {k.last_used_at ? when(k.last_used_at) : "never"}</span>
            </span>
            <button className="shrink-0 text-[13px] text-white/55 hover:text-red-400">Revoke</button>
          </form>
        ))}
        <NewKey mcpBase={`${SITE}/api/mcp`} />
      </div>

      <More label="How to connect Grok, Claude or ChatGPT" className="mt-5">
        <div className="space-y-3 text-[13px] text-white/65">
          <p><span className="text-white/85">MCP link</span> (Grok custom connector, Claude connectors, ChatGPT apps): add a custom connector with the URL <span className={code}>{SITE}/api/mcp/&lt;your key&gt;</span>. If the app has a header field instead, use <span className={code}>{SITE}/api/mcp</span> with <span className={code}>Authorization: Bearer &lt;your key&gt;</span>.</p>
          <p><span className="text-white/85">API</span> (scripts, Grok tasks): GET <span className={code}>{SITE}/api/v1/today</span>, <span className={code}>/api/v1/levels?asset=BTC</span>, <span className={code}>/api/v1/setups?which=live</span>, <span className={code}>/api/v1/scorecard?days=90</span> with the same Bearer header.</p>
          <p>Limits: 60 calls a minute, 2,000 a day. A link with your key in it works like a password: don&apos;t share it.</p>
        </div>
      </More>

      <div className="mt-6 space-y-2">
        <div className="text-[13px] font-medium text-white/80">Push new setups to a webhook</div>
        {w ? (
          <div className="space-y-2 rounded-2xl border border-white/[0.08] px-3.5 py-3">
            <div className="break-all font-mono text-[12px] text-white/75">{w.url}</div>
            <div className="text-[12px] text-white/40">{w.sent_total} sent · last {w.last_sent_at ? when(w.last_sent_at) : "none yet"}</div>
            <div className="flex flex-wrap items-center gap-3">
              <TestWebhook />
              <form action={deleteWebhook}><button className="text-[13px] text-white/55 hover:text-red-400">Remove</button></form>
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-white/45">Moonbag checks every 5 minutes and posts each new live setup, signed with your secret.</p>
        )}
        <WebhookForm hasOne={Boolean(w)} />
        <More label="Verifying the signature">
          <p className="text-[13px] text-white/60">Each post has <span className={code}>X-Moonbag-Timestamp</span> and <span className={code}>X-Moonbag-Signature: sha256=HMAC_SHA256(secret, timestamp + &quot;.&quot; + body)</span>, plus <span className={code}>Authorization: Bearer &lt;secret&gt;</span> for tools that only check a token.</p>
        </More>
      </div>
    </Card>
  );
}
