# Care checklist — design

Date: 2026-11-29

## Intent

An elderly person must take medications and perform care several times a day and tends to
forget. An iPad (installed PWA) shows today's list with big check boxes; ticking them is the
reminder ("did I already take it?"). The list is managed from the same app, either on the iPad
(the person may edit it) or remotely by a relative from another device.

## Goals

- Home page: today's care items in a table, one check box per scheduled period, status saved
  server-side and visible from every device.
- Settings page: create / edit / delete / reorder care items.
- Usable by an elderly person: large text and tap targets, nothing to remember, no clutter.
- Reachable over the internet, protected by a shared access code entered once per device.

## Non-goals (v1)

- Notifications / alarms.
- Editing past days (they can be viewed, read-only).
- "Overdue" highlighting (would need period time boundaries; candidate for later).
- Multiple users / patients, roles, audit trail.
- Changing settings offline.

## Anti-goals

- Anything identifying the person in the data or the public repo (keep labels vague).
- Settings protected by an extra PIN (explicitly not wanted: the person may edit).
- Losing a check silently: a failed save must be visible.

## Constraints

- Self-hosted on `solo` with Docker Compose, behind the existing Traefik on port 8001
  (`https://bcolpron.duckdns.org:8001`, Let's Encrypt via DuckDNS DNS-01).
- Public GitHub repo: no secrets, no personal data committed.
- iOS: an installed PWA has its own storage, separate from Safari → login happens inside the
  installed app; server-set HttpOnly cookie, renewed on use.
- Code and identifiers in English; UI strings in French (Québec).

## Approaches considered

| | Approach | Trade-offs |
|---|---|---|
| **A (chosen)** | Next.js (App Router, route handlers) + SQLite file in a Docker volume, single container | Familiar to the owner; no extra DB container; backup = copy one file |
| B | Next.js + MongoDB | Owner's usual stack, but an extra Mongo container for ~10 documents: oversized |
| C | Tiny Node server (Hono/Fastify) + SQLite + static frontend | Lightest, but less familiar; negligible gain |

A browser-only app (state in localStorage) was rejected: iOS may evict PWA storage, and remote
management would be impossible.

Owner picked A.

## Design

### Domain

- **Periods** (hard-coded, ordered): `morning` (Matin), `noon` (Midi), `supper` (Souper),
  `bedtime` (Coucher).
- **Care item**: `name` (required), `details` (optional short text), `periods` (non-empty
  subset of the four), `position` (display order).
- **Follow-up** (`suivi`): optional ordered steps of a care item (max 5), each with a `text` and a
  non-empty subset of the item's periods. For a period, the step count M = 1 (the care) + the
  follow-ups that apply to that period.
- **Check**: `(date, careItemId, period)` with `steps` done (1..M). Date is the device's local
  calendar date (`YYYY-MM-DD`). No row = 0 steps; steps = M = done (green); a value above the
  current M (follow-up removed since) counts as done.

### Storage (SQLite)

```
care_item(id INTEGER PK, name TEXT NOT NULL, details TEXT, periods TEXT NOT NULL,
          follow_ups TEXT NOT NULL DEFAULT '[]' /* JSON [{text, periods}] */,
          position INTEGER NOT NULL, created_at TEXT NOT NULL)
care_check(date TEXT NOT NULL, care_item_id INTEGER NOT NULL REFERENCES care_item ON DELETE CASCADE,
           period TEXT NOT NULL, steps INTEGER NOT NULL DEFAULT 1, done_at TEXT NOT NULL,
           PRIMARY KEY(date, care_item_id, period))
```

Schema created at startup (`CREATE TABLE IF NOT EXISTS`); columns added later (`follow_ups`,
`steps`) are added by `ALTER TABLE` when missing (existing checks = 1 step = done). DB file at `/data/guy.db` on a named
volume. Deleting a care item deletes its checks (no history is ever shown). Removing a period
from an item leaves stale checks harmlessly ignored.

### API (Next.js route handlers, JSON, all require the session cookie except login)

- `POST /api/login` `{ code }` → sets cookie / 401.
- `GET /api/care-items` → ordered list.
- `POST /api/care-items`, `PUT /api/care-items/:id`, `DELETE /api/care-items/:id`.
- `POST /api/care-items/reorder` `{ ids: [...] }`.
- `GET /api/checks?date=YYYY-MM-DD` → list of `{ careItemId, period, steps }`.
- `PUT /api/checks` `{ date, careItemId, period, steps }` → idempotent set (0 = clear, capped to
  M); `done: boolean` is still accepted from older cached clients (true = all steps); rejected for
  dates after "today" ± 1 day tolerance (future days are read-only; tolerance absorbs
  device/server timezone skew).

### Access control

- `.env`: `ACCESS_CODE`, `SESSION_SECRET` (never committed; `.env.example` documents them).
- Login page (French): one field "Code d'accès", big button. On success the server sets an
  HttpOnly, Secure, SameSite=Strict cookie containing an HMAC derived from the code and the
  secret, `Max-Age` 400 days, re-issued on each authenticated request (sliding).
- Changing `ACCESS_CODE` logs out every device.
- Next.js middleware redirects unauthenticated page requests to `/login` and returns 401 for
  API calls.
- Basic brute-force damping: fixed delay on failed login (e.g. 1 s).

### Home page (`/`)

```
  ☰                       Dimanche 29 novembre 2026
 ┌──────────────────────────┬────────┬────────┬────────┬─────────┐
 │                          │ Matin  │ Midi   │ Souper │ Coucher │
 ├──────────────────────────┼────────┼────────┼────────┼─────────┤
 │ Pilule bleue             │  [✓]   │        │  [ ]   │         │
 │  avec un grand verre d'eau│       │        │        │         │
 │ Gouttes yeux             │  [ ]   │  [ ]   │  [ ]   │  [ ]    │
 └──────────────────────────┴────────┴────────┴────────┴─────────┘
```

- Title: full French date (`Intl.DateTimeFormat('fr-CA', { weekday, day, month, year })`,
  capitalised).
- Day navigation (◀ ▶, "Aujourd'hui") is hidden for now (`DATE_NAVIGATION` flag in `DayView`);
  it may come back. When shown, past days are viewable read-only.
- Hamburger icon top-left, discreet, links to `/settings`.
- Rows = care items (name, details smaller and paler); columns = 4 periods; a large tap target
  only where the item is scheduled. Ticked = green with ✓.
- Follow-ups: each tap is one step. With no follow-up, one tap = green ✓. Otherwise the box shows
  `N/M` on orange and, under it in the cell, the text of the next follow-up to do; the last tap
  turns it green ✓ (no text). A tap on a green box empties it.
- Column widths: the name column has priority (its one-line width, at least 40%); each period
  column takes up to 15% of the rest, never less than a check box.
- Future days: read-only (boxes visible but not tappable, visually muted).
- Toggle is optimistic; on failure the box reverts and a visible French message is shown
  ("Non enregistré — vérifiez la connexion").
- Refresh data when the app regains focus (`visibilitychange`) and every 60 s, so changes from
  another device show up.
- If the page stays open across midnight while showing today, it moves to the new today.
- Empty list: message inviting to add care items, with a link to settings.

### Settings page (`/settings`)

- Back link to home ("← Retour").
- List of care items in display order, each with edit, delete, move up / move down.
- Add / edit form: name, details (textarea), four period toggles, follow-ups (text + toggles for
  the item's periods, move up / down, remove, "+ Ajouter un suivi"); validation: name required, at least one
  period, each follow-up has a text and at least one period. Unticking an item period removes it
  from its follow-ups.
- Delete asks for an in-page confirmation (no `window.confirm`).

### Offline mode (degraded)

- The last data received (care items + the day's checks) is kept in `localStorage`; without a
  connection the home page shows it, with a notice "Hors ligne — les cases cochées sont gardées
  sur cet appareil", and the menu (settings) is disabled.
- Every tap goes to an outbox in `localStorage` first (latest value per box), then is sent; offline
  it stays queued (and shown, also after an app restart) and is sent when the server answers again
  (retry every 15 s and on the `online` event), before data is reloaded. Sends are serialised so
  a newer tap is never overwritten by an older one.
- A queued tap is dropped only when the app itself refuses it (JSON error code: item deleted,
  period removed) or it is older than yesterday; proxy errors (app restarting) keep it queued.
- API calls time out after 10 s (Wi-Fi up, no route).

### PWA

- Reuse the existing manifest (name "Mes soins"), icons and meta tags, served from `public/`.
- Hand-written service worker: pages network-first (5 s timeout, then cache; an offline page with
  a link home when a page was never cached), `/_next/static` and icons cache-first, home page
  precached at install; `/api/*` and `/login` are never cached.

### Deployment

- Next.js `output: 'standalone'`, multi-stage Dockerfile (Node LTS, Debian slim for
  `better-sqlite3` prebuilt binaries).
- Compose: the nginx `app` service is replaced by the Next.js service (same Traefik labels incl.
  the HTTP→HTTPS redirect), plus a `data` volume mounted on `/data`; `.env` gains
  `ACCESS_CODE` and `SESSION_SECRET`.
- `scripts/deploy.sh` builds on the server (`docker compose up -d --build`).
- The hello-world files (`app/`, `nginx/`) are removed.

## Left to the builder

- Project layout (suggested: Next.js app at repo root or in `web/`), CSS approach (plain CSS /
  CSS modules, no UI library), exact styling within "large and calm".
- Test setup (unit tests for the data layer and API rules; a light end-to-end smoke test if
  cheap).
- Exact cookie/HMAC implementation and failed-login delay.
