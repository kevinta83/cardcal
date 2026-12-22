/* CardCal/SalesHub — báo có phiên bản mới và cho người dùng bấm để cập nhật.
 * Đọc version.json (không cache) trên GitHub Pages, so với APP_VERSION đang chạy. */
(function () {
  'use strict';
  var CHECK_EVERY_MS = 30 * 60 * 1000;

  // So sánh "1.2.10" > "1.2.9" theo từng phần số. Trả về 1, 0 hoặc -1.
  function compareVersions(a, b) {
    var pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var x = pa[i] || 0, y = pb[i] || 0;
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }

  // Dòng phiên bản nhỏ ở cuối màn hình chính, luôn thấy app đang chạy bản nào
  function setLine(text) {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('verLine');
    if (el) el.textContent = text;
  }

  function isNewer(remote, local) { return compareVersions(remote, local) > 0; }

  async function fetchRemoteVersion(fetchFn) {
    var res = await fetchFn('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var j = await res.json();
    if (!j || typeof j.version !== 'string') throw new Error('version.json không hợp lệ');
    return j.version;
  }

  // Đăng ký service worker để luôn lấy bản mới từ máy chủ (không dùng cache cũ).
  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').catch(function () { /* không có SW thì vẫn chạy bình thường */ });
  }

  // Bấm "Cập nhật": yêu cầu SW mới kích hoạt, chờ nó nhận việc rồi tải lại trang.
  async function applyUpdate() {
    var reloaded = false;
    function reloadOnce() { if (reloaded) return; reloaded = true; location.reload(); }
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', reloadOnce);
        var reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch (e) { /* vẫn tải lại bên dưới */ }
    // Không có SW đang chạy thì tải lại ngay, kèm tham số để bỏ qua cache HTML
    setTimeout(function () {
      var u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36));
      location.replace(u.toString());
    }, 1500);
  }

  function showBanner(remote, onUpdate) {
    if (document.getElementById('updateBanner')) return;
    var b = document.createElement('div');
    b.id = 'updateBanner'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));background:#1A1212;color:#fff;border-radius:14px;padding:12px 14px;display:flex;align-items:center;gap:10px;z-index:50;font:500 14.5px Inter,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.3)';
    var t = document.createElement('span'); t.style.flex = '1';
    t.textContent = 'Có phiên bản mới ' + remote;
    var btn = document.createElement('button');
    btn.textContent = 'Cập nhật';
    btn.style.cssText = 'min-height:40px;border:0;border-radius:10px;background:#DA251D;color:#fff;font:700 14.5px Inter,sans-serif;padding:0 14px';
    btn.addEventListener('click', function () { btn.disabled = true; btn.textContent = 'Đang cập nhật…'; onUpdate(); });
    b.appendChild(t); b.appendChild(btn); document.body.appendChild(b);
  }

  async function check(opts) {
    opts = opts || {};
    var local = opts.local || (typeof window !== 'undefined' && window.APP_VERSION);
    if (!local) return null;
    if (typeof location !== 'undefined' && location.protocol === 'file:') return null;
    try {
      var remote = await fetchRemoteVersion(opts.fetch || fetch.bind(globalThis));
      if (isNewer(remote, local)) {
        setLine('Phiên bản ' + local + ' · có bản mới ' + remote);
        (opts.onNew || showBanner)(remote, applyUpdate);
        return remote;
      }
      setLine('Phiên bản ' + local + ' · mới nhất');
      return null;
    } catch (e) { setLine('Phiên bản ' + local); return null; /* mất mạng: thử lại lần sau */ }
  }

  function start() {
    check();
    setInterval(function () { if (document.visibilityState === 'visible') check(); }, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
  }

  var api = { compareVersions: compareVersions, isNewer: isNewer, check: check, applyUpdate: applyUpdate, fetchRemoteVersion: fetchRemoteVersion };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { window.AppUpdate = api; registerSW(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})();
