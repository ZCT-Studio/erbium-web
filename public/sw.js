const CACHE_NAME = 'erbium-web-v1';
const META_KEY = '/__erbium_meta__/version.json';
const VERSION_URL = '/version.json';
const CHECK_COOLDOWN_MS = 30 * 1000;

let lastCheckAt = 0;
let inflightSync = null;

function normalizeKey(url) {
  let p = url.pathname;
  if (p !== '/' && p.endsWith('/index.html')) p = p.slice(0, -'index.html'.length);
  else if (p === '/index.html') p = '/';
  return p;
}

function isImmutableAsset(url) {
  return url.pathname.startsWith('/_astro/') || url.searchParams.has('v');
}

async function readStoredManifest(cache) {
  try {
    const res = await cache.match(META_KEY);
    if (!res) return null;
    const data = await res.json();
    return data && typeof data === 'object' && typeof data.hash === 'string' ? data : null;
  } catch {
    return null;
  }
}

async function syncVersion(force = false) {
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_COOLDOWN_MS) return;
  if (inflightSync) return inflightSync;

  inflightSync = (async () => {
    try {
      const res = await fetch(VERSION_URL, { cache: 'no-cache' });
      if (!res.ok) return;
      const next = await res.json();
      if (!next || typeof next.hash !== 'string' || !next.files || typeof next.files !== 'object') return;

      lastCheckAt = Date.now();
      const cache = await caches.open(CACHE_NAME);
      const prev = await readStoredManifest(cache);

      if (prev && prev.hash === next.hash) {
        return;
      }

      if (prev && prev.files && typeof prev.files === 'object') {
        // Evict ONLY cached entries whose hash changed or were removed
        const cachedReqs = await cache.keys();
        await Promise.all(
          cachedReqs.map(async (req) => {
            const u = new URL(req.url);
            if (u.pathname === META_KEY) return;
            const key = normalizeKey(u);
            const prevHash = prev.files[key];
            const nextHash = next.files[key];
            if (!nextHash || nextHash !== prevHash) {
              await cache.delete(req);
            }
          }),
        );
      }

      await cache.put(
        META_KEY,
        new Response(JSON.stringify(next), {
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }),
      );
    } catch {
      // Offline or transient failure: keep existing cache untouched
    } finally {
      inflightSync = null;
    }
  })();

  return inflightSync;
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('erbium-web-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
      await syncVersion(true);
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === VERSION_URL || url.pathname === '/sw.js' || url.pathname === META_KEY) return;

  if (isImmutableAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      })(),
    );
    return;
  }

  // HTML navigations and other same-origin static files:
  // serve cached copy immediately (zero bytes when unchanged) and check version.json in background
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (cached) {
        event.waitUntil(syncVersion(false));
        return cached;
      }

      try {
        const fresh = await fetch(req);
        if (fresh.ok && fresh.type === 'basic') {
          cache.put(req, fresh.clone());
        }
        event.waitUntil(syncVersion(false));
        return fresh;
      } catch (err) {
        if (req.mode === 'navigate') {
          const fallback404 = await cache.match('/404.html');
          if (fallback404) return fallback404;
        }
        throw err;
      }
    })(),
  );
});
