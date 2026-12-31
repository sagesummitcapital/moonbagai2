// Login gate, powered by Clerk.
//   /dashboard/*  private owner desk (owner allowlist checked again in app/dashboard/layout.tsx)
//   /evals/*  private prop-eval tool (owner + invited family; checked again in lib/evals/server.ts)
//   /app/*, /welcome  member area (launch phase 2): any signed-in member; plan checks live in getMember()
// The public landing page, waitlist, the Stripe webhook and the Claude/Grok API (/api/moonbag/*,
// protected by its own API keys) are NOT gated here.
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

const isPrivate = createRouteMatcher(["/dashboard(.*)", "/app(.*)", "/welcome(.*)", "/evals(.*)"]);

const withClerk = clerkMiddleware(async (auth, req) => {
  if (!isPrivate(req)) return;
  const { userId } = await auth();
  if (!userId) {
    const url = new URL("/sign-in", req.url);
    url.searchParams.set("redirect_url", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
});

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  const clerkReady = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  );
  // Until Clerk keys are added, keep the private areas closed and point to the setup checklist.
  if (!clerkReady) {
    if (isPrivate(req)) return NextResponse.redirect(new URL("/setup", req.url));
    return NextResponse.next();
  }
  return withClerk(req, ev);
}

export const config = {
  // Clerk must run on every route that reads the signed-in user, including the checkout and portal APIs.
  matcher: [
    "/dashboard/:path*", "/app/:path*", "/welcome/:path*", "/evals/:path*",
    "/sign-in/:path*", "/sign-up/:path*",
    "/api/stripe/checkout", "/api/stripe/portal",
    "/go/:path*", // public partner-link redirect; Clerk runs only so the click can carry the member id
  ],
};
