// =====================================================================
// NGỌC PHÚ PHYSICS — v4.2: sw.js (Service Worker PWA Network-First)
// - Đạt chuẩn 100% cài đặt App trên Android Chrome, Edge & Desktop
// - Network-First: có mạng luôn lấy bản GitHub mới nhất, mất mạng chạy
//   bản đệm Offline (không bao giờ kẹt bản cũ!)
// - Không can thiệp API Supabase & Google Apps Script
// =====================================================================

const CACHE_NAME = 'np-physics-v42';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './v35-ui.css',
  './icon-192.png',
  './icon-512.png',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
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
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
