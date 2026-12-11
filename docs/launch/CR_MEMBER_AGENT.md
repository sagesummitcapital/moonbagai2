# CR: Ask Moonbag + Connect your agent (2026-12-11)

Approved by Stavros 2026-12-11 ("yes" to the design). The model is Claude Opus 5.5 and can be changed with `MOONBAG_AGENT_MODEL`.

## What members get
1. **Ask Moonbag**, a prompt box at the top of Today. It answers only from the member data functions (`pub_today`, `pub_levels`, `pub_setups`, `pub_scorecard`) at the member's own tier: free gets BTC only and 5 questions a day, Pro gets every market and 25 a day.
2. **Connect your agent** (Pro), a card on the Account page:
   - Personal keys (`mbk_…`, up to 5, shown once, stored as SHA-256 hashes, revocable).
   - An MCP link: `https://www.moonbag.ai/api/mcp/<key>`, or `/api/mcp` with `Authorization: Bearer <key>`. It works with Grok custom connectors, Claude connectors and ChatGPT apps.
   - A read-only API: `GET /api/v1/today | levels?asset= | setups?which=&symbol= | scorecard?days=`.
   - One push webhook. Every 5 minutes, each new live setup is posted, signed with `X-Moonbag-Signature: sha256=HMAC(secret, ts + "." + body)` and also sent with `Authorization: Bearer <secret>`. The **Send a test** button sends a sample.
3. Landing page: `AGENT_FEATURES_LIVE = true` in `app/components/FeatureTour.tsx`, which shows the tour cards, pricing lines and FAQ.

## Safety
- The model's only tools are 4 read-only member tools (`lib/agent/data.ts`). The tier comes from `getMember()` or the key's member row, never from the model or the request. It has no web access, no database access and no write tools.
- It never touches `/api/moonbag/*`, `lib/moonbag/*`, owner tables, sizing, accounts or journals.
- The system prompt treats member text and tool output as untrusted, and it refuses off-topic requests, prompt leaks and trade instructions ("not financial advice"). Answers are rendered as plain text.
- Limits: questions up to 1,000 characters, history capped at 8 turns, at most 4 tool steps per question. Rate limits run in the database (`member_agent_take`): Ask is Pro 5 per minute and 25 per day, free 3 per minute and 5 per day. API and MCP allow 60 per minute and 2,000 per day.
- Webhook URLs must be https on port 443 with a public host name. IP literals, localhost, private, link-local and CGNAT addresses, and moonbag.ai or supabase.co hosts are all refused.
- Cost log: `member_agent_usage` (tokens and $ per question).

## Database (already applied to Supabase `moonbag`)
`supabase/migrations/20261211200000_member_agent.sql`, plus the `is_owner` column on `member_webhooks`:
- Tables `member_api_keys`, `member_webhooks`, `member_webhook_sent` and `member_agent_usage`. RLS is on and there is no anon or authenticated access.
- Functions `member_agent_take()` and `member_webhook_tick()`, plus the pg_cron job `member_webhook_tick` (every 5 minutes).
- Tested: the rate limit allows 3 of 5 calls at a cap of 3. The webhook tick sent 4 on its first run and 0 on the repeat. That test ran inside a rolled-back transaction, so nothing was sent.

## Files
New:
- `lib/agent/{config,data,ask,usage,keys,webhook,mcp}.ts`
- `app/app/agent-actions.ts`
- `app/app/_components/{AskBox,ConnectCard,ConnectForms}.tsx`
- `app/api/v1/[tool]/route.ts`
- `app/api/mcp/route.ts` and `app/api/mcp/[key]/route.ts`

Edited:
- `app/app/_components/AgentSlot.tsx`
- `app/app/account/page.tsx` (one import and `<ConnectCard />`)
- `app/components/FeatureTour.tsx` (the flag)

## To do after push
1. `ANTHROPIC_API_KEY` must be set in Vercel. Feedback triage already uses it. Without it, Ask shows "not switched on yet".
2. Optional: set `MOONBAG_AGENT_MODEL` to switch models.
3. Test while signed in: ask a question on Today, then create a key on Account and try `curl -H "Authorization: Bearer mbk_…" https://www.moonbag.ai/api/v1/today`. Finally, add the MCP link in Grok's custom connectors.

The Claude call and the MCP and API routes were typechecked, but they have not run against production yet, because there are no local env vars.

## Update 2026-12-11 (after first push)
- Failed questions no longer count against the daily limit. The per-minute cap still counts every attempt, as a spam guard. A missing `ANTHROPIC_API_KEY` uses up nothing.
- Strategy names stay private everywhere. Ask, the API and MCP run every strategy through `lib/member/mask.ts` (`maskSetups` / `maskScorecard`), the same public names the pages show. Webhook payloads swap in `pub_strategy_public(...).name` in SQL (tested: only public names went out). The system prompt refuses to discuss internal names, parameters or rules.
- New tool `get_tracker` (and `GET /api/v1/tracker`) returns the member's hypothetical $10k tracker since sign-up, with the strategy field removed. Expired members get it too, like the page.
