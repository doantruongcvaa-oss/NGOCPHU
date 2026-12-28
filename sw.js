// NGỌC PHÚ PHYSICS — v5.0 Pro: sw.js (PWA Offline-First + Cập nhật 1 chạm)
const CACHE_NAME = 'np-physics-v50';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=5.0',
  './v35-ui.css?v=5.0',
  './logo.png?v=5.0',
  './manifest.webmanifest?v=5.0',
  './app-core.js?v=5.0',
  './roster-hybrid.js?v=5.0',
  './docx-parser.js?v=5.0',
  './module-exams.js?v=5.0',
  './module-take-exam.js?v=5.0',
  './module-monitor.js?v=5.0',
  './omr-sheet-cv1239.js?v=5.0',
  './module-shuffler.js?v=5.0',
  './omr-engine.js?v=5.0',
  './omr-cam-export.js?v=5.0',
  './module-omr.js?v=5.0',
  './v35-ui.js?v=5.0',
  './voice-assistant.js?v=5.0',
  './v35-exam-patch.js?v=5.0',
  './v35-export-work.js?v=5.0',
  './v35-docx-exam.js?v=5.0',
  './v35-docx-key.js?v=5.0',
  './v35-excel-analytics.js?v=5.0'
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
