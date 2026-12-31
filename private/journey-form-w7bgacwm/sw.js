/* AORA Journey Plan service worker: the form opens and makes PDFs with no signal. */
var CACHE = 'aora-journey-plan-v1';
var SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'vendor/jspdf.umd.min.js', 'manifest.webmanifest', '../../icons/apple-touch-icon.png', '../../icons/icon-192.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('aora-journey-plan-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) {
      if (r.ok) { var cl = r.clone(); caches.open(CACHE).then(function (c) { c.put('index.html', cl); }); }
      return r;
    }).catch(function () { return caches.match('index.html').then(function (hit) { return hit || caches.match('./'); }); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(req).then(function (r) { if (r.ok) { var cl = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cl); }); } return r; }).catch(function () { return hit; });
    return hit || net;
  }));
});
