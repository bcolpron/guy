# Care Checklist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hello-world PWA with a Next.js + SQLite app: a daily care checklist (home) and a care-item CRUD (settings), protected by a shared access code.

**Architecture:** One Next.js (App Router) app in `web/`, built as a standalone Docker image behind the existing Traefik. Pure domain logic lives in `web/src/lib/` (unit-tested with Vitest against in-memory SQLite); route handlers in `web/src/app/api/` are thin wrappers; pages are client components calling the JSON API.

**Tech Stack:** Node 24, Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript, better-sqlite3, Vitest, plain CSS (global + CSS modules).

**Spec:** `docs/superpowers/specs/2026-11-29-care-checklist-design.md`

## Global Constraints

- Code, identifiers, comments, commit messages in English; UI strings in French (Québec).
- No personal or identifying data and no secrets committed (public repo). `.env` stays ignored.
- Periods are hard-coded and ordered: `morning` (Matin), `noon` (Midi), `supper` (Souper), `bedtime` (Coucher).
- Dates are ISO `YYYY-MM-DD` local calendar dates; the client decides "today"; the server rejects checks for dates after its own today + 1 day.
- Session cookie: name `guy_session`, HttpOnly, Secure, SameSite=Strict, Max-Age 400 days, re-issued on every authenticated request.
- `.env` variables: `DUCKDNS_SUBDOMAIN`, `DUCKDNS_TOKEN`, `ACCESS_CODE`, `SESSION_SECRET`. Container `TZ=America/Toronto`, DB at `/data/guy.db`.
- Public URL `https://bcolpron.duckdns.org:8001`; Traefik labels (incl. HTTP→HTTPS redirect) are kept unchanged on the new service.
- Large, calm UI: base font ≥ 20px, tap targets ≥ 64px, no `window.confirm`/`alert`.

## Review Focus

1. Wrong or missing access code: if `ACCESS_CODE` is unset or empty, every login must fail (never accept an empty code). → Task 3 tests.
2. Bad check payloads (malformed date, unknown period, period not scheduled for that item, unknown item id) → 400/404, nothing written. → Task 2 + Task 4 tests.
3. Item deleted on another device while the iPad still shows it: toggling returns 404, the UI reverts, shows the error and reloads. → Task 4 test + Task 5 step.
4. Device date one day ahead of the server around midnight: tomorrow is accepted, +2 days rejected. → Task 1 test.
5. Long names / details in iPad portrait: text wraps, no horizontal page scroll, check boxes stay tappable. → Task 5 manual verification step.

---

### Task 1: Scaffold the Next.js app, periods and date helpers

**Files:**
- Create: `web/` (via create-next-app), `web/vitest.config.ts`
- Create: `web/src/lib/periods.ts`, `web/src/lib/dates.ts`
- Test: `web/src/lib/dates.test.ts`

**Interfaces:**
- Produces:
  - `PERIODS: readonly ['morning','noon','supper','bedtime']`, `type Period`, `PERIOD_LABELS: Record<Period,string>` (`Matin`, `Midi`, `Souper`, `Coucher`), `isPeriod(v: unknown): v is Period`
  - `isIsoDate(v: unknown): v is string` (strict `YYYY-MM-DD` and a real calendar date)
  - `todayIso(now?: Date): string` (local date)
  - `addDays(iso: string, days: number): string`
  - `isEditableDate(date: string, serverToday: string): boolean` (`date <= addDays(serverToday, 1)`)
  - `formatDateTitle(iso: string): string` (fr-CA, weekday + day + month + year, first letter capitalised)

- [ ] **Step 1: Scaffold**

Run in repo root: `npx create-next-app@latest web --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*" --use-npm`, then `cd web && npm i better-sqlite3 && npm i -D vitest @types/better-sqlite3`. Add `"test": "vitest run"` to `web/package.json`. `vitest.config.ts`: node environment, alias `@` → `./src`. Set `output: 'standalone'` in `next.config.ts`. Delete the template's demo content from `src/app/page.tsx` (placeholder `<main/>`).

- [ ] **Step 2: Write the failing tests** (`dates.test.ts`)

```ts
expect(isIsoDate('2026-11-29')).toBe(true)
expect(isIsoDate('2026-02-30')).toBe(false)
expect(isIsoDate('2026-1-5')).toBe(false)
expect(isIsoDate(20261129)).toBe(false)
expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
expect(addDays('2026-03-08', 1)).toBe('2026-03-09') // DST day
expect(todayIso(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-29')
expect(isEditableDate('2026-11-30', '2026-11-29')).toBe(true)  // device ahead after midnight
expect(isEditableDate('2026-12-01', '2026-11-29')).toBe(false)
expect(formatDateTitle('2026-11-29')).toBe('Dimanche 29 novembre 2026')
expect(isPeriod('noon')).toBe(true); expect(isPeriod('lunch')).toBe(false)
```

- [ ] **Step 3: Run** `npm test` in `web/` → FAIL (modules missing).
- [ ] **Step 4: Implement** `periods.ts` and `dates.ts`. Do date arithmetic on UTC (`Date.UTC`) to avoid DST shifts.
- [ ] **Step 5: Run** `npm test` → PASS; `npm run build` → succeeds.
- [ ] **Step 6: Commit** `feat: scaffold Next.js app with period and date helpers`

### Task 2: SQLite data layer

**Files:**
- Create: `web/src/lib/db.ts`, `web/src/lib/careItems.ts`, `web/src/lib/checks.ts`
- Test: `web/src/lib/careItems.test.ts`, `web/src/lib/checks.test.ts`

**Interfaces:**
- Consumes: `Period`, `isPeriod`, `isIsoDate` (Task 1)
- Produces:
  - `openDb(path: string): Database` (creates schema from the spec, `PRAGMA foreign_keys = ON`, WAL when not `:memory:`)
  - `getDb(): Database` (singleton, path `process.env.DATABASE_PATH ?? './data/guy.db'`, creates parent dir)
  - `type CareItem = { id: number; name: string; details: string | null; periods: Period[]; position: number }`
  - `type CareItemInput = { name: string; details: string | null; periods: Period[] }`
  - `parseCareItemInput(raw: unknown): { ok: true; value: CareItemInput } | { ok: false; error: string }` (trim; name required, ≤ 100 chars; details optional, empty → null, ≤ 500 chars; periods non-empty, deduplicated, stored in `PERIODS` order)
  - `listCareItems(db): CareItem[]` (by position, then id)
  - `createCareItem(db, input): CareItem` (position = max + 1)
  - `updateCareItem(db, id, input): CareItem | null`
  - `deleteCareItem(db, id): boolean`
  - `reorderCareItems(db, ids: number[]): boolean` (false unless `ids` is exactly the set of existing ids; transaction)
  - `listChecks(db, date): { careItemId: number; period: Period }[]`
  - `setCheck(db, { date, careItemId, period, done }): 'ok' | 'not-found' | 'not-scheduled'` (idempotent; `done:false` deletes)
- `periods` column stores a comma-separated list.

- [ ] **Step 1: Write the failing tests** (each test uses `openDb(':memory:')`)

```ts
// careItems.test.ts
test('creates items at the end and lists them in order')            // positions 1,2; list order
test('rejects input without name or without periods')               // parseCareItemInput → ok:false
test('normalises input')  // {name:'  A ', details:'  ', periods:['bedtime','morning','morning']}
                          // → {name:'A', details:null, periods:['morning','bedtime']}
test('updates and returns null for unknown id')
test('deleting an item deletes its checks')                          // listChecks empty afterwards
test('reorder applies the given order and rejects partial lists')    // [b,a] → ok; [a] → false
// checks.test.ts
test('set and unset a check, idempotently')                          // set twice → one row; unset → none
test('rejects unknown item')                                         // → 'not-found'
test('rejects period not scheduled for the item')                    // → 'not-scheduled'
test('lists checks only for the requested date')
```

- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `db.ts`, `careItems.ts`, `checks.ts` with the signatures above.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: add SQLite data layer for care items and checks`

### Task 3: Access code, session cookie, login page

**Files:**
- Create: `web/src/lib/auth.ts`, `web/src/app/api/login/route.ts`, `web/src/proxy.ts`, `web/src/app/login/page.tsx`, `web/src/app/login/login.module.css`
- Test: `web/src/lib/auth.test.ts`, `web/src/app/api/login/route.test.ts`

**Interfaces:**
- Produces:
  - `SESSION_COOKIE = 'guy_session'`, `SESSION_MAX_AGE = 400 * 24 * 3600`
  - `sessionToken(code: string, secret: string): string` (HMAC-SHA256 hex of `code` keyed by `secret`)
  - `getAuthConfig(): { code: string; secret: string } | null` (null when either env var is missing/empty)
  - `isValidCode(candidate: unknown, config): boolean` (constant-time compare)
  - `isValidSession(cookieValue: string | undefined, config | null): boolean` (constant-time; false when config null)
  - `sessionCookie(value: string)`: cookie options object for `response.cookies.set` (HttpOnly, Secure, SameSite strict, path `/`, maxAge)
  - `POST /api/login` body `{ code }` → 204 + cookie, or 401 after a 1 s delay; 500 `{ error }` when config is null.
  - `proxy.ts`: matcher excludes `/login`, `/api/login`, `/_next/*`, `/icons/*`, `/manifest.webmanifest`, `/sw.js`, `/favicon.ico`. Invalid session → page: redirect `/login`; `/api/*`: 401 JSON. Valid → `NextResponse.next()` re-setting the cookie (sliding).

- [ ] **Step 1: Write the failing tests**

```ts
// auth.test.ts
test('valid session only for the token of the configured code')
test('getAuthConfig returns null when ACCESS_CODE or SESSION_SECRET is empty') // vi.stubEnv
test('isValidCode and isValidSession are false when config is null')
test('isValidCode rejects empty string even if code would be empty')
// route.test.ts (call POST(new Request(..., { method:'POST', body: JSON.stringify({code}) })))
test('correct code → 204 with guy_session cookie, HttpOnly, Secure, SameSite=strict, Max-Age=34560000')
test('wrong code → 401 without cookie')        // use vi.useFakeTimers to skip the 1 s delay
test('missing env config → 500')
```

- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `auth.ts`, the login route, `proxy.ts` (Next 16 name for middleware; Node runtime, so `node:crypto` is fine).
- [ ] **Step 4: Implement the login page**: centered, title "Mes soins", label "Code d'accès", password input (`autoComplete="current-password"`), large button "Entrer"; on 204 → `location.replace('/')`; on 401 → "Code incorrect"; network error → "Impossible de joindre le serveur".
- [ ] **Step 5: Run** `npm test` → PASS. Manual: `ACCESS_CODE=test SESSION_SECRET=x npm run dev`, open `/` → redirected to `/login`; enter `test` → home; `curl -i localhost:3000/api/care-items` → 401.
- [ ] **Step 6: Commit** `feat: protect the app with a shared access code`

### Task 4: JSON API route handlers

**Files:**
- Create: `web/src/app/api/care-items/route.ts` (GET, POST), `web/src/app/api/care-items/[id]/route.ts` (PUT, DELETE), `web/src/app/api/care-items/reorder/route.ts` (POST), `web/src/app/api/checks/route.ts` (GET, PUT)
- Create: `web/src/lib/http.ts` (`json(data, status?)`, `badRequest(error)`, `notFound()`)
- Test: `web/src/app/api/api.test.ts`

**Interfaces:**
- Consumes: Task 2 functions, `getDb`, `isIsoDate`, `isPeriod`, `todayIso`, `isEditableDate`
- Produces (all JSON; errors as `{ error: string }` in French-neutral English codes are fine — UI shows its own French text):
  - `GET /api/care-items` → `CareItem[]`
  - `POST /api/care-items` → 201 `CareItem` | 400
  - `PUT /api/care-items/:id` → 200 `CareItem` | 400 | 404 (`params` is a Promise in Next 16)
  - `DELETE /api/care-items/:id` → 204 | 404
  - `POST /api/care-items/reorder` `{ ids }` → 204 | 400
  - `GET /api/checks?date=` → `{ careItemId, period }[]` | 400
  - `PUT /api/checks` `{ date, careItemId, period, done }` → 204 | 400 (bad payload, not-scheduled, or `!isEditableDate(date, todayIso())`) | 404 (not-found)
- Tests set `process.env.DATABASE_PATH = ':memory:'` and reset the `getDb` singleton between tests (export `resetDbForTests()` from `db.ts`).

- [ ] **Step 1: Write the failing tests**

```ts
test('create, list, update, delete a care item through the API')
test('POST /api/care-items with empty name → 400')
test('PUT /api/care-items/999 → 404')
test('PUT /api/checks then GET /api/checks returns the check')
test('PUT /api/checks with date "2026-13-01", period "lunch", or non-boolean done → 400')
test('PUT /api/checks on a deleted item → 404')
test('PUT /api/checks for today + 2 days → 400; today + 1 → 204')
test('GET /api/checks without date → 400')
```

- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** the handlers (auth is enforced by `proxy.ts`, not here).
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: add care item and check API`

### Task 5: Home page

**Files:**
- Modify: `web/src/app/page.tsx`, `web/src/app/layout.tsx`, `web/src/app/globals.css`
- Create: `web/src/app/home/DayView.tsx` (client), `web/src/app/home/DayView.module.css`, `web/src/app/home/api.ts` (fetch helpers)

**Interfaces:**
- Consumes: API from Task 4; `PERIODS`, `PERIOD_LABELS`, `todayIso`, `addDays`, `formatDateTitle`
- Produces: `api.ts` exports `fetchCareItems(): Promise<CareItem[]>`, `fetchChecks(date): Promise<{careItemId:number;period:Period}[]>`, `putCheck(body): Promise<void>` (throws `ApiError` with `status` on non-2xx; on 401 redirects to `/login`). Task 6 reuses `fetchCareItems` and `ApiError`.

- [ ] **Step 1: Layout and globals**: `lang="fr"`, title "Mes soins", viewport `viewport-fit=cover`, theme color `#1f6feb`, manifest + apple-touch-icon links and Apple web-app meta (same values as current `app/index.html`); base font 20px, background `#f4f6fa`, safe-area padding, `user-select: none`.
- [ ] **Step 2: Implement `DayView`** per the spec sketch:
  - header: ◀ (disabled when date = today), title `formatDateTitle(date)`, ▶, gear link to `/settings` (top-right, ~32px, muted gray, `aria-label="Paramètres"`); "Aujourd'hui" button below title, hidden when on today.
  - table: rows = items (name bold; details smaller, `#57606a`, wraps); columns = `PERIOD_LABELS`; cell has a ≥ 64px square button only when scheduled; ticked = green `#2da44e` with ✓.
  - future dates: buttons disabled and muted.
  - toggle: optimistic update; on error revert, show banner "Non enregistré — vérifiez la connexion" (404 → reload items and checks).
  - refresh items + checks on `visibilitychange` (visible) and every 60 s; if displayed date was today and `todayIso()` changed, switch to the new today.
  - empty list: "Aucun soin pour l'instant." + link "Ajouter des soins" → `/settings`.
- [ ] **Step 3: Verify manually** (`npm run dev`, logged in): add two items via `curl` (with cookie) or after Task 6; tick/untick persists across reload; ◀ disabled on today; ▶ then "Aujourd'hui" works; tomorrow's boxes not tappable; stop the dev server and tap → box reverts with the banner.
- [ ] **Step 4: Review-focus check**: item with a 100-char name and 500-char details, Chrome devtools iPad portrait (810×1080) → no horizontal scroll, boxes visible.
- [ ] **Step 5: Run** `npm test && npm run build` → PASS.
- [ ] **Step 6: Commit** `feat: add daily checklist home page`

### Task 6: Settings page

**Files:**
- Create: `web/src/app/settings/page.tsx`, `web/src/app/settings/SettingsView.tsx` (client), `web/src/app/settings/CareItemForm.tsx`, `web/src/app/settings/settings.module.css`
- Modify: `web/src/app/home/api.ts` (add `createCareItem`, `updateCareItem`, `deleteCareItem`, `reorderCareItems` fetch helpers)

**Interfaces:**
- Consumes: Task 4 API, `fetchCareItems`, `ApiError`, `PERIODS`, `PERIOD_LABELS`

- [ ] **Step 1: Implement `CareItemForm`**: fields "Nom", "Détails (facultatif)" (textarea), four large toggle buttons for the periods; buttons "Enregistrer" / "Annuler"; client validation messages "Le nom est requis" and "Choisissez au moins une période" (server 400 shown as "Données invalides").
- [ ] **Step 2: Implement `SettingsView`**: "← Retour" link to `/`, title "Paramètres", button "Ajouter un soin"; list rows show name, details, period labels, and buttons "Modifier", "Supprimer", ↑, ↓ (↑ disabled on first, ↓ on last); delete shows inline confirmation "Supprimer « {nom} » ?" with "Oui, supprimer" / "Annuler"; errors in a banner "Action impossible — vérifiez la connexion".
- [ ] **Step 3: Verify manually**: add, edit (change periods), reorder, delete; home page reflects each change; validation messages appear.
- [ ] **Step 4: Run** `npm test && npm run build` → PASS.
- [ ] **Step 5: Commit** `feat: add care item settings page`

### Task 7: PWA assets, Docker image, deployment

**Files:**
- Move: `app/icons/*` → `web/public/icons/`, `app/manifest.webmanifest` → `web/public/manifest.webmanifest`
- Create: `web/public/sw.js`, `web/src/app/ServiceWorkerRegistration.tsx` (client, registers `/sw.js`, rendered in layout)
- Create: `web/Dockerfile`, `web/.dockerignore`
- Modify: `docker-compose.yml`, `.env.example`, `scripts/deploy.sh`, `scripts/generate-icons.py` (output dir → `web/public/icons`), `README.md`
- Delete: `app/`, `nginx/`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Service worker**: network-first for same-origin GET requests, falling back to cache; never cache `/api/*` or `/login`; cache name `mes-soins-v2`; delete other caches on activate; `skipWaiting` + `clients.claim`. `next.config.ts` headers: `Cache-Control: no-cache` for `/sw.js` and `/manifest.webmanifest`.
- [ ] **Step 2: Dockerfile**: multi-stage on `node:24-bookworm-slim` (deps → build → runner with `.next/standalone`, `.next/static`, `public`), `ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 DATABASE_PATH=/data/guy.db TZ=America/Toronto`, non-root user owning `/data`, `EXPOSE 3000`.
- [ ] **Step 3: Compose**: replace the `app` service with `build: ./web`, `env_file: .env` limited to `ACCESS_CODE`/`SESSION_SECRET` via `environment:` (`${ACCESS_CODE:?}`, `${SESSION_SECRET:?}`), volume `data:/data`, label `traefik.http.services.app.loadbalancer.server.port=3000`, all existing router/middleware labels unchanged. `.env.example` adds `ACCESS_CODE=` and `SESSION_SECRET=` (comment: `openssl rand -hex 32`). `deploy.sh` uses `docker compose up -d --build --remove-orphans`.
- [ ] **Step 4: Verify locally**: `docker compose build app` succeeds; run the image alone with `-e ACCESS_CODE=test -e SESSION_SECRET=x -p 3000:3000` → `curl -i localhost:3000/` → 307 to `/login`; `curl localhost:3000/manifest.webmanifest` → 200 `application/manifest+json`; data survives a container restart with a mounted volume.
- [ ] **Step 5: README**: update layout table, `.env` variables, first-time setup (generate `SESSION_SECRET`, choose `ACCESS_CODE`), backup (`docker compose cp app:/data/guy.db ./backup.db`).
- [ ] **Step 6: Commit** `feat: ship the Next.js app in Docker behind Traefik`
- [ ] **Step 7: Deploy** (needs `ACCESS_CODE` and `SESSION_SECRET` in `solo:~/guy/.env` — ask the owner to add them first): push `main`, run `./scripts/deploy.sh`, then `curl -I https://bcolpron.duckdns.org:8001/` → redirect to `/login` and `curl -I http://bcolpron.duckdns.org:8001/` → 301 to HTTPS.
