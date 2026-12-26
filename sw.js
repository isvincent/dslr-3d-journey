// 離線快取。修改網站內容後，請把 VERSION 加一，使用者下次開啟就會更新。
const VERSION = 'v2.0.0';
const CACHE = 'dslr3d-' + VERSION;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/main.js', 'js/kit.js', 'js/world.js', 'js/dslr.js', 'js/stations.js', 'js/people.js',
  'js/photo.js', 'js/screens.js', 'js/content.js', 'js/audio.js', 'js/ui.js', 'js/extras.js',
  'vendor/three/three.module.min.js', 'vendor/three/three.core.min.js',
  'vendor/three/addons/OrbitControls.js', 'vendor/three/addons/RoundedBoxGeometry.js', 'vendor/three/addons/BufferGeometryUtils.js',
  'vendor/gsap/gsap.min.js', 'vendor/tone/Tone.js', 'vendor/rapier/rapier.es.js',
  'fonts/NotoSansTC-subset.woff2', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/DSEG7Classic-Bold.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // 只清掉本站的舊版快取，不動同網域其他專案
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dslr3d-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) { if (e.request.mode === 'navigate') return c.match('index.html'); throw err; }
  })());
});
