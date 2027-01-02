// NGỌC PHÚ PHYSICS — v5.1 Pro: sw.js (Cache-First Siêu Tốc + Tự Báo Cập Nhật)
const CACHE_NAME = 'np-physics-V863';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=5.1',
  './v35-ui.css?v=8.6.3',
  './logo.png?v=8.6.3',
  './manifest.webmanifest?v=5.1',
  './app-core.js?v=8.6.3',
  './v35-ui.js?v=8.6.3',
  './module-v86-overhaul.js?v=8.6.3',
  './logo.svg?v=8.6.3',
  './icon-512-maskable.png?v=8.6',
  './icon-192-maskable.png?v=8.6',
  './apple-touch-icon.png?v=8.6',
  './module-pccm-ecosystem.js?v=8.0',
  './module-timetable-conduct.js?v=7.7',
  './module-exam-ops.js?v=8.3.2',
  './module-conduct-analytics.js?v=8.6.3',
  './module-homework-vnedu.js?v=8.0',
  './module-adoption-analytics.js?v=7.4',
  './module-spotlight-v75.js?v=8.3.2',
  './module-calendar-timeline.js?v=8.3.2',
  './module-timetable-sub.js?v=8.3.2',
  './module-student-pillars.js?v=8.3.2',
  './module-data-saas.js?v=8.3.2',
  './module-universal-v80.js?v=8.3.2',
  './module-homework-ai-v81.js?v=8.5',
  './module-exams-ai-v83.js?v=8.5',
  './logo-mau2.png?v=8.3',
  './logo-mau3.png?v=8.3',
  './roster-hybrid.js?v=5.1',
  './docx-parser.js?v=5.1',
  './module-exams.js?v=5.3',
  './module-take-exam.js?v=6.7',
  './module-monitor.js?v=5.4',
  './omr-sheet-cv1239.js?v=5.1',
  './module-shuffler.js?v=6.8',
  './omr-engine.js?v=6.4',
  './omr-cam-export.js?v=6.4',
  './module-omr.js?v=6.8',
  './module-gradebook.js?v=5.5',
  './module-student-hub.js?v=7.3',
  './module-drive-vault.js?v=5.5.1',
  './essay-engine.js?v=6.4',
  './module-essay.js?v=6.4',
  './voice-assistant.js?v=5.1',
  './v35-exam-patch.js?v=5.1',
  './v35-export-work.js?v=5.1',
  './v35-docx-exam.js?v=5.1',
  './v35-docx-key.js?v=5.1',
  './v35-excel-analytics.js?v=5.4'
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
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co') || url.hostname.includes('script.google.com')) return;
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('/version.json') || url.pathname === '/version.json') {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  const isVersionedAsset = (url.search.includes('v=5.') || url.search.includes('v=6.')) || /\.(js|css|png|svg|webmanifest)$/i.test(url.pathname);
  if (isVersionedAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return resp;
        }).catch(() => caches.match(req, { ignoreSearch: true }));
      })
    );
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
      .catch(() => caches.match(req, { ignoreSearch: true }).then((c) => c || caches.match('./index.html')))
  );
});
