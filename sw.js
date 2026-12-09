const V = 'eg-guide-v1';
const SHELL = ['./', 'index.html', 'prices.json', 'manifest.webmanifest', 'articles/index.html'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.hostname.includes('vercel.app')) return;
  const same = u.origin === location.origin;
  e.respondWith((async () => {
    const c = await caches.open(V);
    if (same) {
      try { const n = await fetch(r); if (n && n.ok) c.put(r, n.clone()); return n; }
      catch (err) { const m = await c.match(r, { ignoreSearch: true }); if (m) return m; if (r.mode === 'navigate') { const i = await c.match('index.html'); if (i) return i; } throw err; }
    }
    const m = await c.match(r);
    const f = fetch(r).then(n => { if (n && (n.ok || n.type === 'opaque')) c.put(r, n.clone()); return n; }).catch(() => m);
    return m || f;
  })());
});
