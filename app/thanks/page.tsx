import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { PrimaryButton, SecondaryButton } from "../components/ui";

export const metadata: Metadata = {
  title: "You're in — moonbag.ai",
  robots: { index: false },
};

export default function ThanksPage() {
  return (
    <PageShell eyebrow="Welcome" title="You're in." lead="Today's BTC levels and setups are waiting for you.">
      <div className="flex flex-col gap-3 sm:flex-row">
        <PrimaryButton href="/app">Open moonbag.ai</PrimaryButton>
        <SecondaryButton href="/">Back to home</SecondaryButton>
      </div>
    </PageShell>
  );
}
