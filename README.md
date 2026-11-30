# NUPI AI — UI prototype

Internal Claude chat dashboard for the NUPI team. **This stage is UI only:**
every screen and flow works against mock data in the browser. There is no
database, no real Google login and no Anthropic API key yet. Those are wired
in after the UI is approved.

## Run it

```bash
pnpm install
pnpm dev
```

Open <http://localhost:3000>. Data lives in your browser's localStorage under
the key `nupi-ai-prototype`; use **Prototype → Reset all data** to start fresh.

## What's in the UI

- **Landing (`/`)** with a one-time animated splash, hero stage of the seven mascots, how-it-works, team cards and privacy.
- **Onboarding (`/signup`)**: pick a team (the mascot steps forward and offers playable demo chips), mock Google sign-in restricted to the company domain, details form.
- **Waiting (`/waiting`)**: mascot holding the ticket, request timeline, skills preview.
- **Chat (`/chat`)**: floating sidebar, welcome state with suggestion cards, streaming replies with the team mascot, skill chips, **slash commands** (type `/` in the composer, arrows + Enter), a **model switcher** with Fable / Opus / Sonnet / Haiku cards (Founders can switch per chat), files panel, and a per-team **guided tour** whose last step runs a live demo.
- **Admin**, **Settings**, **Privacy** and the out-of-credit **Paused** screen, all in light and dark.

Brand: the official NUPI mark is `public/brand/nupi-mark.png` (from nupi.co.in) and the palette follows it (navy ink, teal signature). Fonts are Sora (headings) and Plus Jakarta Sans (body). 3D icons in `public/icons3d` come from Microsoft's Fluent 3D emoji set (MIT licence).

Mascot art lives in `public/mascots/<type>.png` (founder, legal, marketing, sales, hr, qa, finance). Hidden prompts in `src/shared/seed/seed.json` carry NUPI company facts taken from nupi.co.in (IRIS, AURA, MANDI, Offers Engine, Retail Intelligence) and each team has eight or nine slash-command skills with full prompt templates, including `/write-prompt` for everyone and Reel, LinkedIn, Instagram and X skills for Marketing. System prompts follow a fixed structure: role, audience, tone, company facts, always/never, output patterns, quality bar, universal rules.

## Models

Everyone can switch models per chat among Opus, Sonnet and Haiku. Fable is available to Founders only; this is enforced in `modelsFor()` and never advertised in the UI.

## Credits model

- Every account waits for admin approval after its first Google sign-in, returning or not.
- **Type settings** holds a monthly budget per team; the seven budgets must fit inside the $200 company credit.
- **Approvals** asks the admin to assign a per-person monthly credit from the team's unassigned budget (presets, "all remaining", validated against the limit).
- **Credit allocation** (admin): the monthly company credit is editable at the top (default $200); sliders split it across teams; budgets cannot drop below what is already assigned to members.
- **Users by type** shows each person's spend against their credit, an **Access** toggle (off = signed out immediately, login blocked, enables Delete) and a **Credits** toggle (paused = access kept, spending stopped). Click the credit cell to change the amount.
- In chat, a paused or exhausted credit disables the composer with a plain message; the chats stay readable.

## The Prototype panel (bottom-right)

Exists only in this stage and is removed with the real backend.

- **Act as** — jump into any seeded account (admin, each team, a pending user, a switched-off user) or log out.
- **Simulate monthly credit used** — 50% / 85% (warning banner) / 100% (hard stop with sleeping mascot).
- **Reset all data** — restores the seed.

## What to test

1. **Sign-up:** `/signup` → pick a team → *Continue with Google* (mock picker) → use a new `@nupipay.com` address → details form → *Waiting for approval*. Try a non-company email to see the domain refusal.
2. **Approve:** Prototype → act as *Akash Tripathi (Admin)* → Admin → Approvals → approve the new person. Then act as that person: they land in chat.
3. **Switch off / delete:** Admin → Users by type → toggle someone off (confirm step). If you are acting as them in another tab they are bounced to sign-in. Delete is only enabled while off.
4. **Chat:** streaming reply (fake, word by word), Stop button, Regenerate, Edit last message, copy reply, copy code block, thumbs up/down, attach files (chips + right panel), skill pills (click with text in the box to run immediately, or click first then paste).
5. **History:** auto titles, search (titles and bodies), rename, pin, delete with confirm. Each user only ever sees their own chats.
6. **Board Member** can switch model per chat from the top bar; other types see a fixed badge.
7. **Admin → Credit usage** chart, **Type settings** (edit prompt, model, length, file upload, add/rename/disable/delete skills).
8. **Settings:** personal instructions, theme (device / light / dark), log out everywhere.
9. **Mobile:** sidebar becomes a drawer; composer stays at the bottom.

## Where things live

One app, one language. The frontend and the backend are both written in **TypeScript** and ship together as a single **Next.js** application: there is one repository, one install and one deploy. The frontend is React; the backend is Next.js API routes running on Node.js, talking to PostgreSQL and the Claude API.

The folders say which side a file belongs to:

| Folder | Side | What is in it |
|---|---|---|
| `src/app/api/` | **Backend** | The HTTP endpoints (`/api/chat`, `/api/files`, `/api/admin/*`, ...). Each file is thin: check the session, validate the body, call `src/server`. |
| `src/server/` | **Backend** | All server logic. Never imported by browser code: the files that touch the database, sessions or API keys start with `import "server-only"`, which fails the build if a browser file imports them. |
| `src/server/chat/` | Backend | How a prompt is built and replayed. |
| `src/server/billing/` | Backend | Token prices and cost calculation. |
| `src/server/files/` | Backend | Upload checks, storage, the Files API. |
| `src/server/db.ts`, `repo.ts`, `auth.ts`, `schemas.ts` | Backend | Database pool and transactions, SQL, sessions and guards, request validation. |
| `db/migrations/` | Backend | SQL migrations, applied in order by `pnpm db:migrate`. |
| `scripts/` | Backend | `migrate.ts`, `seed.ts`. |
| `src/app/` (everything except `api/`) | **Frontend** | Pages: landing, sign-up, chat, settings, admin. |
| `src/components/` | **Frontend** | React components (chat, admin, landing, shared, `ui`). |
| `src/hooks/` | Frontend | React hooks. |
| `src/lib/` | **Frontend** | Browser code: `store.ts` (state), `api.ts` (fetch wrapper), `chat/stream.ts` (reads the reply stream). |
| `src/shared/` | Both | Plain types and constants used by both sides: `types.ts`, `user-types.ts`, `seed/` (starting prompts and skills). No database or browser code. |
| `public/` | Frontend | Logo, mascots, icons. |

Rules that keep the two sides apart:

- Browser code (`src/components`, `src/lib`, `src/hooks`, pages) must not import from `src/server`. The build fails if it does.
- `src/server` must not import from `src/components`, `src/lib` or `src/hooks`.
- Both sides may import from `src/shared`.

## Next stage (not started)

Supabase project + schema with RLS, Google provider, `/api/chat` streaming route
with the hidden prompt, server-side credit and daily caps, Resend emails,
Storage uploads, then Vercel. See `nupi-ai` spec for details.

## Running against Postgres (current state)

Users, approvals, chats, messages, settings, skills and usage now live in Postgres, in a dedicated schema `nupi_ai`. Attachment bytes still stay in the browser until object storage is wired.

```bash
pnpm db:migrate          # applies db/migrations/*.sql once each (additive only, refuses DROP/TRUNCATE/public.*)
SEED_DEMO=1 pnpm db:seed # roles, screens, models, teams, skills, settings, bootstrap admins (+ demo people)
pnpm dev
```

`.env.local` (gitignored, never commit):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Only the `nupi_ai` schema is used. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_WORKSPACE_ID` | Server-only model access. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google Identity Services button on `/signup`; the server verifies the ID token against it. |
| `NEXT_PUBLIC_GOOGLE_SIGNIN=off` | Sign-in button opens a test-account picker backed by `/api/auth/dev` (never active in production). Remove once Google allows the origin. |
| `ALLOW_DEV_SIGNIN=1` | Server-only switch that the test picker also needs. It lets anyone sign in as anyone by email, so set it only on your own machine, never on a shared or deployed environment. |
| `NEXT_PUBLIC_ADMIN_EMAILS` | Emails seeded as approved Founder admins. |

### Sending a message

The browser makes one call, `POST /api/chat`, with the user's own text, an optional `skillId`, and a `requestId` it generates per send. The server saves the turn, applies the skill template from the database, builds the prompt, and streams the reply. The blocks sent to the model are stored in `chat_messages.content_blocks` and replayed unchanged on later turns. Sending the same `requestId` twice returns the first reply instead of generating and charging again. Edit and Regenerate use the same call (`replaceFrom`, `regenerate`).

Request bodies are validated with Zod (`src/server/schemas.ts`); multi-step writes run in one transaction (`withTransaction` in `src/server/db.ts`).

### Files

A file is uploaded when it is attached (`POST /api/files`), checked by its bytes (PDF, Word `.docx`, PNG/JPEG/GIF/WebP, or a text file; up to 30 MB), and stored once per person. The message then carries only the file's id. Rows live in `chat_attachments`; the stored object is the source of truth and the Anthropic Files API id is a cache that is rebuilt when missing.

A message stores a reference to each file, and the server turns it into model input on every request, so a document stays in the conversation on later turns, after a reload and on another device. **My files** in the composer attaches an earlier upload to any chat. Deleting a file removes it from storage, from Anthropic and from every chat that used it; those messages tell the model the file was deleted.

| Variable | Purpose |
| --- | --- |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Any S3-compatible storage. Required in production. |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE=1` | Only for non-AWS services such as Cloudflare R2 or MinIO. |
| `FILE_STORAGE_DIR` | Local development only: without `S3_BUCKET`, files go to this folder (default `.data/files`). Refused in production. |

The reverse proxy in front of the app must allow request bodies of at least 32 MB on `/api/files`.

### Prompt caching and cost

Every model call caches the unchanged start of the request. The team prompt is the first cached block (kept for an hour and shared by every chat of that team), the person's instructions come next, and a moving breakpoint follows the end of the conversation. A chat keeps the team prompt and instructions it started with (`chat_master.system_prompt_snapshot`, `instructions_snapshot`), so an admin's prompt edit or a change to personal instructions applies to new chats and never invalidates the cache of a running one. Never add anything that changes per request (dates, ids) to the system blocks.

Cost is computed in `src/server/billing/pricing.ts` from the usage the API reports, in five classes: uncached input, 5-minute cache writes, 1-hour cache writes, cache reads and output. The prices are columns on `ai_model_master`, including the Haiku 5.5 step above 100,000 prompt tokens. `ai_request_logs.request_tokens` is the whole prompt; `cache_read_tokens`, `cache_write_5m_tokens` and `cache_write_1h_tokens` break it down. Cache hit rate for a period is `sum(cache_read_tokens) / sum(request_tokens)`.

The previous and new text of a team prompt edit are stored in `admin_audit_log.details`, which is the prompt history.

### Checks

```bash
pnpm typecheck   # tsc --noEmit
pnpm lint
pnpm test        # unit tests for the prompt-building rules (node:test through tsx)
```

Run `pnpm db:migrate` after pulling: migrations `0003` to `0005` add the columns the chat route and file storage need. Then run `pnpm db:seed` once so a fresh database gets the cache prices.

### Schema

`db/migrations/0001_base_from_cto.sql` is the CTO's base (roles, screens, users, models, quota, request logs, ledger), unchanged except for the schema name. `0002_nupi_ai_extensions.sql` adds teams (`user_type_master`), skills, chats, messages, attachments, sessions, company settings, an admin audit log, and Google/approval columns on `users_master`. Credits are tracked in USD alongside the token columns; `ai_request_logs` is the authoritative spend record.

### Roles

`Admin` (founders only, assigns roles), `SubAdmin` (everything an admin does except roles), `Member`. Every admin action is written to `admin_audit_log`.
