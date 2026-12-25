/* Service worker MeishiDesk: luôn lấy bản mới nhất từ máy chủ (bỏ qua cache trình duyệt và CDN
 * của GitHub Pages bằng tham số ngẫu nhiên). Chỉ dùng bản lưu khi mất mạng hoặc mạng quá chậm. */
var CACHE = 'saleshub-v2';
// Mô hình nhận diện thẻ (~12 MB) và ảnh chân dung (lib/portrait-1, ~31 MB): tải một lần rồi dùng bản lưu, không xóa khi cập nhật app
var MODELS = 'saleshub-models-1', MODEL_DIR = '/lib/vision-1/';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== MODELS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Nút Cập nhật tải trước bản mới: để trình duyệt tự tải, lưu vào bộ nhớ đệm thường cho trang mới dùng lại
  if (req.headers.get('X-SH-Prefetch')) return;
  if (url.pathname.indexOf(MODEL_DIR) >= 0 || url.pathname.indexOf('/lib/portrait-1/') >= 0 || url.pathname.indexOf('/lib/names-1/') >= 0) {
    e.respondWith(caches.open(MODELS).then(function (c) {
      var k = url.origin + url.pathname;
      return c.match(k).then(function (hit) { return hit || fetch(req).then(function (r) { if (r.status === 200) c.put(k, r.clone()).catch(function () { }); return r; }); });
    }));
    return;
  }
  e.respondWith((async function () {
    var cache = await caches.open(CACHE);
    var key = url.origin + url.pathname; // bỏ tham số khi lưu, để bản offline luôn tìm thấy
    var fresh = new URL(url); fresh.searchParams.set('__sw', Date.now().toString(36));
    var net = fetch(fresh.toString(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (r.ok) cache.put(key, r.clone());
      return r;
    });
    var slow = new Promise(function (res) { setTimeout(res, 6000); });
    try {
      var r = await Promise.race([net, slow.then(function () { return null; })]);
      if (r) return r;
      var hit = await cache.match(key);
      return hit || await net;
    } catch (err) {
      var h = await cache.match(key);
      if (h) return h;
      throw err;
    }
  })());
});
