# CR: Hypothetical $10k profit tracker (2026-12-11)

Ask (Stavros): "a profit tracker available for everyone that shows a 10k account progress using the A+ trades that are given after user signs up. use $100 risk per trade"

## What it does
- New member tab **Tracker** (`/app/tracker`), open to free, Pro and expired members, plus a one-line card on Today.
- Starts a hypothetical $10,000 balance on the member's sign-up date (`members.created_at`) and takes every setup graded **A+** (both streams: signal engine and level limits) posted on or after that date.
- Flat $100 risk (1R) per trade, no compounding: $ P&L = outcome R x $100.
- Shows balance, $ and % P&L, equity curve (time on X), closed trades, win rate, biggest drop from a high, open trades, and every closed trade with $ and R. Losses shown like wins.
- Setups that never filled (missed / expired / cancelled) are not trades; counted in "How this is counted".
- Toggle: All A+ setups (default) or BTC only.
- Owner-only `?preview=30` starts the tracker 30 days ago instead of the sign-up date, to see it filled in.

## Tiering
- Closed trades are history and are shown in full to everyone (the public scorecard already shows them).
- Live A+ setups keep entry/stop/target only where the tier sees them live (Pro: all, free: BTC, expired: none). Otherwise the row says "In a trade · details with Pro" and the plan fields are nulled in SQL, never sent to the page.

## Files
- `supabase/migrations/20261211210000_member_tracker.sql` — `pub_tracker(p_tier, p_since)`, service_role only. **Already applied to Supabase.**
- `lib/member/pub.ts` — `pubTracker()` + types (appended).
- `lib/member/tracker.ts` — the $10k / $100 math.
- `app/app/tracker/page.tsx`, `app/app/_components/EquityCurve.tsx` — new.
- `app/app/_components/MemberNav.tsx` — 6th tab. `app/app/page.tsx` — Today card. `app/app/layout.tsx` — comment.

## Checked
- `tsc --noEmit` and `next build` pass. `pub_tracker` has no anon/authenticated execute.
- Data check with a 30-day window: 14 closed A+ trades (9 targets, 5 stops) = +12.6R = +$1,259 on $10k, one open. 8 of the 9 wins closed in one move on Dec 4. No BTC A+ setups in that window.
- Not viewed in a browser (needs a real sign-in on prod).
