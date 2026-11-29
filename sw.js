var CACHE = 'nsh-v1795922341692';
var STATIC = [
  '/Portal/',
  '/Portal/index.html',
  '/Portal/assets/app.js?v=1795922341692',
  '/Portal/assets/logo.png',
  '/Portal/favicon.svg',
  'https://cdn.jsdelivr.net/npm/react@18/umd/react.production.min.js',
  'https://cdn.jsdelivr.net/npm/react-dom@18/umd/react-dom.production.min.js',
  'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) { return c.addAll(STATIC); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(function(k) { return k !== CACHE; }).map(function(k) { return caches.delete(k); }));
    })
  );
  self.clients.claim();
});

// Network-first: always try to fetch the latest version first, so a new deploy shows up on
// the very next load with no cache-version bump needed. Cache is only a fallback for when the
// network request fails (offline / connectivity issue), not the primary source of truth.
self.addEventListener('fetch', function(e) {
  var url = e.request.url;
  if (url.includes('supabase.co') || url.includes('corsproxy.io') || url.includes('googleapis.com') || url.includes('google.com')) {
    return;
  }
  if (e.request.method !== 'GET') return;

  // Same-origin files (the page, app.js) also skip the browser's own HTTP cache: GitHub Pages tells browsers to keep
  // them for up to 10 minutes, which is why a fresh deploy could still show the old Portal after a refresh.
  var fresh = url.indexOf(self.location.origin) === 0 ? fetch(e.request, { cache: 'no-store' }) : fetch(e.request);
  e.respondWith(
    fresh.then(function(res) {
      var resClone = res.clone();
      caches.open(CACHE).then(function(c) { c.put(e.request, resClone); });
      return res;
    }).catch(function() {
      return caches.match(e.request);
    })
  );
});
