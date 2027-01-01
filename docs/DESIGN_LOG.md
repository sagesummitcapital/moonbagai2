# Moonbag design log

The weekly design pass reads this file first. It lists each pass, Stavros's reactions to it, and his requests for the next pass.

## PRIORITY for the next pass — Stavros, 2026-10-18

"any A+ moonbag limit setups for btc eth sol or top 5 ... on site during next weekly update make sure its prominent"

- **What to build:** a prominent "A+ setups" strip at the top of the leverage desk, also mirrored on /dashboard. It shows every working A+ Moonbag limit setup for BTC, ETH, SOL and the rotation top 5: coin, side, limit, SL, TP1 and TP2, plus the data time.
  - TP1 is 2R (take 70%, then stop to entry).
  - TP2 is the runner.
- **When there are no A+ setups,** show one quiet line: "No A+ setups right now".
- **Data:** the setups come from limit_orders where grade = 'A+' and status = 'working' (setup_id woods_limit / limit_sweep / fib_75).
  - Use the loaders already on the page. If none exposes these rows, list the gap here so Claude can add it. Data and loader changes are outside the design pass.
- **Context:** from 2026-10-18, every A+ setup secures 2R at TP1 (TP1 = exactly 2R and the level becomes the runner). Show both targets clearly.
  - Stavros: "if i put tp at 2r i would have secured, i think you were shooting for 5r? runners are great but if we can shoot to secure 2r+ on all A+ limit setups - that would be great"

## PRIORITY — Stavros, 2026-11-09 (replaces the 10/18 priority above once done)

"Design wise, i want this to be as refined and futuristic as possible. this is the future of ai and trading - lets own this lane. 72 hour review here as well."
"We should be printing cash together, that is your main mission, anything else that doesnt work towards that is noise to me."

- **Direction:** a calm, precise, near-black instrument panel — the feel of a trading terminal built by a design studio, not a dashboard template. One accent (the existing green) used sparingly for money and "act now"; cyan for information; rose for loss/short; amber for caution. Thin 1px hairlines, generous spacing, mono numerals, real hierarchy: one hero number per page. Motion only where it carries meaning (a live price tick, a stale-data pulse). No decoration that isn't data.
- **Order of work:** (1) Command page — the 3-second read: today's BloFin result, prop room, what needs him now. (2) Leverage desk — one clear "what to do" zone, everything else one tap away. (3) Prop page. (4) A shared look for every ticket (the phone alert, the A+ card and the open-trade tile should read as the same object). (5) The rest.
- **Rules that stay:** every hard rule in the design-pass prompt; timestamps and stale warnings always visible; no copy buttons; nothing removed from a trade ticket; 375px phone; 40px taps. The tool is his: no mentor names in labels (use "Sweep machine", "Level map", "RSI bot", "macro read").
- **Cadence:** every 3 days from 11/9. Each pass: one theme, 3–8 finished improvements, log it here.

## Passes

## 2026-10-25 — A+ setups first (leverage desk)
- New "A+ setups" strip at the very top of the leverage desk: every working A+ limit on BTC/ETH/SOL + rotation top 5, one BloFin-style ticket each (limit, stop with % away, TP1 take 70% then stop to entry, TP2 runner, R:R, setup name, who placed it, cancel-by time, invalid-if, reasoning). No copy buttons.
- Each A+ ticket shows full inputs: size / leverage / margin / risk from the row, or the page's existing size / leverage / margin / risk / liquidation estimate when unsized.
- Data time always on the strip: header stamp (newest row), per-ticket "setup · updated" stamp, repeats the stale-market-data warning when the BloFin feed is red, amber line if the limit orders failed to load.
- Quiet state: one line, "No A+ setups right now".
- Paper A+ limits follow the same rule as "Needs you now" — muted while the paper limit record is negative, with a one-line count of how many were muted.
- "Needs you now": no longer repeats paper A+ limits already in the strip (badge still counts all), cards gained TP2 + data stamp, 2-up on phones.
- Open limits table: added TP2 column and a grade badge (A+/A/B) next to each coin.
- Files: app/dashboard/_components/APlusStrip.tsx (new), app/dashboard/leverage/page.tsx, app/dashboard/_components/Attention.tsx, app/dashboard/_components/Board.tsx
- Data gap (for Claude, outside the design pass): /dashboard can't mirror the strip yet — it doesn't call getLimits() or getBoard(). Add those loaders there, then drop in <APlusStrip rows={aplusRows(limits.open, board?.movers.map(r => r.asset))} .../>.
- Not shown on purpose: per-target quantities on the strip — limitInputs splits 50/50 while the 2026-10-18 rule is 70/30; the "Trade inputs" expander still shows them. Worth aligning limitInputs to 70/30 (lib change, outside design pass).
- Live site asked for a sign-in in the Claude browser, so this pass was reviewed from code only. npm registry was blocked in the sandbox, so the typecheck used shim types (no new errors vs baseline), not a full next build.
- Stavros's reaction: (pending)

## 2026-11-01 — Open trades first (leverage desk)
- Stale-market-data warning (red flag) now sits at the very top of "Needs you now", above the open-trade tiles, so it can't fall below the fold on a phone.
- Open-trade tile header reads like the A+/Woods tickets: big coin, ▲ LONG / ▼ SHORT in green/rose, leverage, risk-free / pending badges, plan R:R.
- Price rail gained a "+1R" mark (one original risk past entry — where the stop goes to entry), beside stop / entry / TP / live price.
- Live "how far" line under the rail: % from the live price to the stop and to TP1.
- Trade facts split into two labelled rows: LEVELS (Stop — "moved, was X" when moved — Entry, +1R, TP1, TP2, TP3 if any, each with its R) and POSITION (Size, Lev · margin, Liq ≈ with "beyond 1.25× stop / too close", Open for). Nothing removed.
- Trade tile footer adds "record <time>" (when the trade row was last updated).
- Your own resting BloFin limits show as BloFin-style tickets at the top of "Open limits" (limit, stop, TP1 · R:R, TP2 runner, size·lev, margin, risk, cancel-by, live price + distance to limit, invalid-if, touched time, order-updated stamp, id). Full table with paper rows unchanged below.
- Woods machine on a quiet day (all sides blocked, no trigger): Macro / divergence-combo / market-context banners fold behind one tap; anchor, weekly bias, feed stamps and stale warning stay visible. Fold toggles are 40px tap targets.
- Files: app/dashboard/_components/Attention.tsx, app/dashboard/_components/LivePrice.tsx, app/dashboard/_components/WoodsMachine.tsx, app/dashboard/leverage/page.tsx
- Note: since the 2026-10-30 edit, leverage/page.tsx no longer mounts APlusStrip.tsx — A+ cards show only inside "Needs you now". Left as is (not re-wired). If you want the strip back on top, say so.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry blocked in the sandbox, so typecheck used shim types: no new errors vs baseline. 233 changed lines.
- Stavros's reaction: (pending)

## 2026-11-08 — Quiet hours: honest clocks, calm desk (leverage desk)
- Per-coin data clocks (BTC, ETH, SOL) under the "data" badge in the leverage desk header: bar time, age, green/rose from the feed's own ok/fresh flags, so a red page says which coin is behind.
- The same clocks sit right under the red "Market data is stale" alarm in "Needs you now".
- Woods machine on a quiet day leads with a "Nothing to place" status tile and the scan time; the how-it-works sentence moved to the footnote.
- Every Woods ticket has its own footer clocks: the coin's bar feed, the bar the scan read, and scan time. The stale banner lists the per-coin clocks too.
- "Needs you now" says it in one line when only the open trade is there: nothing else needs you, next hourly check at :25.
- A plan that isn't today's (weekends, evenings) folds to one line with its date, bias and the "not today's"/red-folder badges. Nothing inside was removed; one tap opens it. Today's plan is unchanged.
- Phone tap targets: the shared Expander header, "risk rules & milestone ladder" and "by account" are now 40px taps, no visual height change.
- Files: app/dashboard/_components/FeedStamps.tsx (new), app/dashboard/_components/Attention.tsx, app/dashboard/_components/WoodsMachine.tsx, app/dashboard/_components/OpenPlan.tsx, app/dashboard/_components/ui.tsx, app/dashboard/leverage/page.tsx
- Notes: the per-coin chips show the bar's own time (bar open, same as the Board's "bar" stamp); the page badge shows bar close, so they can read 15 min apart. Page-wide verdict is still feedHealth(), unchanged. APlusStrip still unmounted, awaiting Stavros.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry blocked in the sandbox, so typecheck used shim types: no new errors vs baseline. 154 changed lines.
- Stavros's reaction: (pending)

## 2026-11-09 — Full-project audit (Claude in Cowork, at Stavros's request: "find everything that's broken, inconsistent, inefficient ... also make improvements to UI/UX")
Not a weekly design pass, but it touched the dashboard, so future passes should keep these:
- Command strip: money first. Today's BloFin result is the biggest number; the prop account has its own tile (balance, room today, room to floor, snapshot time); environment chips moved below; "red-folder" now reads "big-news day (red folder)".
- Leverage desk: restored what an earlier Claude edit had dropped — TP2 and the data time on A+ cards, and the TP2 column, grade badge and "Updated" time on Open limits. Copy now says the true schedule (Desk Lead every hour, Woods machine every 15 minutes); "late" means no run for 3 hours. The page's seven loaders now run together (faster open).
- Prop page: snapshot time on the balance tile; trades and daily log directly under the four tiles; rules, sizing, notes and Grok's instructions fold away; side badges and signed R like the rest of the site; stepper stacks on phones.
- Prop trades no longer leak into the Tracker's long-term tab or the Performance totals (real money only); Positions and the P&L calendar know the prop venue.
- Phone: "as of" time visible; nav tabs, sub-tabs, Refresh, "Open →" links and calendar toggles are 40px taps; Range board prices wrap 2-up instead of overlapping.
- Consistency: range low is green and range high is rose everywhere (Morning brief had them reversed); plain-English labels for SFP / 4H div / 1H trig / O/N / HTF / g4; null guards on gauge, mentors, entropy, board.
- Removed dead CSS (glass, conic-border, accent-underline, bg-dots, mask-bottom-fade, animated gradient) — nothing used it.
- Still unmounted, awaiting Stavros: APlusStrip.tsx. Unused: CopyButton.tsx (he banned copy buttons) — both can be deleted from the folder.
- Reviewed from code only (no npm in the sandbox; typecheck against the shim baseline shows no new errors).

## 2026-11-10 — Command page: the 3-second read
- Today's BloFin result is the one hero number: about twice the size of anything else on the page (40px phone, up to 56px desktop), with a thin green/rose/grey bar beside it for up/down/flat.
- Month, prop, on-plan and discipline became one instrument row next to the hero, split by hairlines instead of four boxes. Same numbers, same links.
- Prop room reads as numbers: "room today", "to floor" and "to pass" on their own lines under the balance; whichever has run out turns rose. Snapshot time stays underneath.
- "Right now" card is titled "Needs you now" or "Nothing needs you". A small green dot pulses only when a trade is open or a desk alert is live. The all-clear sentence is shorter and quieter; coin names on the tiles are a bit larger.
- Data age row is a full 40px tap with a green/amber dot ("all feeds on time" / "N late"). It still opens by itself when anything is late.
- Green means one thing on the page: the Leverage book card no longer turns green alongside "Needs you now". The three book balances and the market bias drop from 26px to 20px so they sit below the hero.
- Retail / News / Weekend chips are hairline chips with no fill unless they are an amber warning, in the strip's footer.
- Headline numbers use an instrument style (fixed-width digits, slashed zero, new `.fig` class). A red (stale) data stamp's dot now pulses gently — site-wide, since it lives in the shared stamp; off under reduced-motion.
- Files: app/dashboard/_components/Command.tsx, app/dashboard/_components/RightNow.tsx, app/dashboard/_components/ui.tsx, app/dashboard/page.tsx, app/globals.css
- Notes: nothing removed (every field, stamp, link and warning condition kept); no loader, query or formula touched. tailwind.config.js decorative tokens left in place. APlusStrip still unmounted, awaiting Stavros.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry blocked in the sandbox, so typecheck used tsc 7 with shim types: no new errors vs baseline. ~141 changed lines.
- Stavros's reaction: (pending)

## 2026-11-16 — Leverage desk: the 3-second status read, and one ticket look
- "Needs you now" opens with a one-line verdict in large type: whichever of these is true first: "Data is stale — don't trade", "N open trade — manage it", "limit touched — check BloFin", "Sweep trigger — ticket ready", "N A+ setups ready to place", or "Nothing to place — stand down". A thin coloured bar and dot (rose / green / amber / grey) sit beside it. The dot pulses only for stale data or an open trade. Display only: it names a state the page already shows and decides nothing.
- Four instrument numbers under the verdict replace the two small grey badges: In the market (count + open risk), Ready to place (A+ count, Sweep machine "X of Y sides tradable" + scan time), Resting limits (yours, or "touched — filled?"), Day stop 2% in dollars (same figure the account card prints).
- One ticket look: the open-trade tile, A+ card, Sweep-machine ticket and resting-limit ticket share a header (COIN ▲ LONG, badges, R:R on the right), hairline fields with instrument numerals, labelled ORDER / LEVELS / POSITION rows and a footer for clocks and ids. These are the new shared Ticket parts in ui.tsx. The Tracker's open leverage trades pick this up too, since they use the same tile.
- Your own resting BloFin limits show as tickets at the top of "Open limits" again (logged 11/1, then lost from the page). Each ticket has limit, stop, TP1 with R, TP2 runner, size, leverage, margin, risk, "Cancel if", the order-updated stamp, cancel-by, touched time and id. A touched one turns amber. Unsized rows show the page's suggested inputs, marked "suggested — see Trade inputs". The full table with paper rows is unchanged below.
- A+ card reads like an order form: "Buy limit / Sell limit", "Stop loss", plan R:R in the header, data stamp leading the footer.
- Mentor names out of visible copy: "WOODS TRIGGER" → "SWEEP TRIGGER"; the journal's line-filter rows no longer print a name before the rule.
- Files: app/dashboard/_components/ui.tsx, app/dashboard/_components/Attention.tsx, app/dashboard/_components/WoodsMachine.tsx, app/dashboard/leverage/page.tsx
- Held back (needs Stavros's OK, it would be a new warning, which is outside a design pass): two amber cautions under the verdict. The first: "Your last two BloFin trades were losses — two losses = done" (from sizing.lossStreak, which only means the last two closed trades lost, not "today"). The second: "Big-news day (red folder) — no fill within 2h of the release" (sizing.redDay). Say yes and the next pass adds them.
- Data gaps (for Claude, outside the design pass): there is no "BloFin paused" field, so the verdict can't say "paused". The day-stop figure is the page's existing 2%, but risk_config.daily_loss_stop_pct exists and recent runs mention a 4% daily stop, so check which one is right.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry blocked in the sandbox, so typecheck used tsc 7 + shim types: no new errors vs baseline. ~344 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-11-19 — Prop page: the 3-second read
- One panel at the top answers "can I trade, and how much?": the hero is the most you can risk on the next trade (big, green). When the plan is locked it reads LOCKED in rose, with the lock reasons under it.
- An out-of-date balance says so: when the plan's status is stale, the hero reads "OUT OF DATE — no new trades until a fresh snapshot" with a pulsing rose dot, instead of a plain LOCKED. Same state, same lock reasons.
- Snapshot time sits in the panel's top line ("balance snapshot · taken … (Xh ago)", green/amber/red by age) and stays on the Balance number too.
- Firm limits are one instrument row with thin meters: Room today, To the floor, To pass, Balance. Room turns amber when thin and rose when nearly gone (same thresholds). Balance is white, with "+/−$ since start" in green/rose under it.
- Your plan today is a second instrument row: Trades left, Losses left, Today's result (pnl_today, already loaded), To day stop, To floor (plan, counts open trades at stops) and Open risk at stops. The rules are one short line, with the full 11/13 rules text one tap away, word for word. The 11 checks are a 40px tap and still open by themselves when the plan is open.
- Open prop trades use the shared ticket look: coin, ▲ LONG / ▼ SHORT, risk, risk % of start, leverage, opened time, firm-flag badge, note and id. A flagged one turns amber.
- Phone: the 10-column trades table becomes a three-line row per trade under 640px, with every column kept; the desktop table is unchanged. The Daily log fits 375px.
- Less noise: the three "Evaluation → Passed → Funded" boxes are one slim line, and "What your BloFin data says" folds away with the rules and sizing. The breached note moved to just under the page title.
- Files: app/dashboard/prop/page.tsx
- Held back (needs Stavros's OK): a "plan didn't load" notice (today the panel quietly falls back to Balance as the hero); plain-English rewording of raw lock reasons; a tighter snapshot freshness window than 24h while a trade is open.
- Data gaps (for Claude, outside the design pass):
  - PropTrade (v_prop_adherence) has no entry, stop, target, size or live price, so the prop ticket says "read them on Breakout". Add those columns to the view and the type.
  - Firm "to floor" (snapshot) and plan "to floor" (counts open trades at stops) are both shown and labelled; confirm the difference is intended.
  - GROK_PROP_PLAYBOOK in lib/moonbag/prop.ts names mentors in item 5c, and it shows in the "How Grok handles this account" fold. That file is read-only for the design pass.
  - Rule numbers ($100, $50 inside $200, 2 trades) are hard-coded in the copy, while p.rules carries live values.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). The npm registry was blocked, so the typecheck used global tsc 7 without packages: no new real errors, and only missing-package/key-prop noise vs the baseline. 301 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-11-22 — Tracker: the 3-second read
- Today's BloFin result is the one hero number (40px phone, up to 56px desktop) with a thin green/rose/grey bar; This week, This month and All time sit beside it as one hairline instrument row instead of four equal boxes. Same numbers; "—" when nothing closed today.
- The income panel says how fresh it is: footer clocks for last closed trade, trade log last changed and page read (Phoenix), plus "A trade that isn't logged yet isn't in these numbers."
- The month is one panel instead of seven boxes: net for the month leads, then PnL %, Total R, Win rate and Wins · losses (trade and breakeven counts under it). Every figure kept.
- 72-hour reviews use the shared ticket look: coin, ▲ LONG / ▼ SHORT, entry time, You made / Best offered / You kept, "Next time" on a green line. Newest three open; older ones (up to five) one tap away.
- Trade log fits a phone: under 640px each trade is a three-line row with all 12 columns kept; desktop table unchanged.
- Long-term holds show each "Now" price's source and time, or an amber "no live price — failed to load". On a phone each hold is a ticket instead of an 860px sideways table.
- "This week's focus" is the line you read in "Getting better?" (white, cyan hairline, last verdict under it) instead of a grey footnote.
- Consistency: Leverage / Long-term tabs and month picker are 40px taps; amber only means caution (counts, weekly scores and selected month now white); no-open-trade dashed box is one quiet line.
- Files: app/dashboard/tracker/page.tsx
- Held back (needs Stavros's OK): a "trade log may be behind" warning (new warning rule); folding the "Getting better?" KPI table on phones; phone rows for the By market / side / setup tables.
- Data gaps (for Claude, outside the design pass): no "BloFin last synced" timestamp; lev_scorecard / lev_weekly_scorecard have no computed-at time (no stamp on "This week so far"); trade_review_72h select has no reviewed-at; long-term holds have no stored fallback price.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm registry unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only missing-package/key-prop noise vs baseline. ~290 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-11-25 — Holds pages (Coinbase + Robinhood): the 3-second read
- Account value is the one hero number on both pages (40px phone, up to 56px desktop), white because it's a balance, not a profit. A thin bar beside it shows status: grey running, amber slowed or paused, rose halted.
- Four boxes became one hairline instrument row. Coinbase: Open risk (with meter), Record, Risk per trade, Status. Robinhood: Loss box (with meter), Fills this week, Status. Every figure and sentence kept.
- Clocks sit in the top panel's footer: account snapshot time (green/amber/red by age), regimes daily-close time (Coinbase) and page read in Phoenix time.
- New price clock in that footer: where the "now" prices came from, the newest quote's time and how many loaded (e.g. "Coinbase spot · 9:41 AM · 12 of 12 loaded"). It turns amber with "N on a stored price" when a quote failed. This restates what each row already marks as "stored"; Robinhood adds "Stock quotes can run about 15 minutes behind" (from the prices note).
- Open positions use the shared ticket look: coin, ▲ LONG / ▼ SHORT, badges, price rail with live price and stamp, LEVELS row, POSITION row, opened time and id in the footer. Every column of the old wide table is on the ticket; the 900px "Every column" table is now desktop-only.
- Coinbase "Live coins" fits a phone: under 640px each coin is a ticket (regime, core/alt, now with stamp, daily close, buy trigger with live distance, bear line, and the stop, TP1 and size if it triggers). Desktop table unchanged; the if-it-triggers sums were moved verbatim, not changed.
- Robinhood "Every name" fits a phone: each long-term holding is a ticket (now, value and P&L, bought $ with shares and average, target, pending, left to buy). Desktop table unchanged.
- Files: app/dashboard/_components/Book.tsx (new: BookHero, Readout, PriceClock), app/dashboard/coinbase/page.tsx, app/dashboard/robinhood/page.tsx
- Held back (needs Stavros's OK): an "OUT OF DATE" hero when the account snapshot is old (new warning rule); a "since start" profit under account value (new number); folding the long Coinbase rules paragraph; phone rows for the remaining wide tables inside "Everything else"; the nav shell (DashNav / dashboard layout) is the next untouched surface.
- Data gaps (for Claude, outside the design pass): no positions-value or unrealised P&L total on either book; Robinhood shows both box.openRisk and the page's own (entry − stop) × qty sum, so confirm they agree; Coinbase max_open_risk_pct and hand-off fields are read through casts (missing from types); Robinhood current_stop can be null while stop is set ("Stop now —"); loadLive upper-cases symbols but the pages look prices up by the raw symbol; "FUD boost" and the "thesis: LONG_TERM_THESIS.md" badge need plain-English names; prices cache for an hour (REVALIDATE_S = 3600).
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm registry unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only missing-package/key-prop noise vs baseline. ~375 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-11-28 — Nav shell: a slimmer header with a clock you can read
- The header's "as of" data time is now a readable clock: 14px near-white instrument numerals with "PHX" (was 11px at 35% white, the faintest thing in the header).
- The clock shows its age ("as of · 3m ago") and keeps counting while the tab sits open, so an old tab no longer looks fresh. Neutral colour; no new warning rule.
- The five pages (Today · Levels · Setups · Scorecard · System) sit in one flat row on the phone instead of a 3 + 2 box: sticky header roughly 165px → 95px on pages without a sub-row (about 210px → 135px with one).
- The current page is marked with a white bar on the header hairline and a quiet white pill in the sub-row; the green dot is gone, so green stays for money.
- Refresh is neutral hairline chrome instead of green-filled; on the phone it's a 40px icon (the clock beside it shows the new time). A failed refresh turns rose and says so. Refresh logic unchanged.
- System's sub-row: System · Agents · Leverage desk first, then a hairline "ARCHIVE" label and the nine older pages in a dimmer shade. "Old desk" is now "Leverage desk" (same address). The sub-row scrolls to the page you're on.
- Smaller: logo ".ai" plain grey instead of gradient; header padding lines up with page content; keyboard focus ring on nav links.
- Files: app/dashboard/layout.tsx, app/dashboard/_components/DashNav.tsx, app/dashboard/_components/RefreshButton.tsx, app/dashboard/_components/PageClock.tsx (new)
- Held back (needs Stavros's OK): colouring the header clock by age (amber > 5 min, rose > 15 min — a new warning rule); a one-tap leverage desk from every page (sixth tab or header shortcut — changes the CR-78 five-page layout); moving the leverage desk out of System; renaming "Old home"; folding the archive behind a "More" tap.
- Data gaps (for Claude, outside the design pass): the header clock is the layout's build time, which Next may keep across in-app page changes, so it can read older than the page (safe direction, now visible via the age); no single "oldest data on this page" time; refreshLive() returns only ok/at, so a failure can't say which feed; globals.css `[id] { scroll-margin-top: 7.5rem }` is a little short of the ~135px header with a sub-row.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only missing-package/JSX noise vs baseline. ~228 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-01 — Setups tab: the 3-second read
- One answer at the top: "Take-able now" is the page's hero number (green with a pulsing dot when there's a trade to take; a quiet 0 with "Nothing to take right now" when not; "—" if the setups failed to load, never a false 0).
- Beside it, one instrument row: your open plans (how many close to firing, how many fired and live), the result of everything sent to you (R, graded, won), strategies sending of total, and setups being tested. These count rows the page already shows, by the badge each already carries.
- Take-able trades are order-form tickets in the shared ticket look: coin ▲ LONG / ▼ SHORT, Buy/Sell limit, Stop loss, Target (2R), Good until, size and risk per prop account, and the "Why". "over lev cap" reads "over the leverage cap" in amber. A filled one gets the brighter "in the market" frame.
- Every setup ticket carries its own clocks: engine "as of" stamp (red + pulse when stale), created time, filled time, id. The engine stamp under the title is unchanged; the top panel adds "page read" in Phoenix time.
- Your plans: fired-and-live first, then open plans, as tickets (Zone with setup type and timeframe, Entry, Stop, Target, Good until). "Price is in the zone" / "waiting for the retest" are full-width cyan so they don't truncate on a phone. Finished plans (newest 12) fold behind one 40px tap; the 30-day record stays visible.
- "Every trade Moonbag sent you" fits a phone: under 640px each trade is a three-line row with all six columns kept; desktop table unchanged.
- Strategies and "Being tested" fold under "Behind the trades". Strategy stats are a labelled grid; "PF" reads "Profit factor" with a one-line explanation in the rules text. Test setups are one line each, full ticket one tap away.
- Files: app/dashboard/setups/page.tsx, app/dashboard/_components/Book.tsx (one line: a green "go" state on the shared hero bar)
- Placement notes: the "Take-able now" card only appears when there is a trade (its empty message moved word for word into the top panel); fired-and-live plans no longer count toward the 12 finished plans shown.
- Held back (needs Stavros's OK): a visible "plans didn't load" notice (today a failed plans load reads "No plans yet"); a "Data is stale — don't trade" verdict in the top panel; showing loaded-but-hidden fields on the ticket (leverage needed/cap, lock reasons, TP2, plan R, bull/bear case, invalid-if); stop % and R:R on the ticket; folding older sent trades.
- Data gaps (for Claude, outside the design pass): mb_setups_page.as_of may be the request time rather than the engine's last run, so the engine stamp may never go stale — needs a real "last engine run" time; no per-coin feed clocks on this page (can't flag the SOL 429 lag here); no live price on setups/plans (no distance to limit/zone); plans have no "last checked" or fired-at time; ticket prints fixed "2R" while Setup.plan_r exists — confirm they agree; no "BloFin paused"/"prop locked" field here; SetupsPage.recent and record are loaded but never shown; account label strips only "BRK-PRO-".
- Next untouched surfaces: Levels (ladder labels 9.5px, some row summaries) and Scorecard.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only key-prop noise vs baseline. ~305 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-04 — Levels page (level map): the 3-second read
- One answer at the top: "At a line now" is the hero number ("2 of 11"), green with a pulsing dot only when an A+ setup is live; "—" if the levels failed to load, never a false 0.
- Beside it, one instrument row: Market gate (Confirmed / Patience / No flip line, same full sentence as before), A+ setup live, Swept and closed back, At a level, Changed since yesterday — each with its count and the coin names.
- Every clock sits in the top panel's footer: levels time and prices time (same stamps and age colours as before), page read in Phoenix time, and an "oldest price · COIN" stamp when one coin's price is older than the first row's.
- Each coin row carries its own price time (green/amber/red by age, the same 30-minute rule the page's price stamp already used), so a lagging feed like SOL shows on its row.
- The 9.5px labels under the track are gone: each row names "Next below" (green) and "Next above" (rose) at readable size — line name, price, distance, plus "then …" for the line after it. Ticks stay on the track.
- No line on one side reads in words: "No line below — price is under every line on file" (neutral, not a new warning).
- Status pill in plain words at 11.5px ("A+ setup live", "Swept, closed back", "At a level", "Wait"). A coin at a line gets a brighter frame and its one-sentence read on the row; waiting coins keep it inside the tap.
- Smaller: "changed" dot has its word; higher/lower timeframe bias letters show on the phone too; a chevron shows a row opens; section headings read "3 coins · 1 at a line"; the long explanation folds under "How to read this page" while "Context only — only Moonbag A/A+ setups are trades" and the BloFin price note stay visible.
- Files: app/dashboard/levels/page.tsx
- Placement notes: the two stamps moved from under the title into the top panel's footer; "Your market view" now sits under the top panel; the "No levels yet" message and the "N of M coins at a level or triggered" line moved into the top panel.
- Held back (needs Stavros's OK): a per-row "lines stale / played out" or "cooling" label (no such field on the Levels rows — new rule); an amber/rose "broke below the range low" warning; sorting coins at a line to the top (changes your coin order); turning the top panel amber/red when levels or prices are old; tap-to-jump from coin names to rows.
- Data gaps (for Claude, outside the design pass): page stamps read only the first row's computed_at / price_at — no per-coin "levels computed" time or single oldest-data value; no per-coin feed status (the SOL 429) reaches this page; no stale/cooling flag on v_levels_board though the desk uses those words daily; statusWord says "Wait — mid-range" even when price is outside every line (needs a loader state); Level.dist_pct printed as stored (mixed decimals); BiasChip unused in levels/page.tsx; Outlook.levels and his_words loaded but not shown.
- Next untouched surfaces: Scorecard; Range board (Board.tsx) 10.5px labels and "Scout's rotation" copy.
- Reviewed from code only (live site asked for a sign-in in the Claude browser). npm registry unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only JSX noise vs baseline. ~250 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-07 — Scorecard: the 3-second read
- One big number at the top: "Average per trade · last 20 trades", with a green rail above zero and a rose rail below. It uses the same top panel as Levels, Prop and Tracker. It reads "—" when there are no trades, and says "figures are blanks, not zeros" if the scorecard didn't load.
- Four instruments beside it: Win rate (with a thin bar and a tick at the rate you need to break even), Rules kept over the last 14 days (off plan, away from a level, trades, net R, net $), Average win and Average loss (all-time figures underneath). Same numbers as before.
- Clocks in the top panel's footer: the scorecard "as of" stamp (same green/amber/red against 1h), plus a new "page read" time in Phoenix.
- Habits moved up to directly under the top panel. The costliest one is marked "Fix first" with a rose rail and its R cost as a figure. Each habit reads as three clean lines on a phone.
- "Where your R comes from": Shorts, Longs, Held over 1h and Held under 1h are four hairline cells (2×2 on a phone) with average R and trade count, replacing two run-on sentences. The exits sentence stays, with its numbers picked out.
- Blanks instead of false numbers: a day with no P&L on file shows "—" and no bar instead of "$0", and win rate shows "—" instead of "—%".
- Phone and labels: the checklist fold and every "→" link are 40px taps. The 30-day list has Day / Result / Trades headings. The checklist title counts its own checks instead of a hard-coded "11". An off-plan lesson is tagged in amber.
- Range board: the ticket labels (Limit / Stop / TP1 / R : R) go from 10.5px to 11px, and "Scout's rotation" now reads "current rotation".
- Files: app/dashboard/scorecard/page.tsx, app/dashboard/_components/Board.tsx
- Placement notes: the standalone stamp row under the page title moved into the top panel's footer (still always visible). "Kept them?" moved from the rules card into the top panel. The prop-plan rules and the 11 checks are word for word.
- Held back (needs Stavros's OK): showing loaded-but-unshown all-time average, win rate, trade count and 2R+ wins; a "last seen" date per habit; per-day R in the 30-day list; a 30-day total; which rules each lesson broke; an amber/rose hero when average loss is bigger than 1R or off-plan is above 0 (new warning rule).
- Data gaps (for Claude, outside the design pass):
  - mb_scorecard doesn't say what window the shorts/longs/hold-time breakdown covers.
  - The exits sentence comes from reviews_72h, but the copy doesn't say so; reviews_72h.n and losers_never_up_03r are unused.
  - Scorecard.prop is loaded but unused.
  - "Take profit at 2R; alert at +1R" and "no entries 6 PM–5 AM" are hard-coded, not read from p.rules.
  - checklistText() in propPlan.ts hard-codes "11 checks".
  - One as_of covers every figure.
  - The rotation's real cadence is unknown, so the label says "current".
- Next untouched surfaces: the rest of the Range board (Board.tsx coin cards and zone tickets), Performance, Journal.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm is unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only JSX/children noise vs baseline. ~246 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-13 — Public homepage + sign-up, rebuilt from the external website review
- Hero keeps "The trading system that never stops testing." with a shorter line, one "Start free for 30 days" button, the offer scope under it ("BTC levels, setups and 5 AI questions a day. No card required."), and text links for "Replay a setup" and the track record. Founding-seat badge removed from the hero.
- Main visual is now a historical setup replay instead of the big BTC quote card (BTC price kept as a small live line above it). Six steps over ~15s: chart to publication, levels, plan, what cancels it, outcome, scorecard link. Pause / Replay / Show outcome, outcome picker (hit target / hit stop / never filled), defaults to the most recently finished. Paused off-screen; reduced motion shows the finished view with step dots.
- Page order: hero, lab strip (counts + timestamp), "We show the losses" (every outcome counted, R defined, Hypothetical pills), one-setup tour (Levels / Setup / Ask / Lab / Scorecard, chart stays put, Ask highlights the line it talks about), agent card (Pro), strategy map (logo geometry, live centre, retired outside), pricing with monthly/annual switch and "what happens after day 30", FAQ, final call. The ten feature cards are gone from the homepage.
- Phone (390×844): chart visible on the first screen; compact bottom "Start free" bar after the hero button scrolls away, hidden near replay controls, pricing, the final call and while typing.
- Sign-up: name fields hidden; Google logo served locally with a fallback.
- Charts are plain SVG drawn at real pixel width. Candles neutral; colour only for the plan (mint target, coral stop, white entry) and cyan levels. Kept Inter (brand rule) rather than the review's Geist suggestion.
- Files: app/page.tsx, app/components/home/*, app/components/Navbar.tsx, app/components/ui.tsx, app/sign-up/[[...sign-up]]/page.tsx, app/globals.css, public/icons/google.svg, supabase/migrations/20261213160000_pub_replay.sql (applied).
- Not done: funnel analytics, headline test, cumulative R chart with drawdowns, 3D map.
- Stavros's reaction: (pending)

## 2026-12-10 — Leverage desk: the stand-down desk (one status panel with its clocks; a quiet day that explains itself)
- Status numbers under "Needs you now" (In the market, Ready to place, Resting limits, Day stop) sit in the same hairline cells as Command, Prop, Tracker and Scorecard — 2×2 on a phone.
- Data clocks always in the status panel: each coin's newest BloFin bar (green/rose) and the Sweep machine's last scan sit right under those numbers, on quiet days as well as stale ones. They moved down from the page header, so the verdict sits higher on a phone. No feed reads "no feed" in grey instead of vanishing.
- Day stop shows its basis: "2% of $X · lose this today = done · two losses = done" — so a $0.00 day stop visibly comes from a $0.00 balance.
- A quiet Sweep machine says why: under "Nothing to place", one line per parked side (coin, long/short, grade and score, its "Not now" reason), no tap needed. Full tickets with every price stay in the fold.
- A Sweep ticket that can't be sized keeps its Position row (Size / Leverage / Margin / Risk / Liq ≈ as "—") with a grey reason: balance didn't load, balance on file is $0 ("send Grok your real BloFin balance"), or the plan's entry/stop can't be sized. It used to drop the row silently.
- Account card risk dollars are instrument cells instead of a run-on sentence: 0.5% risk, 1% risk (cards size here), 2% risk (most per trade), Day stop 2% in rose, plus Open risk when a trade is open. Same expressions, same figures.
- Small: "trading hours" has a status dot and is brighter when open; Sweep step "4H RSI div" reads "4H RSI divergence".
- Files: app/dashboard/_components/Attention.tsx, app/dashboard/_components/WoodsMachine.tsx, app/dashboard/leverage/page.tsx
- Placement notes: per-coin clocks moved from the page header into the status panel footer (header keeps balance, "desk checked" and "data … fresh/STALE" badges); Sweep scan time moved from the "Ready to place" cell into that footer; on a stale day the clocks show once, above the red flag, instead of twice. The page passes its existing `equity` into the status panel. No loader or formula changed.
- Held back (needs Stavros's OK): an amber/rose "check your balance" caution when BloFin reads $0 (new warning rule); "—" instead of $0.00 for day stop/risk at $0 balance (would hide a risk number); still from 11/16 — amber cautions for big-news day (sizing.redDay; today was CPI) and two losses in a row (sizing.lossStreak); removing the Sweep machine's second "Nothing to place" block (repeats the verdict; 11/8 put it there); a "Desk Lead ran…" clock in the status footer (stamp goes amber at 2h but header calls it late at 3h — they'd disagree).
- Data gaps (for Claude, outside the design pass): limitInputs() returns null at $0 balance, so every Sweep ticket and suggested limit input is blank — if $0 is wrong (calc vs last confirmed), that's a data fix; two Desk Lead "late" thresholds (page 3h vs stamp 2h); day stop hard-coded 2% vs risk_config.daily_loss_stop_pct (4% in recent runs) — still open from 11/16; no "BloFin paused" field; tradingWindow() returns only open/closed, so the label can't say when hours open; Sweep fold label "(anchor, no-man's land, R:R)" is fixed text; A+ ticket stamp uses a guessed 12h cadence.
- Next untouched surfaces: Range board coin cards and zone tickets (Board.tsx), Performance, Journal.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm unreachable, so the typecheck used global tsc 7 without packages: no new real errors, only key-prop/children noise vs baseline. ~95 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-13 (design pass) — Range board: coin cards and zone tickets read like the rest of the desk
- Price is the one hero on each coin card: coin, daily trend and "near a zone / cooling — wait" on line 1; price as a 22px instrument number on line 2, with the 24h change labelled "24h". A missing 24h change reads grey "—" instead of green.
- Zone tickets use the desk's ticket field: Limit (or Market) / Stop / TP1 / R : R on hairline rails with 15px mono figures, same look as the A+ card and Sweep ticket. 2×2 on a phone, 4 across on desktop. Labels stay 11px (12/07). Stop rose, TP1 green.
- Three clear zone states: getting close = framed in the side's colour with a brighter "% away"; has a plan = plain ticket; no trade = quiet outline with its reason. "▲ LONG / ▼ SHORT" matches other tickets.
- Range bar is a gauge instead of a gradient glow: hairline track, green end at the low (long zone), rose end at the high (short zone), one white needle for price; "LOW" / "HIGH" labelled beside their prices. Same position maths.
- Every coin card carries its own clocks under a hairline: "card updated" (that coin's row time, new on the card) and "bar" (same value as before), brighter and larger (11.5px mono, was 11px at 35% white). The TradingView-lines note stays underneath.
- Board header time is labelled "newest card …" beside the trading-hours badge (it was an unlabelled time inside the badge).
- "Getting close" is a row of chips, one per coin with its side in green/rose, instead of a cyan sentence. When none is close it says "No coin is near a zone right now."
- Top 5 movers fold drops its 22px left indent on phones only, so tickets get more room at 375px.
- Files: app/dashboard/_components/Board.tsx
- Held back (needs Stavros's OK): green/amber/red freshness on per-card clocks (board refreshes only in trading hours, needs a real rule); dimming "getting close" on a cooling coin (zone checks near + grade, not cooling — changes what reads as a trade); showing loaded-but-unshown stop_pct, edge, graded-plan note, atr_1h/atr_1d/ema50_1d, mover rank; a "% of range" figure by the gauge; sorting near-a-zone coins first; tap-to-jump from a chip to its card; a caution when the newest card is old during trading hours.
- Data gaps (for Claude, outside the design pass): updatedAt is the newest updated_at across rows (no "oldest card" value); "bar" = last_bar + 1h assumes last_bar is a 1h bar open time (unstated); lev_board has no next-refresh time or per-row stale flag; BoardPlan.dist_pct / stop_pct units undocumented; "Updated every hour 5 AM–3 PM Phoenix on weekdays" and "backtested +0.13R per trade" in the reading guide are fixed text (this week's runs show daily refreshes, so "every hour" may be out of date); tradingWindow() still returns only open/closed.
- Next untouched surfaces: Performance, Journal.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm unreachable, so the typecheck used global tsc without packages: no new real errors (only extra JSX noise in Board.tsx; same TS2741/TS2322 set as baseline). ~107 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-14 — Motion-first pass, site and member app (reference: Stavros's X post, maxinspo "Static UI is dead")
- Reference read: the post is a list of motion libraries plus a demo reel of small interfaces: stacked cards that expand and morph into each other, lists that rise in one row after another, a sliding selection pill, tinted status chips (green / red tags on an AI report), dark rounded panels with soft depth, and a contribution-style grid filling in cell by cell. Taken as a language, not copied: Moonbag stays black and white with the gradient on the one primary action.
- Motion kit: app/components/motion.tsx (framer-motion, already a dependency, unused until now). `Reveal` (rises into place once when scrolled into view: 14px rise, 4px blur, soft spring), `Stagger` + `Item` (children rise 60–100ms apart), `Pill` (shared-layout pill that springs between the selected tab/option), `Swap` (cross-rise when a panel's content changes). `MotionConfig reducedMotion="user"` everywhere.
- CSS layer (app/globals.css, "Motion-first surfaces"): `.surface` (hairline, 1px top light, soft drop shadow) replaces flat white/[0.03] cards; `.lift` (2px hover lift, spring curve); `.press` (gives to 97% under the finger); `.chip` / `.chip-up` / `.chip-down` / `.chip-level` / `.chip-wait` tinted status chips; every `<details>` now grows open instead of popping (`::details-content` + `interpolate-size`, Chromium 131+, others keep the instant toggle); `.mb-stagger` / `.mb-page` CSS entrance so server pages animate without becoming client components. All of it is off under prefers-reduced-motion.
- Homepage (content and order unchanged): hero text and the replay settle in on load with a pure-CSS stagger (no JS needed, so the CTA is never hidden waiting for hydration); every section header reveals on scroll; results cards, the four lab steps (now small cards with numbered chips), the strategy map, pricing plans and the final call stagger in. Replay card, BTC fallback card, tour chart and agent card use `.surface`; "Historical replay" and "Hypothetical" are chips; replay outcome picker has a sliding pill and spring step dots; replay controls press.
- Setup tour: the tab pill slides between Levels / Setup / Ask / Lab / Scorecard; the panel cross-rises on switch; each Ask answer swaps in; lab status shows as a coloured chip (live mint, testing cyan, standby amber).
- Pricing: Monthly/Annual pill slides; the price rolls ($49 ↔ $399) instead of swapping; plan cards lift on hover. Same figures and copy.
- FAQ: questions press; reply bubbles pop in on a spring from the left corner, 140ms apart. Navbar: "Start free" presses; phone menu settles in.
- Primary/secondary buttons: press feedback, arrow nudges 4px on a spring. Hero and final CTA get a faint mint under-glow (still the one gradient button per screen).
- Member app: desktop tabs get a sliding pill; the phone tab bar gets a gradient indicator that springs to the active tab and the active icon lifts. Each tab change settles the page in card by card (app/app/template.tsx). Cards (`Card`, Ask box, Expired, feedback link, tracker link) are `.surface`; the tracker and feedback rows lift. Setup cards: long/short and grade as chips, live dot pulses, card lifts on hover; Today's BTC state is a chip. Upgrade box is a dashed outline so it reads as an offer, not data. `More` chevron turns on a spring.
- Files: app/components/motion.tsx (new), app/app/template.tsx (new), app/globals.css, app/page.tsx, app/components/{ui,ChatFAQ,Navbar}.tsx, app/components/home/{Replay,SetupTour,Pricing}.tsx, app/app/{layout,page}.tsx, app/app/_components/{ui,MemberNav,AskBox,ConnectCard,Expired}.tsx, app/app/account/page.tsx, app/app/feedback/page.tsx.
- Not touched: the owner desk (/dashboard) except that its `<details>` now animate open too; copy, numbers, data and strategy names. CTA labels left as they are ("Start free for 30 days" → "Get Pro" once the 100 spots are gone).
- Checked: `tsc --noEmit` clean. Local dev server has no .env, so the homepage ran without live data (hero, lab steps, pricing toggle, FAQ and phone layout checked in the browser); the replay, tour, results cards and the signed-in app need data/Clerk and were checked from code only.
- Not done (ideas from the reference that need a decision): a record grid on the homepage (one square per graded setup, filling in like the contribution grid: mint target, coral stop, grey other), cards that morph open into a full setup view, count-up on headline figures.
- Stavros's reaction: (pending)

## 2026-12-16 (design pass) — Performance + Desk journal: the 3-second read
- Performance: Realized P&L is the one hero number (green rail up, rose down) with Win rate, Average R per trade, Forecast accuracy and Execution accuracy as instrument cells beside it (2×2 on a phone). Replaces five equal cards. Meters 3px to match Scorecard.
- Performance clocks in the hero footer, always visible: "last close" (moved from the header, same value and freshness colour), "forecast score computed", "page read". Header copy shortened; R defined once; score cells say what they measure.
- Performance closed trades fit a phone: under 768px each trade is a stacked row (coin, direction, venue, P&L; Entry / Exit / R / Execution as ticket fields; closed time and trade ID underneath). Every column kept; the 9-column table is unchanged from tablet up.
- Venue names read "BloFin / Robinhood / Coinbase" in both tables; venue P&L is signed; a missing or zero P&L is grey instead of green.
- Journal scorecard retitled "Whose version won", in the desk's hairline instrument cells, rule rewritten in plain English. Same numbers.
- Journal entry prices are ticket fields: Entry / Stop / TP1 / TP2 on hairline rails (stop rose, targets green, "at market" under Entry, missing TP2 "—"), 2×2 on a phone, instead of a run-on sentence.
- Journal threads read in two lines: #id, coin, ▲ LONG / ▼ SHORT, time; then "Decision …" plus one green/rose chip per version with its result and R ("no_fill" → "no fill"). Entries split by hairlines, not boxes in boxes. Each entry's "written" time and "price then" sit on its first line in brighter mono. Header gains a "newest entry · time (age)" clock.
- Files: app/dashboard/performance/page.tsx, app/dashboard/journal/page.tsx
- Held back (needs Stavros's OK or a data change): decision label cuts at the first "." (so "80,150.5" splits mid-price) — needs a real decision field; showing the loaded-but-unshown rr1 on journal tickets; a "leading" tag in Whose version won; freshness colour on the journal clock (no cadence defined); win-rate colour break-even at 50% vs real break-even from avg win/loss; "—" instead of $0.00/empty meters when data fails to load; By venue shows figures twice (bars + table); trades at unlisted venues count in totals but not under By venue; closed-trade rows don't link to a trade page (no route).
- Next untouched surfaces: P&L calendar (_components/PnlCalendar.tsx), History.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm unreachable, so the typecheck used global tsc 7 without packages: no new real errors (only extra JSX/key-prop noise in the two files). ~228 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-19 (design pass) — P&L calendar + History: the 3-second read
- Calendar: the month's result is the one big figure (hairline instrument row, green/rose rail, month + account labelled) with Green days ("3 / 5") and Red days beside it. Same total and counts.
- Calendar: tap any day for its exact result — a strip under the grid shows date, exact $ and trades closed (trade count used to be hover-only, invisible on a phone). Opens on today.
- Calendar on a phone: squares show short rounded figures ("+12", "−1.2k") that fit at 375px; the exact figure is one tap away. Tablet up shows the same figures as before.
- Calendar empty month explains itself: "Nothing closed on BloFin in December 2026" plus a "Go to latest day" button; if no daily results exist for any account it says the squares are blanks, not zero days, and the data may not have loaded.
- Calendar account buttons carry a small dot when that account has a result in the month shown; today is marked, future days dimmed and not tappable, "This month" button when browsing back.
- Calendar has its own clocks (new): footer with "latest day on file" for the chosen account and "page read" in Phoenix (Performance passes its existing readAt in).
- History: Trades, Theses, Evaluations, Alerts as hairline instrument cells (2×2 on a phone), trades first, each with the time of its newest record, plus a "page read" clock; on a failed load the cells read "—" with "didn't load — a blank, not a zero".
- History lists fit a phone: under 768px every record is a stacked row with every column kept (were 820–1000px tables scrolling sideways); tables unchanged from tablet up. Plain labels ("Direction", "Invalidation", "Replaces", "↑ cross up"), venues "BloFin / Robinhood / Coinbase / Prop (eval)", $0.00 P&L grey, an empty message per list, "Every trade" is the first fold.
- Files: app/dashboard/_components/PnlCalendar.tsx, app/dashboard/history/page.tsx, app/dashboard/performance/page.tsx (one line)
- Held back (needs Stavros's OK): trades/best day/worst day/average per day for the month and a weekly totals column (new sums); freshness colour on "latest day on file" and History "newest" clocks (no cadence defined); Month "—" instead of $0.00 on an empty month; opening the calendar on "All real money" or the last account with data instead of BloFin (BloFin reads $0/paused, so the default view is often empty); linking a day to its closed trades (needs a route/filter); opening "Every trade" by default.
- Data gaps (for Claude, outside the design pass): getPnlDays() returns [] on a query error and the page also catches to [], so a failed load looks like "no trades"; v_daily_pnl has no updated-at; the 13-month load window isn't stated and older months look empty; "today" comes from the browser clock; History lists cap at 300 (count may mean "300+"); average evaluation score counts a missing score as 0; History trades include prop trades while Performance excludes them, so counts differ; shared TicketField label is 10.5px, under the 11px floor set 12/07.
- Next untouched surfaces: Growth, Lab, Intelligence.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm unreachable, so the typecheck used global tsc 7 without packages: no new real errors (only extra JSX/children noise in the touched files). ~320 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-22 (design pass) — Growth + Strategy lab + Intelligence: the 3-second read
- Intelligence: System confidence is the one big number (same 70/50 colour thresholds, 3px meter), with the five graded parts beside it as instrument cells (Direction, Key levels, Setup, Invalidation, Targets), each with its score, its weight and a plain line on what it asks. Replaces a stat card + bar chart.
- Intelligence: a missing confidence reads grey "—" ("no score on file" / "didn't load — blanks, not zeros") instead of 0 / 100 in amber. "Method changes flagged" is a sixth hero cell (amber above 0); the fold badge stays.
- Intelligence clocks always visible in the hero footer: "confidence computed" (same 26h freshness colour), "score for" date, "newest grade" with age, "page read" (Phoenix).
- Intelligence on a phone: Confidence history, the four "Accuracy by…" lists and Lessons are stacked rows with every column kept; tables unchanged from tablet up. Labels: "Lessons from graded forecasts", "Forecast", "Market regime", error types without underscores.
- Strategy lab: "Waiting for your OK" is the hero (amber when something needs him, quiet grey 0 + "Nothing needs a decision from you right now" otherwise), beside Ideas logged, Not tested yet, Changes logged, Newest idea. Clocks new on this page: "newest idea", "newest change", "page read"; each waiting item shows when it was proposed.
- Strategy lab on a phone: waiting/queue items are hairline rows (change, Why, Evidence, time); tested ideas have 44px tap rows with Trades / Avg R ticket fields and the full verdict; Change log and Strategy league are stacked rows (were 900px/560px tables). Missing win % is grey "—"; missing/zero Avg R grey, not rose.
- Growth: Members is the hero, with Paying (+ monthly revenue and yearly run rate), Net new monthly revenue (signed colour), Finished setup (72h) and Active this week beside it; the three offer figures sit in one hairline row underneath. Replaces eight equal tiles. Clocks moved from the header sentence into the hero footer.
- Growth on a phone: sign-up sources stacked rows, retention one row per week with W0–W8 cells (future weeks grey "—", colour key added), 40px day-range buttons, long tracking links wrap. Plain labels (MRR/ARR spelled out). "Weekly levels email (not built yet)" and "How each number is counted" moved into an "Everything else" fold — nothing removed.
- Files: app/dashboard/growth/page.tsx, app/dashboard/lab/page.tsx, app/dashboard/intelligence/page.tsx
- Display-only additions: a "page read" clock on Lab and Intelligence (as on Performance/History); "newest" clocks read the first row of lists that already arrive newest-first; "Not tested yet" is the length of the page's existing "received" filter (drop it if you'd rather not have the count).
- Held back (needs Stavros's OK): Monthly revenue as the Growth hero instead of Members; freshness colours on the Lab / newest-grade clocks (no cadence); a caution when confidence rests on fewer than 20 graded forecasts; a strong/fair/weak word beside confidence; adopted/rejected counts and a "best strategy this week" cell; opening the newest tested idea by default; showing loaded-but-unshown activation-in-window, sign-ups 7d/30d and converted_total; hiding the "Weekly levels email" fold; win-rate colour in the league.
- Data gaps (for Claude, outside the design pass): Intelligence conf = Number(... ?? 0) turns a missing state into 0 (masked in display; loader could return null); listEvaluationDetails(500) caps counts (may mean 500+); "full weight at 20 graded forecasts" and "30 days" are fixed text (CONFIDENCE_FULL_SAMPLE / rolling_window_days exist); getLab caps ideas 30 / changes 60; league query errors are swallowed; v_strategy_league has no order or updated-at (no league clock); idea source / league strategy are raw strings that could carry a mentor name; ideas have no tested-at; Growth as_of is request time, not a data time, and there is no Stripe/Clerk sync clock; mrr_complete only flags the Revenue row; churned revenue prints "−$0"; TicketField label still 10.5px (open since 12/19).
- Next untouched surfaces: Agents, System, Audit, Opportunities, Setups, Positions, Gauge, Entropy, and the mentors route (check its titles for mentor names).
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm unreachable, so the typecheck used global tsc 7 without packages: no new real errors (only extra JSX/key-prop/missing-package noise in the three files). ~390 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-23 — Range map on the desk Levels page
- New card above the coin rows: the 5-day range (last 30 closed 4h bars), where price sits in it, and the next level each way. Core and Top 5 show at once; traded coins are one tap away. No up or down call, because testing found none that works (research/range/README.md).
- Files: app/dashboard/levels/RangeMap.tsx, app/dashboard/levels/page.tsx, lib/moonbag/rangeCalc.ts, lib/moonbag/rangeMap.ts, tests/rangeCalc.test.ts
- Stavros's reaction: (pending)

## 2026-12-25 (design pass) — System + Agents: the 3-second health read (and no mentor names on Research notes)
- System: "Key jobs running late" is the one big number (rose, a pulsing dot per late job with last-logged time, age and expected window; quiet grey 0 when all on time). Replaces the separate "Missed runs" box — same list, same wording, same "expected within Xh".
- System: six instrument cells beside it — Waiting on you (amber above 0), Agents with errors (7d, names listed), Scheduled jobs with errors (7d; used to sit in a closed fold), Agents that never ran, Last coach report, Last change shipped.
- System clocks always visible in the hero footer: "system as of" (same 1h freshness colour, moved from under the title), "newest agent run" with age, "page read" (Phoenix). A failed load reads "—" with "blanks, not zeros".
- System agent list: hairline 48px rows, broken ones first, last-run time + age on the right, then "last run failed", "N errors / 7d" (was only a red dot), runs over 7 days, coach score and schedule (schedule was hidden on a phone). Waiting on you / Improvement loop / Recently shipped / Journal share one dated-row look; Journal entries now show their time. The fixed five-step "how it runs" strip moved down above Archive.
- Agents: "Agents running late" is the hero (amber), listing each late agent with last-seen, age and expected gap; beside it Errors 24h (rose), Active, Work runs, Quiet runs, Idle, Strategy file version. Replaces four equal cards. Footer clocks: newest run, newest activity, page read.
- Agents: every card says its status in words (active / late / idle badge, was a bare dot) with last-seen time, age and "expected every Xh", amber rail when late; "3w · 2q · 1 err" reads "24h · 3 work · 2 quiet · 1 error". Amber now only means late (head cards and pipeline labels were amber for decoration — now neutral). "Coins the Scout watches" is stacked rows on a phone (all nine columns kept); Claude-runs table no longer scrolls sideways.
- Research notes (/dashboard/mentors): no mentor names in the page's own text — title "Research notes", kicker "macro read · sweep machine", cards/rows/lists say "Macro read" / "Sweep machine" / "sources"; names mapped in the page, lib untouched. R and "invalidation" explained in plain words.
- Shared: TicketField labels 11px (were 10.5px, under the 12/07 floor; open since 12/19) — affects every ticket.
- Files: app/dashboard/system/page.tsx, app/dashboard/agents/page.tsx, app/dashboard/mentors/page.tsx, app/dashboard/_components/ui.tsx (one line)
- Display-only additions: "page read" clocks on System and Agents; "newest"/"last" times are the max of already-loaded lists (System) or first row of newest-first lists (Agents); new counts off loaded lists (agents that never ran, scheduled jobs with errors — drop if unwanted); System agent rows sorted errors-first; strategy-file badge moved into a hero cell ("Source of truth" line stays); a never-seen agent reads "never in the last 7 days" (loader looks back 7 days).
- Held back (needs Stavros's OK): amber on "never ran"; freshness colours on newest-run/activity/coach/shipped clocks (no cadence); errors (not lateness) as the Agents hero, or one combined "needs a look" number; opening failing agents' rows by default; retiring Archive links / the duplicate Agents archive link; neutralising the cyan "you" card; renaming the /dashboard/mentors URL; whether "sources" is the right word.
- Data gaps (for Claude, outside the design pass): mentor names can still arrive inside stored text on Research notes (post titles in fold titles, verbatim posts, principles, quotes, questions, call text, grade notes); auditor allowed 8 days (EXPECTED_HOURS.auditor = 192) but getAgentsBoard loads only 7 days, so it can read late/never wrongly; Agents page hides everything on a failed load and getAgentUsage errors are swallowed to empty; System `missed` is optional in the type (page shows "—" when absent; RPC should always return an array); run logs capped (runs 48, recent 40) so busy-day 24h counts may undercount; mb_system_page_v2 lists have no order guarantee; other_runs has no expected cadence (scheduled jobs can't show "late"); System and Agents use different health rules (System agents have no expected-gap field); Agents "page read" is generated_at (request time).
- Next untouched surfaces: archived Positions, Opportunities, Audit, Retail gauge, Macro map; or back to the leverage desk.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm install worked this time: full typecheck, no new errors (same 3 missing-file errors as baseline, from files not staged). ~250 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-28 (design pass) — Leverage desk: resting limits read as tickets (Open limits, Trade inputs, Limit scoreboard, Setups watching)
- Every resting limit is a ticket on a phone: paper limits were only an 11-column table that scrolled sideways at 375px; under tablet width each is now a quiet stacked ticket with every column kept (limit, stop, TP1 + R, TP2, R:R, size, leverage, margin, risk, grade, status, cancel-by, updated, id). Table unchanged from tablet up.
- Paper vs real at a glance: paper tickets muted with a "paper · not placed" badge; your own and Moonbag picks carry a cyan dot and "yours · on BloFin" / "Moonbag pick · on BloFin"; a touched limit still turns amber.
- Your limit tickets carry more of the trade: Liq ≈ (with "beyond 1.25× stop" / "too close to stop"), stop distance %, position value; row labelled "Position · suggested". Same numbers the page already computed for Trade inputs.
- Clocks on the limits: the Open limits fold opens with a "limits · newest order update" stamp; each ticket footer adds "recorded <time>" (the row's existing created_at) beside the existing "order updated" stamp, plus a 40px "full trade inputs ↓" link.
- Trade inputs laid out like BloFin's order form: four labelled rails instead of a run-on sentence and text list — Order (limit, stop + % away, TP1 + R:R, TP2, cross), Position (size ≈ value, leverage + max, margin, risk + % of balance, Liq ≈), Exits (+1R take 50% then stop to entry, TP1 30%, TP2 last 20%, each with quantity), Quick mode (2R, stop to entry at +1R). Cancel rule in amber, notes, "tell Grok" line and BloFin size-unit hint kept. No copy buttons.
- Trade inputs header says what it is sized on: "sized on balance $X · reported <time> (<age>)", brighter mono, so a $0 or old balance shows before any size.
- Limit scoreboard as hairline instrument cells: each book (Moonbag paper / Moonbag picks you placed / Your own) leads with average R in green/rose, then Placed / Filled / Closed / Target / Break-even / Stop, total R underneath. Same figures.
- "Setups Moonbag is watching" cards use the ticket look: COIN ▲ LONG head with grade on the right, Order rail (Entry, Stop, TP1 + R, R:R), Position rail (Size + value, Leverage + margin, Risk $, Account % at stop / at TP1), footer with "setup logged <time>" (existing created_at), expiry and id. Trigger, live price, score chips, Why / Wrong if unchanged.
- Files: app/dashboard/leverage/page.tsx
- Held back (needs Stavros's OK): dropping the desktop limits table for tickets everywhere (11/1 and 11/16 kept it on purpose); removing the "Invalid if → cancel the limit" block (repeats "Cancel if" on each ticket); green/amber/red age colour on the "sized on balance … reported" time; showing loaded-but-unshown target_rate_pct; opening Open limits by default when only paper limits rest; a "2.0R, under the 2.5R send bar" label on paper tickets (page has no send-bar value). Still held from earlier: $0-balance caution, "—" for $0 day stop/risk, red-day/loss-streak cautions, removing the second "Nothing to place", Desk Lead clock.
- Data gaps (for Claude, outside the design pass): at $0 BloFin equity limitInputs() returns null, so on a paused day the suggested Position row reads "—" and Trade inputs doesn't render; no live price / distance-to-limit on limit tickets (loadLive doesn't fetch limit symbols); no send-bar or sent-vs-held field on limit_orders; no true "placed at" separate from created_at; limitRecord text ("backtest +0.13R/trade (278)") is fixed copy; "order updated" stamp assumes a 24h cadence for every limit; "on BloFin" wording assumes own/Moonbag-pick rows are already placed.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm install worked: full typecheck 0 errors before and after. ~184 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2026-12-31 (design pass) — Today page (the real landing page): the 3-second read
- Can I trade? is one big answer: the most you can risk on the next trade is the hero number in green; locked reads "NO" / "NOT YET" in rose with the same sentence and lock reasons. Same top panel as Prop, Setups and Scorecard.
- Plan numbers as hairline instrument cells (2×2 on a phone): Trades left, Losses left, Today, To day stop, To target, plus an "Open trades" count that jumps to the tickets. Same figures and colour rules.
- Panel footer clocks: prop balance snapshot time (green/amber/red on the Prop page's 24h rule) and "page read" (Phoenix). Prices and macro-read stamps stay at the very top.
- Stale-price warning harder to miss: same rule (over 45 min) and words, slightly larger, pulsing rose dot.
- Market fits a phone: under tablet width each coin is a stacked row with every column kept and price as the big figure (was an 820px table scrolling sideways); week/month opens, previously hover-only, show on the phone row. Table unchanged from tablet up.
- Every coin carries its own price time (phone row and under the coin name in the table), coloured on the page's 30-minute rule, so one lagging feed shows on its row.
- Prop trades to take as order-form tickets: COIN ▲ LONG / ▼ SHORT, grade, plan R, Buy/Sell limit, Stop loss, Target, footer with created, good-until and id; A+ gets the green "ready" frame; count in the title. Open trades as tickets too: Entry, Stop loss, Risk (missing risk reads "—"), opened time and id.
- Your view: hairline rows with Higher timeframe / Lower timeframe / Flip line / Wrong if as fields; a fresh view no longer has an amber border (amber = caution only); an old view still says so in rose, now with a pulsing dot. All links 40px taps; shorter header sentence.
- Files: app/dashboard/page.tsx
- Display-only additions: snapshot clock from plan.snapshot_at (only when present), "page read" clock, per-coin price_at clocks, created/good-until on setup tickets, opened time + id on open trades, Open trades count cell and setups count in the title. No loader, query, formula, threshold or show/hide condition changed; CR-78 section order untouched.
- Held back (needs Stavros's OK): a "plan didn't load" state (panel still disappears silently when the plan is missing); moving Open trades above Market (changes CR-78 order); amber/red hero on a big-news day (red_day loaded, unused — new warning); showing loaded-but-unshown open_risk, room_to_floor, room_to_firm_daily, trades_today, setup sizing, TP2/reasoning, coin changes/at_level; coins at a level sorted first; green/rose next-level colours; retiring the archived Command page.
- Data gaps (for Claude, outside the design pass): stale-price banner keys on BTC only (45 min) while the stamp goes amber at 30 min — no page-wide "oldest price"; PlanState.snapshot_at optional; rules line ("2R · +1R · 2 trades · 2 losses · 6 PM–5 AM") hard-coded while p.rules carries live values; open trades on Today have no target/size/leverage/liq/live price; setup tickets capped at 5 with no "more" link; macro.key.as_of is a bare string with no freshness colour; coin status strings print raw; desktop market table still needs 820px (scrolls on a 768px tablet); the 10/25 note about /dashboard not mirroring the A+ strip refers to the old page.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm install worked (npm ci failed: lock file out of sync with package.json — @anthropic-ai/sdk missing from package-lock.json): full typecheck 0 errors before and after. ~246 changed lines. Built on Fable.
- Stavros's reaction: (pending)

## 2027-01-01 (design pass) — Prop page: today's answer first, and everything added since 11/19 brought into the cockpit look
- ROI scoreboard (CR-169) is now a fold whose title line always shows net and "still to cover"; it opens by default as before (Fable proposed it closed — kept open so CR-169 stays visible; tap to collapse). Eval counts, fees and payouts inside.
- A breached or closed account with no open trades folds to one line (firm, program, account, stage badge, snapshot time) with everything kept inside, so the live account leads. An account with an open trade never folds.
- Top panel gets a clock footer like the Today page: "plan uses balance" snapshot (only when snapshot_at is present, same 24h green/amber/red rule), when the firm day resets, and "page read" (Phoenix).
- "N trade(s) with firm flags" on the Trades card is rose with a dot instead of grey text. Same count, same rule.
- Long lists stop pushing the page down: Trades show the newest 8 (phone: "Earlier trades · N more"; desktop: same table scrolls inside the card with a pinned header); Daily log newest 7 days; Prop journal newest 5 notes. Older rows one 40px tap away, nothing dropped.
- Daily log as hairline rows with the same five columns at fixed widths; day P&L signed (+ green, − rose, $0.00 grey — was green).
- Payouts say "received <time>" from the existing paid date; scoreboard footer shows "counted at page read" and the newest payout request time.
- Prop simulator: "Data: trade results as of … Phoenix" at the top before any run (was only in a footnote after a run); inputs, source pills and Run button are 40px taps. Top-panel band labels 10px → 11px floor.
- Files: app/dashboard/prop/page.tsx, app/dashboard/prop/sim/PropSimulator.tsx
- Display-only additions: "page read" clock, plan snapshot clock from p.snapshot_at, payout paid_at time, journal note count; one display-only condition `shelved` (breached/closed and nothing open) that decides folded vs unfolded only.
- Held back (needs Stavros's OK): ROI scoreboard closed by default or moved below the account panel; sorting live accounts above breached/closed; "no limit" instead of "97 of 99" trades left on the no-count-limit account (CR-167); rewording the rules line / "rules in full (11/13)" that still say 2 trades a day and no entries 6 PM–5 AM though CR-167 removed them on BRK-PRO-10K-2; showing payout gross next to "Your share"; stacked phone rows for the simulator's 7/8-column tables and bigger checkbox taps. Still from 11/19: "plan didn't load" notice, plain-English lock reasons, tighter snapshot window while a trade is open.
- Data gaps (for Claude, outside the design pass): mb_prop_roi() has no as-of time (scoreboard can only show page read); PlanState.snapshot_at optional; PropTrade still has no entry/stop/target/size/live price (open since 11/19); rules copy hard-coded while p.rules carries live values, and now out of step with CR-167; max_trades 99 stands in for "no limit" with no flag; unknown whether v_prop_status returns breached/closed accounts or their order (if filtered, the fold never triggers); GROK_PROP_PLAYBOOK (lib/moonbag/prop.ts) still names mentors in item 5c and shows in the "How Grok handles this account" fold; simulator hints "his rule: 2 / 3" fixed text and rulesFrom() defaults not from prop_plan_rules; journal 25 / trades 100 / days 60 load caps with no "more exist" signal.
- Reviewed from code only (the live site asked for a sign-in in the Claude browser). npm ci worked: full typecheck 0 errors before and after. ~169 changed lines. Built on Fable.
- Stavros's reaction: (pending)
