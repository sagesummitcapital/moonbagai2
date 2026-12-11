import Link from "next/link";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";

export const dynamic = "force-dynamic";
export const metadata = { title: "Welcome — Moonbag", robots: { index: false, follow: false } };

// Onboarding shell: phone first, no navigation to get lost in.
export default function WelcomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider appearance={clerkAppearance} afterSignOutUrl="/">
      <div className="min-h-screen bg-black text-white">
        <header className="mx-auto flex max-w-lg items-center px-4 pt-5">
          <Link href="/app" className="text-[15px] font-semibold tracking-tight">
            moonbag<span className="text-white/40">.ai</span>
          </Link>
        </header>
        <main className="mx-auto max-w-lg px-4 py-6">{children}</main>
      </div>
    </ClerkProvider>
  );
}
