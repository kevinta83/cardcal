/* MeishiDesk — Ví giấy tờ: ảnh giấy tờ hay dùng để xem và chia sẻ thật nhanh.
 * Ba thư mục cố định: Giấy tờ cá nhân, Mã QR, Giấy tờ khác. Trong mỗi thư mục là các "khung"
 * (CCCD, Bằng lái xe, QR ngân hàng...), mỗi khung có tên, một emoji và một hoặc nhiều ảnh.
 * Ảnh chân dung vẫn ở Kho file (có thể chụp cho người khác); muốn đưa vào Ví thì chọn "Từ Kho file" khi thêm ảnh.
 * IndexedDB "sh-wallet" (v1), nằm trên máy này; nếu đã ghép máy thì tự đồng bộ giữa các máy của chính mình (link/link.js), không vào gói sao lưu:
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
  function changed(why) { document.dispatchEvent(new CustomEvent('sh:wallet', { detail: why === 'sync' ? 'sync' : '' })); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function list() { return tx('readonly', function (k) { return k.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return (x.ord - y.ord) || (x.created - y.created); }); }); }
  function getK(id) { return tx('readonly', function (k) { return k.get(id); }); }
  function blob(id) { return tx('readonly', function (k, b) { return b.get(id); }).then(function (r) { return r ? r.blob : null; }); }
  // r = khung, add = [{id, blob}] ảnh mới, drop = [id] ảnh bỏ ra
  function put(r, add, drop) {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    return tx('readwrite', function (k, b) { k.put(r); (add || []).forEach(function (p) { b.put(p); }); (drop || []).forEach(function (id) { b.delete(id); }); }).then(changed);
  }
  function removeK(r) { if (r.calEv && SH.gcal) SH.gcal.drop([r.calEv]); return tx('readwrite', function (k, b) { k.delete(r.id); r.photos.forEach(function (p) { b.delete(p.id); }); }).then(changed); }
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
  SUG.id.push(['🏧', 'Thẻ ngân hàng', 'Bank card', '銀行カード'], ['🚙', 'Giấy đăng ký xe', 'Vehicle registration', '車検証'], ['🩺', 'Giấy khám sức khỏe', 'Health check', '健康診断書'], ['🎫', 'Thẻ thành viên', 'Membership card', '会員証']);
  SUG.oth.push(['🧾', 'Mã số thuế cá nhân', 'Personal tax code', '個人納税番号'], ['📘', 'Sổ bảo hiểm xã hội', 'Social insurance book', '社会保険手帳'], ['🏡', 'Giấy tờ nhà đất', 'Property papers', '不動産書類'], ['💍', 'Giấy đăng ký kết hôn', 'Marriage certificate', '結婚証明書']);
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
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.500"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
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
      return blob(p.id).then(function (b) {
        if (!b) return null;
        if (isFile(p)) return new File([b], p.name, { type: p.type || b.type || 'application/octet-stream' });
        var n = ps.length > 1 ? '-' + (r.photos.indexOf(p) + 1) : ''; return new File([b], base + n + '.jpg', { type: 'image/jpeg' });
      });
    })).then(function (a) { return a.filter(Boolean); });
  }

  /* ---------- file khác ảnh (PDF, Word, Excel, PowerPoint, video...), ngày hết hạn, thông tin có số ---------- */
  // Mỗi mục trong k.photos: ảnh {id,w,h,thumb} hoặc file {id,name,type,size,kind}. Khung không có ảnh thì hiện icon định dạng của file đầu tiên.
  function isFile(p) { return !!p && !!p.kind && p.kind !== 'img'; }
  function badge(p) { return SH.files ? SH.files.pic({ k: '', name: p.name, kind: 'oth' }) : '<span class="kf-x"><b>FILE</b></span>'; }
  function mbs(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtD(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function daysTo(iso) { var d = new Date(iso + 'T00:00:00'), t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 864e5); }
  function hasExp(f) { return f === 'id' || f === 'oth'; }   // Kevin 27/12: chỉ Giấy tờ cá nhân và Giấy tờ khác có ngày hết hạn
  var BEFORE = [['1m', 'Báo trước 1 tháng', '1 month before', '1か月前'], ['2w', 'Báo trước 2 tuần', '2 weeks before', '2週間前'], ['1w', 'Báo trước 1 tuần', '1 week before', '1週間前'],
    ['3d', 'Báo trước 3 ngày', '3 days before', '3日前'], ['0', 'Đúng ngày', 'On the day', '当日'], ['c', 'Tùy chọn', 'Custom', 'カスタム']];
  function remindDate(x) {
    var d = new Date(x.date + 'T00:00:00'), b = x.before || '1w';
    if (b === '1m') d.setMonth(d.getMonth() - 1); else if (b === '2w') d.setDate(d.getDate() - 14); else if (b === '1w') d.setDate(d.getDate() - 7);
    else if (b === '3d') d.setDate(d.getDate() - 3); else if (b === 'c') d.setDate(d.getDate() - Math.max(0, Math.min(365, +x.days || 0)));
    return isoOf(d);
  }
  function expChip(r) {
    var x = r.exp; if (!x || !x.on || !x.date) return '';
    var n = daysTo(x.date), cls = n < 0 ? ' bad' : n <= 30 ? ' soon' : '';
    return '<div class="wl-ex' + cls + '">' + (n < 0 ? T('Đã hết hạn ', 'Expired ', '期限切れ ') : T('Hết hạn ', 'Expires ', '期限 ')) + fmtD(x.date) + '</div>';
  }
  // lưu ý riêng tư: đọc bằng AI nghĩa là ảnh/PDF của khung được gửi tới Gemini (Google); hỏi một lần
  function aiOk() {
    if (localStorage.getItem('saleshub.wallet.ai') === '1') return Promise.resolve();
    return new Promise(function (res, rej) {
      var ok = false;
      var s = SH.sheet('<h2>' + T('AI đọc giấy tờ?', 'Let AI read the document?', 'AIで読み取りますか？') + '</h2><p class="wl-note" style="text-align:center">' +
        T('Ảnh hoặc PDF trong khung này sẽ được gửi tới Gemini (Google) để đọc ngày và số. Không gửi nếu anh không muốn. Anh vẫn nhập tay được.', 'The photos or PDFs in this item are sent to Gemini (Google) to read dates and numbers. You can always type them in instead.', 'この枠の写真やPDFは、日付や番号を読み取るためGemini（Google）に送信されます。手入力もできます。') + '</p>' +
        '<div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Không', 'No', 'しない') + '</button><button class="btnp btn3d" data-a="ok">' + T('Đồng ý', 'Allow', '許可') + '</button></div>', { onClose: function () { if (!ok) rej(new Error('cancel')); } });
      s.querySelector('[data-a=ok]').onclick = function () { ok = true; localStorage.setItem('saleshub.wallet.ai', '1'); s.close(); res(); };
    });
  }
  function aiFiles(k, add) {
    var ps = k.photos.filter(function (p) { return !isFile(p) || p.kind === 'pdf'; }).slice(0, 6);
    return Promise.all(ps.map(function (p) {
      var a = add.filter(function (x) { return x.id === p.id; })[0];
      return (a ? Promise.resolve(a.blob) : blob(p.id)).then(function (b) { return b && new File([b], p.name || 'a.jpg', { type: isFile(p) ? 'application/pdf' : 'image/jpeg' }); });
    })).then(function (a) { return a.filter(Boolean); });
  }
  function askAI(k, add, prompt) {
    return aiOk().then(function () { return aiFiles(k, add); }).then(function (fs) {
      if (!fs.length) throw new Error('nofile');
      return SH.gemini(prompt, fs, { fast: true });
    });
  }
  var P_EXP = 'These files are an identity or registration document (ID card, driver licence, insurance, vehicle registration, certificate, licence). ' +
    'Find the date when the document EXPIRES (Vietnamese: "Có giá trị đến", "Ngày hết hạn"; Japanese: "有効期限", "有効期間"; English: "valid until", "expiry"). ' +
    'Do not use the date of birth or the issue date. If it says it never expires, or you cannot see an expiry date, return null. Do not guess. ' +
    'Return only JSON: {"expiry":"YYYY-MM-DD" or null}';
  function tplMore() {
    TPL.id.push(['Số thẻ (4 số cuối)', 'Tên chủ thẻ', 'Ngân hàng', 'Hạn thẻ'], ['Biển số xe', 'Số khung', 'Số máy', 'Chủ xe', 'Ngày cấp'], ['Nơi khám', 'Ngày khám', 'Có giá trị đến'], ['Số thẻ', 'Hạng', 'Có giá trị đến']);
    TPL.oth.push(['Mã số thuế', 'Họ tên', 'Nơi cấp'], ['Số sổ BHXH', 'Họ tên', 'Ngày cấp'], ['Số giấy chứng nhận', 'Địa chỉ', 'Chủ sở hữu', 'Ngày cấp'], ['Số giấy', 'Họ tên', 'Ngày đăng ký', 'Nơi cấp']);
    tplMore = function () { };
  }
  function zoomPhoto(p, add) {
    var a = add.filter(function (x) { return x.id === p.id; })[0];
    (a ? Promise.resolve(a.blob) : blob(p.id)).then(function (b) {
      if (!b) return;
      var u = URL.createObjectURL(b), z = document.createElement('div');
      z.className = 'wl-zoom'; z.innerHTML = '<img alt="" src="' + u + '"><button aria-label="' + T('Đóng', 'Close', '閉じる') + '">' + svg('x') + '</button>';
      document.body.appendChild(z);
      function shut() { URL.revokeObjectURL(u); z.remove(); }
      z.onclick = shut;
    }).catch(fail);
  }
  function tpl(f, name) {
    tplMore(); var list = SUG[f] || [], n = plain(name);
    for (var i = 0; i < list.length; i++) if ([list[i][1], list[i][2], list[i][3]].some(function (x) { return plain(x) === n; })) return (TPL[f] || [])[i] || null;
    return null;
  }
  // nhãn gợi ý cho "thông tin có số" theo từng loại khung (cùng thứ tự với SUG)
  var TPL = {
    id: [['Số CCCD', 'Họ tên', 'Ngày sinh', 'Ngày cấp', 'Nơi cấp', 'Nơi thường trú'], ['Số GPLX', 'Hạng', 'Ngày cấp', 'Có giá trị đến', 'Nơi cấp'], ['Số thẻ BHYT', 'Họ tên', 'Nơi đăng ký khám chữa bệnh', 'Có giá trị đến'],
      ['Số hợp đồng', 'Biển số xe', 'Công ty bảo hiểm', 'Hotline', 'Có giá trị đến'], ['Số hộ chiếu', 'Họ tên', 'Ngày cấp', 'Có giá trị đến', 'Nơi cấp'], ['Mã nhân viên', 'Họ tên', 'Phòng ban']],
    qr: [['Ngân hàng', 'Số tài khoản', 'Chủ tài khoản', 'Chi nhánh'], ['Mã số thuế', 'Tên công ty', 'Địa chỉ'], ['Tên Wi-Fi', 'Mật khẩu'], ['ID Zalo', 'Số điện thoại']],
    oth: [['Số giấy phép', 'Tên công ty', 'Ngày cấp', 'Nơi cấp'], ['Số hợp đồng', 'Bên ký', 'Ngày ký'], ['Số sổ', 'Chủ hộ'], ['Số bằng', 'Trường', 'Ngày cấp']]
  };
  function secretLabel(l) { return /m[aậ]t kh[aẩ]u|password|pin|cvv|パスワード/i.test(l || ''); }
  function copyText(t) {
    var done = function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(done, function () { legacyCopy(t); done(); });
    legacyCopy(t); done();
  }
  function legacyCopy(t) { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) { } a.remove(); }
  // Lịch nhắc: một sự kiện 9:00 sáng vào ngày nhắc, chuông báo ngay lúc đó (Google giới hạn báo trước tối đa 4 tuần nên không dùng "báo trước" của Google)
  function syncCal(k) {
    var x = k.exp, want = !!(x && x.on && x.remind && x.date);
    if (!want) { if (k.calEv && SH.gcal) { SH.gcal.drop([k.calEv]); k.calEv = ''; return Promise.resolve('off'); } return Promise.resolve(''); }
    var rd = remindDate(x);
    if (rd < isoOf(new Date())) return Promise.resolve('past');
    if (!SH.gcal) return Promise.resolve('');
    return SH.gcal.upsertEvent({ title: '⏰ ' + k.name + (k.emo ? ' ' + k.emo : '') + ' · ' + T('hết hạn ', 'expires ', '期限 ') + fmtD(x.date), date: rd, start: '09:00', end: '09:30', alarm: 0, gcalId: k.calEv || undefined })
      .then(function (id) { k.calEv = id; return 'ok'; });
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
        var f = e.target.closest('[data-f]'), k = e.target.closest('[data-k]'), bk = e.target.closest('[data-bk]');
        if (bk) { e.stopPropagation(); quick(bk.getAttribute('data-bk')); return; }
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
  // Icon sổ mở đơn sắc (không nền): bấm để xem nhanh các mục copy nhanh, không cần mở khung
  var BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z"/><path d="M12 6.5V20"/></svg>';
  // Xem ảnh toàn trang, phóng to bằng hai ngón tay, chụm/giãn bằng chuột, nhấp đúp để phóng to/thu về
  function zoom(src, title) {
    var o = document.createElement('div'); o.className = 'wl-zv'; o.tabIndex = -1;
    o.innerHTML = '<button class="wl-zx" aria-label="' + T('Đóng', 'Close', '閉じる') + '">' + svg('back') + '</button>' + (title ? '<b class="wl-zt">' + esc(title) + '</b>' : '') + '<div class="wl-zs"><img alt="" draggable="false" src="' + esc(src) + '"></div>';
    var box = o.querySelector('.wl-zs'), img = o.querySelector('img'), st = { s: 1, x: 0, y: 0 }, pts = {}, d0 = 0, s0 = 1, drag = null, moved = 0, lastTap = 0, tgt = null;
    function paint() { img.style.transform = 'translate(' + st.x + 'px,' + st.y + 'px) scale(' + st.s + ')'; }
    function clamp() { st.s = Math.max(1, Math.min(6, st.s)); if (st.s === 1) { st.x = 0; st.y = 0; } }
    function dist() { var a = Object.keys(pts).map(function (k) { return pts[k]; }); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; }
    box.addEventListener('pointerdown', function (e) {
      if (!Object.keys(pts).length) tgt = e.target;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; try { box.setPointerCapture(e.pointerId); } catch (x) { } moved = 0;
      if (Object.keys(pts).length === 2) { d0 = dist(); s0 = st.s; drag = null; }
      else drag = { x: e.clientX - st.x, y: e.clientY - st.y };
    });
    box.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return; pts[e.pointerId] = { x: e.clientX, y: e.clientY }; var n = Object.keys(pts).length;
      if (n === 2) { st.s = s0 * dist() / d0; clamp(); paint(); moved = 9; }
      else if (drag && st.s > 1) { st.x = e.clientX - drag.x; st.y = e.clientY - drag.y; moved = 9; paint(); }
      else if (drag) moved = Math.max(moved, Math.abs(e.clientX - drag.x - st.x) + Math.abs(e.clientY - drag.y - st.y));
    });
    function up(e) {
      var was = Object.keys(pts).length; delete pts[e.pointerId];
      if (was === 1 && !Object.keys(pts).length) {
        var now = Date.now(); if (now - lastTap < 320 && moved < 9) { st.s = st.s > 1 ? 1 : 2.5; st.x = 0; st.y = 0; clamp(); paint(); lastTap = 0; }
        else { lastTap = now; if (moved < 9 && st.s === 1 && tgt === box) close(); }
      }
      if (!Object.keys(pts).length) drag = null; else { var k = Object.keys(pts)[0]; drag = { x: pts[k].x - st.x, y: pts[k].y - st.y }; }
    }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('wheel', function (e) { e.preventDefault(); st.s *= Math.exp(-e.deltaY * 0.0015); clamp(); paint(); }, { passive: false });
    function key(e) { if (e.key === 'Escape') close(); else if (e.key === '+' || e.key === '=') { st.s = Math.min(6, st.s * 1.25); paint(); } else if (e.key === '-') { st.s = Math.max(1, st.s / 1.25); clamp(); paint(); } }
    function close() { document.removeEventListener('keydown', key, true); o.remove(); }
    o.querySelector('.wl-zx').onclick = close;
    document.addEventListener('keydown', key, true); document.body.appendChild(o); o.focus();
  }
  // khung = thẻ: emoji + tên ở cạnh trên, dưới là ảnh đầu tiên hiện đủ theo chiều rộng
  function card(r) {
    var n = r.photos.length, im = r.photos.filter(function (p) { return !isFile(p); })[0], fl = r.photos.filter(isFile)[0];
    var cov = im ? '<img alt="" src="' + esc(im.thumb) + '"' + (im.w && im.h ? ' style="aspect-ratio:' + im.w + '/' + im.h + '"' : '') + '>' : fl ? '<div class="wl-fi">' + badge(fl) + '<span>' + esc(fl.name) + '</span></div>' : '';
    return '<button class="wl-c" data-k="' + esc(r.id) + '"><div class="wl-ct">' + (r.emo ? '<span>' + esc(r.emo) + '</span>' : '') + '<b>' + esc(r.name) + '</b>' + (n > 1 ? '<em>' + n + '</em>' : '') + '</div>' +
      '<div class="wl-cp">' + cov + '</div>' + expChip(r) + (r.fields && r.fields.length ? '<span class="wl-bk" role="button" data-bk="' + esc(r.id) + '" aria-label="' + T('Xem nhanh thông tin', 'Quick info', 'すばやく見る') + '">' + BOOK + '</span>' : '') + '</button>';
  }
  // Xếp kiểu masonry: hai cột, khung kế tiếp rơi vào cột đang ngắn hơn, nên không để khoảng trống. Chiều cao ước tính từ tỉ lệ ảnh đầu tiên.
  function hOf(r) { var p = r && r.photos.filter(function (x) { return !isFile(x); })[0]; return 38 + (p && p.w && p.h ? p.h / p.w : 0.6) * 160 + (r && r.exp && r.exp.on ? 24 : 0); }
  function cards(a, extra) {
    var col = [[], []], h = [0, 0];
    a.forEach(function (r) { var i = h[1] < h[0] ? 1 : 0; col[i].push(card(r)); h[i] += hOf(r) + 12; });
    if (extra) col[h[1] < h[0] ? 1 : 0].push(extra);
    return '<div class="wl-cards">' + col.map(function (c) { return '<div class="wl-col">' + c.join('') + '</div>'; }).join('') + '</div>';
  }
  /* Dòng gọn: tên, ghi chú nhỏ (số file, dung lượng, hạn), ảnh thu nhỏ bên phải */
  var sizes = {};
  function sizeOf(r) {
    if (sizes[r.id] != null) return Promise.resolve(sizes[r.id]);
    return Promise.all(r.photos.map(function (p) { return p.size != null ? p.size : blob(p.id).then(function (b) { return b ? b.size : 0; }); })).then(function (a) { return (sizes[r.id] = a.reduce(function (x, y) { return x + y; }, 0)); });
  }
  function row(r) {
    var im = r.photos.filter(function (p) { return !isFile(p); })[0], fl = r.photos.filter(isFile)[0], n = r.photos.length, ex = r.exp && r.exp.on && r.exp.date ? daysTo(r.exp.date) : null;
    var sub = n + ' ' + T('file', n > 1 ? 'files' : 'file', 'ファイル') + ' · <span class="wl-sz" data-id="' + esc(r.id) + '">' + (sizes[r.id] != null ? mbs(sizes[r.id]) : '…') + '</span>';
    return '<button class="wl-rw" data-k="' + esc(r.id) + '"><span class="wl-rt"><b>' + (r.emo ? '<i>' + esc(r.emo) + '</i>' : '') + esc(r.name) + '</b><small>' + esc(fname(fold(r.f))) + ' · ' + sub + '</small>' +
      (ex != null ? '<em class="' + (ex < 0 ? 'bad' : ex <= 30 ? 'soon' : '') + '">' + (ex < 0 ? T('Đã hết hạn ', 'Expired ', '期限切れ ') : T('Hết hạn ', 'Expires ', '期限 ')) + fmtD(r.exp.date) + '</em>' : '') + '</span>' +
      '<span class="wl-rp">' + (im ? '<img alt="" src="' + esc(im.thumb) + '">' : fl ? badge(fl) : '') + '</span></button>';
  }
  function rows(a) {
    return '<div class="wl-rows">' + a.map(row).join('') + '</div>';
  }
  function fillSizes(root, a) {
    a.forEach(function (r) { sizeOf(r).then(function (n) { [].forEach.call(root.querySelectorAll('.wl-sz[data-id="' + r.id + '"]'), function (e) { e.textContent = mbs(n); }); }).catch(function () { }); });
  }
  function drawHome() {
    if (!home) return;
    list().then(function (a) {
      if (!home) return;
      var body = home.querySelector('.wl-body'), h = '';
      if (q.trim()) {
        var w = plain(q).trim(), hit = a.filter(function (x) { return plain(x.name + ' ' + fname(fold(x.f)) + ' ' + (x.fields || []).map(function (f) { return f.label + ' ' + (f.secret ? '' : f.value); }).join(' ')).indexOf(w) >= 0; });
        h = hit.length ? rows(hit) : '<div class="empty"><b>' + T('Không tìm thấy', 'No results', '見つかりません') + '</b></div>';
      } else {
        h = '<div class="wl-folds">' + FOLD.map(function (f) {
          var n = a.filter(function (x) { return x.f === f.id; }).length;
          return '<button class="wl-fold" data-f="' + f.id + '"><i>' + ART[f.id] + '</i><b>' + fname(f) + '</b><small>' + count(n) + '</small></button>';
        }).join('') + '</div>';
        var soon = a.filter(function (x) { return x.exp && x.exp.on && x.exp.date && daysTo(x.exp.date) <= 60; }).sort(function (x, y) { return x.exp.date < y.exp.date ? -1 : 1; }).slice(0, 8);
        if (soon.length) h += '<div class="wl-sec wl-secx">' + T('Sắp hết hạn', 'Expiring soon', 'まもなく期限') + '</div>' + rows(soon);
        if (!a.length) h += '<div class="wl-hint"><b>' + T('Ví đang trống', 'Your wallet is empty', 'ウォレットは空です') + '</b><span>' + T('Chọn một thư mục phía trên, hoặc bấm Chụp giấy tờ để lưu ngay.', 'Pick a folder above, or tap Capture to save one now.', '上のフォルダを選ぶか、撮影してすぐ保存できます。') + '</span></div>';
        var used = a.filter(function (x) { return x.used && soon.indexOf(x) < 0; }).sort(function (x, y) { return y.used - x.used; }).slice(0, 6);
        if (used.length) h += '<div class="wl-sec">' + T('Mở gần đây', 'Recent', '最近') + '</div>' + rows(used);
      }
      body.innerHTML = h; fillSizes(body, a);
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
        '<p class="wl-note">' + T('Tự đồng bộ giữa các máy của anh, đi thẳng từ máy sang máy, không qua máy chủ. Không vào file sao lưu.', 'Syncs between your own devices, device to device, never through a server. Not in backups.', 'ご自身の端末間で直接同期され、サーバーは経由しません。バックアップには含まれません。') + '</p>';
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
      var k = e.target.closest('[data-k]'), s = e.target.closest('[data-s]'), bk = e.target.closest('[data-bk]');
      if (bk) { quick(bk.getAttribute('data-bk')); return; }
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
        (sug.length ? '<div class="wl-sec">' + T('Gợi ý nhanh', 'Quick start', 'クイック追加') + '</div><div class="wl-sug">' + sug.map(function (x) { return '<button data-s="' + x[1] + '"><span>' + x[0][0] + '</span>' + esc(T(x[0][1], x[0][2], x[0][3])) + '</button>'; }).join('') + '</div>' : '');
    }).catch(fail);
  }

  /* Nhấn giữ một ô: Sửa, Chuyển thư mục, Chia sẻ, Xoá */
  function hold(el) {
    var tm = 0, st = null, fired = false, drag = null;
    function over(x, y) {
      drag.ghost.style.visibility = 'hidden'; var t = document.elementFromPoint(x, y); drag.ghost.style.visibility = '';
      return t && (t.closest('.wl-c[data-k]') || t.closest('.wl-new'));
    }
    function mark(t) { [].forEach.call(el.querySelectorAll('.wl-drop,.wl-dropend'), function (e) { e.classList.remove('wl-drop', 'wl-dropend'); }); if (t) t.classList.add(t.classList.contains('wl-new') ? 'wl-dropend' : 'wl-drop'); }
    function start(b, x, y) {
      var r = b.getBoundingClientRect(), g = b.cloneNode(true);
      g.className += ' wl-ghost'; g.style.cssText = 'position:fixed;z-index:99;pointer-events:none;width:' + r.width + 'px;left:' + r.left + 'px;top:' + r.top + 'px;margin:0';
      document.body.appendChild(g); b.classList.add('wl-lift');
      drag = { b: b, ghost: g, dx: x - r.left, dy: y - r.top, moved: false, tgt: null };
    }
    function stop() { if (!drag) return; drag.ghost.remove(); drag.b.classList.remove('wl-lift'); mark(null); drag = null; }
    el.addEventListener('touchstart', function (e) {
      if (e.target.closest('[data-bk]')) return;
      var b = e.target.closest('[data-k]'); if (!b) return; fired = false; st = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      var can = fv && b.classList.contains('wl-c') && b.closest('.wl-cards');
      tm = setTimeout(function () {
        fired = true; if (navigator.vibrate) navigator.vibrate(10);
        if (can) start(b, st.x, st.y); else menu(b.getAttribute('data-k'));
      }, can ? 380 : 480);
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      var t = e.touches[0];
      if (drag) {
        e.preventDefault();
        if (Math.hypot(t.clientX - st.x, t.clientY - st.y) > 10) drag.moved = true;
        drag.ghost.style.left = (t.clientX - drag.dx) + 'px'; drag.ghost.style.top = (t.clientY - drag.dy) + 'px';
        var sc = el.closest('.wl-folder') || el; var r = sc.getBoundingClientRect();
        if (t.clientY > r.bottom - 70) sc.scrollTop += 12; else if (t.clientY < r.top + 70) sc.scrollTop -= 12;
        var o = over(t.clientX, t.clientY); drag.tgt = o && o !== drag.b ? o : null; mark(drag.tgt);
        return;
      }
      if (st && Math.hypot(t.clientX - st.x, t.clientY - st.y) > 10) clearTimeout(tm);
    }, { passive: false });
    function end() {
      clearTimeout(tm); st = null;
      if (!drag) return;
      var d = drag; drag = null; d.ghost.remove(); d.b.classList.remove('wl-lift'); mark(null);
      if (!d.moved) { menu(d.b.getAttribute('data-k')); return; }
      if (d.tgt) reorder(d.b.getAttribute('data-k'), d.tgt.classList.contains('wl-new') ? null : d.tgt.getAttribute('data-k'));
    }
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', stop);
    el.addEventListener('click', function (e) { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    el.addEventListener('contextmenu', function (e) { var b = e.target.closest('[data-k]'); if (b) { e.preventDefault(); if (!fired) menu(b.getAttribute('data-k')); } });
  }
  /* Thả khung vào chỗ mới: đứng trước khung đích (hoặc xuống cuối khi thả vào ô Thêm khung) */
  function reorder(id, before) {
    if (!fv) return;
    list().then(function (all) {
      var a = all.filter(function (x) { return x.f === fv.f; }), m = a.filter(function (x) { return x.id === id; })[0];
      if (!m) return;
      a = a.filter(function (x) { return x.id !== id; });
      var at = before ? a.map(function (x) { return x.id; }).indexOf(before) : a.length; if (at < 0) at = a.length;
      a.splice(at, 0, m);
      var base = Math.min.apply(null, a.map(function (x) { return x.ord; }));
      return Promise.all(a.map(function (x, i) { x.ord = base + i; return put(x); }));
    }).then(function () { if (navigator.vibrate) navigator.vibrate(8); }).catch(fail);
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

  /* ---------- tạo / sửa khung: emoji, tên, ảnh và file, ngày hết hạn, thông tin có số ---------- */
  function edit(r, fid, pre) {
    var isNew = !r, k = r ? JSON.parse(JSON.stringify(r)) : { id: 'k' + uid(), f: fid, name: (pre && pre.name) || '', emo: (pre && pre.emo) || '', ord: Date.now(), created: Date.now(), used: 0, photos: [] };
    k.exp = k.exp || { on: false, date: '', remind: false, before: '1w', days: 7 }; k.fields = k.fields || [];
    var add = [], drop = [], busy = 0, reading = 0;
    var xp = hasExp(k.f);
    var s = SH.sheet('<h2>' + (isNew ? T('Khung mới', 'New item', '新規') : T('Sửa khung', 'Edit item', '編集')) + '</h2>' +
      '<div class="wl-ed"><label class="wl-emo" aria-label="Emoji"><span></span><input inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off"></label>' +
      '<input class="sh-in wl-nm" maxlength="40" enterkeyhint="done" placeholder="' + T('Tên, ví dụ CCCD', 'Name, e.g. ID card', '名前（例：運転免許証）') + '"></div>' +
      '<div class="wl-emos">' + EMO.map(function (e) { return '<button data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="wl-ph"></div><input type="file" accept="image/*" multiple hidden><input type="file" multiple hidden data-any>' +
      (xp ? '<div class="wl-sec2"><div class="wl-xr"><span>' + T('Hiện ngày hết hạn', 'Show expiry date', '有効期限を表示') + '</span><button class="sx-sw" role="switch" data-x="on"><span class="sx-tg"></span></button></div>' +
        '<div class="wl-xb" hidden><div class="wl-xd"><div class="wl-dwrap"><span class="wl-dtxt"></span><input type="date" class="sh-in wl-date"></div><div class="wl-xs"><span>' + T('Nhắc trước hết hạn', 'Remind me', '期限前に通知') + '</span><button class="sx-sw" role="switch" data-x="rm"><span class="sx-tg"></span></button></div></div>' +
        '<div class="wl-xst"></div><div class="wl-chips" hidden>' + BEFORE.map(function (b) { return '<button data-b="' + b[0] + '">' + T(b[1], b[2], b[3]) + '</button>'; }).join('') + '</div>' +
        '<label class="wl-xc" hidden>' + T('Số ngày báo trước', 'Days before', '何日前') + '<input type="number" inputmode="numeric" min="0" max="365" class="sh-in"></label></div></div>' : '') +
      '<div class="wl-sec2"><div class="wl-xr"><span>' + T('Thông tin và số', 'Info and numbers', '情報・番号') + '</span><button class="wl-ai" data-i="ai">' + T('AI điền', 'AI fill', 'AIで入力') + '</button></div>' +
      '<div class="wl-fl"></div><button class="wl-addrow" data-i="add">' + svg('plus') + T('Thêm dòng', 'Add a line', '行を追加') + '</button></div>' +
      '<div class="wl-act">' + (isNew ? '' : '<button class="pa-sq" data-a="del" aria-label="' + T('Xóa', 'Delete', '削除') + '">' + svg('del') + '</button>') + '<button class="btnp btn3d" data-a="save">' + T('Lưu', 'Save', '保存') + '</button></div>', { full: true });
    var emo = s.querySelector('.wl-emo input'), show = s.querySelector('.wl-emo span'), nm = s.querySelector('.wl-nm'), fi = s.querySelector('input[type=file]:not([data-any])'), fa = s.querySelector('[data-any]'), ph = s.querySelector('.wl-ph'), sv = s.querySelector('[data-a=save]');
    var dt = s.querySelector('.wl-date'), xb = s.querySelector('.wl-xb'), xst = s.querySelector('.wl-xst'), chips = s.querySelector('.wl-chips'), xc = s.querySelector('.wl-xc'), fl = s.querySelector('.wl-fl');
    function swset(b, on) { if (b) b.setAttribute('aria-checked', on ? 'true' : 'false'); }
    function paintEmo() { show.textContent = k.emo || '＋'; show.classList.toggle('off', !k.emo); [].forEach.call(s.querySelectorAll('[data-e]'), function (b) { b.classList.toggle('on', b.getAttribute('data-e') === k.emo); }); }
    function paintPh() {
      ph.innerHTML = k.photos.map(function (p, i) {
        return '<div class="wl-p' + (isFile(p) ? ' wl-pf' : '') + '" data-n="' + i + '">' + (k.photos.length > 1 ? '<i class="wl-no">' + (i + 1) + '</i>' : '') + (isFile(p) ? badge(p) + '<small>' + esc(p.name) + '</small>' : '<img alt="" src="' + esc(p.thumb) + '">') + '<button data-rm="' + i + '" aria-label="' + T('Bỏ', 'Remove', '削除') + '">' + svg('x') + '</button></div>';
      }).join('') + (busy ? '<div class="wl-p wl-busy"><i></i></div>' : '') + '<button class="wl-p wl-addp" data-a="pick">' + svg('img') + '<b>' + T('Thêm ảnh, file', 'Add photos, files', '写真・ファイルを追加') + '</b></button>';
      sv.disabled = !!busy;
    }
    function paintExp() {
      if (!xp) return;
      var x = k.exp; swset(s.querySelector('[data-x=on]'), x.on); swset(s.querySelector('[data-x=rm]'), x.remind);
      xb.hidden = !x.on; chips.hidden = !(x.on && x.remind); xc.hidden = !(x.on && x.remind && x.before === 'c');
      if (dt.value !== (x.date || '')) dt.value = x.date || '';
    var dtx = s.querySelector('.wl-dtxt'); dtx.textContent = x.date ? SH.dm(new Date(x.date + 'T00:00:00'), true) : T('Chọn ngày', 'Pick a date', '日付を選択');
      [].forEach.call(chips.querySelectorAll('[data-b]'), function (b) { b.classList.toggle('on', b.getAttribute('data-b') === x.before); });
      xc.querySelector('input').value = x.days == null ? '' : x.days;
      xst.textContent = reading ? T('AI đang đọc ngày hết hạn…', 'AI is reading the expiry date…', 'AIが有効期限を読み取り中…') : x.remind && x.date ? T('Nhắc lúc 9:00 ngày ', 'Reminder at 9:00 on ', '通知：') + fmtD(remindDate(x)) + (remindDate(x) < isoOf(new Date()) ? T(' (đã qua)', ' (already past)', '（過去）') : '') : '';
    }
    function readExp() {
      if (!xp || !k.exp.on) return;
      reading++; paintExp();
      askAI(k, add, P_EXP).then(function (r) {
        var d = r && r.expiry; if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) { k.exp.date = d; SH.toast(T('AI đã điền ngày hết hạn, anh kiểm tra lại nhé', 'AI filled in the expiry date. Please check it.', 'AIが有効期限を入力しました。ご確認ください')); }
        else SH.toast(T('AI không thấy ngày hết hạn, nhập tay nhé', 'AI couldn’t find an expiry date. Type it in.', '有効期限が見つかりません。手入力してください'));
      }).catch(function (e) {
        if (e && e.message === 'cancel') { k.exp.on = false; return; }
        if (e && e.message === 'nofile') SH.toast(T('Thêm ảnh hoặc PDF để AI đọc', 'Add a photo or PDF for AI to read', 'AIが読み取る写真かPDFを追加してください'));
        else SH.toast(T('Chưa đọc được: ', 'Couldn’t read: ', '読み取れません：') + (e && e.message || ''), 0, true);
      }).then(function () { reading--; paintExp(); });
    }
    function paintFields() {
      fl.innerHTML = k.fields.map(function (f, i) {
        return '<div class="wl-fr" data-r="' + i + '"><input class="sh-in wl-lb" maxlength="40" value="' + esc(f.label) + '" placeholder="' + T('Tên mục', 'Label', '項目') + '"><input class="sh-in wl-vl" maxlength="200" value="' + esc(f.value) + '" placeholder="' + T('Nội dung', 'Value', '内容') + '"' + (f.secret ? ' type="password"' : '') + '>' +
          '<button data-i="sec" aria-label="' + T('Ẩn nội dung', 'Hide value', '値を隠す') + '" class="' + (f.secret ? 'on' : '') + '">' + svg('lock') + '</button><button data-i="rm" aria-label="' + T('Xóa dòng', 'Remove line', '行を削除') + '">' + svg('x') + '</button></div>';
      }).join('');
    }
    function readFields() { // đồng bộ ô nhập vào k.fields
      [].forEach.call(fl.querySelectorAll('.wl-fr'), function (row) { var f = k.fields[+row.getAttribute('data-r')]; if (f) { f.label = row.querySelector('.wl-lb').value.trim(); f.value = row.querySelector('.wl-vl').value; } });
    }
    nm.value = k.name; paintEmo(); paintPh(); paintExp(); paintFields();
    emo.oninput = function () { var e = firstEmo(emo.value); emo.value = ''; if (e && !/^[\w\s.,\-]$/.test(e)) { k.emo = e; paintEmo(); } };
    emo.onkeydown = function (e) { if (e.key === 'Enter') emo.blur(); };
    nm.onkeydown = function (e) { if (e.key === 'Enter') nm.blur(); };
    s.querySelector('.wl-emos').onclick = function (e) { var b = e.target.closest('[data-e]'); if (b) { k.emo = k.emo === b.getAttribute('data-e') ? '' : b.getAttribute('data-e'); paintEmo(); } };
    sortable(ph, function () { return busy; }, function (from, to) { k.photos.splice(to, 0, k.photos.splice(from, 1)[0]); }, paintPh);
    ph.onclick = function (e) {
      var rm = e.target.closest('[data-rm]');
      var zoom = e.target.closest('img');
      if (zoom && !rm) { var zp = k.photos.filter(function (x) { return x.thumb === zoom.getAttribute('src'); })[0]; if (zp) zoomPhoto(zp, add); return; }
      if (rm) { var p = k.photos.splice(+rm.getAttribute('data-rm'), 1)[0]; var j = add.map(function (x) { return x.id; }).indexOf(p.id); if (j >= 0) add.splice(j, 1); else drop.push(p.id); paintPh(); return; }
      if (e.target.closest('[data-a=pick]')) pickFrom(fi, fa, got);
    };
    fi.onchange = function () { var fs = [].slice.call(fi.files); fi.value = ''; got(fs); };
    fa.onchange = function () { var fs = [].slice.call(fa.files); fa.value = ''; got(fs); };
    function got(fs) {
      if (!fs.length) return;
      busy += fs.length; paintPh();
      fs.reduce(function (p, f) {
        var kind = SH.files ? SH.files.kindOf(f.name, f.type) : (/^image\//.test(f.type) ? 'img' : 'oth');
        return p.then(function () {
          if (kind === 'img') return shrink(f).then(function (x) { k.photos.push({ id: x.id, w: x.w, h: x.h, thumb: x.thumb }); add.push({ id: x.id, blob: x.blob }); });
          if (f.size > 200 * 1048576) { SH.toast(T('File quá lớn (trên 200 MB): ' + f.name, 'File too large (over 200 MB): ' + f.name, 'ファイルが大きすぎます（200 MB超）：' + f.name), 0, true); return; }
          var id = 'w' + uid(); k.photos.push({ id: id, name: f.name, type: f.type || '', size: f.size, kind: kind }); add.push({ id: id, blob: f });
        }).catch(function (e) { if (window.console) console.warn(e); SH.toast(T('Không đọc được một ảnh hoặc file', 'Couldn’t read a photo or file', '読み込めないファイルがあります'), 0, true); }).then(function () { busy--; paintPh(); });
      }, Promise.resolve()).then(function () {
        if (xp && k.exp.on && !k.exp.date && !reading && k.photos.length) readExp();
      });
    }
    s.addEventListener('click', function (e) {
      var x = e.target.closest('[data-x]'), b = e.target.closest('[data-b]'), i = e.target.closest('[data-i]');
      if (x) {
        var w = x.getAttribute('data-x');
        if (w === 'on') { k.exp.on = !k.exp.on; paintExp(); if (k.exp.on && !k.exp.date) { if (k.photos.length) readExp(); } }
        else if (w === 'rm') { k.exp.remind = !k.exp.remind; paintExp(); }
      } else if (b) { k.exp.before = b.getAttribute('data-b'); paintExp(); }
      else if (i) {
        var w2 = i.getAttribute('data-i'); readFields();
        if (w2 === 'add') {
          if (!k.fields.length) { var t = tpl(k.f, nm.value.trim()); if (t) { t.forEach(function (l) { k.fields.push({ label: l, value: '', secret: secretLabel(l) }); }); paintFields(); return; } }
          k.fields.push({ label: '', value: '', secret: false }); paintFields(); var ls = fl.querySelectorAll('.wl-lb'); ls[ls.length - 1].focus();
        } else if (w2 === 'rm') { k.fields.splice(+i.closest('.wl-fr').getAttribute('data-r'), 1); paintFields(); }
        else if (w2 === 'sec') { var f = k.fields[+i.closest('.wl-fr').getAttribute('data-r')]; f.secret = !f.secret; paintFields(); }
        else if (w2 === 'ai') {
          var labels = k.fields.map(function (f) { return f.label; }).filter(Boolean); if (!labels.length) labels = tpl(k.f, nm.value.trim()) || [];
          var pr = 'These files are an identity document, card, or a QR code with printed text. Read the printed information and return only JSON: {"fields":[{"label":"...","value":"..."}]}. ' +
            (labels.length ? 'Use exactly these labels when the information is visible: ' + labels.join('; ') + '. ' : '') +
            'Also add other clearly printed numbers (document number, tax code, account number) with a short Vietnamese label. Copy values exactly as printed. Do not guess. Skip anything not visible. Never output passwords.';
          i.disabled = true; i.textContent = T('Đang đọc…', 'Reading…', '読み取り中…');
          askAI(k, add, pr).then(function (r) {
            readFields(); var got2 = (r && r.fields) || [];
            got2.forEach(function (g) {
              if (!g || !g.label || g.value == null || String(g.value) === '') return;
              var ex = k.fields.filter(function (f) { return plain(f.label) === plain(g.label); })[0];
              if (ex) { if (!ex.value) ex.value = String(g.value); } else k.fields.push({ label: String(g.label), value: String(g.value), secret: secretLabel(g.label) });
            });
            paintFields(); SH.toast(got2.length ? T('AI đã điền, anh kiểm tra lại nhé', 'AI filled it in. Please check.', 'AIが入力しました。ご確認ください') : T('AI không đọc được thông tin', 'AI couldn’t read any info', '情報を読み取れません'));
          }).catch(function (er) {
            if (er && er.message === 'cancel') return;
            if (er && er.message === 'nofile') SH.toast(T('Thêm ảnh hoặc PDF để AI đọc', 'Add a photo or PDF for AI to read', 'AIが読み取る写真かPDFを追加してください'));
            else SH.toast(T('Chưa đọc được: ', 'Couldn’t read: ', '読み取れません：') + (er && er.message || ''), 0, true);
          }).then(function () { i.disabled = false; i.textContent = T('AI điền', 'AI fill', 'AIで入力'); });
        }
      }
    });
    if (dt) dt.onchange = function () { k.exp.date = dt.value; paintExp(); };
    if (xc) xc.querySelector('input').oninput = function () { k.exp.days = this.value === '' ? 0 : +this.value; paintExp(); };
    sv.onclick = function () {
      k.name = nm.value.trim(); readFields();
      if (!k.name) { nm.focus(); nm.classList.add('wl-bad'); setTimeout(function () { nm.classList.remove('wl-bad'); }, 900); return; }
      if (!k.photos.length) { SH.toast(T('Thêm ít nhất một ảnh hoặc file', 'Add at least one photo or file', '写真かファイルを1つ以上追加してください')); return; }
      if (xp && k.exp.on && !k.exp.date) { SH.toast(T('Nhập ngày hết hạn hoặc tắt mục này', 'Enter the expiry date or turn it off', '有効期限を入力するかオフにしてください')); return; }
      k.fields = k.fields.filter(function (f) { return f.label || f.value; });
      if (!xp) k.exp = { on: false };
      sv.disabled = true;
      put(k, add, drop).then(function () { return syncCal(k).catch(function (er) { SH.toast(T('Chưa gắn được lịch nhắc. Vào Cài đặt, đăng nhập Google, rồi lưu lại khung này.', 'Reminder not added yet. Sign in to Google in Settings, then save this item again.', 'リマインダーを追加できません。設定でGoogleにログインし、もう一度保存してください。'), 0, true); return 'err'; }); }).then(function (st) {
        if (st === 'ok' || st === 'off') return put(k, [], []).then(function () { if (st === 'ok') SH.toast(T('Đã gắn nhắc vào Google Calendar', 'Reminder added to Google Calendar', 'Googleカレンダーに通知を追加しました')); });
        if (st === 'past') SH.toast(T('Ngày nhắc đã qua nên chưa tạo lịch nhắc', 'The reminder date is past, so no reminder was created', '通知日が過ぎているため、通知は作成されません'));
      }).then(function () { s.close(); if (vv && vv.id === k.id) view(k.id); }).catch(function (e2) { sv.disabled = false; fail(e2); });
    };
    var del = s.querySelector('[data-a=del]');
    if (del) del.onclick = function () { s.close(); askDel(r, function () { if (vv && vv.id === r.id) shutView(); }); };
  }

  /* Đổi vị trí ảnh, file trong khung: giữ rồi kéo (chuột: kéo luôn), các ô khác dồn chỗ theo ngón tay */
  function sortable(box, locked, moved, done) {
    var st = null, tm = 0, d = null, skip = false;
    function cells() { return [].slice.call(box.querySelectorAll('.wl-p[data-n]')); }
    function lift() {
      if (!st) return; var r = st.b.getBoundingClientRect(), g = st.b.cloneNode(true);
      g.className += ' wl-ghost'; g.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;margin:0;width:' + r.width + 'px;height:' + r.height + 'px;left:' + r.left + 'px;top:' + r.top + 'px';
      document.body.appendChild(g); st.b.classList.add('wl-lift'); if (navigator.vibrate) navigator.vibrate(10);
      d = { b: st.b, g: g, dx: st.x - r.left, dy: st.y - r.top, from: cells().indexOf(st.b), x: st.x, y: st.y };
      d.t = setInterval(roll, 16);
    }
    function roll() { // kéo sát mép thì cuộn bảng
      var sc = box.closest('.sh-sheet'), r = sc.getBoundingClientRect(), v = d.y > r.bottom - 60 ? 7 : d.y < r.top + 60 ? -7 : 0;
      if (v) { sc.scrollTop += v; place(); }
    }
    function place() {
      d.g.style.left = d.x - d.dx + 'px'; d.g.style.top = d.y - d.dy + 'px';
      var a = cells(), me = a.indexOf(d.b), to = -1;
      a.forEach(function (c, i) { var r = c.getBoundingClientRect(); if (d.x >= r.left && d.x <= r.right && d.y >= r.top && d.y <= r.bottom) to = i; });
      if (to >= 0 && to !== me) box.insertBefore(d.b, to > me ? a[to].nextSibling : a[to]);
    }
    function down(e, x, y, wait) {
      var b = e.target.closest('.wl-p[data-n]'); skip = false;
      if (!b || d || locked() || e.target.closest('[data-rm]') || cells().length < 2) return;
      st = { b: b, x: x, y: y }; if (wait) tm = setTimeout(lift, 280);
    }
    function move(e, x, y, mouse) {
      if (!d && st && Math.hypot(x - st.x, y - st.y) > 8) { if (mouse) lift(); else { clearTimeout(tm); st = null; } }
      if (d) { e.preventDefault(); d.x = x; d.y = y; place(); }
    }
    function up(ok) {
      clearTimeout(tm); st = null; if (!d) return;
      var c = d, to = cells().indexOf(c.b); d = null; skip = true; clearInterval(c.t); c.g.remove(); c.b.classList.remove('wl-lift');
      if (ok && to >= 0 && to !== c.from) moved(c.from, to);
      done(); // vẽ lại; huỷ giữa chừng thì về chỗ cũ
    }
    box.addEventListener('touchstart', function (e) { if (e.touches.length > 1) return up(false); down(e, e.touches[0].clientX, e.touches[0].clientY, true); }, { passive: true });
    box.addEventListener('touchmove', function (e) { move(e, e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
    box.addEventListener('touchend', function (e) { if (d) e.preventDefault(); up(true); });
    box.addEventListener('touchcancel', function () { up(false); });
    box.addEventListener('mousedown', function (e) {
      if (e.button) return; down(e, e.clientX, e.clientY);
      if (!st) return;
      var mv = function (v) { move(v, v.clientX, v.clientY, true); }, end = function () { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', end); up(true); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', end);
    });
    box.addEventListener('dragstart', function (e) { e.preventDefault(); });
    box.addEventListener('contextmenu', function (e) { if (e.target.closest('.wl-p[data-n]')) e.preventDefault(); });
    box.addEventListener('click', function (e) { if (skip) { skip = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  /* Thêm ảnh, file: Album/Camera, Tệp của máy (PDF, Word, Excel, video...), hoặc chọn từ Kho file của app */
  function pickFrom(fi, fa, got) {
    var s = SH.sheet('<h2>' + T('Thêm vào khung', 'Add to this item', '枠に追加') + '</h2><div class="wl-menu"><button data-p="any">' + svg('img') + T('Tải file từ thiết bị', 'Upload from device', '端末からアップロード') + '</button>' +
      (SH.files ? '<button data-p="store">' + svg('move') + T('Từ Kho file của ứng dụng', 'From the app’s Files', 'アプリのファイルから') + '</button>' : '') + '</div>');
    s.onclick = function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return; s.close(); var w = b.getAttribute('data-p');
      if (w === 'any') fa.click(); else store(got);
    };
  }
  function store(got) {
    SH.files.list().then(function (a) {
      a = a.filter(function (r) { return !(SH.files.own && SH.files.own(r)); });
      var map = {}, sel = [];
      a.forEach(function (r) { map[r.k] = r; });
      var s = SH.sheet('<h2>' + T('Chọn từ Kho file', 'Pick from Files', 'ファイルから選択') + '</h2>' +
        (a.length ? '<div class="wl-pick">' + a.map(function (r) { return '<button data-pk="' + esc(r.k) + '">' + (r.kind === 'img' && r.thumb ? '<span class="kf-p img"><img alt="" src="' + esc(r.thumb) + '"></span>' : SH.files.pic(r)) + '<i></i></button>'; }).join('') + '</div>' +
          '<button class="btnp btn3d wl-wide" data-a="ok" disabled>' + T('Thêm', 'Add', '追加') + '</button>' : '<div class="empty"><b>' + T('Kho file chưa có gì', 'Nothing in Files yet', 'ファイルはありません') + '</b></div>'), { full: true });
      SH.files.fill(s, map);
      var ok = s.querySelector('[data-a=ok]');
      s.onclick = function (e) {
        var b = e.target.closest('[data-pk]');
        if (b) {
          var k = b.getAttribute('data-pk'), i = sel.indexOf(k);
          if (i >= 0) sel.splice(i, 1); else sel.push(k);
          [].forEach.call(s.querySelectorAll('[data-pk]'), function (x) { var j = sel.indexOf(x.getAttribute('data-pk')); x.classList.toggle('on', j >= 0); x.querySelector('i').textContent = j >= 0 ? j + 1 : ''; });
          ok.disabled = !sel.length; ok.textContent = sel.length ? T('Thêm ' + sel.length, 'Add ' + sel.length, sel.length + '件追加') : T('Thêm', 'Add', '追加');
        } else if (e.target === ok) { s.close(); Promise.all(sel.map(function (k) { return SH.files.file(map[k]); })).then(got).catch(fail); }
      };
    }).catch(fail);
  }

  /* ---------- xem khung: vuốt ảnh và file, chia sẻ mục này / tất cả, thông tin có nút sao chép ---------- */
  var vv = null;
  function shutView() { if (!vv) return; Object.keys(vv.url).forEach(function (k) { URL.revokeObjectURL(vv.url[k]); }); vv.el.remove(); vv = null; }
  function quick(id) { getK(id).then(function (r) { if (r && r.fields && r.fields.length) infoSheet(r); }); }
  function infoSheet(r) {
    var s = SH.sheet('<h2>' + esc((r.emo ? r.emo + ' ' : '') + r.name) + '</h2><div class="wl-info">' + r.fields.map(function (f, i) {
      return '<div class="wl-ir" data-r="' + i + '"><span><small>' + esc(f.label) + '</small><b class="' + (f.secret ? 'sec' : '') + '">' + (f.secret ? '••••••••' : esc(f.value)) + '</b></span>' +
        (f.secret ? '<button data-n="eye" aria-label="' + T('Hiện', 'Show', '表示') + '">' + svg('lock') + '</button>' : '') + '<button data-n="copy" aria-label="' + T('Sao chép', 'Copy', 'コピー') + '">' + svg('copy') + '</button></div>';
    }).join('') + '</div>');
    s.onclick = function (e) {
      var b = e.target.closest('[data-n]'); if (!b) return; var row = b.closest('.wl-ir'), f = r.fields[+row.getAttribute('data-r')];
      if (b.getAttribute('data-n') === 'copy') copyText(f.value);
      else { var v = row.querySelector('b'); v.textContent = v.textContent === '••••••••' ? f.value : '••••••••'; }
    };
  }
  function view(id) {
    getK(id).then(function (r) {
      if (!r) return;
      r.fields = r.fields || [];
      shutView(); touch(r).catch(function () { });
      var o = overlay('wl-view', esc((r.emo ? r.emo + ' ' : '') + r.name), '<button class="sc-x" data-a="edit" aria-label="' + T('Sửa', 'Edit', '編集') + '">' + svg('edit') + '</button>');
      var me = vv = { el: o, id: r.id, url: {} }, at = 0, n = r.photos.length, nf = r.photos.filter(isFile).length;
      var pills = (r.fields.length ? '<button class="wl-pill" data-a="info">' + svg('copy') + T('Thông tin', 'Info', '情報') + ' · ' + r.fields.length + '</button>' : '') +
        (r.exp && r.exp.on && r.exp.date ? '<span class="wl-pill ' + (daysTo(r.exp.date) < 0 ? 'bad' : daysTo(r.exp.date) <= 30 ? 'soon' : '') + '">' + (daysTo(r.exp.date) < 0 ? T('Đã hết hạn ', 'Expired ', '期限切れ ') : T('Hết hạn ', 'Expires ', '期限 ')) + fmtD(r.exp.date) + '</span>' : '');
      o.querySelector('.sc-bd').outerHTML = '<div class="wl-st">' + r.photos.map(function (p) {
        return isFile(p) ? '<div class="wl-fs"><div class="wl-fb">' + badge(p) + '</div><b>' + esc(p.name) + '</b><small>' + mbs(p.size || 0) + '</small><button class="pa-sq" data-a="open">' + T('Mở xem', 'Open', '開く') + '</button></div>' : '<div><img alt="" src="' + esc(p.thumb) + '"></div>';
      }).join('') + '</div>' +
        (n > 1 ? '<div class="wl-dots">' + r.photos.map(function () { return '<i></i>'; }).join('') + '</div>' : '') +
        (pills ? '<div class="wl-pills">' + pills + '</div>' : '') +
        '<div class="sc-ft"><div class="pa-bt">' + (n > 1 ? '<button class="pa-sq wl-one" data-a="one">' + svg('share') + T('Mục này', 'This one', 'これだけ') + '</button>' : '') +
        '<button class="btn3d pt-go" data-a="all">' + svg('share') + (n > 1 ? T('Chia sẻ cả ' + n, 'Share all ' + n, n + '件とも共有') : T('Chia sẻ', 'Share', '共有')) + '</button></div></div>';
      var st = o.querySelector('.wl-st'), dots = o.querySelectorAll('.wl-dots i');
      r.photos.forEach(function (p, i) {
        if (isFile(p)) return;
        // Khung vừa đồng bộ từ máy kia: ảnh gốc về sau, trong lúc chờ hiện bản thu nhỏ kèm nhãn "Đang tải"
        function load() {
          blob(p.id).then(function (b) {
            if (vv !== me) return; var sl = st.children[i]; if (!sl) return;
            var lab = sl.querySelector('.wl-ld');
            if (!b) { if (!lab) { sl.style.position = 'relative'; lab = document.createElement('span'); lab.className = 'wl-ld'; lab.textContent = T('Đang tải ảnh gốc từ máy kia…', 'Loading the original from your other device…', '元の画像を他の端末から読み込み中…'); sl.appendChild(lab); document.addEventListener('sh:wallet', function again() { if (vv !== me) return document.removeEventListener('sh:wallet', again); document.removeEventListener('sh:wallet', again); load(); }); } return; }
            if (lab) lab.remove(); sl.firstChild.src = me.url[p.id] = URL.createObjectURL(b);
          });
        }
        load();
      });
      function mark() { [].forEach.call(dots, function (d, i) { d.className = i === at ? 'on' : ''; }); }
      mark();
      var W = st.clientWidth;
      st.onscroll = function () { W = st.clientWidth || W; var i = Math.max(0, Math.min(n - 1, Math.round(st.scrollLeft / W))); if (i !== at) { at = i; mark(); } };
      if (window.ResizeObserver) new ResizeObserver(function () { if (vv === me && st.clientWidth !== W) { W = st.clientWidth; st.scrollLeft = at * W; } }).observe(st);
      st.onclick = function (e) {
        if (e.target.closest('[data-a=open]')) return files(r, r.photos[at]).then(function (a) { if (a[0]) SH.view.open(a[0]); }).catch(fail);
        var im = e.target.closest('img'); if (im) zoom(im.src, (r.emo ? r.emo + ' ' : '') + r.name);
      };
      o.querySelector('.sc-x').onclick = shutView;
      o.querySelector('[data-a=edit]').onclick = function () { getK(r.id).then(function (x) { if (x) edit(x); }); };
      o.querySelector('[data-a=all]').onclick = function () { files(r).then(shareFiles).catch(fail); };
      var one = o.querySelector('[data-a=one]'); if (one) one.onclick = function () { files(r, r.photos[at]).then(shareFiles).catch(fail); };
      var inf = o.querySelector('[data-a=info]'); if (inf) inf.onclick = function () { infoSheet(r); };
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
  function toCanvas(x) {
    if (x && x.getContext) return x;
    var c = document.createElement('canvas'); c.width = x.width; c.height = x.height; c.getContext('2d').drawImage(x, 0, 0); return c;
  }
  function shoot() {
    var cap = SH.docscan && SH.docscan.capture && !SH.noCam ? SH.docscan.capture({ oneShot: true, fmt: askFmt }) : pickImages(); // máy tính không chụp, chọn ảnh từ máy
    cap.then(function (cs) {
      if (!cs || !cs.length) return;
      finish(cs.map(toCanvas), cs.fmt || 'img');
    }).catch(fail);
  }
  /* Chụp hoặc chọn ảnh xong: hỏi lưu file ảnh hay PDF. Chọn loại nào thì màn sửa của app (công cụ như Sửa PDF, có Đũa thần) mở theo loại đó */
  function askFmt() {
    return new Promise(function (res) {
      var done = false, fin = function (f) { if (done) return; done = true; res(f); };
      var s = SH.sheet('<h2>' + T('Lưu file giấy tờ dưới dạng nào?', 'Save the document as?', '書類の保存形式は？') + '</h2><div class="wl-menu">' +
        '<button data-f="img">' + svg('img') + T('File ảnh (JPG)', 'Photo file (JPG)', '画像ファイル（JPG）') + '</button>' +
        '<button data-f="pdf">' + svg('move') + T('File PDF', 'PDF file', 'PDFファイル') + '</button></div>', { onClose: function () { fin(null); } });
      s.onclick = function (e) { var b = e.target.closest('[data-f]'); if (!b) return; fin(b.getAttribute('data-f')); s.close(); };
    });
  }
  // khổ trang PDF: nhận ra thẻ (85,6×54) hoặc A4 theo tỉ lệ, còn lại giữ theo ảnh
  function pageMm(c) {
    var lo = Math.min(c.width, c.height), hi = Math.max(c.width, c.height), r = hi / lo, land = c.width >= c.height, w, h;
    if (Math.abs(r - 1.586) < 0.1) { w = 85.6; h = 54; } else if (Math.abs(r - 1.414) < 0.08) { w = 297; h = 210; } else { w = hi * 25.4 / 200; h = lo * 25.4 / 200; }
    return land ? [w, h] : [h, w];
  }
  function finish(outs, fmt) {
    if (fmt === 'img') return Promise.all(outs.map(function (c) { return encode(c, c.width, c.height); })).then(choose);
    var list = outs.map(function (c) {
      var mm = pageMm(c), pw = mm[0] * 72 / 25.4, ph = mm[1] * 72 / 25.4;
      return { w: pw, h: ph, imgs: [{ c: c, m: [pw, 0, 0, ph, 0, 0] }] };
    });
    return SH.docscan.makePdf(list, { max: 1700, q: 0.75 }).then(function (bytes) {
      var day = new Date().toISOString().slice(0, 10);
      var f = new File([bytes], 'Giay-to-' + day + '.pdf', { type: 'application/pdf' });
      choose([{ id: 'w' + uid(), file: true, name: f.name, type: f.type, size: f.size, blob: f }]);
    });
  }
  function pickImages() { // dự phòng khi không có camera tài liệu: chọn ảnh từ máy
    return new Promise(function (res) {
      var fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.setAttribute('capture', 'environment');
      fi.onchange = function () { var fs = [].slice.call(fi.files); Promise.all(fs.map(function (f) { return createImageBitmap ? createImageBitmap(f) : null; })).then(res); };
      fi.click();
    });
  }
  function choose(shots) {
    var s = SH.sheet('<h2>' + (shots[0] && shots[0].file ? T('Lưu file PDF vào đâu?', 'Save the PDF to?', 'PDFの保存先は？') : T('Lưu ' + shots.length + ' ảnh vào đâu?', 'Save ' + shots.length + ' photo(s) to?', shots.length + '枚をどこに保存しますか？')) + '</h2><div class="wl-menu">' +
      '<button data-d="w">' + svg('plus') + T('Ví giấy tờ: đặt tên khung và icon', 'Wallet: name a frame and icon', 'ウォレット：枠の名前とアイコン') + '</button>' +
      '<button data-d="f">' + svg('img') + T('Kho file của ứng dụng', 'The app’s Files', 'アプリのファイル') + '</button></div>');
    s.onclick = function (e) {
      var b = e.target.closest('[data-d]'); if (!b) return; s.close();
      if (b.getAttribute('data-d') === 'f') saveFiles(shots); else toWallet(shots);
    };
  }
  function saveFiles(shots) {
    var day = new Date().toISOString().slice(0, 10);
    var fs = shots.map(function (x, i) { return x.file ? new File([x.blob], x.name, { type: x.type }) : new File([x.blob], 'Giay-to-' + day + '-' + (i + 1) + '.jpg', { type: 'image/jpeg' }); });
    SH.files.add(fs).then(function () { SH.toast(T('Đã lưu vào Kho file', 'Saved to Files', 'ファイルに保存しました')); }).catch(fail);
  }
  function toWallet(shots, fid) {
    var f = fid || 'id', emo = '';
    var s = SH.sheet('<h2>' + T('Lưu vào Ví giấy tờ', 'Save to Wallet', 'ウォレットに保存') + '</h2>' +
      '<div class="wl-fchips">' + FOLD.map(function (x) { return '<button data-fc="' + x.id + '"' + (x.id === f ? ' class="on"' : '') + '>' + esc(fname(x)) + '</button>'; }).join('') + '</div>' +
      '<div class="wl-ed" style="margin-top:12px"><span class="wl-emo"><span class="off">＋</span></span><input class="sh-in wl-nm" maxlength="40" placeholder="' + T('Tên khung, ví dụ CCCD', 'Name, e.g. ID card', '名前（例：運転免許証）') + '"></div>' +
      '<div class="wl-emos">' + EMO.map(function (e) { return '<button data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="wl-ph">' + shots.map(function (x) { return x.file ? '<div class="wl-p wl-pf"><small>' + esc(x.name) + '</small></div>' : '<div class="wl-p"><img alt="" src="' + esc(x.thumb) + '"></div>'; }).join('') + '</div>' +
      '<div class="wl-act"><button class="btnp btn3d" data-a="save">' + T('Lưu', 'Save', '保存') + '</button></div>', { full: true });
    var nm = s.querySelector('.wl-nm'), show = s.querySelector('.wl-emo span');
    s.onclick = function (e) {
      var fc = e.target.closest('[data-fc]'), em = e.target.closest('[data-e]');
      if (fc) { f = fc.getAttribute('data-fc'); [].forEach.call(s.querySelectorAll('[data-fc]'), function (x) { x.classList.toggle('on', x === fc); }); return; }
      if (em) { emo = emo === em.getAttribute('data-e') ? '' : em.getAttribute('data-e'); show.textContent = emo || '＋'; show.classList.toggle('off', !emo); [].forEach.call(s.querySelectorAll('[data-e]'), function (x) { x.classList.toggle('on', x.getAttribute('data-e') === emo); }); return; }
      if (e.target.closest('[data-a=save]')) {
        var name = nm.value.trim();
        if (!name) { nm.focus(); nm.classList.add('wl-bad'); setTimeout(function () { nm.classList.remove('wl-bad'); }, 900); return; }
        var k = { id: 'k' + uid(), f: f, name: name, emo: emo, ord: Date.now(), created: Date.now(), used: 0, photos: shots.map(function (x) { return x.file ? { id: x.id, name: x.name, type: x.type, size: x.size, kind: x.kind || 'pdf' } : { id: x.id, w: x.w, h: x.h, thumb: x.thumb }; }) };
        put(k, shots.map(function (x) { return { id: x.id, blob: x.blob }; }), []).then(function () { s.close(); SH.toast(T('Đã lưu vào Ví', 'Saved to Wallet', 'ウォレットに保存しました')); }).catch(fail);
      }
    };
  }

  // Bản máy tính (desktop/wallet.js) dùng lại dữ liệu và các hộp thoại của bản điện thoại
  function reorderTo(id, before) {
    return list().then(function (all) {
      var m = all.filter(function (x) { return x.id === id; })[0]; if (!m) return;
      var a = all.filter(function (x) { return x.f === m.f && x.id !== id; }), at = before ? a.map(function (x) { return x.id; }).indexOf(before) : a.length; if (at < 0) at = a.length;
      a.splice(at, 0, m);
      var base = Math.min.apply(null, a.map(function (x) { return x.ord; }));
      return Promise.all(a.map(function (x, i) { x.ord = base + i; return put(x); }));
    }).catch(fail);
  }
  function moveTo(r, fid) { if (r.f === fid) return Promise.resolve(); r.f = fid; r.ord = Date.now(); return put(r).catch(fail); }
  function filesToShots(fs) {   // file kéo thả từ máy tính: ảnh thu gọn như bản điện thoại, file khác giữ nguyên
    return Promise.all([].slice.call(fs).map(function (f) {
      if (/^image\//.test(f.type)) return shrink(f).then(function (x) { return x; }, function () { return null; });
      return Promise.resolve({ id: 'w' + uid(), file: true, name: f.name, type: f.type || '', size: f.size, blob: f, kind: SH.files ? SH.files.kindOf(f.name, f.type) : 'oth' });
    })).then(function (a) { return a.filter(Boolean); });
  }
  /* Đồng bộ giữa các máy của chính mình (link/link.js): khung đi theo nhóm 'w', ảnh gốc đi theo mã 'wal:<id>'.
   * Giờ mở gần nhất ('used') là của riêng từng máy nên không đi theo; khi nhận khung mới thì giữ giá trị cũ ở máy này. */
  var SYNC = {
    frames: function () { return tx('readonly', function (k) { return k.getAll(); }).then(function (a) { return (a || []).map(function (r) { var o = JSON.parse(JSON.stringify(r)); delete o.used; return o; }); }); },
    put: function (r) { return tx('readwrite', function (k) { var q = k.get(r.id); q.onsuccess = function () { var o = JSON.parse(JSON.stringify(r)); if (q.result && q.result.used) o.used = q.result.used; k.put(o); }; }).then(function () { changed('sync'); }); },
    // Xoá khung ở máy khác: bỏ cả ảnh của nó. Lịch nhắc Google do máy đã xoá lo, máy này không đụng tới
    drop: function (id) { return tx('readwrite', function (k, b) { var q = k.get(id); q.onsuccess = function () { (q.result ? q.result.photos || [] : []).forEach(function (p) { b.delete(p.id); }); k.delete(id); }; }).then(function () { changed('sync'); }); },
    keys: function () { return tx('readonly', function (k, b) { return b.getAllKeys(); }).then(function (a) { return a || []; }); },
    blob: function (id) { return blob(id); },
    putBlob: function (id, bl) { return tx('readwrite', function (k, b) { b.put({ id: id, blob: bl }); }).then(function () { changed('sync'); }); }
  };
  SH.wallet = { zoom: zoom, info: infoSheet, bookIcon: BOOK, guard: guard, locked: function () { var K = SH.walletLock; return !!(K && K.has() && !open_ok); }, options: options, sync: SYNC, restoreAll: function (frames, blobs) { return tx('readwrite', function (k, b) { frames.forEach(function (f) { k.put(f); }); blobs.forEach(function (x) { b.put(x); }); }).then(changed); }, open: open, list: list, kit: { list: list, getK: getK, blob: blob, put: put, touch: touch, removeK: removeK, edit: edit, move: move, moveTo: moveTo, askDel: askDel, files: files, shareFiles: shareFiles, toWallet: toWallet, filesToShots: filesToShots, reorderTo: reorderTo, FOLD: FOLD, fname: fname, fold: fold, isFile: isFile, badge: badge, mbs: mbs, fmtD: fmtD, daysTo: daysTo, hasExp: hasExp, svg: svg, copyText: copyText, secretLabel: secretLabel, fail: fail }, count: function () { return tx('readonly', function (k) { return k.count(); }); }, FOLDERS: FOLD, art: function (id) { return ART[id]; } };
})();
