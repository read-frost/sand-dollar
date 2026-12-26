// Keeps the game on the phone, so it starts fast and without internet. tools/build.py writes the list of files.
const FILES = ["index.html?v=b8dca120", "art.js?v=af12987e", "shaders.js?v=6ca5a7ea", "life.js?v=b803cc97", "fish.js?v=baa8a3b9", "net.js?v=3c2d3e05", "deck.js?v=d75d8472", "sound.js?v=bb50513e", "game.js?v=68c44904", "manifest.webmanifest?v=a6f4c850", "icons/icon-180.png?v=e25fefbb", "icons/icon-192.png?v=07e6b101", "icons/icon-512.png?v=1ba43444"];
const STORE = 'sand-dollar-drift';
const plain = u => new URL(u, registration.scope).href;
addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(STORE);
  await Promise.all(FILES.map(async f => { if (await c.match(plain(f))) return; const r = await fetch(plain(f), { cache: 'reload' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(plain(f), r); }));
  await skipWaiting();
})()));
addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(STORE), keep = new Set(FILES.map(plain));
  for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  await clients.claim();
})()));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(registration.scope)) return;
  const home = u.origin + u.pathname === registration.scope || u.pathname.endsWith('/index.html');
  e.respondWith((async () => {
    const c = await caches.open(STORE), kept = await c.match(home ? plain(FILES[0]) : u.href);
    return kept || fetch(e.request);
  })());
});
