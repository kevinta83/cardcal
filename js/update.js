/* SalesHub — tự nhận bản mới mỗi khi có lần phát hành lên GitHub Pages.
 * Không cần nhớ tăng số phiên bản: so giờ phát hành (Last-Modified của version.json)
 * với giờ phát hành của trang đang chạy (document.lastModified). Số phiên bản chỉ để hiển thị. */
(function () {
  'use strict';
  var CHECK_EVERY_MS = 15 * 60 * 1000;

  function compareVersions(a, b) {
    var pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var x = pa[i] || 0, y = pb[i] || 0;
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }
  function isNewer(remote, local) { return compareVersions(remote, local) > 0; }

  // Giờ phát hành của trang đang chạy (header Last-Modified của index.html)
  var loadedAt = (typeof document !== 'undefined' && Date.parse(document.lastModified)) || Date.now();

  function stamp(ms) {
    var d = new Date(ms), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return z(d.getDate()) + '/' + z(d.getMonth() + 1) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  function setLine(html) {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('verLine'); if (!el) return;
    el.innerHTML = html;
    var b = el.querySelector('button'); if (b) b.onclick = function () { b.textContent = 'Đang kiểm tra…'; check({ manual: true }); };
  }

  async function fetchRemote(fetchFn) {
    var res = await fetchFn('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var j = await res.json();
    if (!j || typeof j.version !== 'string') throw new Error('version.json không hợp lệ');
    var lm = res.headers && res.headers.get && Date.parse(res.headers.get('last-modified'));
    return { version: j.version, builtAt: lm || 0 };
  }
  async function fetchRemoteVersion(fetchFn) { return (await fetchRemote(fetchFn)).version; }

  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () { });
  }

  // Bấm "Cập nhật": cập nhật service worker rồi tải lại trang với tham số mới (bỏ mọi bản cũ)
  async function applyUpdate() {
    try {
      if ('serviceWorker' in navigator) {
        var reg = await navigator.serviceWorker.getRegistration();
        if (reg) { await reg.update(); if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); }
      }
    } catch (e) { }
    setTimeout(function () {
      var u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36));
      location.replace(u.toString());
    }, 600);
  }

  function showBanner(text, onUpdate) {
    var b = document.getElementById('updateBanner');
    if (b) { b.querySelector('span').textContent = text; return; }
    b = document.createElement('div');
    b.id = 'updateBanner'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(8px + env(safe-area-inset-top));max-width:406px;margin:0 auto;background:#1A1212;color:#fff;border-radius:14px;padding:10px 10px 10px 14px;display:flex;align-items:center;gap:10px;z-index:70;font:500 14.5px Inter,system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.3)';
    var t = document.createElement('span'); t.style.flex = '1'; t.textContent = text;
    var btn = document.createElement('button');
    btn.textContent = 'Cập nhật';
    btn.style.cssText = 'min-height:40px;border:0;border-radius:10px;background:#DA251D;color:#fff;font:700 14.5px Inter,system-ui,sans-serif;padding:0 16px';
    btn.addEventListener('click', function () { btn.disabled = true; btn.textContent = 'Đang tải…'; onUpdate(); });
    b.appendChild(t); b.appendChild(btn); document.body.appendChild(b);
  }

  async function check(opts) {
    opts = opts || {};
    var local = opts.local || (typeof window !== 'undefined' && window.APP_VERSION);
    if (!local) return null;
    if (typeof location !== 'undefined' && location.protocol === 'file:') return null;
    var base = 'Phiên bản ' + local + ' · phát hành ' + stamp(opts.loadedAt || loadedAt);
    try {
      var r = await fetchRemote(opts.fetch || fetch.bind(globalThis));
      var newer = isNewer(r.version, local) || (r.builtAt && r.builtAt > (opts.loadedAt || loadedAt) + 1000);
      if (newer) {
        setLine(base + ' · <b style="color:#DA251D">có bản mới</b>');
        (opts.onNew || showBanner)('Có bản cập nhật mới (' + stamp(r.builtAt || Date.now()) + ')', applyUpdate);
        return r.version;
      }
      setLine(base + ' · mới nhất <button type="button">Kiểm tra</button>');
      if (opts.manual && typeof window !== 'undefined' && window.SalesHub && window.SalesHub.toast) window.SalesHub.toast('Đang dùng bản mới nhất');
      return null;
    } catch (e) { setLine(base + ' <button type="button">Kiểm tra</button>'); return null; }
  }

  function start() {
    check();
    setInterval(function () { if (document.visibilityState === 'visible') check(); }, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) check(); });
  }

  var api = { compareVersions: compareVersions, isNewer: isNewer, check: check, applyUpdate: applyUpdate, fetchRemoteVersion: fetchRemoteVersion };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { window.AppUpdate = api; registerSW(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})();
