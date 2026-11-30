# NUPI AI backend: runbook

What to do when something is wrong. Every query runs in schema `nupi_ai`.

## Deploying

1. `pnpm db:migrate` against the target database (additive only; safe to run before the new code is live).
2. Start the new web process, then stop the old one with `SIGTERM` and wait up to two minutes. Replies in progress finish; a reply cut off anyway is closed by the worker within about two minutes and shown as interrupted.
3. Restart the worker (`pnpm worker`). It can be stopped at any moment.
4. `GET /api/health` must return `{ "ok": true }`.

Settings that must be right in production: `ALLOWED_ORIGINS` (the frontend's real address), `TRUSTED_PROXY_HOPS`, `S3_BUCKET` and its credentials, `DATABASE_CA_CERT` or `sslmode=verify-full`. `ALLOW_DEV_SIGNIN`, `FAKE_MODEL` and `NUPI_TEST_MODE` must not be set.

## Is it healthy?

```sql
-- Replies being written right now, and for how long
SELECT chat_messages_id, created_on, heartbeat_on FROM chat_messages WHERE status = 'streaming' ORDER BY created_on;

-- Money held for replies in progress (should be few, and none older than 10 minutes)
SELECT ai_request_logs_id, users_master_id, cost_usd, expires_on FROM ai_request_logs WHERE status = 'reserved' ORDER BY expires_on;

-- Today: requests by outcome
SELECT status, count(*), round(sum(cost_usd), 4) AS usd FROM ai_request_logs WHERE log_date = (now() AT TIME ZONE 'Asia/Kolkata')::date GROUP BY status;

-- Cache hit rate this month (expect well above 50% once chats have a few turns)
SELECT round(100.0 * sum(cache_read_tokens) / NULLIF(sum(request_tokens), 0), 1) AS cache_hit_pct FROM ai_request_logs WHERE log_date >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date AND status <> 'reserved';
```

`pnpm db:status` prints the connection, applied migrations and row counts.

## Symptoms

| Symptom | Likely cause | What to do |
|---|---|---|
| Every request is refused with "This request did not come from NUPI AI" | `ALLOWED_ORIGINS` does not include the frontend's address | Set it and restart |
| "NUPI AI is busy right now" | More than `MAX_CONCURRENT_GENERATIONS` replies at once, or Claude is rate limiting | Check the Anthropic Console for 429s; raise the setting only if the Anthropic rate limit allows |
| "The model is busy right now" | Claude returned 429 after four retries | Wait; if it persists the organisation rate limit is too low for the number of users |
| Someone is blocked with credit left | Reservations from dead requests are counted until closed | Check the reserved-rows query; start the worker if it is not running |
| Replies stay "streaming" forever | The worker is not running | Start `pnpm worker`; it closes them on its first pass |
| Rows with status `estimated` | A reply was stopped by a crash, or a fallback model has no price row | For crashes nothing to do. For prices: add the model to `ai_model_master`, then set prices with `PATCH /api/admin/models/{code}` |
| Spend in the app differs from the Anthropic Console | Prices changed, or estimated rows | Compare `ai_model_master` with Anthropic's pricing page; count `estimated` rows |
| Uploads fail in production | `S3_BUCKET` or its credentials are missing, or the reverse proxy limits bodies below 32 MB | Fix the setting or the proxy limit |
| Audit rows show the proxy's address | `TRUSTED_PROXY_HOPS` is too low | Set it to the number of your own proxies in front of this service |

## Money

- The source of truth is `ai_request_logs`. `user_token_quota.consumed_*` and `token_ledger` are bookkeeping written in the same transaction.
- A refund is a new row, never an edit: insert a row with a negative `cost_usd` and a note in the audit log.
- The backstop is the spend limit on the Anthropic workspace in the Console. Keep it a little above the company credit.

## Tests

`pnpm test` runs the unit tests. `pnpm test:api` starts the real server against a throwaway `<database>_test` database with a stand-in model and runs the end-to-end tests; it needs a PostgreSQL it may create databases on, and no Claude key.
