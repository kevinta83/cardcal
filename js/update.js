/* MeishiDesk — tự nhận bản mới mỗi khi có lần phát hành lên GitHub Pages.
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
  // Chữ theo ngôn ngữ app (node test không có MeishiDesk: tiếng Việt)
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
    // Còn trang khác đang mở thì trình duyệt giữ sw cũ dù đã gỡ: xin bản mới ngay
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { return r.update(); }).catch(function () { });
  }


  // Lấy danh sách CSS/JS của bản mới từ index.html mới, kèm đúng mã bản dựng (?b=) mà trang mới sẽ dùng.
  // Mã bản dựng = giờ phát hành (Last-Modified), giống cách index.html tự tính từ document.lastModified.
  function assetList(html, lastModified) {
    var b = Date.parse(lastModified || ''); if (!b) return [];
    var q = '?b=' + b.toString(36), out = [], re = /\[((?:\s*"[^"]+\.(?:js|css)"\s*,?)+)\]\.forEach\(function \(h\) \{ document\.write/g, m;
    while ((m = re.exec(html))) m[1].replace(/"([^"]+)"/g, function (_, h) { out.push(h + q); });
    return out;
  }

  // Tải trước mọi tệp của bản mới vào bộ nhớ đệm trình duyệt, báo tiến độ thật (số tệp xong, giây còn lại).
  // Gắn header X-SH-Prefetch để service worker để trình duyệt tự tải (vào đúng bộ nhớ đệm mà trang mới sẽ đọc).
  // Tệp nào lỗi thì bỏ qua: trang mới sẽ tự tải lại tệp đó. Quá 40 giây thì thôi chờ, mở bản mới luôn.
  async function prefetch(fetchFn, onProgress) {
    var t0 = Date.now(), res = await fetchFn('index.html?t=' + t0.toString(36), { cache: 'no-store' });
    var list = assetList(await res.text(), res.headers && res.headers.get && res.headers.get('last-modified'));
    var total = list.length + 1, done = 1, i = 0;
    onProgress(done, total, null);
    async function worker() {
      while (i < list.length) {
        var u = list[i++];
        try { var r = await fetchFn(u, { credentials: 'same-origin', headers: { 'X-SH-Prefetch': '1' } }); await r.arrayBuffer(); } catch (e) { }
        done++;
        var el = Date.now() - t0;
        onProgress(done, total, done < total ? Math.max(1, Math.round(el / done * (total - done) / 1000)) : 0);
      }
    }
    var ws = []; for (var k = 0; k < 4; k++) ws.push(worker());
    await Promise.race([Promise.all(ws), new Promise(function (r) { setTimeout(r, 40000); })]);
    return { total: total, done: done };
  }

  function progressUI(b) {
    if (!b) return function () { };
    b.style.display = 'block'; b.style.padding = '14px 16px 16px';
    b.innerHTML = '<div style="display:flex;align-items:baseline;gap:8px"><b data-t style="flex:1;font:700 16px Inter,system-ui,sans-serif"></b>' +
      '<b data-p style="font:800 18px Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums">0%</b></div>' +
      '<div style="height:10px;border-radius:6px;background:rgba(255,255,255,.16);margin:10px 0 8px;overflow:hidden"><div data-bar style="height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,#FF6B57,#DA251D);box-shadow:0 0 8px rgba(255,107,87,.6);transition:width .3s ease"></div></div>' +
      '<div data-s style="font-size:13px;color:rgba(255,255,255,.7);font-variant-numeric:tabular-nums"></div>';
    var T = b.querySelector('[data-t]'), P = b.querySelector('[data-p]'), B = b.querySelector('[data-bar]'), S = b.querySelector('[data-s]');
    return function (pct, title, sub) { pct = Math.max(0, Math.min(100, Math.round(pct))); T.textContent = title; P.textContent = pct + '%'; B.style.width = pct + '%'; S.textContent = sub; };
  }

  // Bấm "Cập nhật": xoá bộ nhớ đệm của app, gỡ service worker cũ, tải trước bản mới (có thanh tiến độ),
  // rồi mở lại trang bằng địa chỉ mới (?v=...) để chắc chắn lấy index.html mới.
  // Bản đã áp dụng (một lần bấm cho tất cả bản mới đang chờ): máy chủ trả lại bản cũ hơn hoặc bằng thì không báo nữa
  var APPLIED = 'saleshub.appliedStamp';
  // Popup của máy tính là một trang riêng: cửa sổ lớn đã cập nhật không có nghĩa là Popup cũng đã cập nhật
  var POP = typeof location !== 'undefined' && /\/desktop\//.test(location.pathname) && /[?&]popup\b/.test(location.search);
  function applied() { if (POP) return 0; try { return Number(localStorage.getItem(APPLIED)) || 0; } catch (e) { return 0; } }
  async function applyUpdate(remoteStamp) {
    var ui = progressUI(typeof document !== 'undefined' && document.getElementById('updateBanner'));
    var title = X('Đang tải bản mới', 'Downloading update', '新しいバージョンをダウンロード中');
    ui(2, title, X('Đang chuẩn bị…', 'Preparing…', '準備中…'));
    try { sessionStorage.setItem(SS, JSON.stringify({ r: remoteStamp || 0, n: ((readTry().r === remoteStamp ? readTry().n : 0) || 0) + 1 })); } catch (e) { }
    try { if (window.caches) { var ks = await caches.keys(); await Promise.all(ks.filter(function (k) { return k.indexOf('saleshub-models') !== 0; }).map(function (k) { return caches.delete(k); })); } } catch (e) { }
    try {
      if ('serviceWorker' in navigator) {
        var regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(function (r) { return r.unregister(); }));
      }
    } catch (e) { }
    try {
      await prefetch(fetch.bind(globalThis), function (done, total, sec) {
        var sub = X(done + '/' + total + ' tệp', done + '/' + total + ' files', done + '/' + total + ' ファイル');
        if (sec) sub += ' · ' + X('còn khoảng ' + sec + ' giây', 'about ' + sec + ' s left', '残り約' + sec + '秒');
        ui(4 + 94 * done / total, title, sub);
      });
    } catch (e) { }
    ui(100, X('Đã tải xong', 'Download complete', 'ダウンロード完了'), X('Đang mở bản mới…', 'Opening the new version…', '新しいバージョンを開いています…'));
    await new Promise(function (r) { setTimeout(r, 350); });
    try { if (remoteStamp && !POP) localStorage.setItem(APPLIED, String(remoteStamp)); } catch (e) { }
    var u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36));
    location.replace(u.toString());
  }
  function readTry() { try { return JSON.parse(sessionStorage.getItem(SS)) || {}; } catch (e) { return {}; } }

  var popT;
  function showBanner(text, onUpdate) {
    // Popup nhỏ quá, không bao giờ hiện thanh báo: tự lấy bản mới lúc rảnh (popup.js chưa tải xong thì chờ)
    if (POP) { clearTimeout(popT); return window.DKS && DKS.renew ? DKS.renew(onUpdate) : void (popT = setTimeout(function () { showBanner(text, onUpdate); }, 1000)); }
    var b = document.getElementById('updateBanner');
    if (b) { b.querySelector('span').textContent = text; return; }
    b = document.createElement('div');
    b.id = 'updateBanner'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);max-width:410px;margin:0 auto;background:#1A1212;color:#fff;border-radius:16px;padding:10px 10px 10px 14px;display:flex;align-items:center;gap:10px;z-index:70;font:500 15px Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)';
    var t = document.createElement('span'); t.style.flex = '1'; t.textContent = text;
    var btn = document.createElement('button');
    btn.textContent = X('Cập nhật', 'Update', '更新');
    btn.style.cssText = 'min-height:52px;min-width:116px;border:0;border-radius:14px;background:linear-gradient(180deg,#FF6B57,#DA251D);color:#fff;font:800 16px Inter,system-ui,sans-serif;padding:0 18px;box-shadow:0 3px 0 #A8150F;flex:none';
    btn.addEventListener('click', function () { btn.disabled = true; onUpdate(); });
    var x = document.createElement('button'); x.textContent = '✕'; x.setAttribute('aria-label', X('Để sau', 'Later', '後で'));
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
    var base = X('Phiên bản ', 'Version ', 'バージョン ') + local + (la ? X(' · Phát hành ngày ', ' · Released ', ' · 公開 ') + stamp(la) : '');
    base += ' · ' + X('Viết bởi Kevin Tạ', 'Developed by Kevin Ta', '開発: Kevin Ta');
    var chk = ' <button type="button">' + X('Kiểm tra', 'Check', '確認') + '</button>';
    try {
      var r = await fetchRemote(opts.fetch || fetch.bind(globalThis));
      // Đang chạy bản có số lớn hơn máy chủ thì không bao giờ báo. Cùng số thì so giờ phát hành (lệch > 2 giây).
      var newer = compareVersions(r.version, local) > 0 ||
        (compareVersions(r.version, local) === 0 && la && r.builtAt && r.builtAt > la + 2000);
      // Đã áp dụng bản này rồi thì không hỏi lại vì các bản trước đó (nhiều bản chờ chỉ cần một lần bấm)
      if (newer && r.builtAt && r.builtAt <= applied()) newer = false;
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
    // Popup các bản trước ghi nhầm dấu "đã cập nhật" chung làm cửa sổ lớn không báo bản mới: xoá dấu đó một lần
    if (POP) try { if (!localStorage.getItem('saleshub.popStamp')) { localStorage.setItem('saleshub.popStamp', '1'); localStorage.removeItem(APPLIED); } } catch (e) { }
    if (POP) window.addEventListener('storage', function (e) { if (e.key === APPLIED) check(); }); // cửa sổ lớn vừa cập nhật
  }

  var api = { compareVersions: compareVersions, isNewer: isNewer, check: check, applyUpdate: applyUpdate, assetList: assetList, prefetch: prefetch, fetchRemoteVersion: fetchRemoteVersion };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { window.AppUpdate = api; registerSW(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})();
