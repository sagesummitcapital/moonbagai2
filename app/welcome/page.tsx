import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// The four-step setup and pricing page that used to live here is gone (CR-175): new members land on Today with live
// BTC, and a two-step quick start sits under it (app/app/_components/StartCard.tsx). Old links still work.
export default function WelcomePage() {
  redirect("/app");
}
