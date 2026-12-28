// NGỌC PHÚ PHYSICS — v4.7 Pro: sw.js (PWA Offline-First cho OMR & Thi Online)
const CACHE_NAME = 'np-physics-v47';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=4.6',
  './v35-ui.css?v=4.6',
  './logo.png?v=4.6',
  './manifest.webmanifest?v=4.6',
  './app-core.js?v=4.6',
  './roster-hybrid.js?v=4.6',
  './docx-parser.js?v=4.6',
  './module-exams.js?v=4.6',
  './module-take-exam.js?v=4.6',
  './module-monitor.js?v=4.6',
  './omr-sheet-cv1239.js?v=4.6',
  './module-shuffler.js?v=4.6',
  './omr-engine.js?v=4.6',
  './omr-cam-export.js?v=4.6',
  './module-omr.js?v=4.6',
  './v35-ui.js?v=4.6',
  './voice-assistant.js?v=4.6',
  './v35-exam-patch.js?v=4.6',
  './v35-export-work.js?v=4.6',
  './v35-docx-exam.js?v=4.6',
  './v35-docx-key.js?v=4.6',
  './v35-excel-analytics.js?v=4.6'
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co') || url.hostname.includes('script.google.com')) return;
  if (url.origin !== self.location.origin) return;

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
