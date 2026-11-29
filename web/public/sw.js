// Service worker for offline use.
// - Pages: network first, so changes show up immediately; the cached copy when offline (or when the
//   server takes too long to answer).
// - Built assets (/_next/static, content-hashed) and icons: cache first.
// - API calls and the login page are never cached (the app keeps its own offline data).
const CACHE = "mes-soins-v2";
const PAGE_TIMEOUT_MS = 5000;

const OFFLINE_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Mes soins</title></head>
<body style="font-family:-apple-system,system-ui,sans-serif;font-size:20px;text-align:center;padding:3rem 1rem;background:#f4f6fa;color:#1b1f24">
<p>Hors ligne — cette page n'est pas disponible sans connexion.</p>
<p><a href="/" style="display:inline-block;padding:.75rem 1.5rem;border-radius:1rem;background:#1f6feb;color:#fff;text-decoration:none;font-weight:600">Retour à la liste</a></p>
</body></html>`;

const isCacheable = (response) => response.ok && !response.redirected;

self.addEventListener("install", (event) => {
  // Keep the home page available offline from the start (skipped when not logged in: redirected).
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => fetch("/").then((response) => isCacheable(response) && cache.put("/", response)))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function fetchAndCache(request) {
  return fetch(request).then((response) => {
    if (isCacheable(response)) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/login") return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetchAndCache(request)));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      withTimeout(fetchAndCache(request), PAGE_TIMEOUT_MS).catch(() =>
        caches
          .match(request)
          .then(
            (hit) =>
              hit ||
              new Response(OFFLINE_PAGE, { headers: { "content-type": "text/html; charset=utf-8" } }),
          ),
      ),
    );
    return;
  }

  event.respondWith(fetchAndCache(request).catch(() => caches.match(request).then((hit) => hit || Response.error())));
});
