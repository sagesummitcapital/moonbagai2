import Link from "next/link";
import { Logo } from "@/app/components/Logo";
import { ClerkProvider, SignUp } from "@clerk/nextjs";
import { clerkAppearance } from "@/app/dashboard/_components/clerkAppearance";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { OFFER_LINE } from "@/app/components/ui";
import { getOfferSafe } from "@/lib/billing/offer";

// Shorter sign-up (website review 2026-12-13): Google or email + password only. First and last name are optional in
// Clerk and pushed the email field and Continue below the fold on phones, so the row is hidden; names can be
// collected later. To remove them at the source too: Clerk dashboard > User & authentication > turn off First and last name.
const appearance = { ...clerkAppearance, elements: { formFieldRow__name: { display: "none" } } };

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign up — Moonbag", robots: { index: false } };

export default async function SignUpPage() {
  const ready = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  // Already signed in: Clerk's form would render nothing, so send them straight on.
  if (ready && (await auth()).userId) redirect("/app");
  const offer = await getOfferSafe();
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-5 px-4 py-10 sm:gap-6 sm:py-16">
      <Link href="/" aria-label="moonbag.ai home" className="mb-2 transition-opacity hover:opacity-85">
        <Logo />
      </Link>
      <p className="max-w-sm text-center text-[15px] text-white/65">
        {offer?.freeOpen === false
          ? `The 100 free spots are taken. Create your account, then choose Pro: $${offer.monthly} a month, cancel any time.`
          : `Free for 30 days: ${OFFER_LINE} After that the track record stays free, live levels and setups lock, and nothing is charged.`}
      </p>
      {ready ? (
        <ClerkProvider appearance={appearance}>
          <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/app" />
        </ClerkProvider>
      ) : (
        <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-white/70">
          Sign-up isn&apos;t switched on yet.
        </div>
      )}
    </main>
  );
}
