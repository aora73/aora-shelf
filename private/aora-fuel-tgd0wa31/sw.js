/* AORA Fuel App service worker: the app opens and works with no signal. */
var VERSION = '1.3.0';
var CACHE = 'aora-fuel-' + VERSION;
var SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'stats.js', 'config.js', 'photos.js', 'manifest.webmanifest',
  'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/leaflet.markercluster.js', 'vendor/MarkerCluster.css', 'vendor/MarkerCluster.Default.css',
  '../../aora-logo.png', '../../icons/apple-touch-icon.png', '../../icons/icon-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('aora-fuel-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function timeout(ms, p) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('timeout')); }, ms); p.then(function (v) { clearTimeout(t); res(v); }, function (err) { clearTimeout(t); rej(err); }); }); }
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google backend calls go straight to the network
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then(function (hit) {
      var net = fetch(req).then(function (r) { if (r.ok) caches.open(CACHE).then(function (c) { c.put('index.html', r.clone()); }); return r; });
      return hit || net;
    }).catch(function () { return caches.match('index.html'); }));
    return;
  }
  if (url.pathname.slice(-10) === '/config.js') {
    // network first so a new backend URL is picked up, cache when there is no signal
    e.respondWith(timeout(4000, fetch(req, { cache: 'no-store' })).then(function (r) {
      if (r.ok) { var cl = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cl); }); }
      return r;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(req).then(function (r) { if (r.ok) { var cl = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cl); }); } return r; });
    return hit || net;
  }));
});
