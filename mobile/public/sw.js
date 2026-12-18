// SafeNg service worker: keeps the app's files on the phone so the installed app opens fast (and even with
// no signal), and shows "SOS near you" notifications.
//  - App code (/_expo/static, /assets) has the version in its file name, so it is kept and reused.
//  - The app page itself always comes from the network first (so updates arrive); the saved copy is only
//    used when the network is slow or missing.
//  - Alerts, SOS data, uploads, admin and the contacts' pages are never cached.
const VERSION = 'v2';
const STATIC = `safeng-static-${VERSION}`;
const PAGES = `safeng-pages-${VERSION}`;
const SHELL = '/';
const NETWORK_WAIT_MS = 4000;
const MAX_STATIC = 80;
const NEVER = ['/api/', '/media/', '/admin', '/i/', '/r/', '/near/', '/newsletter', '/hotspots/map', '/privacy', '/terms', '/health'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll([SHELL, '/icon-192.png', '/manifest.json'])).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('safeng-') && k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) await cache.delete(k);
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).then(() => trim(cache));
  return res;
}

async function page(req) {
  const cache = await caches.open(PAGES);
  const network = fetch(req).then((res) => {
    if (res.ok) cache.put(SHELL, res.clone()); // every route is the same app page
    return res;
  });
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS));
  const first = await Promise.race([network.catch(() => null), slow]);
  if (first) return first;
  const saved = await cache.match(SHELL);
  return saved || network; // nothing saved yet: keep waiting for the network
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || NEVER.some((p) => url.pathname.startsWith(p))) return;
  if (url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req));
  } else if (req.mode === 'navigate') {
    event.respondWith(page(req));
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'SafeNg', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'SafeNg', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 100, 300, 100, 300],
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data && event.notification.data.url;
  event.waitUntil(self.clients.openWindow(url || '/'));
});
