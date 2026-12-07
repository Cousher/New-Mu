// Smart Service Worker for New Mu (Inspired by OpenMu-Client-Babylon)
// - Strictly scoped to 'new-mu-*' caches so sibling apps on the same origin (e.g., kani-casino) are NEVER touched!
// - Stale-While-Revalidate for heavy 3D assets (.glb/.bin/mu_fx/three-engine) so reloads stay instant AND patched files refresh automatically via ETag!
// - Network-First / pass-through for HTML, JS/CSS bundles, and JSON manifests so deploys go live immediately.
const CACHE_PREFIX = 'new-mu-';
const ASSET_CACHE = `${CACHE_PREFIX}3d-assets-v12`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k.startsWith(CACHE_PREFIX) && k !== ASSET_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Scope guard: only intercept requests under this Service Worker's own mount path (e.g., /mu/)
  const scopePath = new URL('./', self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return;

  // Never cache dynamic JSON manifests or API endpoints in the asset cache
  if (/\.json$/i.test(url.pathname) || url.pathname.includes('/api/')) return;

  const isHeavy3D = /\.(glb|gltf|wasm|bin|jpg|jpeg|png|webp)$/i.test(url.pathname) && (
    url.pathname.includes('/assets/maps/') ||
    url.pathname.includes('/assets/models/') ||
    url.pathname.includes('/assets/textures/mu_fx/')
  ) || url.pathname.includes('/vendor/three-engine.js');

  if (!isHeavy3D) return;

  e.respondWith(
    caches.open(ASSET_CACHE).then(async cache => {
      const hit = await cache.match(req);
      const networkFetch = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      if (hit) {
        e.waitUntil(networkFetch);
        return hit;
      }
      return networkFetch;
    })
  );
});
