const CACHE = 'rf-five-3.5.94-opt';
const INDEX = new URL('index.html', self.registration.scope).href;
const CORE_ASSETS = ["index.html", "css/styles.css?v=3.5.94", "js/01-body-data.js?v=3.5.94", "js/02-engine.js?v=3.5.94", "js/03-game.js?v=3.5.94", "js/04-fullscreen.js?v=3.5.94", "js/05-updater.js?v=3.5.94", "js/06-styles-preview.js?v=3.5.94", "js/07-online.js?v=3.5.94", "js/08-intro.js?v=3.5.94", "assets/title_screen.webp?v=3.5.94", "assets/skills/super_sub.png?v=3.5.94", "assets/skills/airline_heading.png?v=3.5.94", "assets/skills/tackling_machine.png?v=3.5.94", "assets/skills/long_handling.png?v=3.5.94", "assets/skills/smart_running.png?v=3.5.94"];
const MUSIC_ASSETS = ["music/track1.mp3", "music/track2.mp3", "music/track3.mp3", "music/track4.mp3", "music/track5.mp3", "music/track6.mp3", "music/track7.mp3"];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(CORE_ASSETS.map(n => new Request(new URL(n, self.registration.scope), { cache: 'reload' })));
  await Promise.allSettled(MUSIC_ASSETS.map(n => c.add(new Request(new URL(n, self.registration.scope), { cache: 'reload' }))));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith('rf-five-') && k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/version.json')) return;
  if (u.pathname.includes('/music/') || u.pathname.includes('/assets/') || u.pathname.includes('/css/') || u.pathname.includes('/js/')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(e.request);
      if (hit) return hit;
      try {
        const res = await fetch(e.request);
        if (res && res.ok) c.put(e.request, res.clone());
        return res;
      } catch (_) {
        return Response.error();
      }
    })());
    return;
  }
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const r = await fetch(e.request);
        if (!r.ok) throw Error();
        const c = await caches.open(CACHE);
        await c.put(INDEX, r.clone());
        return r;
      } catch (_) {
        const c = await caches.open(CACHE);
        return await c.match(INDEX) || Response.error();
      }
    })());
  }
});
