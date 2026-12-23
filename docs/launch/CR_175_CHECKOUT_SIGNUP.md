# CR-175 — Checkout and signup fixes (built 2026-12-23, website code only)

Source: Grok's fresh-user audit (journal #2136, #2157, #2204). Stavros approved all 7 in the project chat on 2026-12-23. No database change.

| # | Fix | Where |
|---|---|---|
| 1 | Ask Moonbag answers show real bold and bullets (React elements, never HTML; links keep only their text). Prompt asks for under 80 words. | `lib/agent/markdown.ts`, `app/app/_components/Markdown.tsx`, `AskBox.tsx`, `lib/agent/ask.ts` |
| 2 | Stripe Checkout shows the $49 lock vs $99, what's included and cancel any time, beside the Subscribe button. Merchant and product names untouched. | `lib/billing/plan.ts` `checkoutCopy()`, `app/api/stripe/checkout/route.ts` |
| 3 | A level trigger reads "Broke above 45,037", never "Triggered long", with a line naming the live strategy setups on that market. Signals unchanged. | `app/app/_components/ui.tsx`, `app/app/page.tsx`, `app/app/levels/page.tsx` |
| 4 | Position sizing and alerts are locked on Free with an upgrade tooltip and link; the server refuses the save too. | `ProLock.tsx`, `app/app/account/page.tsx`, `app/app/actions.ts` |
| 5 | Plain headline, standby explained, seat counts hidden until half are gone, replay card keeps one height. | `app/page.tsx`, `app/components/home/*` |
| 6 | Sign-up lands on Today with live BTC. A 2-step quick start sits under it and can be hidden. `/welcome` redirects to `/app`. The Account Pro card and landing page share one feature list. | `StartCard.tsx`, `ProOffer.tsx`, `lib/billing/plan.ts`, `app/welcome/`, `app/sign-up/` |
| 7 | Exact end date in the app header and Account, with what stays free and what locks. Same wording on the landing page, sign-up and the expired page. | `lib/billing/plan.ts` `AFTER_TRIAL`, `endDate()`, `Expired.tsx`, `app/app/layout.tsx` |

## Found while building
- **Email alerts and the weekly recap were advertised but nothing sends them** (no code, database job or function reads `members.alert_email`). They are off the plan lists and checkout, and Account says "Coming soon". Pro members do have the webhook alert, which works.
- "Finished setup (72h)" on /dashboard/growth now means the member finished or hid the quick start, so expect it to drop: the old page forced every sign-up through it.
- `getMember()` is now looked up once per page render instead of once per component.

## Checked
Type-check, production build, all tests (new: `tests/cr175.test.ts`), and each page in a browser with sample data. Not checked: a real Stripe checkout, a real sign-up and a real AI answer, because the keys live in Vercel.

## Follow-ups from the live retest (Grok #2231, built 2026-12-23)
Grok passed all 7 on the live site. Its 4 follow-ups were all real:
1. **Bias flip on the wrong side.** The level (43,900) is right; the label was fixed text, "4h close above", even after BTC rallied through it. It now says "4h close below" when price is above the line. Only BTC has a flip line. Fixed in the member app, Ask Moonbag, the member API/MCP, the owner levels board and the text Grok reads (`lib/levelLabels.ts`). The database label itself is unchanged.
2. **Lows above price, highs below it** now say so: "Range low (4h range), now above price".
3. **Top nav** shows "Open app" when signed in (reads Clerk's readable cookie in the browser, so public pages stay cached).
4. **Times** in the member app show in the reader's own time zone with the zone named, each one labelled.

Also corrected: a level trigger is a 4h candle that trades through a level and closes back, so it now reads "Closed back above", not "Broke above".
