"use client";
// Client forms for the Connect card: show-once key and webhook secret, and the test button.
import { useState, useTransition } from "react";
import { createKey, saveWebhook, testWebhook } from "../agent-actions";

const input = "w-full rounded-xl border border-white/12 bg-black px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/35 focus:border-white/30 focus:outline-none";
const btn = "shrink-0 rounded-full border border-white/15 px-4 py-2.5 text-[14px] font-medium hover:bg-white/[0.05] disabled:opacity-40";

function ShowOnce({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2 rounded-2xl border border-accent-green/30 bg-accent-green/[0.06] p-3.5">
      <div className="text-[13px] text-white/80">{label} It&apos;s shown once: copy it now.</div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-black px-2.5 py-2 font-mono text-[12px]">{value}</code>
        <button type="button" className={btn} onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</button>
      </div>
      {extra}
    </div>
  );
}

export function NewKey({ mcpBase }: { mcpBase: string }) {
  const [name, setName] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2 pt-1">
      {key && <ShowOnce label="Your new key." value={key} extra={<div className="text-[12px] text-white/55">MCP link: <code className="break-all font-mono">{mcpBase}/{key}</code></div>} />}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setErr(null); start(async () => { const r = await createKey(name); if (r.ok) { setKey(r.value); setName(""); } else setErr(r.error); }); }}>
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name it, e.g. Grok" />
        <button className={btn} disabled={pending}>{pending ? "Creating…" : "New key"}</button>
      </form>
      {err && <p className="text-[13px] text-red-400">{err}</p>}
    </div>
  );
}

export function WebhookForm({ hasOne }: { hasOne: boolean }) {
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      {secret && <ShowOnce label="Your signing secret." value={secret} />}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setErr(null); start(async () => { const r = await saveWebhook(url); if (r.ok) { setSecret(r.value); setUrl(""); } else setErr(r.error); }); }}>
        <input className={input} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-agent.example/hook" />
        <button className={btn} disabled={pending || !url}>{pending ? "Saving…" : hasOne ? "Replace" : "Save"}</button>
      </form>
      {err && <p className="text-[13px] text-red-400">{err}</p>}
    </div>
  );
}

export function TestWebhook() {
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex items-center gap-2">
      <button type="button" className="text-[13px] text-white/70 hover:text-white" disabled={pending} onClick={() => start(async () => setMsg(await testWebhook()))}>
        {pending ? "Sending…" : "Send a test"}
      </button>
      {msg && <span className={`text-[12px] ${msg.ok ? "text-accent-green" : "text-red-400"}`}>{msg.message}</span>}
    </span>
  );
}
