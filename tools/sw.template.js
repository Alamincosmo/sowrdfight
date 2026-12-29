// Keeps every file of the game on the device. Files are stored under their contents, so an update only fetches what changed.
const FILES = __FILES__, STORE = 'sword-fighter-files', keyOf = (path) => new URL(`${path || 'index.html'}?v=${FILES[path || 'index.html']}`, self.registration.scope).href;
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const store = await caches.open(STORE), names = Object.keys(FILES), tell = async (saved) => { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ saved, of: names.length }); };
  let saved = 0; const queue = [...names];
  // Two at a time, so that the game itself keeps the connection.
  await Promise.all([0, 1].map(async () => { for (let n; (n = queue.shift());) { const key = keyOf(n); if (!(await store.match(key))) { const r = await fetch(n === 'index.html' ? './' : n, { cache: 'no-cache' }); if (!r.ok) throw new Error(n); await store.put(key, r); } await tell(++saved); } }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const store = await caches.open(STORE), good = new Set(Object.keys(FILES).map(keyOf));
  for (const r of await store.keys()) if (!good.has(r.url)) await store.delete(r);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const scope = new URL(self.registration.scope), url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = decodeURIComponent(url.pathname.slice(scope.pathname.length)) || 'index.html';
  if (!(path in FILES)) return;
  e.respondWith(caches.open(STORE).then((s) => s.match(keyOf(path))).then((r) => r ?? fetch(e.request)));
});
