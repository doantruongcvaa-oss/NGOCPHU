// NGỌC PHÚ PHYSICS — v4.9 Pro: sw.js (PWA Offline-First + Cập nhật 1 chạm)
const CACHE_NAME = 'np-physics-v49';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=4.9',
  './v35-ui.css?v=4.9',
  './logo.png?v=4.9',
  './manifest.webmanifest?v=4.9',
  './app-core.js?v=4.9',
  './roster-hybrid.js?v=4.9',
  './docx-parser.js?v=4.9',
  './module-exams.js?v=4.9',
  './module-take-exam.js?v=4.9',
  './module-monitor.js?v=4.9',
  './omr-sheet-cv1239.js?v=4.9',
  './module-shuffler.js?v=4.9',
  './omr-engine.js?v=4.9',
  './omr-cam-export.js?v=4.9',
  './module-omr.js?v=4.9',
  './v35-ui.js?v=4.9',
  './voice-assistant.js?v=4.9',
  './v35-exam-patch.js?v=4.9',
  './v35-export-work.js?v=4.9',
  './v35-docx-exam.js?v=4.9',
  './v35-docx-key.js?v=4.9',
  './v35-excel-analytics.js?v=4.9'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(CORE_ASSETS.map((url) => cache.add(url).catch(() => null)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co') || url.hostname.includes('script.google.com')) return;
  if (url.origin !== self.location.origin) return;
  // Tuyệt đối không cache version.json để luôn phát hiện bản cập nhật tức thì
  if (url.pathname.endsWith('/version.json') || url.pathname === '/version.json') {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((cached) => cached || caches.match('./index.html'))
      )
  );
});
