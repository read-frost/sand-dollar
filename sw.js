// Keeps the game on the phone, so it starts fast and without internet. tools/build.py writes the list of files.
const FILES = ["index.html?v=ce4344f5", "art.js?v=178aabb4", "shaders.js?v=93d81e52", "life.js?v=b803cc97", "fish.js?v=6396fdc5", "net.js?v=defaa7e9", "guide.js?v=c0f6d476", "look.js?v=139eb1d0", "deck.js?v=c49d9dfb", "sound.js?v=bb50513e", "world.js?v=4e17530e", "wgsl.js?v=3d807897", "gpu.js?v=083c7390", "gl2.js?v=404a54d6", "game.js?v=43cc53ee", "cards.js?v=90644f62", "manifest.webmanifest?v=4b58be78", "icons/icon-180.png?v=56f4c103", "icons/icon-192.png?v=64a6cff1", "icons/icon-512.png?v=169cdb66"];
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
