# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Design

Before any UI/component work, read DESIGN.md and follow its tokens, type scale, and component conventions.

## Agent skills

### Issue tracker

GitHub Issues (`ShaitoMo/staff-track`), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary, unchanged: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Code graph (graphify)

`graphify-out/` holds a knowledge graph of the repo. For questions about how code connects (what
calls X, where Y is used, how a flow crosses layers), check it before grepping: `graphify query
"<question>"`, `graphify explain "<symbol>"`, `graphify path "<A>" "<B>"`; `graphify-out/GRAPH_REPORT.md`
has the community map. It can lag the code, so confirm in the source before editing. After larger
changes, refresh it with `/graphify . --update`.

## Commands

```bash
# Local database + auto-scheduler (the app itself runs directly via npm, not in Docker)
docker compose up -d        # Postgres, and the OR-Tools scheduler on :8000 (scheduler/)
npx prisma migrate deploy
npx prisma db seed          # wipes and reloads the demo chain (3 branches, dates relative to today);
                             # every seeded user logs in with password 123456 — accounts in
                             # docs/demo-accounts.md. Uploads placeholder photos to R2.
                             # Refuses a non-localhost DB unless SEED_ALLOW_REMOTE=1 (e.g. Supabase).

npm run dev                 # Next.js dev server (Turbopack), http://localhost:3000
npm run build                # production build
npm run start                 # run the production build

npm test                      # full Jest suite (ts-jest, Node env)
npx jest src/lib/task-status.test.ts   # single test file
npx jest -t "some test name"           # by test name

npx tsc --noEmit              # typecheck — see gotcha below
npm run lint                  # ESLint (flat config)

# Auto-scheduler (Python, scheduler/) — Jest never sees it
cd scheduler && py -m venv .venv && .venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m pytest        # solver + HTTP tests

npm run job:top-up            # src/jobs/top-up-instances.ts — recurring task-instance
                               # top-up/prune; idempotent, meant to be cron'd
npm run job:sweep-photos      # src/jobs/sweep-orphan-photos.ts — deletes R2 photos no media row
                               # points at, once a day old; idempotent, meant to be cron'd
npm run job:prune-audit       # src/jobs/prune-audit-entries.ts — deletes audit entries older than 12 months;
                               # idempotent, meant to be cron'd
```

**Typecheck gotcha:** API route handlers use Next's generated `RouteContext<'/path/[param]'>` ambient
type from `.next/types/`. Running `tsc --noEmit` against a fresh checkout (no `.next/` yet) fails with
`Cannot find name 'RouteContext'` on every dynamic route — run `npm run build` or `npm run dev` at least
once first to generate those types.

**Photo storage:** task completion photos live in a private Cloudflare R2 bucket, reached via its S3
API (`src/lib/storage.ts`). Copy `.env.example` to `.env` and set the four `R2_*` vars from an R2 API
token with Object Read & Write on the bucket. The browser uploads straight to R2 with a signed URL, so
the bucket needs a CORS rule allowing `PUT` (and `GET`) with header `Content-Type` from each app origin
(`http://localhost:3000`, production) — without it every upload fails with "The photo didn't upload".
`media.file_path` holds the object key, not a URL; `GET /api/media/:id/file` checks access, then
redirects to a short-lived signed URL.

**Auto-scheduler:** "Auto-fill week" on the schedule asks a stateless Python service (`scheduler/`,
FastAPI + OR-Tools CP-SAT) for a Schedule Proposal. Next.js works out what's still short and who is
busy, sends ids, dates and counts to `POST /solve` (`src/lib/scheduler-client.ts`, header
`X-Scheduler-Secret`), and never saves the answer — only `/api/schedule-builder/approve` writes, through
copy-week's locked insert. Set `SCHEDULER_URL` and `SCHEDULER_SECRET` in `.env` (matching the compose
service's secret); without them, or with the container down, Auto-fill answers 503. Scheduling rules
(`/scheduling-rules`) travel as per-person `blockedSlotIds` and `keepApart` pairs; the solver refuses
fields it doesn't know (422, so 503), so rebuild its container (`docker compose up -d --build scheduler`)
whenever that contract changes.

**Standalone scripts** (outside the Next.js request lifecycle, e.g. one-off scripts or `src/jobs/*`) must
`import "dotenv/config"` before importing anything that touches `src/lib/db.ts`, or `DATABASE_URL` is
undefined and Postgres auth fails with an opaque SASL error.

## Architecture

This is a single Next.js 16 App Router project containing both the backend and the frontend — there is
no separate API project or client app.

**Backend layering (`src/app/api/**/route.ts`):** every route handler follows the same shape — parse/
validate the request with a Zod schema (`src/types/*`) → `getCurrentUser(req)` (`src/lib/auth.ts`) →
an RBAC check from `src/lib/rbac.ts` (`requireRole`, `requireBranchAccess`, `requireSelfOrRole`) →
call into `src/services/*` → `src/repository/*` (all Prisma access lives here) → map thrown
`src/exceptions/*` classes to an HTTP status in the route's own `catch`, building every error body with
`src/lib/error-response.ts` (`{ error, code, fields? }`, ADR 0002; each exception carries its `code`). **Auth/RBAC checks live in the
route handlers, not the services** — a service has no awareness of the caller, so the invariant is that
**no caller reaches a service without an RBAC check first**. `/api/*` is the default path and the only
one that exists today: Server Components read through it over HTTP and Client Components mutate through
it. A Server Action or Server Component may call a service directly only if it does the same steps a
route does — read identity via `src/lib/session.ts`, run the `src/lib/rbac.ts` check, then call the
service — and never a bare service import. Do this deliberately, not incidentally: an unchecked service
call is a permission bypass.

**Audit log (`src/lib/audit.ts`, `src/services/audit-service.ts`):** every route that changes something calls
`recordAudit(req, userId, event)` once the change is saved, passing the row's view `before` and `after`; the
service works out what differs, copies in the current names, and skips an edit that changed nothing. It never
throws: an entry that can't be written is logged, and the person's action stands. A new write route needs its
action in `AUDIT_ACTIONS` (`src/types/audit.ts`), and `audit-coverage.test.ts` fails until it records or is
listed there as not worth an entry. Only fields in `AUDIT_FIELDS` are ever stored, so a new column worth
logging has to be added to it. Entries are kept 12 months (`npm run job:prune-audit`).

**Auth (`src/proxy.ts`, `src/lib/auth.ts`, `src/lib/session.ts`):** `src/proxy.ts` (Next 16's renamed
`middleware.ts`, Node runtime) is the single gate for every request — API and page routes alike. It
verifies the `stafftrack_access` JWT cookie (`jose`), and on success stamps trusted `x-auth-user-id` /
`x-auth-role` / `x-auth-branch-ids` headers onto the forwarded request; on failure it returns a JSON 401
for `/api/*` or redirects a page request to `/login`. Route handlers read identity via `getCurrentUser`;
Server Components read the same stamped headers via `src/lib/session.ts` (`next/headers`) with no extra
network round-trip. Access tokens are short-lived (10 min) and carry `role`/`branchIds`; when one lapses,
`src/proxy.ts` silently mints a new one from the 7-day refresh cookie (the same `AuthService.refresh` that
`POST /api/auth/refresh` uses). Only a refresh re-derives role/branches from the database, so a permission
change can take up to 10 minutes to apply to an already-issued token — a documented tradeoff, not a bug.

**Frontend (`src/app/(auth)`, `src/app/(app)`, `src/components/ui`):** route groups split public pages
(`(auth)/login`) from session-gated ones (`(app)/*`, whose layout re-checks the session as defense in
depth even though `src/proxy.ts` already redirects unauthenticated page requests). UI components come
from shadcn/ui (`components.json`, `src/components/ui/*`); visual tokens, type scale, and component
conventions are recorded in `DESIGN.md` (`.impeccable/design.json` is its machine-readable sidecar) —
read it before touching any UI.

**Calling the API from the UI:** UI code does not call `fetch` inline; it goes through one of two helpers,
both ending in `/api/*` and both throwing `ApiError` (built by the shared `throwApiError`).
- **Reads in Server Components** use `fetchApi<T>(path)` from `src/lib/api-server.ts`, which builds the
  absolute URL and forwards the session cookie (needs `next/headers`, so server-only). Independent reads
  go in a `Promise.all`.
- **Mutations and interactions in Client Components** use the plain functions in `src/lib/api-client.ts`
  (`login()`, `logout()`, ...). Relative URLs, the browser attaches the cookie. This file must stay free of
  server-only imports.
- Hooks (SWR/TanStack Query) are not used; add them for a screen only if it needs client-side refetching,
  polling, or optimistic updates, wrapping these same functions. Form field state (`useState`) is unrelated.

**Languages (`src/i18n/`):** Arabic (default, RTL) and English, chosen by the `locale` cookie that the
language switcher writes; URLs carry no locale. Every UI string lives in `src/i18n/dictionaries/{en,ar}/*`
(`ar` is typed against `en`, so a missing translation fails `tsc`); a term used by several screens is
written once in `words.ts` and pointed at (`role: words.role`), unless Arabic needs another form there.
Server Components read `await getDictionary()`, or `await getI18n()` for `{ t, locale }` together, from
`src/i18n/server.ts`; Client Components use `useT()` / `useLocale()` from `src/i18n/client.tsx`. A
component with no directive that both sides import can do neither, so it is made a client component or
split. Dates go through the locale-aware formatters in `src/lib/coverage-rows.ts` / `attendance-rows.ts`,
whose `locale` is required. Counts go through `plural()` (`src/i18n/locales.ts`) in both languages. API
errors are shown through `translateError()` (`src/lib/error-messages.ts`), which looks the response's `code` up in
the `errors` dictionary and falls back to the server's English `error` text for a code not translated yet.

**Shared contracts (`src/types/*`):** one file per domain, each a Zod schema plus its inferred type.
Wire format is mixed, per file: snake_case (`branch_id`, `assigned_to`, ...) in `task`, `task-instance`,
`media`, `shift`, `attendance`, `dashboard` and `schedule-vs-actual`; camelCase in `user`,
`branch`, `role`, `user-branch`, `register`, `shift-period`, `coverage-*` and `shelf-guide`. Follow the
file you're in; a new domain uses camelCase. A known, deliberate-if-unfortunate inconsistency, not
something to "fix" incidentally.
