"use client";
import { useState, useTransition } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { createInvite, makeLink, readScreenshot, saveHook, testHook, type Made } from "@/lib/evals/actions";
import { PLANS, findPlan, type PlanKey } from "@/lib/evals/engine";

const MAX_W = 1400;
const field = "mt-1 w-full rounded-2xl border border-white/12 bg-black px-4 py-3 text-[15px] text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none";

/** Shrinks a screenshot in the browser before it is sent, so phone screenshots stay under the upload limit. */
async function shrink(file: File): Promise<File> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, MAX_W / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  if (!blob) throw new Error("no image");
  return new File([blob], "shot.jpg", { type: "image/jpeg" });
}

export function Shot({ label = "Screenshot from Breakout", onReady }: { label?: string; onReady?: (file: File) => Promise<string> }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <label className="block text-[13px] text-white/60">
      {label} (optional)
      <input type="file" name="shot" accept="image/*"
        onChange={async (e) => {
          const el = e.currentTarget, f = el.files?.[0];
          if (!f) return setMsg(null);
          setMsg("Reading…");
          el.setCustomValidity("Still reading the screenshot. Try again in a second."); // the full-size original must not be sent
          try {
            const dt = new DataTransfer();
            dt.items.add(await shrink(f));
            el.files = dt.files;
            if (onReady) { setMsg("Reading the numbers…"); setMsg(await onReady(dt.files[0])); }
            else setMsg("Ready to send");
            el.setCustomValidity("");
          } catch {
            el.setCustomValidity("");
            el.value = "";
            setMsg("That file couldn't be read. Try a PNG or JPG screenshot.");
          }
        }}
        className="mt-1 block w-full rounded-2xl border border-white/12 bg-black px-3 py-2.5 text-[14px] text-white/70 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-white" />
      {msg && <span className="mt-1 block text-[12px] text-white/45">{msg}</span>}
    </label>
  );
}

/** Balance by screenshot or by typing. A screenshot fills the boxes in; the person checks them and sends. */
export function BalanceFields({ sure, tradeOpen }: { sure: boolean; tradeOpen: boolean }) {
  const [balance, setBalance] = useState(""), [equity, setEquity] = useState("");
  return (
    <>
      <Shot label="Screenshot of the Breakout dashboard" onReady={async (f) => {
        const form = new FormData();
        form.set("shot", f);
        setBalance(""); setEquity(""); // never leave older numbers beside a new screenshot
        const r = await readScreenshot(form);
        if (!r.ok) return r.error;
        setBalance(r.balance.toFixed(2)); setEquity(r.equity == null ? "" : r.equity.toFixed(2));
        return "Filled in below. Check the numbers match your screenshot.";
      }} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-[13px] text-white/60">Balance now<input name="balance" inputMode="decimal" required value={balance} onChange={(e) => setBalance(e.target.value)} className={field} /></label>
        <label className="block text-[13px] text-white/60">Equity now{!tradeOpen && " (optional)"}<input name="equity" inputMode="decimal" required={tradeOpen} value={equity} onChange={(e) => setEquity(e.target.value)} className={field} /></label>
      </div>
      {sure && <label className="flex items-start gap-3 text-[14px] text-[#ff8798]"><input type="checkbox" name="sure" className="mt-1" /> These numbers are right and the account hit a limit</label>}
    </>
  );
}

const KINDS: [PlanKey, string, string][] = [["classic", "Classic", "Most room for losses"], ["pro", "Pro", "Middle price, higher target"], ["turbo", "Turbo", "Cheapest, least room"]];
const usd0 = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const pick = (on: boolean) => `press rounded-2xl border px-3 py-3 text-left ${on ? "border-accent-green bg-accent-green/10" : "border-white/12 hover:border-white/30"}`;

/** Account type and size, with that plan's own limits shown before it is added. */
export function PlanPicker() {
  const [kind, setKind] = useState<PlanKey>("classic"), [size, setSize] = useState(10_000), [split, setSplit] = useState("80"), [fee, setFee] = useState<string | null>(null);
  const p = findPlan(kind, size)!, price = split === "90" ? p.price * 1.2 : p.price;
  const sizes = PLANS.filter((x) => x.key === kind).map((x) => x.size);
  return (
    <>
      <input type="hidden" name="plan" value={kind} /><input type="hidden" name="size" value={size} />
      <fieldset><legend className="mb-2 text-[13px] text-white/60">Account type</legend>
        <div className="grid grid-cols-3 gap-2">{KINDS.map(([k, name, sub]) => (
          <button key={k} type="button" aria-pressed={kind === k} className={pick(kind === k)} onClick={() => { setKind(k); setFee(null); if (!findPlan(k, size)) setSize(100_000); }}>
            <span className="block text-[15px] font-semibold">{name}</span><span className="block text-[12px] text-white/50">{sub}</span>
          </button>))}</div>
      </fieldset>
      <fieldset><legend className="mb-2 text-[13px] text-white/60">Account size</legend>
        <div className="grid grid-cols-3 gap-2">{sizes.map((x) => (
          <button key={x} type="button" aria-pressed={size === x} className={`${pick(size === x)} fig text-center`} onClick={() => { setSize(x); setFee(null); }}>${x / 1000}K</button>))}</div>
      </fieldset>
      <dl className="divide-y divide-white/[0.06] text-[14px]">
        {([["Price on Breakout", usd0(p.price)], ["Target", `${usd0(size * (1 + p.targetPct / 100))} (+${p.targetPct}%)`],
          ["Most you can lose in a day", `${p.dailyPct}% (${usd0((size * p.dailyPct) / 100)} on day one)`], ["Most you can lose in total", `${p.maxDdPct}% (${usd0((size * p.maxDdPct) / 100)})`]] as const).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-white/50">{k}</dt><dd className="fig text-right">{v}</dd></div>))}
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-[13px] text-white/60">Your share of profit<select name="split" value={split} onChange={(e) => { setSplit(e.target.value); setFee(null); }} className={field}><option value="80">80%</option><option value="90">90% (paid add-on)</option></select></label>
        <label className="block text-[13px] text-white/60">Fee you paid<input name="fee" inputMode="decimal" value={fee ?? String(Math.round(price))} onChange={(e) => setFee(e.target.value)} className={field} /></label>
      </div>
    </>
  );
}

const Said = ({ r }: { r: Made }) => (
  <>{r.error && <p role="status" className="text-[13px] text-[#ff8798]">{r.error}</p>}{r.done && <p role="status" className="text-[13px] text-accent-green">{r.done}</p>}</>
);

export function LinkMaker({ has }: { has: boolean }) {
  const [r, setR] = useState<Made>({}), [copied, setCopied] = useState(false), [busy, start] = useTransition();
  return (
    <div className="space-y-3">
      {r.value && (
        <div className="space-y-3 rounded-2xl bg-black/40 p-4">
          <p className="text-[13px] text-white/70">Copy this now. It is shown once and works like a password.</p>
          <p className="fig break-all text-[13px]">{r.value}</p>
          <button type="button" className="rounded-full border border-white/15 px-4 py-2 text-[14px]" onClick={() => navigator.clipboard.writeText(r.value!).then(() => setCopied(true))}>{copied ? "Copied" : "Copy link"}</button>
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => start(async () => { setCopied(false); setR(await makeLink()); })} className="press w-full rounded-full bg-white px-5 py-3 text-[15px] font-semibold text-black disabled:opacity-50">{busy ? "Making…" : has || r.value ? "Replace my link" : "Make my link"}</button>
      <Said r={r} />
    </div>
  );
}

export function HookForm({ has }: { has: boolean }) {
  const [r, run] = useFormState(saveHook, {}), [t, setT] = useState<Made | null>(null), [busy, start] = useTransition();
  return (
    <form action={(f) => { setT(null); run(f); }} className="space-y-3">
      <label className="block text-[13px] text-white/60">Webhook address from your AI<input name="url" type="url" required placeholder="https://" className={field} /></label>
      <label className="block text-[13px] text-white/60">Its key, if it gave you one<input name="key" type="password" autoComplete="off" className={field} /></label>
      <Go>{has ? "Replace and send a test" : "Save and send a test"}</Go>
      {has && <button type="button" disabled={busy} onClick={() => start(async () => setT(await testHook()))} className="w-full py-1 text-[14px] text-white/60 hover:text-white">{busy ? "Sending…" : "Send another test"}</button>}
      <Said r={t ?? r} />
    </form>
  );
}

export function Go({ children, kind = "plain" }: { children: React.ReactNode; kind?: "main" | "plain" | "quiet" }) {
  const { pending } = useFormStatus();
  const look = kind === "main" ? "bg-accent-gradient text-black" : kind === "plain" ? "bg-white text-black hover:bg-white/90" : "border border-white/15 text-white/80 hover:border-white/30";
  return (
    <button disabled={pending} className={`press w-full rounded-full px-5 py-3 text-[15px] font-semibold disabled:opacity-50 ${look}`}>
      {pending ? "Saving…" : children}
    </button>
  );
}

export function InviteForm() {
  const [r, run] = useFormState(createInvite, {});
  return (
    <form action={run} className="space-y-3">
      <input name="label" required maxLength={40} placeholder="Name, for your own reference" className="w-full rounded-2xl border border-white/12 bg-black px-4 py-3 text-[15px] text-white placeholder:text-white/30" />
      <Go>Make invite link</Go>
      {r.error && <p className="text-[13px] text-[#ff8798]">{r.error}</p>}
      {r.link && (
        <div className="rounded-2xl bg-black/40 p-4 text-[13px] text-white/70">
          <p className="mb-2">Copy this now. It is shown once and works for one person. They sign up at moonbag.ai first, then open it.</p>
          <p className="fig break-all text-white">{r.link}</p>
        </div>
      )}
    </form>
  );
}
