# guy

A very simple reminder app that helps an elderly friend keep track of the medications and care
they need to take several times a day. It runs on their iPad.

## Approach

- **Progressive Web App (PWA)** installed on the iPad home screen ("Add to Home Screen"):
  full screen, own icon, no Safari chrome — feels like a native app.
- **Web-based** so the content (medications, schedules) can be managed remotely without touching
  the iPad. State lives on the server, not in the browser.
- **No push notifications**: the app is a large-button checklist opened directly on the iPad.
- **Self-hosted** on a home server (`solo`) with Docker Compose.

## Network and HTTPS

HTTPS is mandatory for a PWA (service worker). The ISP blocks inbound ports 80 and 443, so:

- The app is exposed on a non-standard port: router forwards **8001 → solo:8001**.
- The public hostname is **`bcolpron.duckdns.org`** (DuckDNS, free dynamic DNS).
- TLS certificates come from **Let's Encrypt** using the **DNS-01** challenge through the DuckDNS
  API (HTTP-01 and TLS-ALPN-01 would need ports 80/443).
- Public URL: **https://bcolpron.duckdns.org:8001**

> The certificate is issued for `bcolpron.duckdns.org` only. Other hostnames pointing to the same
> IP (e.g. a No-IP name) will work at the network level but show a certificate error.

## Features

- **Home**: today's date, one row per care item, one large check box per scheduled period
  (Matin, Midi, Souper, Coucher). Day navigation is hidden for now (`DATE_NAVIGATION` flag).
- **Follow-ups** (suivis): a care item can have follow-up steps for some of its periods; each tap
  is one step, shown as `N/M` on orange with the next follow-up's text, green ✓ when all are done.
- **Offline (degraded)**: the day's list keeps working without a connection; taps are kept on
  the device and sent to the server when it is reachable again. Settings need the connection.
- **Settings** (hamburger icon, top-left): add, edit, delete and reorder care items and their
  follow-ups.
- **Access code**: typed once per device, remembered for 400 days (renewed on each use).

## Layout

| Path | Purpose |
|---|---|
| `web/` | Next.js app (pages, JSON API, SQLite data layer) — see `web/src/lib` for the domain |
| `docker-compose.yml` | Traefik (TLS on :8001), the app, DuckDNS IP updater |
| `scripts/deploy.sh` | Pulls, rebuilds and restarts the stack on `solo` |
| `scripts/generate-icons.py` | Regenerates `web/public/icons/*.png` (no dependencies) |
| `docs/superpowers/` | Design and implementation plan |

## Development

```sh
cd web
npm install
npm test                                   # unit tests (Vitest)
ACCESS_CODE=test SESSION_SECRET=dev npm run dev   # http://localhost:3000, code "test"
```

## Configuration (`.env`, never committed)

| Variable | Purpose |
|---|---|
| `DUCKDNS_SUBDOMAIN`, `DUCKDNS_TOKEN` | DuckDNS hostname and API token (IP updates + certificates) |
| `ACCESS_CODE` | Code typed once on each device — use 8+ characters, not a short PIN (the app is on the internet). Changing it logs every device out |
| `SESSION_SECRET` | Random secret signing the session cookie (`openssl rand -hex 32`) |

## Deploy

The server (`solo`) holds a clone of this repo in `~/guy` (public repo, read-only HTTPS clone).

First time only, on `solo`:

```sh
git clone https://github.com/bcolpron/guy.git ~/guy
cd ~/guy
cp .env.example .env    # then fill in the values
docker compose up -d --build
docker compose logs -f traefik   # wait for the certificate to be issued
```

Afterwards, from the dev machine, push to `main` then:

```sh
./scripts/deploy.sh     # git pull + docker compose up -d --build on solo
```

The app is served at https://bcolpron.duckdns.org:8001.

> The repo is public: never commit `.env` or any personal data (medications, schedules).
> That data lives on the server only, in the `data` Docker volume.

Backup the database (consistent snapshot, includes changes still in the WAL file):

```sh
docker compose exec app node -e "require('better-sqlite3')('/data/guy.db').backup('/data/backup.db').then(() => process.exit())"
docker compose cp app:/data/backup.db ./guy-backup.db
```

## Install on the iPad

1. Open the URL in **Safari**.
2. Share → **Add to Home Screen**.
3. Launch it from the home screen icon and type the access code once.
4. Optional: *Settings → Accessibility → Guided Access* to lock the iPad on the app.
