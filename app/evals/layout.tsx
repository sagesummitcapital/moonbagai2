import Link from "next/link";
import { ClerkProvider, UserButton } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";
import { Logo } from "@/app/components/Logo";
import { getEvalAccess } from "@/lib/evals/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Eval helper", robots: { index: false, follow: false } };

// Private prop-eval tool: the owner and invited family only. Every page and action checks access again.
export default async function EvalsLayout({ children }: { children: React.ReactNode }) {
  const a = await getEvalAccess();
  return (
    <ClerkProvider appearance={clerkAppearance} afterSignOutUrl="/">
      <div className="relative min-h-screen text-white">
        <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-black/85 backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
            <Link href="/evals" aria-label="Eval helper"><Logo size="sm" /></Link>
            <div className="flex items-center gap-4 text-[13px] text-white/55">
              {a?.allowed && <Link href="/evals/connect" className="hover:text-white">Connect AI</Link>}
              {a?.owner && <Link href="/evals/admin" className="hover:text-white">Family</Link>}
              {a?.owner && <Link href="/dashboard/prop" className="hover:text-white">Desk</Link>}
              <UserButton />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-2xl space-y-4 px-4 pb-20 pt-6">{children}</main>
      </div>
    </ClerkProvider>
  );
}
