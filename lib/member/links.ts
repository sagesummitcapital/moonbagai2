// Partner links (launch spec §5): stored in affiliate_links, never hardcoded. Server only.
// Pages link to /go/<key>?p=<placement>, which logs the click and redirects to the stored URL.
import { supabaseAdmin } from "@/lib/supabase/admin";

export type PartnerKey = "breakout" | "blofin" | "tradingview";
export type PartnerLink = { key: PartnerKey; url: string; label: string; is_affiliate: boolean };

export async function partnerLinks(): Promise<Record<string, PartnerLink>> {
  const r = await supabaseAdmin().from("affiliate_links").select("key,url,label,is_affiliate").eq("active", true);
  if (r.error) return {};
  return Object.fromEntries((r.data as PartnerLink[]).map((l) => [l.key, l]));
}

/** The tracked link for a partner and the place on the page it was shown. */
export const goHref = (key: PartnerKey, placement: string) => `/go/${key}?p=${encodeURIComponent(placement)}`;
