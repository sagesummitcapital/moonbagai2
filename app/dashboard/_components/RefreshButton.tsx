"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { refreshLive } from "../actions";

/** Pull live prices and the latest data now (Stavros, 2026-10-15: "give me a button to refresh data/pull live prices"). */
export default function RefreshButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const failed = !pending && msg === "couldn't refresh";
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          const r = await refreshLive();
          router.refresh();
          window.dispatchEvent(new Event("moonbag:refresh"));
          const t = new Date(r.at).toLocaleTimeString("en-US", { timeZone: "America/Phoenix", hour: "numeric", minute: "2-digit" });
          setMsg(r.ok ? `updated ${t}` : "couldn't refresh");
        } catch {
          setMsg("couldn't refresh");
        } finally {
          setPending(false);
          setTimeout(() => setMsg(null), 4000);
        }
      }}
      className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition disabled:opacity-60 sm:px-3 ${
        failed
          ? "border-rose-400/40 bg-rose-400/[0.08] text-rose-200"
          : "border-white/[0.12] bg-white/[0.03] text-white/85 hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
      }`}
      aria-label="Refresh live prices and data"
      title="Pull live prices and the latest data now"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={pending ? "animate-spin" : ""} aria-hidden>
        <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {/* Phone: the icon alone (the clock beside it shows the new time); a failure is always spelled out. */}
      <span className="hidden whitespace-nowrap sm:inline" aria-live="polite">
        {pending ? "Refreshing…" : msg ?? "Refresh"}
      </span>
      {failed && <span className="whitespace-nowrap sm:hidden">failed</span>}
    </button>
  );
}
