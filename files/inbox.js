/* MeishiDesk — Nhận file từ iPhone: Phím tắt iPhone gửi file lên trạm (relay/worker.js, /in/),
 * app lấy về Kho file khi đang mở rồi xoá trên trạm. Khoá bí mật nằm trên máy này (saleshub.inbox);
 * địa chỉ dán vào Phím tắt chỉ chứa mã băm của khoá, nên chỉ gửi vào được, không đọc được. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var KEY = 'saleshub.inbox', SEEN = 'saleshub.inbox.seen', busy = null;
  var BASE = String(window.SH_RELAY || '').replace(/^ws/, 'http') + '/in/';

  function b64(u) { return btoa(String.fromCharCode.apply(null, u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function secret() { return localStorage.getItem(KEY) || ''; }
  function box() { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret())).then(function (h) { return BASE + b64(new Uint8Array(h)); }); }
  function call(url, method) {
    return fetch(url, { method: method || 'GET', headers: { 'X-Key': secret() }, cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r; });
  }
  // Địa chỉ nhận của máy này; lần đầu tạo khoá và báo trạm mở hộp
  function address() {
    if (!secret()) localStorage.setItem(KEY, b64(crypto.getRandomValues(new Uint8Array(32))));
    return box().then(function (u) { return call(u).then(function () { return u; }); });
  }

  /* Chỉ hỏi trạm có file mới hay không (không tải ngay). Người dùng chạm thông báo trong Kho file mới tải về.
   * pend = file đang chờ trên trạm; FRESH = số file mới nhận của từng thư mục, hết khi người dùng mở thư mục đó. */
  var FRESH = 'saleshub.files.fresh', pend = [], checking = null;
  function emit() { badges(); document.dispatchEvent(new CustomEvent('sh:inbox')); }
  function pending() { return pend.length; }
  function fresh() { return SH.jget(FRESH, {}); }
  function seen(k) { var f = fresh(); if (!f[k]) return; delete f[k]; SH.jset(FRESH, f); emit(); }
  function check(noAuto) {
    if (!secret() || !SH.files) return Promise.resolve(0);
    if (checking) return checking;
    checking = box().then(function (u) { return call(u).then(function (r) { return r.json(); }); }).then(function (list) {
      var done = SH.jget(SEEN, []);
      var was = pend.map(function (m) { return m.id; }).join();
      pend = list.filter(function (m) { return done.indexOf(m.id) < 0; });
      if (pend.map(function (m) { return m.id; }).join() !== was) emit();
      if (pend.length && !noAuto && !busy) receive().catch(function () { }); // có file đến thì tự tải về, không cần chạm
      return pend.length;
    }, function (e) { console.warn('inbox', e); return pend.length; }).then(function (n) { checking = null; return n; });
    return checking;
  }

  // Tải các file đang chờ về Kho file. File chỉ bị xoá trên trạm sau khi đã lưu xong vào máy.
  var busy = null;
  function bar(i, total) {
    var b = document.getElementById('kfRb');
    if (i < 0) { if (b) { b.classList.remove('on'); setTimeout(function () { if (b.parentNode && !b.classList.contains('on')) b.remove(); }, 400); } return; }
    if (!b) { b = document.createElement('div'); b.id = 'kfRb'; b.innerHTML = '<b></b><i><u></u></i>'; document.body.appendChild(b); void b.offsetWidth; }
    b.classList.add('on');
    b.firstChild.textContent = T('Đang nhận file từ iPhone… ' + i + '/' + total, 'Receiving from iPhone… ' + i + '/' + total, 'iPhoneから受信中… ' + i + '/' + total);
    b.querySelector('u').style.width = Math.round(100 * i / total) + '%';
  }
  function receive() {
    if (!secret() || !SH.files) return Promise.resolve(0);
    if (busy) return busy;
    var n = 0, got = {};
    busy = box().then(function (u) {
      return call(u).then(function (r) { return r.json(); }).then(function (list) {
        var total = list.filter(function (m) { return SH.jget(SEEN, []).indexOf(m.id) < 0; }).length, at = 0;
        if (total) bar(0, total);
        return list.reduce(function (p, m) {
          return p.then(function () {
            var one = u + '/' + m.id;
            if (SH.jget(SEEN, []).indexOf(m.id) >= 0) return call(one, 'DELETE');
            return call(one).then(function (r) { return r.blob(); }).then(function (b) {
              return SH.files.add([new File([b], m.name, { type: m.type || 'application/octet-stream' })]);
            }).then(function () {
              var k = SH.files.kindOf(m.name, m.type); got[k] = (got[k] || 0) + 1; n++; bar(++at, total);
              SH.jset(SEEN, SH.jget(SEEN, []).concat(m.id).slice(-60)); return call(one, 'DELETE');
            });
          });
        }, Promise.resolve());
      });
    }).then(function () { return n; }, function (e) { console.warn('inbox', e); if (!n) throw e; return n; }).then(function (k) {
      busy = null; bar(-1);
      if (k) { var f = fresh(); Object.keys(got).forEach(function (x) { f[x] = (f[x] || 0) + got[x]; }); SH.jset(FRESH, f); }
      return check(true).then(function () { emit(); return k; });
    }, function (e) { busy = null; bar(-1); throw e; });
    return busy;
  }

  // Số đỏ báo file mới (đang nhận + chưa xem): trên Kho file (thanh menu hoặc icon to) và trên tab Cài đặt khi Kho file nằm trong đó
  function badges() {
    var n = pend.length + Object.keys(fresh()).reduce(function (a, k) { return a + fresh()[k]; }, 0), tab = document.querySelector('#tabs .tab[data-view=files]'), onBar = tab && !tab.hidden;
    var t = [tab && onBar ? tab : null, onBar ? null : document.querySelector('#tabs .tab[data-view=more]'), document.querySelector('.sx-ft[data-a=files]')];
    document.querySelectorAll('.kf-nb').forEach(function (e) { e.remove(); });
    if (!n) return;
    t.forEach(function (e) { if (e) { var i = document.createElement('i'); i.className = 'kf-nb'; i.textContent = n > 9 ? '9+' : n; e.appendChild(i); } });
  }
  function quiet() { if (document.visibilityState === 'visible') check(); }
  document.addEventListener('visibilitychange', quiet);
  window.addEventListener('load', function () { setTimeout(quiet, 1200); setTimeout(badges, 2600); });
  // Đang ở trong Kho file thì hỏi lại đều đặn để thông báo tự hiện
  setInterval(function () { if (document.visibilityState === 'visible' && document.querySelector('.kf-ov')) check(); }, 15000);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#tabs, #sxList, .sx-ft, [data-a=menu]')) setTimeout(badges, 300); });

  function row() {
    return '<button class="kf-sub" data-a="inbox"><span><svg viewBox="0 0 24 24"><path d="M12 3v11m-4-4 4 4 4-4M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/></svg></span><b>' + T('Nhận file từ iPhone', 'Receive from iPhone', 'iPhoneから受信') + '</b><small>' + (secret() ? T('Đã bật', 'On', 'オン') : '') + '</small><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>';
  }
  function open() {
    var link = window.SH_SHORTCUT || '', url = '';
    var s = SH.sheet('<h2>' + T('Nhận file từ iPhone', 'Receive from iPhone', 'iPhoneから受信') + '</h2><p class="kf-q">' + T('Tối đa 25 MB. Không gửi tài liệu mật.', 'Up to 25 MB. No confidential documents.', '最大25MB。機密文書は送らないでください。') + '</p><div class="lk-menu">' +
      '<button data-x="copy" disabled>' + SH.chat.ic('save') + '<span>' + T('Sao chép địa chỉ nhận', 'Copy my address', '受信アドレスをコピー') + '</span></button>' +
      (link ? '<button data-x="add">' + SH.chat.ic('pin') + '<span>' + T('Thêm phím tắt', 'Add shortcut', 'ショートカットを追加') + '</span></button>' : '') +
      '</div>');
    var copy = s.querySelector('[data-x=copy]'), fail = function () { SH.toast(T('Chưa kết nối được trạm nhận, thử lại sau', 'Can’t reach the inbox, try again later', '接続できません。後でもう一度お試しください'), 3000, true); };
    address().then(function (u) { url = u; copy.disabled = false; }, fail);
    s.querySelector('.lk-menu').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; var x = b.dataset.x;
      if (x === 'copy') navigator.clipboard.writeText(url).then(function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); }, function () { window.prompt('', url); });
      if (x === 'add') { // chép sẵn địa chỉ để người dùng chỉ việc Dán ở câu hỏi của Phím tắt
        var go = function () { window.open(link, '_blank'); };
        navigator.clipboard.writeText(url).then(function () { SH.toast(T('Đã sao chép địa chỉ. Ở màn Thêm phím tắt, chạm ô trống rồi chọn Dán', 'Address copied. On the Add Shortcut screen, tap the empty field and choose Paste', 'アドレスをコピーしました。ショートカット追加画面で空欄をタップし、ペーストしてください'), 4000); setTimeout(go, 900); }, go);
      }
    };
  }

  SH.inbox = { check: check, receive: receive, pull: receive, pending: pending, fresh: fresh, seen: seen, row: row, open: open, address: address, badges: badges };
})();
