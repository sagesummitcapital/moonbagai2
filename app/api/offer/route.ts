// Public: the live offer for client components (Navbar on static pages). Same numbers the pricing section shows.
import { NextResponse } from "next/server";
import { getOfferSafe } from "@/lib/billing/offer";

export const dynamic = "force-dynamic";

export async function GET() {
  const o = await getOfferSafe();
  return NextResponse.json(
    o ? { freeOpen: o.freeOpen, freeLeft: o.freeLeft, founding: o.founding, foundingLeft: o.foundingLeft, monthly: o.monthly, prices: o.prices } : { freeOpen: true },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
