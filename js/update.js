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

  // Giờ phát hành của trang đang chạy (header Last-Modified của index.html, đọc ở index.html → window.__BUILD).
  // Không đọc được (0) thì chỉ so số phiên bản, không bao giờ báo nhầm.
  var loadedAt = (typeof window !== 'undefined' && window.__BUILD) || 0;
  var SS = 'saleshub.updTry';

  function stamp(ms) {
    var d = new Date(ms), z = function (n) { return (n < 10 ? '0' : '') + n; };
    var h = typeof window !== 'undefined' && window.SalesHub, ja = h && h.lang && h.lang() === 'ja';
    return (ja ? (d.getMonth() + 1) + '/' + d.getDate() : z(d.getDate()) + '/' + z(d.getMonth() + 1)) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  // Chữ theo ngôn ngữ app (node test không có SalesHub: tiếng Việt)
  function X(vi, en, ja) { var h = typeof window !== 'undefined' && window.SalesHub; return h && h.t ? h.t('', vi, en, ja) : vi; }
  function setLine(html) {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('verLine'); if (!el) return;
    el.innerHTML = html;
    var b = el.querySelector('button'); if (b) b.onclick = function () { b.textContent = X('Đang kiểm tra…', 'Checking…', '確認中…'); check({ manual: true }); };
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

  // Bấm "Cập nhật": xoá bộ nhớ đệm của app, gỡ service worker cũ, rồi mở lại trang bằng địa chỉ mới
  // (?v=...) để chắc chắn lấy index.html mới; index.html mới tự gắn mã bản dựng mới vào mọi file.
  async function applyUpdate(remoteStamp) {
    try { sessionStorage.setItem(SS, JSON.stringify({ r: remoteStamp || 0, n: ((readTry().r === remoteStamp ? readTry().n : 0) || 0) + 1 })); } catch (e) { }
    try { if (window.caches) { var ks = await caches.keys(); await Promise.all(ks.filter(function (k) { return k.indexOf('saleshub-models') !== 0; }).map(function (k) { return caches.delete(k); })); } } catch (e) { }
    try {
      if ('serviceWorker' in navigator) {
        var regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(function (r) { return r.unregister(); }));
      }
    } catch (e) { }
    var u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36));
    location.replace(u.toString());
  }
  function readTry() { try { return JSON.parse(sessionStorage.getItem(SS)) || {}; } catch (e) { return {}; } }

  function showBanner(text, onUpdate) {
    var b = document.getElementById('updateBanner');
    if (b) { b.querySelector('span').textContent = text; return; }
    b = document.createElement('div');
    b.id = 'updateBanner'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);max-width:410px;margin:0 auto;background:#1A1212;color:#fff;border-radius:16px;padding:10px 10px 10px 14px;display:flex;align-items:center;gap:10px;z-index:70;font:500 15px Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)';
    var t = document.createElement('span'); t.style.flex = '1'; t.textContent = text;
    var btn = document.createElement('button');
    btn.textContent = 'Cập nhật';
    btn.style.cssText = 'min-height:52px;min-width:116px;border:0;border-radius:14px;background:linear-gradient(180deg,#FF6B57,#DA251D);color:#fff;font:800 16px Inter,system-ui,sans-serif;padding:0 18px;box-shadow:0 3px 0 #A8150F;flex:none';
    btn.addEventListener('click', function () { btn.disabled = true; btn.textContent = 'Đang tải…'; onUpdate(); });
    var x = document.createElement('button'); x.textContent = '✕'; x.setAttribute('aria-label', 'Để sau');
    x.style.cssText = 'width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;font-size:14px;flex:none';
    x.addEventListener('click', function () { b.remove(); });
    b.appendChild(btn); b.appendChild(t); b.appendChild(x); document.body.appendChild(b);
  }

  async function check(opts) {
    opts = opts || {};
    var local = opts.local || (typeof window !== 'undefined' && window.APP_VERSION);
    if (!local) return null;
    if (typeof location !== 'undefined' && location.protocol === 'file:') return null;
    var la = opts.loadedAt !== undefined ? opts.loadedAt : loadedAt;
    var base = X('Phiên bản mới nhất ', 'Version ', 'バージョン ') + local + (la ? X(' · Phát hành ngày ', ' · Released ', ' · 公開 ') + stamp(la) : '');
    base += ' · ' + X('Viết bởi Kevin Tạ', 'Developed by Kevin Ta', '開発: Kevin Ta');
    var chk = ' <button type="button">' + X('Kiểm tra', 'Check', '確認') + '</button>';
    try {
      var r = await fetchRemote(opts.fetch || fetch.bind(globalThis));
      // Đang chạy bản có số lớn hơn máy chủ thì không bao giờ báo. Cùng số thì so giờ phát hành (lệch > 2 giây).
      var newer = compareVersions(r.version, local) > 0 ||
        (compareVersions(r.version, local) === 0 && la && r.builtAt && r.builtAt > la + 2000);
      if (newer) {
        var tr = opts.loadedAt !== undefined ? {} : readTry();
        if (tr.r === r.builtAt && tr.n >= 2) {
          // Đã thử tải lại 2 lần mà máy chủ vẫn trả bản cũ (GitHub Pages đang phát hành): không làm phiền nữa
          setLine(base + X(' · bản mới đang được phát hành, mở lại app sau ít phút', ' · a new version is being published, reopen the app in a few minutes', ' · 新しいバージョンを公開中です。数分後にアプリを開き直してください') + chk);
          return null;
        }
        setLine(base + ' · <b style="color:#DA251D">' + X('có bản mới', 'update available', '新しいバージョンあり') + '</b>' + chk);
        (opts.onNew || showBanner)(X('Có bản cập nhật mới (', 'New update available (', '新しいアップデートがあります（') + stamp(r.builtAt || Date.now()) + X(')', ')', '）'), function () { applyUpdate(r.builtAt); });
        return r.version;
      }
      try { sessionStorage.removeItem(SS); } catch (e) { }
      var ob = typeof document !== 'undefined' && document.getElementById('updateBanner'); if (ob) ob.remove();
      setLine(base + chk);
      if (opts.manual && typeof window !== 'undefined' && window.SalesHub && window.SalesHub.toast) window.SalesHub.toast(X('Đang dùng bản mới nhất', 'You’re on the latest version', '最新バージョンです'));
      return null;
    } catch (e) { setLine(base + chk); return null; }
  }

  function start() {
    // Bỏ tham số ?v=... trên địa chỉ sau khi đã tải bản mới
    try { var u = new URL(location.href); if (u.searchParams.has('v')) { u.searchParams.delete('v'); history.replaceState(null, '', u.pathname + u.search + u.hash); } } catch (e) { }
    check();
    setInterval(function () { if (document.visibilityState === 'visible') check(); }, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) check(); });
  }

  var api = { compareVersions: compareVersions, isNewer: isNewer, check: check, applyUpdate: applyUpdate, fetchRemoteVersion: fetchRemoteVersion };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { window.AppUpdate = api; registerSW(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})();
