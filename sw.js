// Keeps the game on the phone, so it starts fast and without internet. tools/build.py writes the list of files.
const FILES = ["index.html?v=4065c582", "art.js?v=178aabb4", "shaders.js?v=c09eb088", "life.js?v=b803cc97", "fish.js?v=dee7af1a", "net.js?v=c950b5b6", "guide.js?v=e923e6f3", "look.js?v=2a8bf733", "deck.js?v=0f91fdbb", "sound.js?v=bb50513e", "world.js?v=3ced027e", "game.js?v=be00910a", "cards.js?v=90644f62", "manifest.webmanifest?v=4b58be78", "icons/icon-180.png?v=56f4c103", "icons/icon-192.png?v=64a6cff1", "icons/icon-512.png?v=169cdb66"];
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
