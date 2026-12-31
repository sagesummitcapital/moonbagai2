# Private prop-eval tool (built 2026-12-31)

Source: Grok's scope, journal #2617-#2622. Stavros, 2026-12-31: for his own use plus 2 family members, build it, no question to Breakout first.

## What it is
`/evals`, separate from the member app and the desk. It shows one order at a time, sized for the account, and tracks fills, results, balances, the pass, the funded stage and payouts. The user places every order. It never asks for a Breakout login and connects to nothing at Breakout.

| Part | Where |
|---|---|
| Limits, sizing, day state (pure, tested) | `lib/evals/engine.ts`, `tests/evalsEngine.test.ts` |
| Access, data, screenshots | `lib/evals/server.ts` |
| Every button | `lib/evals/actions.ts` |
| Screens | `app/evals/` (`/evals`, `/evals/admin`, `/evals/join/<token>`) |
| AI link and alerts | `lib/evals/connect.ts`, `lib/evals/mcp.ts`, `app/api/evals/`, `/evals/connect` |
| Screenshot reading | `lib/evals/readShot.ts` |
| Plans, connections, alerts, 5-minute job | `supabase/migrations/20261231210000_evals_plans_alerts.sql` (**must be applied before the site is pushed**) |
| Tables, setup picker, screenshot bucket | `supabase/migrations/20261231180000_evals_tool.sql` (applied; additive, undo in its header) |

## What Stavros asked for (2026-12-31)
- They pick the account type and size at sign-up: Classic $5K-$100K, Pro and Turbo $5K-$200K. One account per person at a time.
- "Don't have an account? Sign up here", with his Breakout code G4CMVQ. Breakout credits the code typed at checkout, so the page shows the code beside the link. The owner's own screen does not offer it: Breakout's affiliate terms 11.1 bar it on his own purchase, and on purchases by "a person connected to you", so commission on family orders may be refused.
- Balance by screenshot or typing. A screenshot is read by AI and fills the boxes in; the person checks and sends. Nobody's numbers wait for the owner any more.
- Each person can connect their own Grok or other AI: trade alerts to a webhook (with the key their app gives them), and a private read-only link into their own account.

## Choices made while building
- Trade sizes are a share of the plan's total loss limit, so every plan survives the same two losses: Classic 2.7% then 2%, Pro 2.25% then 1.67%, Turbo 1.35% then 1%. Funded: 2%, 1.67%, 1%.
- Breakout's largest position per coin is applied (their Symbols page, 12-31). Coins not in the list get $25,000.
- The funded loss limit for Pro is assumed to be 5%, same as the evaluation. The "You passed" screen tells them to check it.
- Alerts: place, cancel, limit touched, expiry within the hour, missing stop, result, balance needed (once a day), passed, payout ready. Checked every 5 minutes, each sent once, up to 3 tries.
- Cards, alerts and the link never carry the strategy name or the internal signal id (the id contains the strategy code).
- Family access opens by itself when 10K-2 is funded and its first payout is marked received. There is no manual switch. Two seats.
- The family intro states Breakout's rule on third-party ideas and shared households in plain words, and they accept that risk before starting. Nothing in the tool hides its use or linked accounts.

## Rules it enforces
- Two-shot sizing as on the desk: the first size, then the smaller one after a loss and only after the 00:30 UTC reset (percentages above). Never under a sixth of the total loss limit near the target.
- Stop + fees + slippage + 3 days of swap must stay 0.1% of the account inside both limits, counting every working order. Margin must fit.
- At most 2 working trades. In practice the first full-size trade uses nearly all of a fresh account's daily room.
- No order without a balance confirmed since the last reset and the last close.
- No order on the opposite side of a coin that the desk or another user here is already working (Breakout bans cross-account hedging).
- Only strategies with a passing 30+ trade record in today's market. Never the 1H pump-fade, fib_75, limit_sweep or his manual plans.
- Auto-pause at 10+ live trades with a negative average, for this tool only. The owner restarts them at `/evals/admin`.

## Not in it
Email alerts, several accounts per person, recording trades through the AI link (it is read-only).

## Checked
Engine tests, type-check, build, and on an isolated copy with stand-in sign-in and data: picking a plan, typed and screenshot balances, a family trade from sign-up to result, every alert type except expiry, passed and payout, failed-delivery retries, the AI link, and access when the gate is closed or a person is removed. Not checked: real sign-in, a real Breakout screenshot read by the real AI, a real Grok receiving an alert, and the live site.
