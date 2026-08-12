// Way POS service worker - caches the app shell so the interface still opens
// even with a weak connection (sales data itself always needs the server).
const CACHE_NAME = 'waypos-shell-v1';
const APP_SHELL = [
  'login.html', 'signup.html', 'index.html', 'pos.html', 'products.html', 'stock.html',
  'customers.html', 'suppliers.html', 'quotations.html', 'expenses.html', 'menu-admin.html', 'menu.html', 'reports.html', 'settings.html',
  'css/style.css', 'js/api.js', 'assets/logo.svg', 'manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Never cache API calls - always go to the server for live data
  if (url.pathname.startsWith('/api')) return;

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
