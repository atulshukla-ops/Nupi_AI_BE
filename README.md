# NUPI AI — backend

The API for NUPI AI, the company's internal Claude chat assistant. This repository is the **backend only**. The web interface lives in the frontend repository (`Nupi-AI`), which forwards every `/api/*` request to this service.

| | |
|---|---|
| Language | TypeScript |
| Runtime | Node.js 22 or newer, pnpm 12 |
| Framework | Next.js 16 route handlers (API routes only, no pages) |
| Database | PostgreSQL, schema `nupi_ai`, plain SQL through `pg` |
| AI | Claude through `@anthropic-ai/sdk` |
| File storage | Any S3-compatible bucket |

## Run it

```bash
pnpm install
cp .env.example .env.local   # then fill it in
pnpm db:migrate              # applies db/migrations/*.sql once each (additive only)
pnpm db:seed                 # roles, models and prices, teams, skills, settings, admins
pnpm dev                     # http://localhost:4000
pnpm worker                  # second process: closes budget reservations of requests that died
```

`GET http://localhost:4000/api/health` returns `{ "ok": true }` when the service can reach the database.

Then start the frontend, which expects this service at `http://localhost:4000` by default.

## How the frontend reaches it

The browser never calls this service directly. It calls `/api/...` on the frontend's own address, and the frontend's server forwards the request here. Because the browser only ever sees one address, the session cookie and streaming replies work with no CORS setup. In production, keep this service on a private network that only the frontend (or the reverse proxy) can reach.

## Where things live

| Folder | Contents |
|---|---|
| `src/app/api/` | The HTTP endpoints. Each file is thin: check the session, validate the body, call `src/server`. |
| `src/server/` | All server logic. |
| `src/server/chat/` | How a prompt is built and replayed. |
| `src/server/billing/` | Token prices and cost calculation. |
| `src/server/files/` | Upload checks, storage, the Anthropic Files API. |
| `src/server/db.ts`, `repo.ts`, `auth.ts`, `schemas.ts` | Database pool and transactions, SQL, sessions and guards, request validation. |
| `src/shared/` | `types.ts`, `user-types.ts` (teams, models, list prices) and `seed/` (starting prompts and skills, demo people). **The frontend repository holds the same `types.ts`, `user-types.ts` and `seed/seed.json`; change both together.** |
| `db/migrations/` | SQL migrations, applied in filename order. |
| `scripts/` | `migrate.ts`, `seed.ts`. |

## Endpoints

| Area | Routes |
|---|---|
| Health | `GET /api/health` |
| Sign-in and account | `POST /api/auth/google`, `GET/POST /api/auth/dev`, `POST /api/auth/details`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, `GET/PATCH /api/me`, `GET /api/bootstrap` |
| Chats | `POST /api/chats`, `PATCH/DELETE /api/chats/{id}`, `GET /api/chats/{id}/messages`, `DELETE /api/chats/{id}/messages?from=`, `GET /api/chats/search?q=`, `PATCH /api/messages/{id}` |
| Sending a message | `POST /api/chat` (streams NDJSON), `POST /api/chat/stop`, `GET /api/messages/{id}` |
| Files | `GET/POST /api/files`, `DELETE /api/files/{id}` |
| Memory | `GET/POST/DELETE /api/memory`, `PATCH/DELETE /api/memory/{id}`, `POST /api/admin/memory/run` |
| Admin | `GET /api/admin/models`, `PATCH /api/admin/models/{code}`, `GET /api/admin/users`, `PATCH/DELETE /api/admin/users/{id}`, `PATCH /api/admin/settings`, `PATCH /api/admin/types/{type}`, `POST /api/admin/skills`, `PATCH/DELETE /api/admin/skills/{id}` |

Authentication is the `nupi_session` httpOnly cookie. Errors are `{ "message": "...", "code": "..." }`.

### Sending a message

`POST /api/chat` takes the user's own text, an optional `skillId`, `fileIds`, and a `requestId` the browser generates per send. The server saves the turn, applies the skill template from the database, builds the prompt and streams the reply. The blocks built for a turn are stored in `chat_messages.content_blocks` and replayed unchanged on later turns. Sending the same `requestId` twice returns the first reply instead of generating and charging again. Edit and Regenerate use the same call (`replaceFrom`, `regenerate`).

Request bodies are validated with Zod (`src/server/schemas.ts`); multi-step writes run in one transaction (`withTransaction` in `src/server/db.ts`).

### Files

A file is uploaded when it is attached (`POST /api/files`), checked by its bytes (PDF, Word `.docx`, PNG/JPEG/GIF/WebP, or a text file; up to 30 MB), and stored once per person. Rows live in `chat_attachments`; the stored object is the source of truth and the Anthropic Files API id is a cache that is rebuilt when missing.

A message stores a reference to each file, and the server turns it into model input on every request, so a document stays in the conversation on later turns, after a reload and on another device. Deleting a file removes it from storage, from Anthropic and from every chat that used it; those messages tell the model the file was deleted.

### Prompt caching and cost

Every model call caches the unchanged start of the request: the team prompt first (kept for an hour, shared by every chat of that team), then the person's instructions, then a moving breakpoint at the end of the conversation. A chat keeps the team prompt and instructions it started with (`chat_master.system_prompt_snapshot`, `instructions_snapshot`), so later edits apply to new chats and never invalidate a running chat's cache. Never add anything that changes per request (dates, ids) to the system blocks.

Cost is computed in `src/server/billing/pricing.ts` from the usage the API reports, in five classes: uncached input, 5-minute cache writes, 1-hour cache writes, cache reads and output. Prices are columns on `ai_model_master`, including the Haiku 5.5 step above 100,000 prompt tokens. `ai_request_logs.request_tokens` is the whole prompt. Cache hit rate for a period is `sum(cache_read_tokens) / sum(request_tokens)`.

A team prompt edit stores the previous and new text in `admin_audit_log.details`, which is the prompt history.

### Replies survive a dropped connection

A reply does not depend on the browser staying connected. While it is written, its text is saved to `chat_messages` every three seconds (`heartbeat_on` is refreshed each time). Closing the tab, losing the network or the frontend restarting does not stop it; only `POST /api/chat/stop` does. When the browser comes back it reads the message with `GET /api/messages/{id}` until its status is no longer `streaming`.

If this service itself stops mid-reply, the worker closes the reply within about two minutes: the saved text is kept, the reply is marked `interrupted` and charged as an estimate.

When deploying, send `SIGTERM` and give the process up to two minutes to finish replies in progress before killing it. Any reverse proxy in front must not buffer responses and must allow five-minute requests.

### Limits and protection

| Protection | Rule |
| --- | --- |
| Sign-in attempts | 10 per minute per client address |
| Messages | 20 per minute per person, on top of the daily cap and budgets |
| File uploads | 30 per hour per person |
| Replies in progress | 2 per person; `MAX_CONCURRENT_GENERATIONS` (default 8) across everyone, the rest wait up to 20 seconds |
| Model errors | 429 and 5xx from Claude are retried up to 4 times with backoff |
| Cross-site requests | A request whose `Origin` is not in `ALLOWED_ORIGINS` is refused |
| Client address | Taken from the entry our own proxy wrote in `X-Forwarded-For` (`TRUSTED_PROXY_HOPS`), never from what the client sent |
| Database TLS | `DATABASE_CA_CERT` or `sslmode=verify-full` verifies the server; plain `sslmode=require` logs a warning in production |

The counters and the Stop registry live in this process's memory. That is correct while one web process serves the API. Before running several, move them to a shared store and route Stop to the process that is writing the reply.

### Long chats

`GET /api/bootstrap` returns the list of chats but not their messages; a chat's messages are loaded with `GET /api/chats/{id}/messages` when it is opened. `GET /api/chats/search?q=` finds chats by words in their title or messages.

Compaction is off by default. Setting a model's `compactionTrigger` (minimum 50,000 prompt tokens) with `PATCH /api/admin/models/{code}` turns it on for that model: once a chat's prompt passes the trigger, Claude summarises the older part, the summary is stored with that reply (`chat_messages.content_blocks`), and later requests start from the summary. The original messages stay in the database and on screen. The summarising pass is billed and included in that reply's usage row. It has been tested with the stand-in model only; turn it on for one model and check a long chat before enabling it everywhere.

### Memory

The assistant remembers a short list of lasting facts about each person (their role, projects, the people and tools they work with, how they like answers), so they do not have to repeat them in every chat. Rules are in `src/server/memory/rules.ts`.

- **How facts are found.** The worker reads a chat once it has been quiet for `MEMORY_IDLE_MINUTES` (default 10). A small model (Haiku 5.5) proposes facts; the code decides. A proposal is stored only if the exact quote it cites appears in a message the person typed, its category is on the allowed list, and it is not a credential, an identity or payment number, or a private matter (health, personal finances, beliefs). Assistant replies and file contents are never evidence, so a document cannot plant a memory.
- **Changed facts.** A correction replaces the old memory and keeps it as history (`supersedes_id`).
- **How they are used.** When a chat starts, the person's memories (pinned first, then most recently confirmed, at most about 1,200 tokens) are saved on the chat as `memory_snapshot` and sent in the second system block on every request. The snapshot never changes during the chat, so it stays cached. New memories appear in the next chat.
- **Limits.** 50 active memories per person, 200 characters each, at most 5 new ones per chat read. Unpinned memories nobody confirmed for 180 days expire. Deleted ones are purged after 30 days.
- **Control.** People list, add, reword, pin and delete their own memories, switch memory off (`PATCH /api/me { memoryEnabled }`), or start a temporary chat (`POST /api/chats { temporary: true }`) that neither uses nor creates memories. Nobody else can read a person's memories through the API; `POST /api/admin/memory/run` returns counts only.
- **Cost.** Extraction is logged in `ai_request_logs` with `kind = 'memory'` under the person's team. It counts against the team and company budgets, never against the person's own credit.

The extraction prompt has been tested with the stand-in model only. Before relying on it, run it on real conversations with a Claude key and review what it stores.

### Searching earlier chats

The model is given one tool, `search_past_chats`, so it can answer questions like "what did we decide last month?". Rules are in `src/server/chat/recall-rules.ts`; the search itself is in `src/server/chat/recall.ts`.

- **Whose chats.** Always the signed-in person's own, taken from the session. The model supplies only the words to look for. The current chat, deleted chats and temporary chats are never searched.
- **How.** PostgreSQL full-text search over message text (`chat_messages.content_tsv`). Only letters and digits from the model's query are used, matched as "any of these words" and ranked; up to 6 excerpts come back, at most 2 per chat, labelled as reference material.
- **When.** Only when the model decides it needs to. An ordinary message costs nothing extra beyond the tool's description in the cached prefix. The tool is not offered in temporary chats or when the person has switched memory off.
- **Cost and storage.** A reply that searches is two or more model calls (at most 3 searches per reply). All of them are charged on the reply's single usage row, and the text before and after the lookup is stored as one message. The browser receives a `{t:"tool"}` line while a lookup runs.

Tested with the stand-in model only. Tool use is the part most likely to behave differently on the real API, so try it with a Claude key before relying on it.

### Budgets

Money is checked at three levels before every reply: the person's monthly credit, the team's monthly budget and the company credit, plus a daily message cap and a limit of two replies in progress per person. The rules are in `src/server/billing/budget.ts`.

- **Zero means zero.** A credit or budget of 0 allows no spending. "No limit" is an explicit flag (`user_token_quota.is_unlimited`, `user_type_master.is_unlimited`), set with the admin action `unlimited` or `budgetUnlimited`. Setting an amount switches the flag off. Migration `0006` marks everyone who had 0 before as unlimited so nothing changes on the day it runs; review them afterwards.
- **Reservations.** Before the model is called, the estimated cost is written to `ai_request_logs` with status `reserved`, inside a transaction that locks the person's quota row. Spend is summed from that table, so parallel requests see each other and a budget can be overshot by at most one request. When the reply ends the same row gets the real tokens and cost; when nothing was generated it is released at no charge.
- **Requests that die.** A reservation left open for 10 minutes is closed by `pnpm worker` (and for the sender on their next message): the prompt is charged at the uncached price, the row is marked `estimated` and the reply `interrupted`.
- **Fallback models.** When a fallback model answers, each attempt is billed at the prices of the model that ran it (`usage.iterations`). A model with no row in `ai_model_master` is billed like the requested model and the row is marked `estimated`; add the model with `PATCH /api/admin/models/{code}` after inserting it.
- **Periods.** "This month" and "today" start at midnight in `BUSINESS_TZ` (default `Asia/Kolkata`), whatever clock the database server uses.

Also set a spend limit on the Anthropic workspace in the Console, a little above the company credit. It is the backstop if this accounting ever fails.

## Database

Everything lives in schema `nupi_ai`. `0001_base_from_cto.sql` is the CTO's base (roles, screens, users, models, quota, request logs, ledger). Later migrations only add to it: teams, skills, chats, messages, attachments, sessions, settings and the audit log (`0002`), stored content blocks and reply state (`0003`), cache prices and per-chat prompt snapshots (`0004`), file storage columns (`0005`), budget reservations and the unlimited flags (`0006`), the reply heartbeat (`0007`), the per-model compaction trigger (`0008`), the memory table (`0009`), the full-text index for searching earlier chats (`0010`). The migration script refuses `DROP`, `TRUNCATE`, `DELETE FROM` and anything outside `nupi_ai`.

Roles: `Admin` (founders only, assigns roles), `SubAdmin` (everything an admin does except roles), `Member`. Every admin action is written to `admin_audit_log`.

## Working without a Claude key

Set `FAKE_MODEL=1` in `.env.local` to replace Claude with a predictable stand-in (`src/server/fake-model.ts`). Replies start with `FAKE[...]` and describe what the model was sent. It is refused in production. Remove the line to talk to the real model.

`pnpm test:api` uses the same stand-in. It creates a throwaway database named `<your database>_test` on the server `DATABASE_URL` points at, migrates and seeds it, starts the real server on port 4100 in test mode, and runs `tests/api.test.ts` (sign-in, chat, caching fields, edit and regenerate, Stop, reply recovery, budgets under parallel requests, the reaper, files, admin). Test mode only works when the database name ends in `_test`.

See `docs/RUNBOOK.md` for deploying and for what to check when something is wrong. `Dockerfile` builds one image for the web process, the worker and the migrations. `.github/workflows/ci.yml` runs lint, typecheck, unit tests and the API tests on every push.

## Checks

```bash
pnpm typecheck   # tsc --noEmit
pnpm lint
pnpm test:api    # end-to-end: real server + real PostgreSQL + stand-in model (no Claude key needed)
pnpm db:status   # read-only: connection, applied migrations, row counts
pnpm test        # unit tests: prompt building, recall, pricing, budgets, limits, memory rules, file detection
```
