# Private prop-eval tool v1 (built 2026-12-31)

Source: Grok's scope, journal #2617-#2622. Stavros, 2026-12-31: for his own use plus 2 family members, build it, no question to Breakout first.

## What it is
`/evals`, separate from the member app and the desk. It shows one order at a time, sized for the account, and tracks fills, results, balances, the pass, the funded stage and payouts. The user places every order. It never asks for a Breakout login and connects to nothing at Breakout.

| Part | Where |
|---|---|
| Limits, sizing, day state (pure, tested) | `lib/evals/engine.ts`, `tests/evalsEngine.test.ts` |
| Access, data, screenshots | `lib/evals/server.ts` |
| Every button | `lib/evals/actions.ts` |
| Screens | `app/evals/` (`/evals`, `/evals/admin`, `/evals/join/<token>`) |
| Tables, setup picker, screenshot bucket | `supabase/migrations/20261231180000_evals_tool.sql` (applied; additive, undo in its header) |

## Working defaults (Stavros can change them)
- Classic $10K only. No affiliate code. Cards show the order plus one line of record, never the strategy's name.
- Family screenshots are checked by hand at `/evals/admin`. The owner's own numbers count at once.
- Family access opens by itself when 10K-2 is funded and its first payout is marked received. There is no manual switch. Two seats.
- The family intro states Breakout's rule on third-party ideas and shared households in plain words, and they accept that risk before starting. Nothing in the tool hides its use or linked accounts.

## Rules it enforces
- Two-shot sizing as on the desk: 2.7%, then 2% after a loss and only after the 00:30 UTC reset; 2% funded. Never under 1% near the target.
- Stop + fees + slippage + 3 days of swap must stay $10 inside both limits, counting every working order. Margin must fit.
- At most 2 working trades. In practice the first full-size trade uses nearly all of a fresh account's daily room.
- No order without a balance confirmed since the last reset and the last close.
- No order on the opposite side of a coin that the desk or another user here is already working (Breakout bans cross-account hedging).
- Only strategies with a passing 30+ trade record in today's market. Never the 1H pump-fade, fib_75, limit_sweep or his manual plans.
- Auto-pause at 10+ live trades with a negative average, for this tool only. The owner restarts them at `/evals/admin`.

## Not in v1
Notifications (users must open the page), automatic screenshot reading, Pro and Turbo, several accounts per person.

## Checked
Engine tests, type-check, build, and the owner and family flows in a browser against stand-in sign-in and data. Not checked: real sign-in, the real screenshot bucket and the live site, because the keys live in Vercel.
