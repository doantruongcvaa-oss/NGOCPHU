const CACHE_NAME = 'thidua-cva-v403-pro-r1';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=4030',
  './app-core.js?v=4030',
  './app-hubs.js?v=4030',
  './scanner_pro.js?v=4030',
  './manifest.json?v=403',
  './icon-192.png?v=403',
  './logo.png?v=403'
];
const EXTERNAL_ASSETS = [
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js',
  'https://cdn.jsdelivr.net/npm/barcode-detector@2/dist/es/ponyfill.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of CORE_ASSETS) {
        try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) {}
      }
      for (const url of EXTERNAL_ASSETS) {
        try {
          const res = await fetch(new Request(url, { mode: 'cors' }));
          if (res && res.ok) await cache.put(url, res);
        } catch (e) {}
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const reqUrl = event.request.url;

  if (
    reqUrl.includes('script.google.com') ||
    reqUrl.includes('script.googleusercontent.com') ||
    reqUrl.includes('version.json')
  ) {
    return;
  }

  // Ưu tiên tải bản mới nhất khi có mạng; mất mạng tự dùng bản đệm Offline
  if (event.request.mode === 'navigate' || reqUrl.startsWith(self.location.origin)) {
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-store' }))
        .then((netRes) => {
          if (netRes && netRes.ok && event.request.method === 'GET') {
            const copy = netRes.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return netRes;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html') || caches.match('./')))
    );
    return;
  }

  if (
    reqUrl.includes('cdn.jsdelivr.net') ||
    reqUrl.includes('fastly.jsdelivr.net') ||
    reqUrl.includes('fonts.googleapis.com') ||
    reqUrl.includes('fonts.gstatic.com')
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((netRes) => {
          if (netRes && netRes.ok && event.request.method === 'GET') {
            const copy = netRes.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return netRes;
        });
      })
    );
  }
});
