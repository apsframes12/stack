// Stack offline shell. App files only; your data is in IndexedDB, never in this cache.
const V = 'stack-v1';
const SHELL = ['./', 'index.html', 'css/stack.css', 'kit/hideaway.css', 'kit/lock.js', 'kit/store.js', 'kit/google.js', 'kit/config.js',
  'js/app.js', 'js/model.js', 'js/store.js', 'js/charts.js', 'js/say.js', 'js/actions.js', 'js/importers.js', 'js/demo.js',
  'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // never touch API calls
  // network first so updates land fast; cache when offline
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
