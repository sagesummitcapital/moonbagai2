import Link from "next/link";
import { Lock } from "lucide-react";

/**
 * A Pro control shown to members who don't have it (CR-175): visible, greyed out and not editable, with the reason
 * on hover or keyboard focus and a plain upgrade link. The server actions check the plan too.
 */
export function ProLock({ id, tip, children }: { id: string; tip: string; children: React.ReactNode }) {
  return (
    <div className="group relative" tabIndex={0} role="group" aria-label="Part of Pro" aria-describedby={id}>
      <fieldset disabled className="pointer-events-none select-none opacity-40">{children}</fieldset>
      <div id={id} role="tooltip"
        className="pointer-events-none absolute left-1/2 top-0 z-10 w-max max-w-[260px] -translate-x-1/2 -translate-y-full rounded-xl border border-white/15 bg-black px-3 py-2 text-[12.5px] text-white/85 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus:opacity-100">
        {tip}
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[13px] text-white/60">
        <Lock className="h-3.5 w-3.5" aria-hidden /> Part of Pro.
        <Link href="/app/account#pro" className="font-medium text-white underline decoration-white/30 underline-offset-2 hover:decoration-white">Unlock it</Link>
      </div>
    </div>
  );
}
