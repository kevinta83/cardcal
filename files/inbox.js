/* MeishiDesk — Nhận file từ Zalo, Mail: Phím tắt iPhone gửi file lên trạm (relay/worker.js, /in/),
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

  // Trả về số file vừa nhận. File chỉ bị xoá trên trạm sau khi đã lưu xong vào máy.
  function pull() {
    if (!secret() || !SH.files) return Promise.resolve(0);
    if (busy) return busy;
    var n = 0;
    busy = box().then(function (u) {
      return call(u).then(function (r) { return r.json(); }).then(function (list) {
        return list.reduce(function (p, m) {
          return p.then(function () {
            var one = u + '/' + m.id;
            if (SH.jget(SEEN, []).indexOf(m.id) >= 0) return call(one, 'DELETE');
            return call(one).then(function (r) { return r.blob(); }).then(function (b) {
              return SH.files.add([new File([b], m.name, { type: m.type || 'application/octet-stream' })]);
            }).then(function () { n++; SH.jset(SEEN, SH.jget(SEEN, []).concat(m.id).slice(-60)); return call(one, 'DELETE'); });
          });
        }, Promise.resolve());
      });
    }).then(function () { return n; }, function (e) { console.warn('inbox', e); if (!n) throw e; return n; }).then(function (k) {
      busy = null; if (k) SH.toast(T('Đã nhận ' + k + ' file vào Kho file', 'Received ' + k + (k === 1 ? ' file' : ' files'), k + '件のファイルを受信しました')); return k;
    }, function (e) { busy = null; throw e; });
    return busy;
  }
  function quiet() { if (document.visibilityState === 'visible') pull().catch(function () { }); }
  document.addEventListener('visibilitychange', quiet);
  window.addEventListener('load', function () { setTimeout(quiet, 1200); });

  function row() {
    return '<button class="kf-sub" data-a="inbox"><span><svg viewBox="0 0 24 24"><path d="M12 3v11m-4-4 4 4 4-4M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/></svg></span><b>' + T('Nhận file từ Zalo, Mail', 'Receive from Zalo, Mail', 'Zalo・メールから受信') + '</b><small>' + (secret() ? T('Đã bật', 'On', 'オン') : '') + '</small><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>';
  }
  function open() {
    var link = window.SH_SHORTCUT || '', url = '';
    var s = SH.sheet('<h2>' + T('Nhận file từ Zalo, Mail', 'Receive from Zalo, Mail', 'Zalo・メールから受信') + '</h2><p class="kf-q">' + T('Tối đa 25 MB. Không gửi tài liệu mật.', 'Up to 25 MB. No confidential documents.', '最大25MB。機密文書は送らないでください。') + '</p><div class="lk-menu">' +
      '<button data-x="copy" disabled>' + SH.chat.ic('save') + '<span>' + T('Sao chép địa chỉ nhận', 'Copy my address', '受信アドレスをコピー') + '</span></button>' +
      (link ? '<button data-x="add">' + SH.chat.ic('pin') + '<span>' + T('Thêm phím tắt', 'Add shortcut', 'ショートカットを追加') + '</span></button>' : '') +
      '<button data-x="pull">' + SH.chat.ic('eye') + '<span>' + T('Kiểm tra file mới', 'Check for new files', '新着を確認') + '</span></button></div>');
    var copy = s.querySelector('[data-x=copy]'), fail = function () { SH.toast(T('Chưa kết nối được trạm nhận, thử lại sau', 'Can’t reach the inbox, try again later', '接続できません。後でもう一度お試しください'), 3000, true); };
    address().then(function (u) { url = u; copy.disabled = false; }, fail);
    s.querySelector('.lk-menu').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; var x = b.dataset.x;
      if (x === 'copy') navigator.clipboard.writeText(url).then(function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); }, function () { window.prompt('', url); });
      if (x === 'add') window.open(link, '_blank');
      if (x === 'pull') pull().then(function (k) { if (!k) SH.toast(T('Chưa có file mới', 'No new files', '新しいファイルはありません')); }, fail);
    };
  }

  SH.inbox = { pull: pull, row: row, open: open, address: address };
})();
