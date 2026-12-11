import Link from "next/link";
import { Logo } from "@/app/components/Logo";
import { ClerkProvider, SignUp } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Get free access — Moonbag", robots: { index: false } };

export default async function SignUpPage() {
  const ready = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  // Already signed in: Clerk's form would render nothing, so send them straight on.
  if (ready && (await auth()).userId) redirect("/welcome");
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-16">
      <Link href="/" aria-label="moonbag.ai home" className="mb-2 transition-opacity hover:opacity-85">
        <Logo />
      </Link>
      <p className="max-w-sm text-center text-[15px] text-white/60">Live BTC levels and setups, free for 30 days. No card needed.</p>
      {ready ? (
        <ClerkProvider appearance={clerkAppearance}>
          <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/welcome" />
        </ClerkProvider>
      ) : (
        <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-white/70">
          Sign-up isn&apos;t switched on yet.
        </div>
      )}
    </main>
  );
}
