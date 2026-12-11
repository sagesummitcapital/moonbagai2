import Link from "next/link";
import { ArrowRight } from "lucide-react";

// Landing-page call to action, replacing the waitlist form now that sign-up is open.
export function SignUpCta({ label = "Get BTC free for 30 days" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <Link
          href="/sign-up"
          className="group inline-flex items-center gap-2 rounded-full bg-accent-gradient px-6 py-3 text-[15px] font-semibold text-black shadow-[0_0_40px_-8px_rgba(62,243,162,0.6)]"
        >
          {label}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/sign-in" className="rounded-full border border-white/12 px-5 py-3 text-[14px] text-white/75 hover:bg-white/[0.05] hover:text-white">
          Log in
        </Link>
      </div>
      <p className="text-[12.5px] text-white/40">No card needed. Pro from $49 a month.</p>
    </div>
  );
}
