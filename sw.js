// Stack offline shell. App files only; your data is in IndexedDB, never in this cache.
const V = 'stack-v13';
const SHELL = ['./', 'index.html', 'css/stack.css', 'kit/hideaway.css', 'kit/lock.js', 'kit/store.js', 'kit/google.js', 'kit/config.js', 'kit/hideaway.js', 'kit/stack-actions.js', 'kit/inbox.js', 'kit/fonts/inter-tight-latin-wght-normal.woff2', 'kit/fonts/jetbrains-mono-latin-wght-normal.woff2', 'kit/fonts/fraunces-latin-wght-normal.woff2', 'kit/fonts/fraunces-latin-wght-italic.woff2',
  'js/app.js', 'js/model.js', 'js/store.js', 'js/charts.js', 'js/say.js', 'js/actions.js', 'js/importers.js', 'js/demo.js',
  'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // never touch API calls
  // network first so updates land fast; cache when offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
