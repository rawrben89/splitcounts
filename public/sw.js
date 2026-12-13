// SplitCount service worker: lets the app open and show your groups without a connection.
// - Pages: network first, falling back to the saved app shell.
// - Fingerprinted assets (?v=hash) and icons: cache first (they never change).
// - Your groups and account (/api/me, /api/groups, /api/groups/:id) and receipt photos:
//   network first, the last copy is used offline. Cleared on log out.
// Changes made offline are queued by the app itself (see js/sync.js and js/offline.js).
const SHELL = 'sc-shell-v1';
const DATA = 'sc-data-v1';

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil((async () => {
        try {
            const cache = await caches.open(SHELL);
            const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin' });
            if (!res.ok) return;
            const html = await res.clone().text();
            await cache.put('/', res);
            const assets = [...html.matchAll(/(?:src|href)="(\/[^"?]+\?v=[a-f0-9]+)"/g)].map((m) => m[1]);
            await cache.addAll([...new Set([...assets, '/icon.svg', '/manifest.webmanifest'])]);
        } catch { /* offline during install: try again next time */ }
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        for (const k of await caches.keys()) if (k !== SHELL && k !== DATA) await caches.delete(k);
        await self.clients.claim();
    })());
});

async function networkFirst(req, cacheName, key = req) {
    const cache = await caches.open(cacheName);
    try {
        const res = await fetch(req);
        if (res.ok) cache.put(key, res.clone());
        return res;
    } catch (err) {
        const hit = await cache.match(key);
        if (hit) return hit;
        throw err;
    }
}

async function cacheFirst(req, cacheName) {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== self.location.origin) return;
    const p = url.pathname;

    if (p.startsWith('/api/')) {
        // Replies with a query (e.g. ?since=, only what changed) are partial: never cache them.
        // The app saves the merged group itself under the plain URL.
        if (url.search) return;
        if (p === '/api/me' || p === '/api/groups' || /^\/api\/groups\/[\w-]+$/.test(p)) return event.respondWith(networkFirst(req, DATA));
        if (/^\/api\/groups\/[\w-]+\/receipts\/[\w-]+$/.test(p)) return event.respondWith(cacheFirst(req, DATA));
        return; // live updates, exports, admin: always from the network
    }
    // Every app page is the same shell; keep the newest copy under "/".
    if (req.mode === 'navigate') return event.respondWith(networkFirst(req, SHELL, '/'));
    if (url.searchParams.has('v') || /^\/(icon[\w-]*\.(svg|png)|apple-touch-icon\.png|favicon-32\.png|manifest\.webmanifest)$/.test(p)) {
        return event.respondWith(cacheFirst(req, SHELL));
    }
});
