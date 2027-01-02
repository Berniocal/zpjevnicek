/* Zpěvníček – Service Worker v2.0 (offline fix)
   - STATIC = verziované jen pro shell
   - DYNAMIC = neverziované (zůstává mezi deployi), drží /songs/* a data
   - HTML navigace: network-first + fallback
   - /data/songs.json: network-first
   - /songs/*.pro|*.cho: network-first + offline fallback; ostatní noty cache-first
   - Volitelně: hromadné stažení všech písní přes postMessage {type:'CACHE_ALL_SONGS'}
*/
const VERSION = '2027-01-02-capo-v1';
const CACHE_STATIC  = `zpj-static-${VERSION}`; // mění se při deployi
const CACHE_DYNAMIC = `zpj-dyn-v1`;            // STÁLÉ, NEMĚNIT KVŮLI UDRŽENÍ OFFLINE OBSAHU
const BASE = '/zpjevnicek';

const CORE_ASSETS = [
  `${BASE}/`,
  `${BASE}/index.html`,
  `${BASE}/song.html`,
  `${BASE}/export.html`,
  `${BASE}/assets/book-print-a5-v4.css`,
  `${BASE}/assets/book-editor-a5-v5.js`,
  `${BASE}/assets/book-editor-a5-v5.css`,
  `${BASE}/assets/book-section-style-a5-v6.css`,
  `${BASE}/assets/book-print-a5-v6.js`,
  `${BASE}/assets/book-access.js`,
  `${BASE}/assets/book-pdf/render-a5-v6.js`,
  `${BASE}/assets/book-pdf/pdf-lib-1.17.1.min.js`,
  `${BASE}/assets/book-pdf/fontkit-1.1.1.min.js`,
  `${BASE}/assets/book-pdf/OpenSans-Regular.ttf`,
  `${BASE}/assets/book-pdf/OpenSans-Bold.ttf`,
  `${BASE}/admin.html`,
  `${BASE}/assets/admin-chord-editor.js`,
  `${BASE}/assets/style.css`,
  `${BASE}/assets/theme-v1.js`,
  `${BASE}/assets/theme-v1.css`,
  `${BASE}/assets/song-search.js`,
  `${BASE}/assets/voice-search-v2.js`,
  `${BASE}/assets/song-youtube.js`,
  `${BASE}/data/song-videos.json`,
  `${BASE}/assets/song-sections.js`,
  `${BASE}/assets/song-sections-catalog.js`,
  `${BASE}/assets/song-awake.js`,
  `${BASE}/assets/sing-controls.js`,
  `${BASE}/assets/sing-controls-v2.js`,
  `${BASE}/assets/sing-controls-v3.js`,
  `${BASE}/assets/sing-controls-v4.js`,
  `${BASE}/assets/sing-capo.js`,
  `${BASE}/assets/sing-tempo.js`,
  `${BASE}/data/song-tempos.json`,
  `${BASE}/assets/sing-repeat.js`,
  `${BASE}/assets/tuner.js`,
  `${BASE}/assets/tuner-pitch.js`,
  `${BASE}/assets/sing-match.js`,
  `${BASE}/assets/sing-window.js`,
  `${BASE}/assets/sing-guitar.js`,
  `${BASE}/assets/sing-guitar-templates.js`,
  `${BASE}/assets/sing-scroll.js`,
  `${BASE}/assets/sing-scroll-v2.js`,
  `${BASE}/assets/sing-cache.js`,
  `${BASE}/assets/sing-preferences.js`,
  `${BASE}/assets/sing-share.js`,
  `${BASE}/assets/sing-share-v2.js`,
  `${BASE}/assets/sing-share-v3.js`,
  `${BASE}/assets/share-navigation-v1.js`,
  `${BASE}/assets/share-navigation-v2.js`,
  `${BASE}/assets/share-navigation-v3.js`,
  `${BASE}/assets/share-actions-v1.js`,
  `${BASE}/assets/share-actions-v1.css`,
  `${BASE}/assets/sing-worker.js`,
  `${BASE}/assets/sing-audio.js`,
  `${BASE}/assets/sing-ctc.js`,
  `${BASE}/assets/sing-align.js`,
  `${BASE}/assets/sing-mel.js`,
  `${BASE}/manifest.webmanifest`,
  `${BASE}/assets/icons/icon-192.png`,
  `${BASE}/assets/icons/icon-512.png`,
  `${BASE}/assets/icons/maskable-192.png`,
  `${BASE}/assets/icons/maskable-512.png`,
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cStatic = await caches.open(CACHE_STATIC);
    await cStatic.addAll(CORE_ASSETS.map(u => new Request(u, { cache: 'reload' })));
    try {
      const cDyn = await caches.open(CACHE_DYNAMIC);
      await cDyn.add(new Request(`${BASE}/data/songs.json`, { cache: 'reload' }));
    } catch {}
    try { await (await caches.open(CACHE_DYNAMIC)).add(new Request(`${BASE}/data/song-search.json`, { cache: 'reload' })); } catch {}
    // Pozn.: Nezatahujeme všechny /songs/* v install – to může timeoutovat.
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.map(k => {
        const isStatic = k.startsWith('zpj-static-');
        const isCurrentStatic = k === CACHE_STATIC;
        if (isStatic && !isCurrentStatic) return caches.delete(k);
        return Promise.resolve(false);
      })
    );
    // 🧹 zruš případnou statickou kopii seznamu
    try {
      const cStatic = await caches.open(CACHE_STATIC);
      await cStatic.delete(`${BASE}/data/songs.json`, { ignoreSearch: true });
    } catch {}
    if ('navigationPreload' in self.registration) {
      try { await self.registration.navigationPreload.enable(); } catch {}
    }
    await self.clients.claim();
  })());
});


self.addEventListener('message', (e) => {
  const msg = e?.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'SKIP_WAITING') self.skipWaiting();
  if (msg.type === 'CACHE_ALL_SONGS') {
    // hromadné stažení všech písní – neběží v install/activate, takže nehrozí timeout instalace
    e.waitUntil(cacheAllSongs(msg?.chunkSize || 8, msg?.reportProgress));
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // cizí domény neřešíme

  const path = url.pathname;

  // data & přehled
  if (path === `${BASE}/data/songs.json` || path === `${BASE}/data/song-search.json` || path === `${BASE}/data/song-videos.json`) {
    e.respondWith(networkFirstJSON(req));
    return;
  }

  // všechny song soubory pod /zpjevnicek/songs/
  if (path.startsWith(`${BASE}/songs/`)) {
    e.respondWith(/\.(pro|cho)$/i.test(path) ? networkFirstChordPro(req) : cacheFirstDynamic(req));
    return;
  }

  // HTML navigace
  if (req.mode === 'navigate' || path.endsWith('.html') || path === `${BASE}/`) {
    e.respondWith(networkFirstHTML(req));
    return;
  }

  // ostatní statika
  e.respondWith(cacheFirstStatic(req));
});

// ---------- strategie ----------
async function cacheFirstStatic(req) {
  const cache = await caches.open(CACHE_STATIC);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

async function cacheFirstDynamic(req) {
  const cache = await caches.open(CACHE_DYNAMIC);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  // první on-line načtení → uložit do DYNAMIC
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirstChordPro(req) {
  // Keep the installed offline copy, but never let it hide a newer chart when online.
  const cache = await caches.open(CACHE_DYNAMIC);
  let live;
  try {
    live = await fetch(req, { cache: 'no-store' });
    if (live.ok) {
      try { await cache.put(req, live.clone()); } catch {}
      return live;
    }
    // A missing chart is a real deletion, not a network outage.
    if (live.status === 404 || live.status === 410) return live;
  } catch {}
  return (await cache.match(req, { ignoreSearch: true })) || live || Response.error();
}

async function networkFirstHTML(req) {
  const cStatic = await caches.open(CACHE_STATIC);
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res && res.ok) cStatic.put(req, res.clone());
    return res;
  } catch {
    return (await cStatic.match(req, { ignoreSearch: true })) ||
           (await cStatic.match(`${BASE}/index.html`)) ||
           Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  const fetchAndPut = async () => {
    try {
      const res = await fetch(req, { cache: 'no-store' });
      if (res && res.ok) {
        const dyn = await caches.open(CACHE_DYNAMIC);
        dyn.put(req, res.clone());
      }
    } catch {}
  };
  if (hit) { fetchAndPut(); return hit; }
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res && res.ok) {
      const dyn = await caches.open(CACHE_DYNAMIC);
      dyn.put(req, res.clone());
    }
    return res;
  } catch {
    return new Response('', { status: 504 });
  }
}

async function networkFirstJSON(req) {
  const dyn = await caches.open(CACHE_DYNAMIC);
  try {
    // 🟢 Nejprve zkus síť (žádná cache)
    const res = await fetch(req, { cache: 'no-store' });
    if (res && res.ok) {
      dyn.put(req, res.clone());
      console.log('[SW] songs.json aktualizován z internetu');
    }
    return res;
  } catch (err) {
    // 🔴 Když nejsme online → použij poslední uloženou verzi
    const cached = await dyn.match(req, { ignoreSearch: true });
    if (cached) {
      console.log('[SW] songs.json načten z cache');
      return cached;
    }
    // 🟠 Žádná cache → vrať prázdné pole
    return new Response('[]', {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}


// ---------- pomocné ----------
async function cacheAllSongs(chunkSize = 8, reportProgress = false) {
  // stáhni seznam
  const listRes = await fetch(`${BASE}/data/songs.json`, { cache: 'reload' });
  if (!listRes.ok) return;
  const dyn = await caches.open(CACHE_DYNAMIC);
  await dyn.put(new Request(`${BASE}/data/songs.json`), listRes.clone());
  const list = await listRes.json();

  const files = (Array.isArray(list) ? list : [])
    .map(s => toAbsoluteSongPath(s?.file))
    .filter(Boolean);

  let done = 0;
  for (let i = 0; i < files.length; i += chunkSize) {
    const batch = files.slice(i, i + chunkSize);
    await Promise.all(batch.map(async (abs) => {
      try {
        const r = new Request(abs, { cache: 'reload' });
        const res = await fetch(r);
        if (res.ok) await dyn.put(r, res.clone());
      } catch {}
      done++;
    }));
    // uvolni event loop
    await delay(0);
    if (reportProgress) postProgress(done, files.length);
  }
  if (reportProgress) postProgress(files.length, files.length);
}

function toAbsoluteSongPath(u) {
  if (typeof u !== 'string') return null;
  let s = u.trim();
  if (!s) return null;
  if (s.startsWith(`${BASE}/`)) return s;     // už absolutní
  if (s.startsWith('/songs/')) return `${BASE}${s}`;
  if (s.startsWith('songs/'))  return `${BASE}/${s}`;
  return null;
}

const delay = (ms) => new Promise(r => setTimeout(r, ms));

async function postProgress(done, total) {
  const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of clientsList) {
    c.postMessage({ type: 'CACHE_PROGRESS', done, total });
  }
}
