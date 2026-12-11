// Only the emails listed in MOONBAG_OWNER_EMAILS (comma-separated) may open the
// Moonbag app, even if someone else manages to create a Clerk account.
import { currentUser } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";

export function ownerEmails(): string[] {
  return (process.env.MOONBAG_OWNER_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export async function getOwnerAccess() {
  const user = await currentUser();
  // Verified addresses only: Clerk lets a user add an email to their profile before verifying it (audit 2026-12-11).
  const emails = (user?.emailAddresses ?? [])
    .filter((e) => e.verification?.status === "verified")
    .map((e) => e.emailAddress.toLowerCase());
  const allow = ownerEmails();
  const allowlistSet = allow.length > 0;
  // Launch phase 2 (2026-12-11): fail shut. Public sign-up is about to open for members, so an empty
  // MOONBAG_OWNER_EMAILS must lock the desk, not open it to every signed-in member.
  const allowed = Boolean(user) && allowlistSet && emails.some((e) => allow.includes(e));
  return { user, emails, allowed, allowlistSet };
}

/**
 * Owner gate for every /dashboard page (audit 2026-12-11). The layout's check is not enough on its own:
 * Next.js does not re-run a layout on client-side navigation, so each page checks again before loading data.
 */
export async function requireOwner() {
  const access = await getOwnerAccess();
  if (!access.allowed) notFound();
  return access;
}
