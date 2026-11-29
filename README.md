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
