import Link from "next/link";
import { Logo } from "@/app/components/Logo";
import { ClerkProvider, SignIn } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — Moonbag", robots: { index: false } };

export default async function SignInPage() {
  const ready = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  // Already signed in: Clerk's form would render nothing, so send them straight on.
  if (ready && (await auth()).userId) redirect("/app");
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-16">
      <Link href="/" aria-label="moonbag.ai home" className="mb-2 transition-opacity hover:opacity-85">
        <Logo />
      </Link>
      {ready ? (
        <ClerkProvider appearance={clerkAppearance}>
          <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/app" />
        </ClerkProvider>
      ) : (
        <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-white/70">
          Login isn&apos;t switched on yet. See the <Link className="text-accent-green underline" href="/setup">setup checklist</Link>.
        </div>
      )}
    </main>
  );
}
