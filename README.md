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

## Layout

| Path | Purpose |
|---|---|
| `docker-compose.yml` | Traefik (TLS on :8001), nginx app, DuckDNS IP updater |
| `app/` | The PWA (static files for now) |
| `nginx/default.conf` | nginx config (no-cache on service worker / manifest) |
| `scripts/generate-icons.py` | Regenerates `app/icons/*.png` (no dependencies) |
| `scripts/deploy.sh` | Pulls and restarts the stack on `solo` |

## Deploy

The server (`solo`) holds a clone of this repo in `~/guy` (public repo, read-only HTTPS clone).

First time only, on `solo`:

```sh
git clone https://github.com/bcolpron/guy.git ~/guy
cd ~/guy
cp .env.example .env    # then put the real DuckDNS token in .env
docker compose up -d
docker compose logs -f traefik   # wait for the certificate to be issued
```

Afterwards, from the dev machine, push to `main` then:

```sh
./scripts/deploy.sh     # git pull + docker compose up -d on solo
```

The app is served at https://bcolpron.duckdns.org:8001.

> The repo is public: never commit `.env` or any personal data (medications, schedules).
> That data lives on the server only.

## Install on the iPad

1. Open the URL in **Safari**.
2. Share → **Add to Home Screen**.
3. Launch it from the home screen icon (the page shows "Mode application").
4. Optional: *Settings → Accessibility → Guided Access* to lock the iPad on the app.
