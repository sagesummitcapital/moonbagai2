# Moonbag.ai paid-access launch: build spec

Planned 2026-12-11 with Stavros. This is the brief for the build session (Opus).
Work through the phases in order. Each phase ends with a change request for Stavros
to review and push through GitHub Desktop. Never claim a deploy that did not happen.

## 1. Goal

Turn Moonbag from a private desk into a product people pay for.

- Free sign-up, then a paywall: Pro is $49/month or $399/year.
- Traffic comes from X (@SageSummitCap).
- Affiliate links (Breakout, BloFin, TradingView) are built into onboarding and setup cards.
- Design: visually strong, extremely simple flow. A visitor should reach "signed up and
  looking at a live BTC level" in under a minute.

## 2. Decisions already made (do not re-ask)

| Topic | Decision |
|---|---|
| Free tier | BTC live. Every other coin, stock and gold on a 24-hour delay. |
| Pro | Everything live, all markets, alerts, tools. |
| Price | $49/month, $399/year. |
| Founding wave | 100 seats at $49 locked for life. Seat counter reads from the database. Next wave priced higher (price to be set by Stavros before wave 2). |
| Markets | Crypto, stocks and gold all included (see section 6 for what exists today). |
| Alerts | Email and in-app at launch. Telegram only if it is a small add. |
| Payments | Stripe (Stavros has an account). Test mode first. |
| Login | Clerk stays. |

Assumption to confirm with Stavros in the first change request: on the free tier BTC is
fully live in-app (levels, brief and setups), but email alerts are Pro only.

## 3. Hard rules

1. **Do not change `/dashboard`, its data, its logic or the agent API (`/api/moonbag/*`).**
   The owner desk stays private behind `MOONBAG_OWNER_EMAILS`. The member product is a
   separate area.
2. **Nothing personal leaves the desk.** Member pages must never read balances, account
   snapshots, prop accounts, trades, journals, desk journal, X posts, mentor tables,
   BloFin sync tables, or risk settings. Members read only from new member-safe views
   and functions (section 5).
3. **No mentor names anywhere.** Reuse `clean()` from `lib/moonbag/site.ts` on every stored string.
4. **Gating is enforced on the server.** A free user's browser must never receive locked
   data (no CSS blur over real numbers). Delay and locks are applied in the database
   function or server component.
5. **No invented numbers.** Remove the hardcoded ratings board, fake "updated 12s ago"
   stamps and mock scores from the landing page. Every number shown is real and carries
   its last-updated time.
6. **Honest track record** (section 7). No profit promises. Hypothetical or untaken
   setups are labelled as such.
7. **Secrets:** Stavros pastes Stripe and other keys into Vercel himself. Never ask him
   to send keys in chat, never write them to files. Update `.env.example` with names only.
8. Stavros is not technical. Any step he must do (Stripe, Clerk, Vercel) gets a short
   numbered walkthrough, one screen at a time.

## 4. What exists today (audit, 2026-12-11)

- Stack: Next.js 14 (app router), Tailwind, framer-motion, Clerk, Supabase (service-role
  key, server only), Resend, Vercel.
- `middleware.ts` protects `/dashboard(.*)` only. `lib/auth/owner.ts` holds the owner allowlist.
- Landing page (`app/page.tsx` and `app/components/*`) is a waitlist page. `Hero`,
  `LiveRatings` and `OpportunityBoard` use hardcoded mock data. `Beta`, `FAQ`,
  `FinalCTA`, `WaitlistForm` are all waitlist copy. The `waitlist` table has 0 rows.
- The simple site (CR-78) already has five pages backed by one database function each
  (`mb_today`, `v_levels_board`, `mb_setups_page`, `mb_scorecard`, `mb_system_page`).
  These are the model for the member pages, but they include owner data and must not
  be reused directly.
- No Stripe, no plans, no member table.
- **Security:** row-level security is off on `lev_universe`, `rotation_scans`,
  `strategy_doc`, `agents`, `agent_runs`, `x_posts`. Fix in phase 1.

## 5. Architecture

### Routes

| Route | Who | Purpose |
|---|---|---|
| `/` | Public | New landing page |
| `/track-record` | Public | Graded setups, the proof page |
| `/pricing` | Public | Free vs Pro, founding seats left |
| `/sign-up`, `/sign-in` | Public | Clerk |
| `/welcome` | Signed in | Onboarding wizard |
| `/app` | Signed in | Today |
| `/app/levels`, `/app/setups`, `/app/scorecard` | Signed in | Member pages |
| `/app/account` | Signed in | Plan, billing portal, alert settings, referral link |
| `/api/stripe/checkout`, `/api/stripe/portal`, `/api/stripe/webhook` | Server | Billing |
| `/dashboard/*` | Owner only | Unchanged |

Extend `middleware.ts` so `/app(.*)` and `/welcome` require sign-in. Keep the existing
owner check for `/dashboard`.

### New tables (all with row-level security on, service role only)

- `members`: `clerk_user_id` (pk), `email`, `plan` (`free` | `pro`), `status`,
  `stripe_customer_id`, `stripe_subscription_id`, `price_id`, `founding` (bool),
  `current_period_end`, `onboarded_at`, `venue_choice`, `account_size`, `risk_pct`,
  `alert_email` (bool), `referral_code`, `referred_by`, `created_at`.
- `member_alerts`: one row per alert per member (`member_id`, `setup_id`, `kind`,
  `sent_at`, `read_at`) for the in-app inbox and email log.
- `affiliate_links`: `key` (breakout, blofin, tradingview), `url`, `label`, `active`.
  Stavros fills in his codes; nothing hardcoded.
- `affiliate_clicks`: `key`, `member_id` (nullable), `placement`, `at`.
- `stripe_events`: processed event ids, so the webhook is idempotent.

### Member-safe data layer

Create functions that take a `tier` argument and return only shareable fields:

- `pub_today(tier)`: market brief (macro regime and bias, red-folder day), per-asset
  price, nearest levels, and live setups.
- `pub_levels(tier)`: levels board per asset.
- `pub_setups(tier)`: setups with symbol, direction, grade, entry, stop, targets, plan R,
  reasoning, bull and bear case, invalid-if, status, outcome. Exclude sizing, venue
  account details, notes, and anything from `sizing` or prop accounts.
- `pub_scorecard()`: the public track record (section 7). Same for every tier.

Tier rule inside the functions: `pro` gets everything live. `free` gets BTC live and
every other asset as it stood 24 hours ago (levels from the prior day's `mb_levels`
row; setups only once `created_at` is more than 24 hours old). Each delayed item is
returned with a `delayed: true` flag so the page can show "24h delayed: go live with Pro".

One helper, `getMember()`, resolves the Clerk user to a `members` row (creating a free
row on first visit) and is the only place plan checks happen.

### Stripe

- Products: Pro Monthly ($49), Pro Annual ($399), and a Founding Monthly price ($49,
  flagged in metadata) used while fewer than 100 founding seats are taken.
- Stripe Checkout for payment, Customer Portal for cancel and card changes.
- Webhook handles `checkout.session.completed`, `customer.subscription.updated`,
  `customer.subscription.deleted`, `invoice.payment_failed`. Verify the signature.
  The webhook is the only writer of `plan` and `status`.
- Turn on Stripe's failed-payment retries and emails.
- Build and test end to end in test mode. Switching to live keys is the last step of
  phase 6 and is done by Stavros.

## 6. Markets: what is real today

- **Crypto:** full engine. Levels for BTC, ETH, SOL, a top-5 rotation and traded coins.
  Setups across about 18 coins.
- **Gold:** XAU setups already appear in `limit_orders`. No gold row in `mb_levels` yet.
- **Stocks:** a tracked list in `market_symbols` (SPY, QQQ, GLD, SLV, TSLA, NVDA, PLTR,
  AMZN, MSFT, GOOG and others) used for macro context. No levels and no setups.

To include stocks and gold honestly:

1. Launch requirement: extend `mb_levels_refresh` so gold and a starter list of stocks
   and ETFs (SPY, QQQ, GLD, TSLA, NVDA, PLTR, AMZN, MSFT, GOOG) get a levels row using
   the same time-based levels as crypto (monthly open, prior month open and close,
   Monday range, prior day range). Confirm the daily price source for these symbols first.
2. Member pages group assets as Crypto, Stocks, Gold.
3. Stock setups come later, once a stock strategy has passed the existing strategy-lab
   bar (30 trades minimum). Until then the stocks section says "Levels and market read"
   and does not imply trade signals.

## 7. Track record: read this before writing any marketing copy

Resolved, filled setups over the last 90 days (from `limit_orders`):

| Grade | Stopped | Hit target | Break-even | Net R |
|---|---|---|---|---|
| A | 33 (-35.1R) | 14 (+27.8R) | 10 (+0.6R) | about -6.7R |
| A+ | 7 (-7.4R) | 3 (+5.8R) | 1 (0R) | about -1.6R |

Another 340 setups are marked `target_first`: price reached the target without ever
filling the entry. Those are not wins and must not be counted as wins.

What this means for the product:

- Do not sell "winning signals". Sell the system: clear levels every day, a plan for
  each setup (entry, stop, target, invalid-if), risk tools, and a public record where
  every setup is graded, wins and losses alike.
- The public scorecard shows the real numbers, including losing stretches. Radical
  transparency is the differentiator on X, where almost nobody shows losses.
- First task of phase 1: build `pub_scorecard()` and show Stavros the numbers by grade,
  strategy and month before any landing copy is written. If a strategy slice is
  positive with a fair sample, it can be featured by name with its sample size.
- The high `target_first` count suggests entries are too deep. Raise this as a strategy
  change request; a better fill rate improves the product directly.

## 8. Pages and design

Design direction: black, refined, futuristic, consistent with the current desk. One
accent colour. Large type, few words, real numbers. Phone first (traffic from X is
mostly mobile). Collapse detail by default. Use the frontend-design skill for the pass.

### Landing page (`/`)

Replace the waitlist framing with limited founding access.

1. **Hero:** one line on what it is, a live BTC card (real price, nearest level above
   and below, last updated), one button: "Get free access". Under it: "Founding access:
   N of 100 seats left" from the database.
2. **What you get:** three tiles (Levels, Setups, Scorecard), each a real screenshot or
   live component.
3. **Proof:** live strip from `pub_scorecard()` linking to `/track-record`.
4. **Free vs Pro** table with the founding price.
5. **How it works:** three steps (sign up, set your account, get the plan each morning).
6. **FAQ:** rewritten for the paid product (markets covered, what free includes, cancel
   any time, not financial advice, affiliate disclosure).
7. **Final call to action.**

Remove `Beta`, `WaitlistForm`, `/thanks`, mock `LiveRatings` and `OpportunityBoard`.
Keep `/api/waitlist` only if reused for the weekly recap email list.

### Onboarding (`/welcome`), four short steps, each skippable

1. **Where do you trade?** Prop firm (Breakout link), exchange (BloFin link), or
   "already set up". Records `venue_choice`.
2. **Charts:** TradingView link, plus how to see Moonbag levels on a chart.
3. **Your account:** account size and risk per trade (default 1%). Drives the position
   sizer on every setup card.
4. **Alerts:** email on or off, then the Pro offer (founding seats left, monthly or
   annual) with "Continue free" as a clear second option.

Every affiliate link is labelled as an affiliate link and logged in `affiliate_clicks`.

### Member app (`/app`)

- **Today:** market read in three lines, BTC card, live setups, then other assets.
  Free users see delayed items with a small lock and one upgrade button per section,
  not one per row.
- **Levels:** tabs for Crypto, Stocks, Gold.
- **Setups:** entry card per setup (side, entry, stop, targets, R, invalid-if, reasoning).
  Pro adds "size for my account" and the venue link.
- **Scorecard:** same as the public page plus filters.
- **Account:** plan, manage billing, alert settings, referral link.

### Paywall moments (in order of expected conversion)

1. A live non-BTC setup exists right now: "1 live setup on SOL. See it now with Pro."
2. Trying to turn on alerts.
3. Opening the position sizer.
4. End of onboarding.

## 9. Alerts and email

- When a setup goes live, is invalidated, or resolves: write `member_alerts` rows for
  Pro members and send email through Resend. In-app bell with unread count.
- Respect the existing cap of 2 setups sent per 4H candle.
- Free members get one weekly recap email: last week's graded setups and what Pro
  members saw live. This is the main free-to-paid nudge.
- Telegram: only if it can be a single private broadcast channel with a per-member
  invite link issued and revoked by the Stripe webhook. Otherwise leave for later.

## 10. Growth

- **Share cards:** an auto-generated image for each graded setup and a weekly summary
  card, for Stavros to post on X. Losses get cards too.
- **Referrals:** each member gets a link; one free month per paid referral (Stripe
  coupon). Build after launch.
- **Annual nudge:** offered at checkout and again by email at day 30.
- **Measure the funnel:** landing visit, sign-up, onboarded, checkout started, paid,
  cancelled, plus affiliate clicks by placement. A simple owner-only page under
  `/dashboard/system` is enough.

## 11. Legal and trust (needed before launch)

- Rewrite `/terms` and `/privacy` for a paid subscription: billing, cancellation,
  refunds, "educational information, not financial advice", no performance guarantee,
  hypothetical results notice, affiliate disclosure.
- Risk and affiliate disclosure in the footer and on every setup card.
- Recommend Stavros has a lawyer look over the terms and the alert product before the
  live switch. Flag this in the change request; do not block the build on it.

## 12. Build phases

| Phase | Work | Done when |
|---|---|---|
| 1. Foundations | Row-level security fix with policies; `pub_*` functions; scorecard numbers shown to Stavros | Desk still works; no owner data reachable through `pub_*` |
| 2. Members and billing | `members` table, `getMember()`, middleware, Stripe checkout, portal, webhook in test mode | Test card upgrades and cancels a test account correctly |
| 3. Member app | `/app` pages with server-side tiering and paywall moments | Free account receives no live non-BTC data in any response |
| 4. Markets | Gold and starter stock levels | Levels show with timestamps for all three groups |
| 5. Onboarding and affiliates | `/welcome`, affiliate tables and click logging | New sign-up completes in under a minute on a phone |
| 6. Landing and launch | New landing, pricing, track record, terms; alerts and emails; share cards; live Stripe switch | Stavros approves copy; real $49 purchase succeeds and is refunded as a test |

After each phase: list exactly what changed, which files, and which live URL was checked.

## 13. What Stavros needs to provide

1. Affiliate links or codes for Breakout, BloFin and TradingView.
2. Stripe: create the three prices and add the keys and webhook secret in Vercel
   (walkthrough supplied in phase 2).
3. Clerk: turn on public sign-up (walkthrough supplied in phase 2).
4. Confirm the free-tier assumption in section 2.
5. A decision on the wave 2 price before the first 100 seats are gone.
