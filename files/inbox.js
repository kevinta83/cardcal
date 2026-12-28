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
    return box().then(function (u) { return call(u).then(function () { if (!ws) live(); return u; }); });
  }

  /* Chỉ hỏi trạm có file mới hay không (không tải ngay). Người dùng chạm thông báo trong Kho file mới tải về.
   * pend = file đang chờ trên trạm; FRESH = số file mới nhận của từng thư mục, hết khi người dùng mở thư mục đó. */
  var FRESH = 'saleshub.files.fresh', pend = [], checking = null;
  function emit() { badges(); document.dispatchEvent(new CustomEvent('sh:inbox')); }
  function pending() { return pend.length; }
  function fresh() { return SH.jget(FRESH, {}); }
  function seen(k) { var f = fresh(); if (!f[k]) return; delete f[k]; SH.jset(FRESH, f); emit(); }
  function news(list) { // danh sách file đang chờ vừa biết từ trạm
    var done = SH.jget(SEEN, []), was = pend.map(function (m) { return m.id; }).join();
    list.forEach(function (m) { if (done.indexOf(m.id) >= 0) wipe(m.id); }); // đã lưu vào máy nhưng lần trước chưa kịp xoá trên trạm
    pend = list.filter(function (m) { return done.indexOf(m.id) < 0; });
    if (pend.map(function (m) { return m.id; }).join() !== was) emit();
  }
  function wipe(id) { return box().then(function (u) { return call(u + '/' + id, 'DELETE'); }).catch(function () { }); }
  function check(noAuto) {
    if (!secret() || !SH.files) return Promise.resolve(0);
    if (checking) return checking;
    checking = box().then(function (u) { return call(u).then(function (r) { return r.json(); }); }).then(function (list) {
      news(list);
      if (pend.length && !noAuto && !busy) receive().catch(function () { }); // có file đến thì tự tải về, không cần chạm
      return pend.length;
    }, function (e) { console.warn('inbox', e); return pend.length; }).then(function (n) { checking = null; return n; });
    return checking;
  }

  /* Đường báo tức thì: khi app đang mở, trạm báo ngay lúc file bắt đầu tới (soon) và khi tới xong (new).
   * Trạm bản cũ không có đường này thì vẫn hỏi lại vài lần như trước. */
  var ws = null, wsT = 0, soonT = 0, tries = 0;
  function live() {
    clearTimeout(wsT);
    if (ws) { var o = ws; ws = null; o.onclose = o.onmessage = null; try { o.close(); } catch (e) { } }
    if (!secret() || !SH.files || document.visibilityState !== 'visible') return;
    box().then(function (u) {
      if (ws || document.visibilityState !== 'visible') return;
      var w = ws = new WebSocket(u.replace(/^http/, 'ws') + '/live', secret()), ok = false;
      w.onmessage = function (e) {
        var d; try { d = JSON.parse(e.data); } catch (x) { return; }
        ok = true; tries = 0;
        if (d.t === 'soon') { if (!busy) bar(0, 0); clearTimeout(soonT); soonT = setTimeout(function () { if (!busy) bar(-1); }, 90000); }
        else if (d.t === 'stop') { if (!busy) bar(-1); }
        else if (d.t === 'list') news(d.l);
        else if (d.t === 'new') { if (!pend.some(function (m) { return m.id === d.f.id; })) news(pend.concat(d.f)); }
        if (pend.length && !busy) receive().catch(function () { });
      };
      w.onclose = function () {
        if (ws !== w) return; ws = null;
        if (!ok) [0, 2500, 7000].forEach(function (ms) { if (!tries) setTimeout(function () { if (!ws || ws.readyState !== 1) check(); }, ms); });
        tries++; wsT = setTimeout(live, ok ? 1000 : Math.min(300000, 15000 * tries));
      };
    }).catch(function () { });
  }

  // Tải các file đang chờ về Kho file (3 file một lúc, lưu theo đúng thứ tự gửi). File chỉ bị xoá trên trạm sau khi đã lưu xong vào máy.
  var busy = null;
  function bar(i, total) {
    var b = document.getElementById('kfRb');
    if (i < 0) { if (b) { b.classList.remove('on'); setTimeout(function () { if (b.parentNode && !b.classList.contains('on')) b.remove(); }, 400); } return; }
    if (!b) { b = document.createElement('div'); b.id = 'kfRb'; b.innerHTML = '<b></b><i><u></u></i>'; document.body.appendChild(b); void b.offsetWidth; }
    b.classList.add('on');
    var c = total ? ' ' + i + '/' + total : ''; // chưa có số = file còn đang trên đường tới trạm
    b.firstChild.textContent = T('Đang nhận file từ iPhone…', 'Receiving from iPhone…', 'iPhoneから受信中…') + c;
    b.querySelector('u').style.width = (total ? Math.round(100 * i / total) : 8) + '%';
  }
  function receive() {
    if (!secret() || !SH.files) return Promise.resolve(0);
    if (busy) return busy;
    var n = 0, got = {}, total = 0, err = null, took = {};
    clearTimeout(soonT);
    busy = box().then(function (u) {
      function round() { // file tới thêm trong lúc đang tải thì làm tiếp vòng sau
        var list = pend.filter(function (m) { return !took[m.id]; }); if (!list.length) return;
        list.forEach(function (m) { took[m.id] = 1; }); total += list.length; bar(n, total);
        var i = 0, save = Promise.resolve();
        function lane() {
          var m = list[i++]; if (!m) return;
          var dl = call(u + '/' + m.id).then(function (r) { return r.blob(); });
          var put = save = save.then(function () { return dl; }).then(function (b) { return SH.files.add([new File([b], m.name, { type: m.type || 'application/octet-stream' })]); }).then(function () {
            SH.jset(SEEN, SH.jget(SEEN, []).concat(m.id).slice(-200));
            var k = SH.files.kindOf(m.name, m.type); got[k] = (got[k] || 0) + 1; n++; bar(n, total);
            pend = pend.filter(function (x) { return x.id !== m.id; }); wipe(m.id); // xoá trên trạm sau khi đã lưu xong, không phải chờ
          }).catch(function (e) { console.warn('inbox', e); err = e; });
          return dl.catch(function () { }).then(lane).then(function () { return put; });
        }
        return Promise.all([lane(), lane(), lane()]).then(round);
      }
      return (pend.length ? Promise.resolve() : check(true)).then(round);
    }).catch(function (e) { err = e; }).then(function () {
      busy = null; bar(-1);
      if (n) { var f = fresh(); Object.keys(got).forEach(function (x) { f[x] = (f[x] || 0) + got[x]; }); SH.jset(FRESH, f); }
      emit(); if (err && !n) throw err; return n;
    });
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
  function quiet() { tries = 0; live(); }
  document.addEventListener('visibilitychange', quiet);
  window.addEventListener('load', function () { setTimeout(quiet, 300); setTimeout(badges, 2600); });
  // Đang ở trong Kho file thì hỏi lại đều đặn để thông báo tự hiện
  setInterval(function () { if (document.visibilityState === 'visible' && document.querySelector('.kf-ov') && !(ws && ws.readyState === 1)) check(); }, 15000);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#tabs, #sxList, .sx-ft, [data-a=menu]')) setTimeout(badges, 300); });

  function row() {
    return '<button class="kf-sub" data-a="inbox"><span><svg viewBox="0 0 24 24"><path d="M12 3v11m-4-4 4 4 4-4M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/></svg></span><b>' + T('Nhận file từ iPhone', 'Receive from iPhone', 'iPhoneから受信') + '</b><small>' + (secret() ? T('Đã bật', 'On', 'オン') : '') + '</small><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>';
  }
  function open() {
    var link = window.SH_SHORTCUT || '', url = '';
    var s = SH.sheet('<h2>' + T('Nhận file từ iPhone', 'Receive from iPhone', 'iPhoneから受信') + '</h2><p class="kf-q">' + T('Tối đa 25 MB. Không gửi tài liệu mật.', 'Up to 25 MB. No confidential documents.', '最大25MB。機密文書は送らないでください。') + '</p><div class="lk-menu">' +
      '<button data-x="copy" disabled>' + SH.chat.ic('save') + '<span>' + T('Sao chép địa chỉ nhận', 'Copy my address', '受信アドレスをコピー') + '</span></button>' +
      (link ? '<button data-x="add">' + SH.chat.ic('pin') + '<span>' + T('Hiện shortcut trong Chia sẻ iPhone', 'Show in the iPhone Share menu', 'iPhoneの共有メニューに表示') + '</span></button>' : '') +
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
