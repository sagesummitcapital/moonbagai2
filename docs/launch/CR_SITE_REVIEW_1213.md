# CR: website review fixes (2026-12-13)

From the external review of the public homepage, signup and track record. Releases 1 and 2 plus a first strategy map.

## Release 1
- **Google icon on sign-up.** Clerk loads it from img.clerk.com; when that is blocked the alt text wrapped vertically in the 16px box. `app/globals.css` now serves `/icons/google.svg` from our own origin (content: url), fixes the box size, hides alt text, and paints the same logo as a background fallback. Tested by breaking the image source on the live page: the logo still shows.
- **Shorter sign-up.** First/last name row hidden via Clerk appearance (`formFieldRow__name`), so it is Google or email + password. Optional in Clerk, so nothing breaks. Cleaner still: Clerk dashboard > User & authentication > turn off First and last name.
- **Copy.** "Get BTC free" -> "Start free" (header), "Start free for 30 days" (buttons), with `OFFER_LINE` under each: "BTC levels, setups and 5 AI questions a day. No card required." (track record, contact, sign-up too).
- **Seat counter** removed from the hero. It now sits only in the Pro plan note.
- **Trial and hypothetical wording.** Pricing says what happens after day 30. Results carry a Hypothetical label, R is defined beside them, breakevens and never-filled setups are shown explicitly (the 11 "unexplained" level-limit results were breakevens).

## Release 2
- **Historical replay hero** (`app/components/home/Replay.tsx`, `ReplayChart.tsx`). New DB function `pub_replay()` (migration `20261213160000_pub_replay.sql`, APPLIED): latest finished crypto setup per outcome (target / stop / never filled) with 1h candles and the levels marked at publication. Default = whichever finished most recently. Pause, Replay, Show outcome, step dots; pauses off-screen; reduced motion shows the finished view. Strategy name masked to the public name before render.
- **Results moved up** to section 3, both streams side by side with every outcome category.
- **One-setup tour** (`SetupTour.tsx`): Levels / Setup / Ask / Lab / Scorecard on the same example, chart stays in view, Ask is a labelled sample conversation built from the setup's published numbers with the referenced line highlighted. Agent demo card (Claude, ChatGPT, Grok, Pro).
- **Mobile:** shorter hero, secondary action is a text link, chart visible in the first screen at 390x844, compact bottom "Start free" bar (hidden near replay controls, pricing, final call and while typing).
- **Pricing:** monthly/annual selector with the full charge ($399/yr = $33.25/mo, $189 less than 12 x $49 while founding seats last).

## Release 3 (first cut)
- **Strategy map** (`StrategyMap.tsx`): every lab strategy as a node on the logo's seed-of-life geometry, live centre, testing first ring, retired outside, each selectable with its record. Lab timestamp only, no simulated activity.

## Not done
- Funnel measurement (no analytics installed), headline A/B test, cumulative R chart with drawdowns, Geist font swap (kept Inter per brand rules).
