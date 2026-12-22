/* Service worker: luôn lấy bản mới từ mạng (bỏ qua HTTP cache của GitHub Pages),
 * chỉ dùng cache khi offline. Nhờ vậy sau khi bấm Cập nhật, trang tải đúng bản mới. */
var CACHE = 'salesHub-shell-v1';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});
self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async function () {
    var cache = await caches.open(CACHE);
    try {
      // cache:'reload' = bỏ qua cache HTTP của trình duyệt và CDN, lấy từ máy chủ
      var fresh = await fetch(new Request(req, { cache: 'reload' }));
      if (fresh.ok) cache.put(req, fresh.clone());
      return fresh;
    } catch (err) {
      var hit = await cache.match(req);
      if (hit) return hit;
      throw err;
    }
  })());
});
