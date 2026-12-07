// Smart Service Worker for New Mu (Inspired by OpenMu-Client-Babylon)
// - Cache-First for immutable heavy 3D assets (.glb models & Three.js vendor bundle) -> instant reload!
// - Network-First for app HTML/JS/CSS -> every GitHub Actions deploy goes live immediately with zero stale cache!
const ASSET_CACHE = 'new-mu-3d-assets-v11';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== ASSET_CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isHeavy3D = /\.(glb|gltf|wasm|bin)$/i.test(url.pathname) ||
    url.pathname.includes('/assets/maps/') ||
    url.pathname.includes('/assets/textures/mu_fx/') ||
    url.pathname.includes('/vendor/three-engine.js');
  if (!isHeavy3D) return; // Let browser fetch app HTML/JS/CSS fresh from server (no stale deploys!)

  e.respondWith(
    caches.open(ASSET_CACHE).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    })
  );
});
