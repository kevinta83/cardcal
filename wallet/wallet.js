/* MeishiDesk — Ví giấy tờ: ảnh giấy tờ hay dùng để xem và chia sẻ thật nhanh.
 * Ba thư mục cố định: Giấy tờ cá nhân, Mã QR, Giấy tờ khác. Trong mỗi thư mục là các "khung"
 * (CCCD, Bằng lái xe, QR ngân hàng...), mỗi khung có tên, một emoji và một hoặc nhiều ảnh.
 * Ảnh chân dung vẫn ở Kho file (có thể chụp cho người khác); muốn đưa vào Ví thì chọn "Từ Kho file" khi thêm ảnh.
 * IndexedDB "sh-wallet" (v1), chỉ nằm trên máy này, không đồng bộ, không vào gói sao lưu:
 *   k {id, f, name, emo, ord, created, used, photos:[{id, w, h, thumb}]}   b {id, blob}  ảnh JPEG đã thu gọn (bỏ EXIF, vị trí)
 * Khoá riêng của Ví (SH.walletLock trong settings.js): PIN và Face ID của Ví tách khỏi khoá app; mở app không hỏi, chỉ vào Ví mới hỏi.
 * Mọi thay đổi phát sự kiện document 'sh:wallet'. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var DB = 'sh-wallet', ST = ['k', 'b'], MAX = 2560;

  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { ST.forEach(function (s) { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(ST, mode), out = fn(t.objectStore('k'), t.objectStore('b'));
        t.oncomplete = function () { d.close(); res(out && out.result); };
        t.onerror = t.onabort = function () { d.close(); rej(t.error); };
      });
    });
  }
  function changed() { document.dispatchEvent(new CustomEvent('sh:wallet')); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function list() { return tx('readonly', function (k) { return k.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return (x.ord - y.ord) || (x.created - y.created); }); }); }
  function getK(id) { return tx('readonly', function (k) { return k.get(id); }); }
  function blob(id) { return tx('readonly', function (k, b) { return b.get(id); }).then(function (r) { return r ? r.blob : null; }); }
  // r = khung, add = [{id, blob}] ảnh mới, drop = [id] ảnh bỏ ra
  function put(r, add, drop) {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    return tx('readwrite', function (k, b) { k.put(r); (add || []).forEach(function (p) { b.put(p); }); (drop || []).forEach(function (id) { b.delete(id); }); }).then(changed);
  }
  function removeK(r) { return tx('readwrite', function (k, b) { k.delete(r.id); r.photos.forEach(function (p) { b.delete(p.id); }); }).then(changed); }
  function touch(r) { r.used = Date.now(); return tx('readwrite', function (k) { k.put(r); }); }

  /* Ảnh: thu về tối đa 2560 px, JPEG 0,9 (ảnh từ iPhone đã xoay đúng chiều; vẽ lại thì mất EXIF và vị trí) */
  function shrink(file) {
    var u = URL.createObjectURL(file), i = new Image(); i.src = u;
    return i.decode().then(function () {
      var w = i.naturalWidth, h = i.naturalHeight, s = Math.min(1, MAX / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
      var t = document.createElement('canvas'), ts = Math.min(1, 640 / Math.max(c.width, c.height)); t.width = Math.round(c.width * ts); t.height = Math.round(c.height * ts);
      t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.9); }).then(function (b) {
        URL.revokeObjectURL(u); c.width = c.height = 0;
        return { id: 'w' + uid(), w: Math.round(w * s), h: Math.round(h * s), thumb: t.toDataURL('image/jpeg', 0.8), blob: b };
      });
    }, function (e) { URL.revokeObjectURL(u); throw e; });
  }

  /* ---------- thư mục, icon ---------- */
  var FOLD = [
    { id: 'id', vi: 'Giấy tờ cá nhân', en: 'Personal IDs', ja: '身分証明書', tint: '#E6EEFF' },
    { id: 'qr', vi: 'Mã QR', en: 'QR codes', ja: 'QRコード', tint: '#EFE8FF' },
    { id: 'oth', vi: 'Giấy tờ khác', en: 'Other documents', ja: 'その他の書類', tint: '#FFF0DC' }
  ];
  // gợi ý nhanh khi tạo khung: [emoji, vi, en, ja]
  var SUG = {
    id: [['🪪', 'CCCD', 'ID card', '身分証'], ['🚗', 'Bằng lái xe', 'Driver’s license', '運転免許証'], ['🏥', 'Thẻ BHYT', 'Health insurance card', '健康保険証'], ['🛡️', 'Bảo hiểm xe', 'Vehicle insurance', '自動車保険'], ['🛂', 'Hộ chiếu', 'Passport', 'パスポート'], ['💳', 'Thẻ nhân viên', 'Staff card', '社員証']],
    qr: [['🏦', 'QR ngân hàng', 'Bank QR', '銀行QR'], ['🧾', 'QR mã số thuế công ty', 'Company tax code QR', '会社の税コードQR'], ['📶', 'QR Wi-Fi', 'Wi-Fi QR', 'Wi-Fi QR'], ['👤', 'QR Zalo', 'Zalo QR', 'Zalo QR']],
    oth: [['🏢', 'Giấy phép kinh doanh', 'Business license', '営業許可証'], ['📄', 'Hợp đồng lao động', 'Work contract', '雇用契約書'], ['🏠', 'Sổ hộ khẩu', 'Household book', '世帯登録'], ['🎓', 'Bằng cấp', 'Diploma', '卒業証書']]
  };
  var EMO = ['🪪', '🚗', '🏍️', '🏥', '🛡️', '🛂', '💳', '🏦', '🧾', '📶', '🏢', '📄', '🎓', '✈️', '🔑', '⭐'];
  // icon 3D: mặt trên có ánh sáng, cạnh dưới đậm hơn (độ dày), bóng đổ dưới chân
  var ART = {
    id: '<svg viewBox="0 0 120 120"><defs><linearGradient id="wa1" x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#7DB2FF"/><stop offset=".55" stop-color="#3F78F2"/><stop offset="1" stop-color="#2452CC"/></linearGradient><linearGradient id="wa1b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D4E4FF"/><stop offset="1" stop-color="#9DBCF6"/></linearGradient><linearGradient id="wa1g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE48A"/><stop offset="1" stop-color="#F2B233"/></linearGradient><linearGradient id="wa1h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><radialGradient id="wa1s"><stop offset="0" stop-color="#1B3A88" stop-opacity=".35"/><stop offset="1" stop-color="#1B3A88" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="60" cy="104" rx="44" ry="8" fill="url(#wa1s)"/>' +
      '<g transform="rotate(-12 62 44)"><rect x="26" y="20" width="74" height="48" rx="10" fill="#7E9FE0"/><rect x="26" y="16" width="74" height="48" rx="10" fill="url(#wa1b)"/></g>' +
      '<rect x="12" y="44" width="86" height="56" rx="12" fill="#1C3FA6"/><rect x="12" y="38" width="86" height="56" rx="12" fill="url(#wa1)"/>' +
      '<path d="M24 38h62a12 12 0 0 1 12 12v4c-20-6-50-6-86 6v-10a12 12 0 0 1 12-12z" fill="url(#wa1h)"/>' +
      '<rect x="21" y="49" width="26" height="34" rx="6" fill="#E9F1FF"/><circle cx="34" cy="61" r="6.500" fill="#4A7CEB"/><path d="M24 81c1.300-6.500 5.300-9 10-9s8.700 2.500 10 9z" fill="#4A7CEB"/>' +
      '<rect x="54" y="52" width="34" height="6" rx="3" fill="#fff"/><rect x="54" y="63" width="26" height="4.500" rx="2.200" fill="#fff" opacity=".75"/><rect x="54" y="72" width="30" height="4.500" rx="2.200" fill="#fff" opacity=".75"/>' +
      '<rect x="72" y="80" width="17" height="11" rx="3" fill="#C98A1A"/><rect x="72" y="78.500" width="17" height="11" rx="3" fill="url(#wa1g)"/><path d="M72 84h17M80.500 78.500v11" stroke="#D99A22" stroke-width="1"/></svg>',
    qr: '<svg viewBox="0 0 120 120"><defs><linearGradient id="wa2" x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#B99CFF"/><stop offset=".55" stop-color="#7C52F0"/><stop offset="1" stop-color="#5A30D0"/></linearGradient><linearGradient id="wa2h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="wa2c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5BE3B0"/><stop offset="1" stop-color="#14A874"/></linearGradient><radialGradient id="wa2s"><stop offset="0" stop-color="#36187F" stop-opacity=".35"/><stop offset="1" stop-color="#36187F" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="60" cy="106" rx="40" ry="8" fill="url(#wa2s)"/>' +
      '<rect x="20" y="16" width="80" height="84" rx="18" fill="#3E1FA0"/><rect x="20" y="10" width="80" height="84" rx="18" fill="url(#wa2)"/>' +
      '<path d="M38 10h44a18 18 0 0 1 18 18v2c-26-8-56-6-80 4v-6a18 18 0 0 1 18-18z" fill="url(#wa2h)"/>' +
      '<rect x="30" y="22" width="60" height="62" rx="10" fill="#fff"/>' +
      '<g fill="#34207E"><rect x="36" y="28" width="16" height="16" rx="4"/><rect x="68" y="28" width="16" height="16" rx="4"/><rect x="36" y="62" width="16" height="16" rx="4"/></g>' +
      '<g fill="#fff"><rect x="40" y="32" width="8" height="8" rx="2"/><rect x="72" y="32" width="8" height="8" rx="2"/><rect x="40" y="66" width="8" height="8" rx="2"/></g>' +
      '<g fill="#34207E"><rect x="42" y="34" width="4" height="4"/><rect x="74" y="34" width="4" height="4"/><rect x="42" y="68" width="4" height="4"/><rect x="57" y="29" width="5" height="5" rx="1.200"/><rect x="57" y="39" width="5" height="5" rx="1.200"/><rect x="57" y="50" width="5" height="5" rx="1.200"/><rect x="37" y="50" width="5" height="5" rx="1.200"/><rect x="46" y="50" width="5" height="5" rx="1.200"/><rect x="67" y="50" width="5" height="5" rx="1.200"/><rect x="77" y="50" width="6" height="5" rx="1.200"/><rect x="57" y="62" width="5" height="5" rx="1.200"/><rect x="67" y="62" width="5" height="5" rx="1.200"/><rect x="57" y="72" width="5" height="5" rx="1.200"/></g>' +
      '<circle cx="88" cy="90" r="13" fill="#0B7F57"/><circle cx="88" cy="87" r="13" fill="url(#wa2c)" stroke="#fff" stroke-width="3"/><path d="m82 87 4 4 8-8" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    oth: '<svg viewBox="0 0 120 120"><defs><linearGradient id="wa3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD27A"/><stop offset=".6" stop-color="#FAA233"/><stop offset="1" stop-color="#EE8516"/></linearGradient><linearGradient id="wa3b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0A23E"/><stop offset="1" stop-color="#C9650C"/></linearGradient><linearGradient id="wa3h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><radialGradient id="wa3s"><stop offset="0" stop-color="#7A3A00" stop-opacity=".35"/><stop offset="1" stop-color="#7A3A00" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="60" cy="106" rx="46" ry="8" fill="url(#wa3s)"/>' +
      '<path d="M12 32a8 8 0 0 1 8-8h24l8 8h48a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill="url(#wa3b)"/>' +
      '<rect x="30" y="14" width="50" height="60" rx="6" fill="#E9E6F2" transform="rotate(-9 55 44)"/><rect x="38" y="16" width="50" height="60" rx="6" fill="#fff"/><rect x="45" y="26" width="32" height="5" rx="2.500" fill="#F29A2E"/><rect x="45" y="36" width="28" height="4" rx="2" fill="#CFC9DC"/><rect x="45" y="44" width="31" height="4" rx="2" fill="#CFC9DC"/><rect x="45" y="52" width="22" height="4" rx="2" fill="#CFC9DC"/>' +
      '<path d="M8 54a8 8 0 0 1 8-8h88a8 8 0 0 1 8 8l-4 42a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill="#C2600A"/><path d="M8 50a8 8 0 0 1 8-8h88a8 8 0 0 1 8 8l-4 42a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill="url(#wa3)"/>' +
      '<path d="M16 42h88a8 8 0 0 1 8 8v1c-30-5-70-3-104 6v-7a8 8 0 0 1 8-8z" fill="url(#wa3h)"/><rect x="47" y="66" width="26" height="7" rx="3.500" fill="#fff" opacity=".75"/></svg>'
  };
  var IC = {
    back: '<path d="m15 5-7 7 7 7"/>', find: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    share: '<path d="M12 15V4M7.500 8.500 12 4l4.500 4.500M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.500 6.500 4 4"/>',
    img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', more: '<circle cx="5" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="19" cy="12" r="1.600"/>',
    move: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 13h6M13 10l3 3-3 3"/>',
    person: '<circle cx="12" cy="9" r="3.600"/><path d="M5 20c.6-3.800 3.300-6 7-6s6.400 2.200 7 6"/>'
  };
  function svg(k) { return '<svg class="wl-i" viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  function fname(f) { return T(f.vi, f.en, f.ja); }
  function fold(id) { return FOLD.filter(function (f) { return f.id === id; })[0] || FOLD[2]; }
  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function firstEmo(s) {   // lấy một emoji (cả cờ, da, ZWJ) cuối cùng người dùng gõ
    s = String(s || '').trim(); if (!s) return '';
    if (window.Intl && Intl.Segmenter) { var g = Array.from(new Intl.Segmenter().segment(s)); return g[g.length - 1].segment; }
    var a = Array.from(s); return a[a.length - 1];
  }
  function fail(e) { if (window.console) console.warn(e); SH.toast(T('Có lỗi, thử lại', 'Something went wrong. Try again.', 'エラーが発生しました。もう一度お試しください'), 0, true); }
  function shareFiles(fs) {
    if (!fs.length) return;
    if (!(navigator.canShare && navigator.canShare({ files: fs }))) { fs.forEach(function (f) { SH.chat.save(f, f.name); }); return; }
    navigator.share({ files: fs }).catch(function (e) {
      if (e && e.name === 'NotAllowedError') { // iOS: hết lượt chạm, bấm lại một lần
        var s = SH.sheet('<h2>' + T('Chia sẻ', 'Share', '共有') + '</h2><button class="btnp btn3d wl-wide" data-a="go">' + svg('share') + T('Chia sẻ', 'Share', '共有') + '</button>');
        s.querySelector('[data-a=go]').onclick = function () { s.close(); navigator.share({ files: fs }).catch(function () { }); };
      }
    });
  }
  function files(r, only) {
    var ps = only ? [only] : r.photos, base = (r.name || 'anh').replace(/[\\/:*?"<>|]+/g, ' ').trim();
    return Promise.all(ps.map(function (p) {
      return blob(p.id).then(function (b) { var n = ps.length > 1 ? '-' + (r.photos.indexOf(p) + 1) : ''; return b && new File([b], base + n + '.jpg', { type: 'image/jpeg' }); });
    })).then(function (a) { return a.filter(Boolean); });
  }

  /* ---------- khoá Ví ---------- */
  var open_ok = false;
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') open_ok = false; });
  function guard() {
    var K = SH.walletLock;
    if (open_ok || !K || !K.has()) return Promise.resolve();
    return K.ask(T('Mở Ví giấy tờ', 'Open Wallet', 'ウォレットを開く')).then(function () { open_ok = true; });
  }

  /* ---------- màn chính: tìm, thư mục lớn, hay dùng ---------- */
  var home = null, q = '';
  function overlay(cls, title, right) {
    var o = document.createElement('div'); o.className = 'sc-ov wl-ov ' + cls;
    o.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b>' + title + '</b>' + (right || '<span></span>') + '</div><div class="sc-bd"></div>';
    document.body.appendChild(o); return o;
  }
  function open() {
    return guard().then(function () {
      closeAll(); q = '';
      home = overlay('wl-home wl-vB', T('Ví giấy tờ', 'Wallet', '書類ウォレット'), '<span class="wl-hb"><button class="sc-x wl-sbtn" aria-label="' + T('Tìm', 'Search', '検索') + '">' + svg('find') + '</button><button class="sc-x wl-more" aria-label="' + T('Tùy chọn', 'Options', 'オプション') + '">' + svg('more') + '</button></span>');
      var hd = home.querySelector('.sc-hd');
      hd.insertAdjacentHTML('beforeend', '<label class="wl-sbar" hidden>' + svg('find') + '<input type="search" placeholder="' + T('Tìm giấy tờ', 'Search', '検索') + '"><button aria-label="' + T('Đóng', 'Close', '閉じる') + '">' + svg('x') + '</button></label>');
      var sb = hd.querySelector('.wl-sbar'), si = sb.querySelector('input');
      home.querySelector('.sc-x').onclick = closeAll;
      home.querySelector('.wl-more').onclick = options;
      home.querySelector('.wl-sbtn').onclick = function () { sb.hidden = !sb.hidden; if (!sb.hidden) si.focus(); else { si.value = q = ''; drawHome(); } };
      sb.querySelector('button').onclick = function (e) { e.preventDefault(); sb.hidden = true; si.value = q = ''; drawHome(); };
      home.querySelector('.sc-bd').innerHTML = '<div class="wl-body"></div>';
      si.oninput = function () { q = this.value; drawHome(); };
      home.querySelector('.wl-body').onclick = function (e) {
        var f = e.target.closest('[data-f]'), k = e.target.closest('[data-k]');
        if (f) folder(f.getAttribute('data-f')); else if (k) view(k.getAttribute('data-k'));
      };
      hold(home.querySelector('.wl-body'));
      home.appendChild(camBtn());
      document.addEventListener('sh:wallet', redraw);
      drawHome();
    }, function () { });
  }
  function closeAll() {
    open_ok = false; // đóng Ví là khoá lại: mỗi lần vào từ menu hay từ Cài đặt đều hỏi PIN (Kevin 27/12)
    [].slice.call(document.querySelectorAll('.wl-ov')).forEach(function (o) { o.remove(); });
    home = null; document.removeEventListener('sh:wallet', redraw);
  }
  function redraw() { drawHome(); drawFolder(); }
  function count(n) { return n ? n + ' ' + T('mục', n > 1 ? 'items' : 'item', '件') : T('Chưa có', 'Empty', 'まだありません'); }
  // khung = thẻ: emoji + tên ở cạnh trên, dưới là ảnh đầu tiên hiện đủ theo chiều rộng
  function card(r) {
    var n = r.photos.length, p = r.photos[0];
    return '<button class="wl-c" data-k="' + esc(r.id) + '"><div class="wl-ct">' + (r.emo ? '<span>' + esc(r.emo) + '</span>' : '') + '<b>' + esc(r.name) + '</b>' + (n > 1 ? '<em>' + n + '</em>' : '') + '</div>' +
      '<div class="wl-cp">' + (p ? '<img alt="" src="' + esc(p.thumb) + '"' + (p.w && p.h ? ' style="aspect-ratio:' + p.w + '/' + p.h + '"' : '') + '>' : '') + '</div></button>';
  }
  // Xếp kiểu masonry: hai cột, khung kế tiếp rơi vào cột đang ngắn hơn, nên không để khoảng trống. Chiều cao ước tính từ tỉ lệ ảnh đầu tiên.
  function hOf(r) { var p = r && r.photos[0]; return 38 + (p && p.w && p.h ? p.h / p.w : 0.7) * 160; }
  function cards(a, extra) {
    var col = [[], []], h = [0, 0];
    a.forEach(function (r) { var i = h[1] < h[0] ? 1 : 0; col[i].push(card(r)); h[i] += hOf(r) + 12; });
    if (extra) col[h[1] < h[0] ? 1 : 0].push(extra);
    return '<div class="wl-cards">' + col.map(function (c) { return '<div class="wl-col">' + c.join('') + '</div>'; }).join('') + '</div>';
  }
  function drawHome() {
    if (!home) return;
    list().then(function (a) {
      if (!home) return;
      var body = home.querySelector('.wl-body'), h = '';
      if (q.trim()) {
        var w = plain(q).trim(), hit = a.filter(function (x) { return plain(x.name + ' ' + fname(fold(x.f))).indexOf(w) >= 0; });
        h = hit.length ? cards(hit) : '<div class="empty"><b>' + T('Không tìm thấy', 'No results', '見つかりません') + '</b></div>';
      } else {
        h = '<div class="wl-folds">' + FOLD.map(function (f) {
          var n = a.filter(function (x) { return x.f === f.id; }).length;
          return '<button class="wl-fold" data-f="' + f.id + '"><i>' + ART[f.id] + '</i><b>' + fname(f) + '</b><small>' + count(n) + '</small></button>';
        }).join('') + '</div>';
        var used = a.filter(function (x) { return x.used; }).sort(function (x, y) { return y.used - x.used; }).slice(0, 6);
        if (used.length) h += '<div class="wl-sec">' + T('Mở gần đây', 'Recent', '最近') + '</div>' + '<div class="wl-strip">' + used.map(card).join('') + '</div>';
      }
      body.innerHTML = h;
    }).catch(fail);
  }
  function options() {
    var K = SH.walletLock, s;
    function body() {
      var on = K && K.has(), face = K && K.face(), fid = !!window.PublicKeyCredential;
      return '<h2>' + T('Ví giấy tờ', 'Wallet', '書類ウォレット') + '</h2><div class="wl-opt"><span>' + svg('lock') + '</span><b>' + T('Khoá Ví bằng PIN', 'Lock Wallet with a PIN', 'PINでロック') + '</b><button class="sx-sw" data-o="pin" role="switch" aria-checked="' + !!on + '"><span class="sx-tg"></span></button></div>' +
        (on && fid ? '<div class="wl-opt"><span>' + svg('person') + '</span><b>Face ID</b><button class="sx-sw" data-o="face" role="switch" aria-checked="' + !!face + '"><span class="sx-tg"></span></button></div>' : '') +
        (on ? '<button class="sc-ghost wl-wide" data-o="chg">' + T('Đổi PIN Ví', 'Change Wallet PIN', 'ウォレットPINを変更') + '</button>' : '') +
        '<p class="wl-note">' + T('PIN này riêng cho Ví, không liên quan khoá app. Mở app không hỏi PIN, chỉ khi vào Ví.', 'This PIN is only for the Wallet, separate from the app lock. Opening the app asks nothing; only the Wallet does.', 'このPINはウォレット専用で、アプリのロックとは別です。アプリ起動時は確認せず、ウォレットを開くときだけ確認します。') + '</p>' +
        '<p class="wl-note">' + T('Ảnh chỉ lưu trên máy này. Không đồng bộ, không vào file sao lưu.', 'Photos stay on this phone only. Not synced or backed up.', '写真はこの端末だけに保存されます。同期・バックアップはされません。') + '</p>';
    }
    function paint() { s.innerHTML = '<div class="sh-grab"></div>' + body(); }
    s = SH.sheet(body());
    s.onclick = function (e) {
      var b = e.target.closest('[data-o]'); if (!b || !K) return; var o = b.getAttribute('data-o');
      if (o === 'pin') {
        if (K.has()) K.off().then(function () { paint(); }, function () { });
        else K.set().then(function () { paint(); }, function () { }); // đặt PIN xong không tự mở khoá: lần vào Ví sau vẫn hỏi
      } else if (o === 'chg') K.set().then(function () { paint(); }, function () { });
      else if (o === 'face') {
        if (K.face()) { K.setFace(false).then(paint); return; }
        K.setFace(true).then(paint, function () { SH.toast(T('Chưa bật được Face ID', 'Couldn’t turn on Face ID', 'Face IDを有効にできません'), 0, true); });
      }
    };
  }

  /* ---------- thư mục: lưới khung, gợi ý nhanh, thêm khung ---------- */
  var fv = null;
  function folder(fid) {
    var f = fold(fid);
    if (fv) fv.el.remove();
    var o = overlay('wl-fold-v', fname(f), '<button class="sc-x" data-a="add" aria-label="' + T('Thêm', 'Add', '追加') + '">' + svg('plus') + '</button>');
    fv = { el: o, f: fid };
    o.querySelector('.sc-x').onclick = function () { o.remove(); fv = null; };
    o.querySelector('[data-a=add]').onclick = function () { edit(null, fid); };
    o.querySelector('.sc-bd').onclick = function (e) {
      var k = e.target.closest('[data-k]'), s = e.target.closest('[data-s]');
      if (k) view(k.getAttribute('data-k'));
      else if (e.target.closest('[data-new]')) edit(null, fid);
      else if (s) { var g = SUG[fid][+s.getAttribute('data-s')]; edit(null, fid, { emo: g[0], name: T(g[1], g[2], g[3]) }); }
    };
    hold(o.querySelector('.sc-bd'));
    drawFolder();
  }
  function drawFolder() {
    if (!fv) return;
    var me = fv;
    list().then(function (all) {
      if (fv !== me) return;
      var a = all.filter(function (x) { return x.f === me.f; }), names = a.map(function (x) { return plain(x.name); });
      var sug = SUG[me.f].map(function (g, i) { return [g, i]; }).filter(function (x) { return names.indexOf(plain(T(x[0][1], x[0][2], x[0][3]))) < 0; });
      me.el.querySelector('.sc-bd').innerHTML = cards(a, '<button class="wl-c wl-new" data-new="1">' + svg('plus') + '<b>' + T('Thêm khung', 'Add', '追加') + '</b></button>') +
        (sug.length ? '<div class="wl-sug">' + sug.map(function (x) { return '<button data-s="' + x[1] + '"><span>' + x[0][0] + '</span>' + esc(T(x[0][1], x[0][2], x[0][3])) + '</button>'; }).join('') + '</div>' : '');
    }).catch(fail);
  }

  /* Nhấn giữ một ô: Sửa, Chuyển thư mục, Chia sẻ, Xoá */
  function hold(el) {
    var tm = 0, st = null, fired = false;
    el.addEventListener('touchstart', function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return; fired = false; st = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      tm = setTimeout(function () { fired = true; if (navigator.vibrate) navigator.vibrate(10); menu(b.getAttribute('data-k')); }, 480);
    }, { passive: true });
    el.addEventListener('touchmove', function (e) { if (st && Math.hypot(e.touches[0].clientX - st.x, e.touches[0].clientY - st.y) > 10) clearTimeout(tm); }, { passive: true });
    el.addEventListener('touchend', function () { clearTimeout(tm); st = null; });
    el.addEventListener('click', function (e) { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    el.addEventListener('contextmenu', function (e) { var b = e.target.closest('[data-k]'); if (b) { e.preventDefault(); if (!fired) menu(b.getAttribute('data-k')); } });
  }
  function menu(id) {
    getK(id).then(function (r) {
      if (!r) return;
      var s = SH.sheet('<h2>' + esc((r.emo ? r.emo + ' ' : '') + r.name) + '</h2><div class="wl-menu">' +
        '<button data-m="share">' + svg('share') + T('Chia sẻ', 'Share', '共有') + '</button><button data-m="edit">' + svg('edit') + T('Sửa', 'Edit', '編集') + '</button>' +
        '<button data-m="move">' + svg('move') + T('Chuyển thư mục', 'Move to folder', 'フォルダを移動') + '</button><button data-m="del" class="red">' + svg('del') + T('Xóa', 'Delete', '削除') + '</button></div>');
      s.onclick = function (e) {
        var m = e.target.closest('[data-m]'); if (!m) return; m = m.getAttribute('data-m'); s.close();
        if (m === 'share') files(r).then(shareFiles).catch(fail);
        else if (m === 'edit') edit(r);
        else if (m === 'move') move(r);
        else if (m === 'del') askDel(r);
      };
    }).catch(fail);
  }
  function move(r) {
    var s = SH.sheet('<h2>' + T('Chuyển đến', 'Move to', '移動先') + '</h2><div class="wl-menu">' + FOLD.map(function (f) {
      return '<button data-to="' + f.id + '"' + (f.id === r.f ? ' disabled' : '') + '><i class="wl-mini">' + ART[f.id] + '</i>' + fname(f) + '</button>';
    }).join('') + '</div>');
    s.onclick = function (e) {
      var b = e.target.closest('[data-to]'); if (!b || b.disabled) return; s.close();
      r.f = b.getAttribute('data-to'); r.ord = Date.now(); put(r).then(function () { SH.toast(T('Đã chuyển', 'Moved', '移動しました')); }).catch(fail);
    };
  }
  function askDel(r, then) {
    var s = SH.sheet('<h2>' + T('Xóa "' + esc(r.name) + '"?', 'Delete "' + esc(r.name) + '"?', '「' + esc(r.name) + '」を削除しますか？') + '</h2><div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', '残す') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); removeK(r).then(then).catch(fail); };
  }

  /* ---------- tạo / sửa khung: emoji, tên, ảnh ---------- */
  function edit(r, fid, pre) {
    var isNew = !r, k = r ? JSON.parse(JSON.stringify(r)) : { id: 'k' + uid(), f: fid, name: (pre && pre.name) || '', emo: (pre && pre.emo) || '', ord: Date.now(), created: Date.now(), used: 0, photos: [] };
    var add = [], drop = [], busy = 0;
    var s = SH.sheet('<h2>' + (isNew ? T('Khung mới', 'New item', '新規') : T('Sửa khung', 'Edit item', '編集')) + '</h2>' +
      '<div class="wl-ed"><label class="wl-emo" aria-label="Emoji"><span></span><input inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off"></label>' +
      '<input class="sh-in wl-nm" maxlength="40" enterkeyhint="done" placeholder="' + T('Tên, ví dụ CCCD', 'Name, e.g. ID card', '名前（例：運転免許証）') + '"></div>' +
      '<div class="wl-emos">' + EMO.map(function (e) { return '<button data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="wl-ph"></div><input type="file" accept="image/*" multiple hidden>' +
      '<div class="wl-act">' + (isNew ? '' : '<button class="pa-sq" data-a="del" aria-label="' + T('Xóa', 'Delete', '削除') + '">' + svg('del') + '</button>') + '<button class="btnp btn3d" data-a="save">' + T('Lưu', 'Save', '保存') + '</button></div>');
    var emo = s.querySelector('.wl-emo input'), show = s.querySelector('.wl-emo span'), nm = s.querySelector('.wl-nm'), fi = s.querySelector('input[type=file]'), ph = s.querySelector('.wl-ph'), sv = s.querySelector('[data-a=save]');
    function paintEmo() { show.textContent = k.emo || '＋'; show.classList.toggle('off', !k.emo); [].forEach.call(s.querySelectorAll('[data-e]'), function (b) { b.classList.toggle('on', b.getAttribute('data-e') === k.emo); }); }
    function paintPh() {
      ph.innerHTML = k.photos.map(function (p, i) { return '<div class="wl-p"><img alt="" src="' + esc(p.thumb) + '"><button data-rm="' + i + '" aria-label="' + T('Bỏ ảnh', 'Remove', '削除') + '">' + svg('x') + '</button></div>'; }).join('') +
        (busy ? '<div class="wl-p wl-busy"><i></i></div>' : '') + '<button class="wl-p wl-addp" data-a="pick">' + svg('img') + '<b>' + T('Thêm ảnh', 'Add photos', '写真を追加') + '</b></button>';
      sv.disabled = !!busy;
    }
    nm.value = k.name; paintEmo(); paintPh();
    emo.oninput = function () { var e = firstEmo(emo.value); emo.value = ''; if (e && !/^[\w\s.,\-]$/.test(e)) { k.emo = e; paintEmo(); } };
    emo.onkeydown = function (e) { if (e.key === 'Enter') emo.blur(); };
    nm.onkeydown = function (e) { if (e.key === 'Enter') nm.blur(); };
    s.querySelector('.wl-emos').onclick = function (e) { var b = e.target.closest('[data-e]'); if (b) { k.emo = k.emo === b.getAttribute('data-e') ? '' : b.getAttribute('data-e'); paintEmo(); } };
    ph.onclick = function (e) {
      var rm = e.target.closest('[data-rm]');
      if (rm) { var p = k.photos.splice(+rm.getAttribute('data-rm'), 1)[0]; var j = add.map(function (x) { return x.id; }).indexOf(p.id); if (j >= 0) add.splice(j, 1); else drop.push(p.id); paintPh(); return; }
      if (e.target.closest('[data-a=pick]')) pickFrom(fi, got);
    };
    fi.onchange = function () { var fs = [].slice.call(fi.files); fi.value = ''; got(fs); };
    function got(fs) {
      if (!fs.length) return;
      busy += fs.length; paintPh();
      fs.reduce(function (p, f) {
        return p.then(function () { return shrink(f); }).then(function (x) {
          k.photos.push({ id: x.id, w: x.w, h: x.h, thumb: x.thumb }); add.push({ id: x.id, blob: x.blob });
        }, function (e) { if (window.console) console.warn(e); SH.toast(T('Không đọc được một ảnh', 'Couldn’t read a photo', '読み込めない写真があります'), 0, true); }).then(function () { busy--; paintPh(); });
      }, Promise.resolve());
    }
    sv.onclick = function () {
      k.name = nm.value.trim();
      if (!k.name) { nm.focus(); nm.classList.add('wl-bad'); setTimeout(function () { nm.classList.remove('wl-bad'); }, 900); return; }
      if (!k.photos.length) { SH.toast(T('Thêm ít nhất một ảnh', 'Add at least one photo', '写真を1枚以上追加してください')); return; }
      put(k, add, drop).then(function () { s.close(); if (vv && vv.id === k.id) view(k.id); }).catch(fail);
    };
    var del = s.querySelector('[data-a=del]');
    if (del) del.onclick = function () { s.close(); askDel(r, function () { if (vv && vv.id === r.id) shutView(); }); };
  }

  /* Thêm ảnh: Album/Camera của máy, hoặc chọn ảnh đã có trong Kho file (ảnh chân dung, ảnh nhận qua chat...) */
  function pickFrom(fi, got) {
    if (!SH.files) return fi.click();
    var s = SH.sheet('<h2>' + T('Thêm ảnh', 'Add photos', '写真を追加') + '</h2><div class="wl-menu"><button data-p="dev">' + svg('img') + T('Từ Album hoặc Camera', 'Photo library or camera', 'ライブラリまたはカメラ') + '</button>' +
      '<button data-p="store">' + svg('move') + T('Từ Kho file', 'From Files', 'ファイルから') + '</button></div>');
    s.onclick = function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return; s.close();
      if (b.getAttribute('data-p') === 'dev') fi.click(); else store(got);
    };
  }
  function store(got) {
    SH.files.list().then(function (a) {
      a = a.filter(function (r) { return r.kind === 'img'; });
      var map = {}, sel = [];
      a.forEach(function (r) { map[r.k] = r; });
      var s = SH.sheet('<h2>' + T('Chọn ảnh từ Kho file', 'Pick from Files', 'ファイルから選択') + '</h2>' +
        (a.length ? '<div class="wl-pick">' + a.map(function (r) { return '<button data-pk="' + esc(r.k) + '">' + (r.thumb ? '<span class="kf-p img"><img alt="" src="' + esc(r.thumb) + '"></span>' : SH.files.pic(r)) + '<i></i></button>'; }).join('') + '</div>' +
          '<button class="btnp btn3d wl-wide" data-a="ok" disabled>' + T('Thêm', 'Add', '追加') + '</button>' : '<div class="empty"><b>' + T('Kho file chưa có ảnh', 'No photos in Files', '写真がありません') + '</b></div>'), { full: true });
      SH.files.fill(s, map);
      var ok = s.querySelector('[data-a=ok]');
      s.onclick = function (e) {
        var b = e.target.closest('[data-pk]');
        if (b) {
          var k = b.getAttribute('data-pk'), i = sel.indexOf(k);
          if (i >= 0) sel.splice(i, 1); else sel.push(k);
          [].forEach.call(s.querySelectorAll('[data-pk]'), function (x) { var j = sel.indexOf(x.getAttribute('data-pk')); x.classList.toggle('on', j >= 0); x.querySelector('i').textContent = j >= 0 ? j + 1 : ''; });
          ok.disabled = !sel.length; ok.textContent = sel.length ? T('Thêm ' + sel.length + ' ảnh', 'Add ' + sel.length, sel.length + '枚追加') : T('Thêm', 'Add', '追加');
        } else if (e.target === ok) { s.close(); Promise.all(sel.map(function (k) { return SH.files.file(map[k]); })).then(got).catch(fail); }
      };
    }).catch(fail);
  }

  /* ---------- xem khung: vuốt ảnh, chia sẻ ảnh này / tất cả ---------- */
  var vv = null;
  function shutView() { if (!vv) return; Object.keys(vv.url).forEach(function (k) { URL.revokeObjectURL(vv.url[k]); }); vv.el.remove(); vv = null; }
  function view(id) {
    getK(id).then(function (r) {
      if (!r) return;
      shutView(); touch(r).catch(function () { });
      var o = overlay('wl-view', esc((r.emo ? r.emo + ' ' : '') + r.name), '<button class="sc-x" data-a="edit" aria-label="' + T('Sửa', 'Edit', '編集') + '">' + svg('edit') + '</button>');
      var me = vv = { el: o, id: r.id, url: {} }, at = 0, n = r.photos.length;
      o.querySelector('.sc-bd').outerHTML = '<div class="wl-st">' + r.photos.map(function (p) { return '<div><img alt="" src="' + esc(p.thumb) + '"></div>'; }).join('') + '</div>' +
        (n > 1 ? '<div class="wl-dots">' + r.photos.map(function () { return '<i></i>'; }).join('') + '</div>' : '') +
        '<div class="sc-ft"><div class="pa-bt">' + (n > 1 ? '<button class="pa-sq wl-one" data-a="one">' + svg('share') + T('Ảnh này', 'This one', 'この写真') + '</button>' : '') +
        '<button class="btn3d pt-go" data-a="all">' + svg('share') + (n > 1 ? T('Chia sẻ cả ' + n + ' ảnh', 'Share all ' + n, n + '枚とも共有') : T('Chia sẻ', 'Share', '共有')) + '</button></div></div>';
      var st = o.querySelector('.wl-st'), dots = o.querySelectorAll('.wl-dots i');
      r.photos.forEach(function (p, i) {
        blob(p.id).then(function (b) { if (vv !== me || !b) return; st.children[i].firstChild.src = me.url[p.id] = URL.createObjectURL(b); });
      });
      function mark() { [].forEach.call(dots, function (d, i) { d.className = i === at ? 'on' : ''; }); }
      mark();
      var W = st.clientWidth;
      st.onscroll = function () { W = st.clientWidth || W; var i = Math.max(0, Math.min(n - 1, Math.round(st.scrollLeft / W))); if (i !== at) { at = i; mark(); } };
      if (window.ResizeObserver) new ResizeObserver(function () { if (vv === me && st.clientWidth !== W) { W = st.clientWidth; st.scrollLeft = at * W; } }).observe(st);
      o.querySelector('.sc-x').onclick = shutView;
      o.querySelector('[data-a=edit]').onclick = function () { getK(r.id).then(function (x) { if (x) edit(x); }); };
      o.querySelector('[data-a=all]').onclick = function () { files(r).then(shareFiles).catch(fail); };
      var one = o.querySelector('[data-a=one]'); if (one) one.onclick = function () { files(r, r.photos[at]).then(shareFiles).catch(fail); };
    }).catch(fail);
  }

  /* ---------- chụp giấy tờ: nút máy ảnh 3D ở màn chính ---------- */
  // nút chụp giấy tờ: icon đơn sắc (trắng) + chữ, nền đỏ thương hiệu (Kevin 27/12)
  var CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.7l1.3-2h6l1.3 2h1.7A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12.5" r="3.8" fill="none" stroke="#fff" stroke-width="1.8"/></svg><span>' + 'CHUP' + '</span>';
    '<ellipse cx="60" cy="110" rx="42" ry="7" fill="url(#wcam4)"/>' +
    '<path d="M40 38l6-12a6 6 0 0 1 5-3h18a6 6 0 0 1 5 3l6 12z" fill="#7A1010"/><path d="M40 38l6-12a6 6 0 0 1 5-3h18a6 6 0 0 1 5 3l6 12z" fill="url(#wcam2)" opacity=".85"/>' +
    '<rect x="10" y="36" width="100" height="70" rx="16" fill="#8E0F15"/><rect x="10" y="30" width="100" height="70" rx="16" fill="url(#wcam1)"/>' +
    '<path d="M22 32h76a12 12 0 0 1 12 12v4c-30-6-60-6-100 4v-8a12 12 0 0 1 12-12z" fill="#fff" opacity=".35"/>' +
    '<circle cx="60" cy="66" r="24" fill="#5A0A0F"/><circle cx="60" cy="64" r="22" fill="#2A0508"/><circle cx="60" cy="64" r="18" fill="url(#wcam3)"/><circle cx="54" cy="58" r="5" fill="#fff" opacity=".8"/></svg>';
  function camBtn() {
    var b = document.createElement('button'); b.className = 'wl-cam'; b.setAttribute('aria-label', T('Chụp giấy tờ', 'Scan a document', '書類を撮影'));
    b.innerHTML = CAM.replace('CHUP', T('Chụp giấy tờ', 'Scan document', '書類を撮影')); b.onclick = shoot; return b;
  }
  function encode(src, w, h) { // thu gọn, JPEG 0,9, kèm ảnh nhỏ 640 px
    var s = Math.min(1, MAX / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    var t = document.createElement('canvas'), ts = Math.min(1, 640 / Math.max(c.width, c.height)); t.width = Math.round(c.width * ts); t.height = Math.round(c.height * ts);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.9); }).then(function (b) { c.width = c.height = 0; return { id: 'w' + uid(), w: Math.round(w * s), h: Math.round(h * s), thumb: t.toDataURL('image/jpeg', 0.8), blob: b }; });
  }
  function shoot() {
    var cap = SH.docscan && SH.docscan.capture && !SH.noCam ? SH.docscan.capture() : pickImages(); // máy tính không chụp, chọn ảnh từ máy
    cap.then(function (cs) {
      if (!cs || !cs.length) return;
      return Promise.all(cs.map(function (c) { return encode(c, c.width, c.height); })).then(choose);
    }).catch(fail);
  }
  function pickImages() { // dự phòng khi không có camera tài liệu: chọn ảnh từ máy
    return new Promise(function (res) {
      var fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.setAttribute('capture', 'environment');
      fi.onchange = function () { var fs = [].slice.call(fi.files); Promise.all(fs.map(function (f) { return createImageBitmap ? createImageBitmap(f) : null; })).then(res); };
      fi.click();
    });
  }
  function choose(shots) {
    var s = SH.sheet('<h2>' + T('Lưu ' + shots.length + ' ảnh vào đâu?', 'Save ' + shots.length + ' photo(s) to?', shots.length + '枚をどこに保存しますか？') + '</h2><div class="wl-menu">' +
      '<button data-d="w">' + svg('plus') + T('Ví giấy tờ: đặt tên khung và icon', 'Wallet: name a frame and icon', 'ウォレット：枠の名前とアイコン') + '</button>' +
      '<button data-d="f">' + svg('img') + T('Kho file, thư mục Ảnh', 'Files, Photos folder', 'ファイル・写真フォルダ') + '</button></div>');
    s.onclick = function (e) {
      var b = e.target.closest('[data-d]'); if (!b) return; s.close();
      if (b.getAttribute('data-d') === 'f') saveFiles(shots); else toWallet(shots);
    };
  }
  function saveFiles(shots) {
    var day = new Date().toISOString().slice(0, 10);
    var fs = shots.map(function (x, i) { return new File([x.blob], 'Giay-to-' + day + '-' + (i + 1) + '.jpg', { type: 'image/jpeg' }); });
    SH.files.add(fs).then(function () { SH.toast(T('Đã lưu vào Kho file', 'Saved to Files', 'ファイルに保存しました')); }).catch(fail);
  }
  function toWallet(shots) {
    var f = 'id', emo = '';
    var s = SH.sheet('<h2>' + T('Lưu vào Ví giấy tờ', 'Save to Wallet', 'ウォレットに保存') + '</h2>' +
      '<div class="wl-fchips">' + FOLD.map(function (x) { return '<button data-fc="' + x.id + '"' + (x.id === f ? ' class="on"' : '') + '>' + esc(fname(x)) + '</button>'; }).join('') + '</div>' +
      '<div class="wl-ed" style="margin-top:12px"><span class="wl-emo"><span class="off">＋</span></span><input class="sh-in wl-nm" maxlength="40" placeholder="' + T('Tên khung, ví dụ CCCD', 'Name, e.g. ID card', '名前（例：運転免許証）') + '"></div>' +
      '<div class="wl-emos">' + EMO.map(function (e) { return '<button data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="wl-ph">' + shots.map(function (x) { return '<div class="wl-p"><img alt="" src="' + esc(x.thumb) + '"></div>'; }).join('') + '</div>' +
      '<div class="wl-act"><button class="btnp btn3d" data-a="save">' + T('Lưu', 'Save', '保存') + '</button></div>', { full: true });
    var nm = s.querySelector('.wl-nm'), show = s.querySelector('.wl-emo span');
    s.onclick = function (e) {
      var fc = e.target.closest('[data-fc]'), em = e.target.closest('[data-e]');
      if (fc) { f = fc.getAttribute('data-fc'); [].forEach.call(s.querySelectorAll('[data-fc]'), function (x) { x.classList.toggle('on', x === fc); }); return; }
      if (em) { emo = emo === em.getAttribute('data-e') ? '' : em.getAttribute('data-e'); show.textContent = emo || '＋'; show.classList.toggle('off', !emo); [].forEach.call(s.querySelectorAll('[data-e]'), function (x) { x.classList.toggle('on', x.getAttribute('data-e') === emo); }); return; }
      if (e.target.closest('[data-a=save]')) {
        var name = nm.value.trim();
        if (!name) { nm.focus(); nm.classList.add('wl-bad'); setTimeout(function () { nm.classList.remove('wl-bad'); }, 900); return; }
        var k = { id: 'k' + uid(), f: f, name: name, emo: emo, ord: Date.now(), created: Date.now(), used: 0, photos: shots.map(function (x) { return { id: x.id, w: x.w, h: x.h, thumb: x.thumb }; }) };
        put(k, shots.map(function (x) { return { id: x.id, blob: x.blob }; }), []).then(function () { s.close(); SH.toast(T('Đã lưu vào Ví', 'Saved to Wallet', 'ウォレットに保存しました')); }).catch(fail);
      }
    };
  }

  SH.wallet = { restoreAll: function (frames, blobs) { return tx('readwrite', function (k, b) { frames.forEach(function (f) { k.put(f); }); blobs.forEach(function (x) { b.put(x); }); }).then(changed); }, open: open, list: list, count: function () { return tx('readonly', function (k) { return k.count(); }); }, FOLDERS: FOLD, art: function (id) { return ART[id]; } };
})();
