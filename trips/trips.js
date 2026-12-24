/* SalesHub - Cong tac (business trips): itinerary timeline, expenses, icon editor.
   Self-contained module. Data is kept on this device (localStorage + IndexedDB for receipt files).
   Optional hooks other modules may provide: SalesHub.ai.extractItinerary(file), SalesHub.gcal.upsertEvent(item, trip),
   SalesHub.contacts.pick(). No keys or customer data live in this file. */
(function () {
  'use strict';
  var DEMO = location.hash.indexOf('trips/demo') >= 0;
  var KEY = DEMO ? 'sh.trips.demo' : 'sh.trips.v1';
  var KC = { flight: '#D9362B', move: '#B07A12', hotel: '#7B4FC9', meet: '#1C9A5B', meal: '#E0701A', other: '#0E93A3' };
  var DAYC = ['#E8392B', '#1A6FD6', '#0F8B7B', '#C27A00', '#6B4FBB', '#D6336C'];
  var DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  var KINDS0 = [{ k: 'flight', e: '✈️', n: 'Bay' }, { k: 'move', e: '🚗', n: 'Di chuyển' }, { k: 'hotel', e: '🏨', n: 'Khách sạn' },
    { k: 'meet', e: '🤝', n: 'Gặp khách' }, { k: 'meal', e: '🍽️', n: 'Ăn uống' }, { k: 'other', e: '📌', n: 'Khác' }];
  var CATS0 = [{ k: 'meal', e: '🍜', n: 'Ăn uống' }, { k: 'taxi', e: '🚕', n: 'Taxi' }, { k: 'hotel', e: '🏨', n: 'Khách sạn' },
    { k: 'fly', e: '✈️', n: 'Vé bay' }, { k: 'gift', e: '🎁', n: 'Quà tặng' }, { k: 'park', e: '🅿️', n: 'Gửi xe' },
    { k: 'tel', e: '📱', n: 'Điện thoại' }, { k: 'visa', e: '🛂', n: 'Visa' }, { k: 'print', e: '🖨️', n: 'In ấn' }, { k: 'other', e: '🧾', n: 'Khác' }];
  var SVG = {
    sch: '<svg viewBox="0 0 24 24"><path d="M8 2v4M16 2v4M3 9h18"/><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M12 13v3l2 1"/></svg>',
    exp: '<svg viewBox="0 0 24 24"><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 13.5h.01"/></svg>',
    clip: '<svg viewBox="0 0 24 24"><path d="m21.4 11.6-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/></svg>'
  };
  var S, R = { trip: null, mode: 'sch', near: false, selDay: null, open: {}, flt: { co: true, me: true }, stat: { scope: 'all', year: new Date().getFullYear(), month: new Date().getMonth() + 1, sort: 'desc' } };
  var view, saved = null, active = false, sheetEl = null;

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function pd(s) { var a = s.split('-'); return new Date(+a[0], a[1] - 1, +a[2]); }
  function addD(s, n) { var d = pd(s); d.setDate(d.getDate() + n); return ymd(d); }
  function diff(a, b) { return Math.round((pd(b) - pd(a)) / 864e5); }
  function dl(s) { var d = pd(s); return DOW[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1); }
  function dm(s) { var d = pd(s); return d.getDate() + '/' + (d.getMonth() + 1); }
  function today() { return ymd(new Date()); }
  function days(t) { var n = Math.min(31, diff(t.start, t.end) + 1), a = []; for (var i = 0; i < n; i++) a.push(addD(t.start, i)); return a; }
  // Ngày của chuyến + ngày có chi phí nằm ngoài khoảng (sau khi rút ngắn chuyến): khoản đã nhập không bao giờ bị ẩn
  function xdays(t) { return days(t).concat(expsOf(t.id).map(function (e) { return e.date; })).filter(function (d, i, l) { return d && l.indexOf(d) === i; }).sort(); }
  function tmin(s) { if (!s) return null; var a = s.split(':'); return +a[0] * 60 + +a[1]; }
  function frac(s) { var m = tmin(s); if (m == null) m = 540; return Math.max(0, Math.min(1, (m / 60 - 6) / 16)); }
  function toast(m, ms) { var t = document.createElement('div'); t.className = 'tr-toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 2600); }
  function fmt(a, c) {
    a = +a || 0;
    if (c === 'JPY') return '¥' + Math.round(a).toLocaleString('ja-JP');
    if (c === 'USD') return '$' + a.toLocaleString('en-US', { maximumFractionDigits: 2 });
    return a >= 1000 ? (a / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'K' : Math.round(a) + 'đ';
  }
  function sumStr(list) {
    var m = {}; list.forEach(function (e) { m[e.cur] = (m[e.cur] || 0) + (+e.amount || 0); });
    var o = ['VND', 'JPY', 'USD'].filter(function (c) { return m[c]; }).map(function (c) { return fmt(m[c], c); });
    return o.length ? o.join(' · ') : '0đ';
  }
  function kinds() { return S.icons.kinds; }
  function cats() { return S.icons.cats; }
  function kindOf(k) { return kinds().filter(function (x) { return x.k === k; })[0] || kinds()[kinds().length - 1]; }
  function catOf(k) { return cats().filter(function (x) { return x.k === k; })[0] || cats()[cats().length - 1]; }
  function trip(id) { return S.trips.filter(function (t) { return t.id === id; })[0]; }
  function itemsOf(id) { return S.items.filter(function (i) { return i.tripId === id; }).sort(function (a, b) { return (a.date + (a.start || '')) < (b.date + (b.start || '')) ? -1 : 1; }); }
  // Lịch trình của chuyến + sự kiện của Lịch đã gắn vào chuyến
  function allOf(id) {
    var M = window.SalesHub.meet;
    return itemsOf(id).concat(M.ofTrip(id).map(function (e) { return { id: e.id, tripId: id, ev: true, kind: M.people(e).length ? 'meet' : 'other', title: e.title, date: e.date, start: e.start, end: e.end, loc: e.loc, mom: e.mom, note: e.note }; }))
      .sort(function (a, b) { return (a.date + (a.start || '')) < (b.date + (b.start || '')) ? -1 : 1; });
  }
  function expsOf(id) { return S.exps.filter(function (e) { return e.tripId === id; }); }
  function state(t) { var d = today(); return d < t.start ? 'future' : d > t.end ? 'past' : 'live'; }
  function endOf(i) { return new Date(i.date + 'T' + (i.end || i.start || '23:59') + ':00'); }
  function isDone(i, now) { return endOf(i) < now; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function load() {
    try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
    S = S || { trips: [], items: [], exps: [], icons: null, rt: false };
    S.icons = S.icons || { kinds: KINDS0.slice(), cats: CATS0.slice() };
    if (DEMO && !S.trips.length) seed();
  }
  function seed() {
    var t0 = addD(today(), -1), id = 'demo';
    S.trips.push({ id: id, name: 'Khảo sát nhà máy A HN–HCM', start: t0, end: addD(t0, 3) });
    var T = function (n) { return addD(t0, n); };
    [[0, 'flight', 'VN 220 SGN → HAN', '06:30', '08:40', ''], [0, 'hotel', 'Nhận phòng khách sạn', '10:00', '10:30', 'Hà Nội'],
      [1, 'meet', 'Họp Packaging Co.', '09:30', '11:00', 'KCN Thăng Long'], [1, 'meal', 'Ăn trưa cùng khách', '12:00', '13:00', ''],
      [1, 'meet', 'Khảo sát nhà máy A', '15:00', '17:00', 'Hải Phòng'], [2, 'move', 'Di chuyển HAN → SGN', '08:00', '10:15', ''],
      [2, 'meet', 'Demo cho Minh Phát', '14:30', '16:00', 'Q.7, TP.HCM'], [3, 'meet', 'Ký biên bản', '10:00', '11:00', 'Q.1, TP.HCM']
    ].forEach(function (r) { S.items.push({ id: uid(), tripId: id, date: T(r[0]), kind: r[1], title: r[2], start: r[3], end: r[4], loc: r[5], gcal: false }); });
    [[0, 'taxi', 650000, 'co'], [0, 'meal', 180000, 'me'], [1, 'meal', 2300000, 'co'], [1, 'gift', 1850000, 'co'], [1, 'taxi', 420000, 'co'], [1, 'park', 60000, 'me'],
      [2, 'fly', 12400000, 'co'], [2, 'meal', 350000, 'me']].forEach(function (r, i) {
      S.exps.push({ id: uid(), tripId: id, date: T(r[0]), cat: r[1], amount: r[2], cur: 'VND', payer: r[3], note: '', att: [], ts: i });
    });
  }

  /* ---------- IndexedDB for receipt files ---------- */
  function idb() { return new Promise(function (ok, no) { var r = indexedDB.open('sh-trips', 1); r.onupgradeneeded = function () { r.result.createObjectStore('f'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = no; }); }
  function fput(id, b) { return idb().then(function (db) { return new Promise(function (ok) { var t = db.transaction('f', 'readwrite'); t.objectStore('f').put(b, id); t.oncomplete = ok; t.onerror = ok; }); }).catch(function () { }); }
  function fget(id) { return idb().then(function (db) { return new Promise(function (ok) { var q = db.transaction('f').objectStore('f').get(id); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ok(null); }; }); }).catch(function () { return null; }); }
  function fdel(id) { return idb().then(function (db) { db.transaction('f', 'readwrite').objectStore('f').delete(id); }).catch(function () { }); }

  /* ---------- sheets ---------- */
  function closeMenu() { var m = $('#trMenu'); if (m) m.remove(); }
  function closeSheet() { closeMenu(); if (sheetEl) { sheetEl.remove(); sheetEl = null; } }
  function sheet(html, mid) {
    closeSheet();
    var o = document.createElement('div'); o.className = 'tr-ov' + (mid ? ' mid' : '');
    o.innerHTML = '<div class="tr-sh' + (mid ? ' mid' : '') + '"><div class="grab"></div>' + html + '</div>';
    o.addEventListener('click', function (e) { if (e.target === o) closeSheet(); });
    document.body.appendChild(o); sheetEl = o; return $('.tr-sh', o);
  }

  /* ---------- main render ---------- */
  function liveNow(t) { return state(t) === 'live'; }
  function render() {
    if (!active) return;
    var t = R.trip && trip(R.trip);
    if (R.trip && !t) { R.trip = null; }
    var fbtn = $('#trFilter'); if (fbtn) fbtn.style.display = t ? 'none' : '';
    var gear = $('#hTrSet'); if (gear) { gear.hidden = false; gear.onclick = gearMenu; }
    renderMode(t);
    view.innerHTML = '<div class="tr-wrap">' + (t ? detailHTML(t) : listHTML()) + '</div>' + (t ? '' : '<div class="tr-bar"><button class="btn3d tr-b1" data-a="newtrip">＋ Tạo công tác</button><button class="tr-b2" data-a="recv">＋ Nạp Data</button></div>');
    afterRender(t);
  }
  function renderMode(t) {
    var m = $('#trMode'); if (!m) return;
    if (!t) { m.innerHTML = ''; m.style.display = 'none'; return; }
    m.style.display = '';
    var live = liveNow(t), its = allOf(t.id), ex = expsOf(t.id), nm = its.filter(function (i) { return i.kind === 'meet'; }).length;
    m.innerHTML = '<button class="tr-mb ' + (R.mode === 'sch' ? 'on' : '') + '" data-m="sch">' + SVG.sch + '<div><b>Lịch trình</b><span>' + its.length + ' mục' + (nm ? ' · ' + nm + ' buổi gặp' : '') + '</span></div>' +
      (live ? '<span class="tr-rt ' + (S.rt ? 'on' : '') + '" data-rt="1" role="switch" aria-checked="' + !!S.rt + '"></span>' : '') + '</button>' +
      '<button class="tr-mb ' + (R.mode === 'exp' ? 'on' : '') + '" data-m="exp">' + SVG.exp + '<div><b>Chi phí</b><span>' + esc(sumStr(ex)) + '</span></div></button>';
  }
  function inScopeDay(d) {
    var q = R.stat;
    if (q.scope === 'all') return true;
    if (q.scope === 'year') return d.slice(0, 4) === String(q.year);
    return d.slice(0, 7) === String(q.year) + '-' + pad(q.month);
  }
  function inScopeTrip(t) { return days(t).some(inScopeDay); }
  function scopeLabel() {
    var q = R.stat;
    if (q.scope === 'all') return 'Tất cả chuyến';
    if (q.scope === 'year') return 'Năm ' + q.year;
    return 'Tháng ' + pad(q.month) + '/' + q.year;
  }
  function vnd(list) { var v = 0; list.forEach(function (e) { if (e.cur === 'VND') v += +e.amount || 0; }); return v; }
  function mv(v) { return (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }); }
  // ---- Màn danh sách: thẻ vé cho chuyến đáng chú ý nhất, dải số liệu, các chuyến còn lại ----
  var CITY = { HAN: ['Hà Nội', 'ha ?noi|noi bai|hn'], SGN: ['TP. HCM', 'ho chi minh|tp\\.? ?hcmc?|hcmc?|sai ?gon|tan son nhat'], DAD: ['Đà Nẵng', 'da ?nang'], HPH: ['Hải Phòng', 'hai ?phong|cat bi'],
    VII: ['Vinh', 'vinh|nghe an'], VCA: ['Cần Thơ', 'can tho'], HUI: ['Huế', 'hue|phu bai'], CXR: ['Nha Trang', 'nha trang|cam ranh'], DLI: ['Đà Lạt', 'da lat|lien khuong'], PQC: ['Phú Quốc', 'phu quoc'],
    THD: ['Thanh Hóa', 'thanh hoa|tho xuan'], UIH: ['Quy Nhơn', 'quy nhon|phu cat'], BMV: ['Buôn Ma Thuột', 'buon ma thuot'], PXU: ['Pleiku', 'pleiku'], VDH: ['Đồng Hới', 'dong hoi'], VDO: ['Vân Đồn', 'van don'],
    VCL: ['Chu Lai', 'chu lai'], TBB: ['Tuy Hòa', 'tuy hoa'], DIN: ['Điện Biên', 'dien bien'], VCS: ['Côn Đảo', 'con dao'], VKG: ['Rạch Giá', 'rach gia'], CAH: ['Cà Mau', 'ca mau'],
    NRT: ['Tokyo', 'narita'], HND: ['Tokyo', 'haneda'], KIX: ['Osaka', 'osaka|kansai'], NGO: ['Nagoya', 'nagoya'], FUK: ['Fukuoka', 'fukuoka'], BKK: ['Bangkok', 'bangkok'], SIN: ['Singapore', 'singapore'], ICN: ['Seoul', 'seoul|incheon'], TPE: ['Đài Bắc', 'taipei'], HKG: ['Hong Kong', 'hong ?kong'] };
  var PLANE = '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>';
  function plain(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'); }
  var FNO = /\b(VN|VJ|QH|VU|BL|NH|JL|KE|OZ|SQ|TG|FD|AK|CX|CI|BR|MU|CZ|CA|EK|QR|TK|HX|UO|TR|MM|GK|7C|LJ|TW) ?(\d{2,4})\b/i;
  // Một mục "Bay" -> { from, to, no }: đọc từ tiêu đề rồi địa điểm, theo thứ tự xuất hiện
  function leg(i) {
    var raw = plain((i.title || '') + ' · ' + (i.loc || '')), low = raw.toLowerCase(), hit = [];
    Object.keys(CITY).forEach(function (c) {
      var a = new RegExp('\\b' + c + '\\b').exec(raw), b = new RegExp('\\b(?:' + CITY[c][1] + ')\\b').exec(low);
      if (a) hit.push({ c: c, at: a.index }); if (b) hit.push({ c: c, at: b.index });
    });
    hit.sort(function (a, b) { return a.at - b.at; });
    var one = hit[0], two = one && hit.filter(function (h) { return CITY[h.c][0] !== CITY[one.c][0]; })[0], n = FNO.exec(raw);
    // Chỉ có một tên: đó là nơi đến (vd "Bay về HN"), nơi đi suy ra từ chặng kề bên
    return { from: two ? one.c : null, to: two ? two.c : one ? one.c : null, no: n ? (n[1] + n[2]).toUpperCase() : '', date: i.date, start: i.start || '' };
  }
  function legs(its) {
    var a = its.filter(function (i) { return i.kind === 'flight'; }).sort(function (x, y) { return (x.date + (x.start || '')) < (y.date + (y.start || '')) ? -1 : 1; }).map(leg);
    a.forEach(function (l, k) {
      if (l.from || !l.to) return;
      var prev = a[k - 1], next = a[k + 1];
      if (prev && prev.to && prev.to !== l.to) l.from = prev.to;
      else if (next && next.from && next.from !== l.to && next.to !== l.to) l.from = next.to;
    });
    return a.filter(function (l) { return l.from && l.to; });
  }
  function when(l) { return dl(l.date) + (l.start ? ' · ' + l.start : ''); }
  function end(c, right) { return '<span class="ta-end' + (right ? ' r' : '') + '"><b>' + c + '</b><i>' + CITY[c][0] + '</i></span>'; }
  function line(no, back) { return '<span class="ta-leg' + (back ? ' back' : '') + '">' + (no ? '<em>' + no + '</em>' : '') + '<span class="ta-fly">' + PLANE + '</span></span>'; }
  // Vẽ lộ trình: khứ hồi gộp một vé hai đường; một chiều một đường; nhiều chặng thì mỗi chặng một hàng
  function routeHTML(a) {
    var go = a[0], back = a[1];
    if (a.length === 1) return '<span class="ta-route">' + end(go.from) + '<span class="ta-mid">' + line(go.no) + '</span>' + end(go.to, true) + '</span><span class="ta-times"><span>Đi ' + when(go) + '</span></span>';
    if (a.length === 2 && back.from === go.to && back.to === go.from) {
      return '<span class="ta-route">' + end(go.from) + '<span class="ta-mid">' + line(go.no) + line(back.no, true) + '</span>' + end(go.to, true) + '</span>' +
        '<span class="ta-times"><span>Đi ' + when(go) + '</span><span>Về ' + when(back) + '</span></span>';
    }
    return '<span class="ta-legs">' + a.slice(0, 5).map(function (l) {
      return '<span><b>' + l.from + ' → ' + l.to + '</b><em>' + l.no + '</em><i>' + when(l) + '</i></span>';
    }).join('') + '</span>';
  }
  function destName(t) { return String(t.name || '').replace(/\s*[·–-]\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?(\s*[–-]\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?)?\s*$/, '') || t.name; }
  function span(t) {
    var y = +t.end.slice(0, 4), tail = y === new Date().getFullYear() ? '' : '/' + y;
    return (t.start === t.end ? dm(t.start) : dm(t.start) + ' – ' + dm(t.end)) + tail;
  }
  function kvnd(v) { return Math.round(v / 1000).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function swRow(t, cls, inner) {
    return '<div class="tr-sw ' + cls + '"><div class="tr-act"><button class="sh" data-a="share" data-id="' + t.id + '">Chia sẻ</button><button class="rm" data-a="deltrip" data-id="' + t.id + '">Xoá</button></div><button class="tr-trip" data-a="opentrip" data-id="' + t.id + '">' + inner + '</button></div>';
  }
  function heroHTML(t) {
    var st = state(t), now = today(), n = diff(t.start, t.end) + 1, its = allOf(t.id), a = legs(its), name = destName(t);
    var ago = diff(t.end, now);
    var pill = st === 'live' ? 'Ngày ' + (diff(t.start, now) + 1) + '/' + n : st === 'future' ? (diff(now, t.start) === 1 ? 'Ngày mai' : 'Còn ' + diff(now, t.start) + ' ngày') : (ago === 1 ? 'Hôm qua' : ago + ' ngày trước');
    var label = st === 'live' ? 'Đang công tác' : st === 'future' ? 'Chuyến sắp tới' : 'Chuyến gần nhất';
    var isCity = a.length && new RegExp('^(?:' + CITY[a[0].to][1] + ')$').test(plain(name).toLowerCase());
    var body = a.length ? routeHTML(a) + (isCity ? '' : '<span class="ta-sub">' + esc(name) + '</span>')
      : '<span class="ta-dest' + (name.length > 14 ? ' long' : '') + '">' + esc(name) + '</span><span class="ta-sub">' + dl(t.start) + (n > 1 ? ' – ' + dl(t.end) : '') + '</span>';
    return swRow(t, 'ta-hero ' + st, '<span class="ta-top"><span class="ta-head"><span class="ta-pill">' + pill + '</span><em>' + label + '</em></span>' + body + '</span>' +
      '<span class="ta-cut"></span><span class="ta-bot"><span><small>Thời gian</small><b>' + span(t) + '</b></span><span><small>Số ngày</small><b>' + n + ' ngày</b></span><span><small>Sự kiện</small><b>' + its.length + ' mục</b></span></span>');
  }
  function rowHTML(t, payer) {
    var st = state(t), n = diff(t.start, t.end) + 1;
    var cost = vnd(expsOf(t.id).filter(function (e) { return e.payer === payer; }));
    return swRow(t, 'ta-row', '<span class="ta-day"><b>' + pd(t.start).getDate() + '</b><small>THG ' + (pd(t.start).getMonth() + 1) + '</small></span>' +
      '<span class="ta-t"><b>' + esc(destName(t)) + '</b><span>' + n + ' ngày · ' + span(t) + '</span></span>' +
      (st === 'live' ? '<span class="tr-play" title="Đang diễn ra" aria-label="Đang diễn ra"><svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg></span>' : '<span class="ta-c"><b>' + kvnd(cost) + '</b><small>K.VND</small></span>'));
  }
  function statsHTML() {
    var pf = R.stat.payer || '', now = today(), dayN = 0;
    var trips = S.trips.filter(inScopeTrip).filter(function (t) { return !pf || expsOf(t.id).some(function (e) { return e.payer === pf && inScopeDay(e.date); }); });
    trips.forEach(function (t) { dayN += days(t).filter(inScopeDay).length; });
    var exps = S.exps.filter(function (e) { return inScopeDay(e.date) && trips.some(function (t) { return t.id === e.tripId; }); });
    function money(p, label) {
      var v = mv(vnd(exps.filter(function (e) { return e.payer === p; }))).replace(',', '.');
      return '<div class="tr-tile ' + p + (pf === p ? ' sel' : pf ? ' dim' : '') + '" data-a="payer" data-p="' + p + '" role="button" aria-pressed="' + (pf === p) + '"><b>' + v + '</b><small>' + label + ' · M</small></div>';
    }
    var tiles = '<div class="tr-stats"><div class="tr-tile"><b>' + trips.length + '</b><small>Chuyến</small></div><div class="tr-tile"><b>' + dayN + '</b><small>Ngày CT</small></div>' + money('co', 'Công ty') + money('me', 'Cá nhân') + '</div>';
    function byStart(x, y) { return x.start < y.start ? -1 : x.start > y.start ? 1 : 0; }
    var upcoming = trips.filter(function (t) { return t.end >= now; }).sort(byStart);
    var past = trips.filter(function (t) { return t.end < now; }).sort(byStart);
    // Điểm nhấn: chuyến đang đi, rồi chuyến sắp tới gần nhất; không có thì chuyến vừa đi gần đây nhất
    var hero = upcoming[0] || past.reduce(function (m, t) { return !m || t.end > m.end ? t : m; }, null);
    upcoming = upcoming.filter(function (t) { return t !== hero; });
    past = past.filter(function (t) { return t !== hero; });
    if (R.stat.sort === 'desc') past.reverse();
    var scope = (R.stat.scope === 'all' ? '' : scopeLabel()) + (pf ? (R.stat.scope === 'all' ? '' : ' · ') + (pf === 'co' ? 'Công ty' : 'Cá nhân') : '');
    var sortBtn = '<button class="tr-sortb" data-a="sort" aria-label="Đổi thứ tự" title="Đổi thứ tự"><svg viewBox="0 0 24 24"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg></button>';
    function section(title, list, btn) {
      return list.length ? '<div class="tr-lb ta-sec"><span>' + title + '</span>' + (btn || '') + '</div>' + list.map(function (t) { return rowHTML(t, pf || 'co'); }).join('') : '';
    }
    var top = (scope ? '<div class="tr-lb ta-scope"><span>' + esc(scope) + '</span></div>' : '') + (hero ? heroHTML(hero) : '') + tiles;
    var rest = trips.length ? section('Sắp tới', upcoming) + section('Đã đi', past, past.length > 1 ? sortBtn : '') : '<div class="tr-empty">Không có chuyến công tác trong kỳ này.</div>';
    return '<div class="ta"><div>' + top + '</div><div>' + rest + '</div></div>';
  }
  function listHTML() {
    if (!S.trips.length) return '<div class="tr-empty">Chưa có chuyến công tác nào.<br>Nhấn “Tạo công tác” để tạo, hoặc “Nạp Data” để nhận lịch trình từ đồng nghiệp.</div>';
    return statsHTML();
  }
  function openPicker() {
    var cur = new Date().getFullYear(), ys = {}; ys[cur] = 1;
    S.trips.forEach(function (t) { ys[+t.start.slice(0, 4)] = 1; ys[+t.end.slice(0, 4)] = 1; });
    var years = Object.keys(ys).map(Number).sort(function (a, b) { return a - b; });
    var q = JSON.parse(JSON.stringify(R.stat));
    function draw() {
      var s = sheet('<h2>Chọn thời gian thống kê</h2>' +
        '<button class="tr-opt ' + (q.scope === 'all' ? 'pri' : '') + '" data-p="all" style="grid-template-columns:1fr;justify-items:center"><b>Tất cả chuyến</b></button>' +
        '<div class="tr-lb" style="margin-top:14px">Năm · vuốt để chọn</div><div class="tr-strip">' + years.map(function (y) {
          return '<button data-y="' + y + '" class="' + (q.scope !== 'all' && q.year === y ? 'on' : '') + '">' + y + '</button>';
        }).join('') + '</div>' +
        '<div class="tr-lb" style="margin-top:14px">Tháng trong năm ' + q.year + ' · vuốt để chọn</div><div class="tr-strip">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (m) {
          var has = S.trips.some(function (t) { return t.start.slice(0, 7) === q.year + '-' + pad(m) || t.end.slice(0, 7) === q.year + '-' + pad(m); });
          return '<button data-mo="' + m + '" class="' + (q.scope === 'month' && q.month === m ? 'on' : '') + (has ? '' : ' dis') + '">T' + m + '</button>';
        }).join('') + '</div>' +
        '<div class="tr-save"><button class="tr-btn" id="pk-ok">Xem thống kê</button></div>');
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.p) { q.scope = 'all'; draw(); }
        else if (b.dataset.y) { q.scope = 'year'; q.year = +b.dataset.y; draw(); }
        else if (b.dataset.mo) { q.scope = 'month'; q.month = +b.dataset.mo; draw(); }
        else if (b.id === 'pk-ok') { R.stat = q; closeSheet(); render(); }
      });
      var sc = s.querySelectorAll('.tr-strip'); sc.forEach(function (el) { var on = el.querySelector('.on'); if (on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2; });
    }
    draw();
  }
  function looseEv(t) { return window.SalesHub.meet.loose(t).filter(function (e) { return (t.skipEv || []).indexOf(e.id) < 0; }); }
  function detailHTML(t) {
    var head = '<div class="tr-hd"><button class="tr-back" data-a="back" aria-label="Về List công tác"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button class="tr-nm" data-a="edittrip" aria-label="Sửa tên và ngày"><b>' + esc(t.name) + '</b><span>' + (t.name.indexOf(dm(t.start)) >= 0 ? '' : dm(t.start) + ' – ' + dm(t.end)) + '</span></button></div>';
    return head + (R.mode === 'sch' ? schHTML(t) : expHTML(t));
  }

  /* ---------- itinerary ---------- */
  function nextItem(its, now) { for (var i = 0; i < its.length; i++) if (!isDone(its[i], now)) return its[i]; return null; }
  // Bề rộng thật của khung nội dung (dọc hay ngang đều đúng)
  function boxW(min) { var cs = getComputedStyle(view); return Math.max(min || 280, view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 28); }
  // Số ngày hiện cùng lúc khi phóng to
  function nearN(n) { return Math.min(n, boxW() > 520 ? 3 : 2); }
  function tlHTML(t, its, live) {
    var ds = days(t), n = ds.length, near = R.near, now = new Date(), W = boxW(200);
    var per = W > 520 ? Math.floor(W / 88) : 4; // màn dọc: vừa đủ 4 ngày
    var cw = near ? W / nearN(n) : W / Math.min(n, per), tot = cw * n, top0 = 28, LH = 35, TH = 31;
    // Cột đủ rộng thì tag nằm gọn trong ngày của nó, nên cuộn theo ngày không bao giờ cắt tag
    var fit = cw >= 60, wMin = near ? 78 : 54, wMax = near ? Math.min(cw - 8, 132) : fit ? Math.max(wMin, Math.min(cw - 10, 100)) : 78;
    // Tên dài thì tag dài hơn một chút, phần còn ẩn đọc bằng chữ chạy ngang
    function tagW(it) { return Math.round(wMin + (wMax - wMin) * Math.min(1, Math.max(0, (it.title.length - 8) / 28))); }
    var rt = live && S.rt, nx = live ? nextItem(its, now) : null, up = [], dn = [], list = [];
    function free(side, l, left, w) { return !(side[l] || []).some(function (z) { return left < z.x + z.w + 4 && z.x < left + w + 4; }); }
    its.forEach(function (it) {
      var di = diff(t.start, it.date); if (di < 0 || di >= n) return;
      var tw = tagW(it), x = di * cw + 6 + frac(it.start) * (cw - 12), lo = fit ? di * cw + 4 : 2, hi = fit ? (di + 1) * cw - tw - 4 : tot - tw - 2;
      var left = Math.max(lo, Math.min(hi, x - 8)), l = 0, side;
      for (; ; l++) { if (free(up, l, left, tw)) { side = up; break; } if (free(dn, l, left, tw)) { side = dn; break; } }
      (side[l] = side[l] || []).push({ x: left, w: tw });
      list.push({ it: it, x: x, left: left, tw: tw, l: l, up: side === up, w: Math.max(9, (frac(it.end || it.start) - frac(it.start)) * (cw - 12)) });
    });
    var ax = top0 + 8 + Math.max(1, up.length) * LH + 9, H = ax + 13 + Math.max(up.length ? 1 : 0, dn.length) * LH + (rt ? 18 : 6);
    var tags = '', bars = '', stems = '', cols = '', lbl = '';
    list.forEach(function (o) {
      var it = o.it, done = rt && isDone(it, now), hi = nx && nx.id === it.id && !done, c = done ? '#A9A6AE' : KC[it.kind] || KC.other;
      var top = o.up ? ax - 13 - (o.l + 1) * LH + (LH - TH) : ax + 13 + o.l * LH;
      bars += '<div class="bar" style="left:' + o.x + 'px;top:' + (ax - 5) + 'px;width:' + o.w + 'px;background:' + c + '"></div>';
      stems += '<div class="stm" style="left:' + (o.x + 4) + 'px;top:' + (o.up ? top + TH : ax) + 'px;height:' + (o.up ? ax - top - TH : top - ax) + 'px;background:' + c + '"></div>';
      tags += '<div class="tag' + (hi ? ' hi' : '') + (done ? ' dn' : '') + '" data-a="tag" data-id="' + it.id + '" style="--c:' + c + ';left:' + o.left + 'px;top:' + top + 'px;width:' + o.tw + 'px;height:' + TH + 'px"><b><i>' + esc(it.title) + '</i></b>' + (it.start || done ? '<span>' + esc(it.start || '') + (near && it.end ? ' – ' + esc(it.end) : '') + (done ? ' ✓' : '') + '</span>' : '') + '</div>';
    });
    ds.forEach(function (d, i) {
      cols += '<div class="col' + (i % 2 ? ' z' : '') + '" style="left:' + i * cw + 'px;width:' + cw + 'px;height:' + H + 'px"></div>';
      lbl += '<div class="dl' + (d === today() ? ' today' : '') + '" style="left:' + i * cw + 'px;width:' + cw + 'px">' + (cw < 50 ? dm(d) : dl(d)) + '</div>';
    });
    var nowX = '', di = diff(t.start, today());
    if (rt && di >= 0 && di < n) { var nx2 = di * cw + 6 + frac(pad(now.getHours()) + ':' + pad(now.getMinutes())) * (cw - 12); nowX = '<div class="now' + (nx2 > tot - 50 ? ' r' : '') + '" style="left:' + nx2 + 'px;top:' + top0 + 'px;height:' + (H - top0) + 'px"><b>Bây giờ</b></div>'; }
    var mini = '';
    if (near ? n > nearN(n) : tot > W + 1) mini = '<div class="tl-mini" id="trMini">' + ds.map(function (d) { return '<i>' + dm(d) + '</i>'; }).join('') + '<div class="win"></div></div>';
    return '<div class="tl' + (rt ? ' glow' : '') + (near ? ' near' : tot > W + 1 ? ' snap' : '') + '" id="trTl" data-cw="' + cw + '" data-tot="' + tot + '" data-w="' + W + '"><div class="tl-sc"><div class="tl-in" style="width:' + tot + 'px;height:' + H + 'px">' +
      cols + lbl + '<div class="axis" style="top:' + (ax - 1.5) + 'px"></div>' + stems + bars + nowX + tags + '</div></div>' + mini + '</div>';
  }
  // Tag dài hơn ô: chạm để chữ chạy ngang đến hết rồi trở về
  function runTag(tag) {
    var b = $('b', tag), i = $('i', tag), over = i.offsetWidth - b.clientWidth + 8;
    if (over <= 8 || !i.animate || tag.classList.contains('run')) return;
    tag.classList.add('run'); var ms = over * 15, all = ms + 1500;
    i.animate([{ transform: 'none', offset: 0 }, { transform: 'none', offset: 250 / all }, { transform: 'translateX(' + -over + 'px)', offset: (250 + ms) / all }, { transform: 'translateX(' + -over + 'px)', offset: (1150 + ms) / all }, { transform: 'none', offset: 1 }], { duration: all })
      .onfinish = function () { tag.classList.remove('run'); };
  }
  function schHTML(t) {
    var its = allOf(t.id), M = window.SalesHub.meet, live = liveNow(t), now = new Date(), rt = live && S.rt, out = '';
    out += tlHTML(t, its, live);
    var le = looseEv(t);
    if (le.length) out += '<div class="tr-link"><button data-a="linkev"><span>Có ' + le.length + ' sự kiện trong Lịch trùng ngày</span><b>Gắn vào</b></button><button class="x" data-a="skipev" aria-label="Bỏ qua">✕</button></div>';
    if (!its.length) out += '<div class="tr-new"><button data-a="addphoto"><i>📷</i><b>Từ ảnh</b></button><button data-a="addit"><i>✍️</i><b>Nhập tay</b></button></div>';
    var nx = live ? nextItem(its, now) : null;
    if (nx) out += '<div class="nxt"><div class="h">SẮP TỚI<em>' + dm(nx.date) + ' · ' + esc(nx.start || '') + '</em></div><b>' + esc(nx.title) + '</b><span>' + esc(kindOf(nx.kind).e + ' ' + (nx.loc || kindOf(nx.kind).n)) + '</span></div>';
    return out + '<div id="trList">' + schList(t, its, rt, now) + '</div>';
  }
  function schList(t, its, rt, now) {
    var M = window.SalesHub.meet, out = '', only = R.near && days(t).length > nearN(days(t).length) ? days(t).slice(R.first || 0, (R.first || 0) + nearN(days(t).length)) : null;
    var by = {}; its.forEach(function (i) { (by[i.date] = by[i.date] || []).push(i); });
    var xb = {}; expsOf(t.id).forEach(function (e) { (xb[e.date] = xb[e.date] || []).push(e); });
    days(t).concat(Object.keys(by), Object.keys(xb)).filter(function (d, i, l) { return l.indexOf(d) === i && (!only || only.indexOf(d) >= 0); }).sort().forEach(function (d) {
      var a = by[d] || [], xs = xb[d] || []; if (!its.length && !xs.length) return;
      out += '<div class="tr-dh add">' + dl(d) + '<span>' + (xs.length ? xs.length + ' khoản · ' + esc(sumStr(xs)) : '') + '</span><button class="tr-plus" data-a="addit" data-d="' + d + '" aria-label="Thêm lịch trình ngày ' + dm(d) + '">＋</button></div>';
      if (a.length || xs.length) out += '<div class="tr-card">' + a.map(function (i) {
        var done = rt && isDone(i, now), src = M.find(i.id), sb = [M.names(src), i.loc].filter(Boolean).join(' · '), bd = M.badges(src, { noTrip: true });
        var row = '<div class="tr-it ' + (done ? 'dn' : '') + '" data-a="it" data-id="' + i.id + '"><div class="tm">' + esc(i.start || '--:--') + '</div><div class="ic">' + kindOf(i.kind).e + '</div><div><b>' + esc(i.title) + '</b>' +
          (sb ? '<div class="s">' + esc(sb) + '</div>' : '') + '</div>' + (done && !bd ? '<span class="tr-ok">✓</span>' : bd ? '<span class="mt-bs">' + bd + '</span>' : '') + '</div>';
        return row;
      }).join('') + xs.map(function (e) { return '<div class="tr-ex" data-a="view" data-id="' + e.id + '">' + catOf(e.cat).e + ' ' + esc(e.note || catOf(e.cat).n) + '<b>' + fmt(e.amount, e.cur) + '</b></div>'; }).join('') + '</div>';
    });
    return out;
  }

  /* ---------- expenses ---------- */
  function filtered(t) { return expsOf(t.id).filter(function (e) { return R.flt[e.payer]; }); }
  var CK = '<svg viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.7l4.5-5"/></svg>';
  // Bảng ngày: mỗi ngày một cột (ngày, ＋) và tối đa 3 khoản. Chạm đầu cột để chỉ xem ngày đó, chạm một khoản để xem đủ thông tin.
  // Ẩn ít (≤5) thì mở ngay trong cột; ẩn nhiều thì mở lưới 3 cột rộng hết thẻ để cột không kéo dài.
  function dmw(s) { return dm(s) + ' (' + DOW[pd(s).getDay()] + ')'; }
  function chip(e) { return '<button class="xb-e ' + e.payer + (R.peek === e.id ? ' sel' : '') + '" data-a="peek" data-id="' + e.id + '" aria-expanded="' + (R.peek === e.id) + '"><i>' + catOf(e.cat).e + '</i><span>' + fmt(e.amount, e.cur) + '</span></button>'; }
  function attHTML(e) { return (e.att || []).map(function (f) { return '<button class="xv-f" data-f="' + f.id + '" aria-label="Xem ' + esc(f.name || 'ảnh') + '">' + ((f.type || '').indexOf('image') === 0 ? '' : 'PDF') + '</button>'; }).join(''); }
  function fillAtt(root, e) {
    (e.att || []).forEach(function (f) {
      var el = root.querySelector('.xv-f[data-f="' + f.id + '"]'); if (!el) return;
      fget(f.id).then(function (b) {
        if (!b) { el.disabled = true; return; }
        var img = (f.type || '').indexOf('image') === 0, url = URL.createObjectURL(b);
        if (img) el.innerHTML = '<img alt="" src="' + url + '">';
        el.onclick = function (ev) {
          ev.stopPropagation();
          if (!img) { window.open(url, '_blank'); return; }
          var o = document.createElement('div'); o.className = 'xv-full'; o.innerHTML = '<img alt="" src="' + url + '"><button aria-label="Đóng">✕</button>';
          o.onclick = function () { o.remove(); }; document.body.appendChild(o);
        };
      });
    });
  }
  function infoHTML(e) {
    return '<div class="xv-top"><i>' + catOf(e.cat).e + '</i><div><b>' + esc(e.note || catOf(e.cat).n) + '</b><span>' + esc(catOf(e.cat).n) + ' · ' + dmw(e.date) + '</span></div>' +
      '<button class="xv-ed" data-a="ex" data-id="' + e.id + '" aria-label="Sửa">' + PEN + '</button></div>' +
      '<div class="xv-mid"><strong>' + fmt(e.amount, e.cur) + '</strong><span class="tg ' + e.payer + '">' + (e.payer === 'co' ? 'Công ty' : 'Cá nhân') + '</span></div>' +
      (e.att && e.att.length ? '<div class="xv-att">' + attHTML(e) + '</div>' : '');
  }
  function expView(t, ex) {
    var n = (ex.att || []).length, c = catOf(ex.cat), di = xdays(t).indexOf(ex.date);
    var s = sheet('<div class="xv-hero"><div class="bar"><i>' + c.e + '</i><h3>' + esc(ex.note || c.n) + '<small>' + (ex.note ? esc(c.n) + ' · ' : '') + dmw(ex.date) + '</small></h3><button class="xv-ed" data-a="ex" aria-label="Sửa">' + PEN + '</button><button class="xv-x" aria-label="Đóng">✕</button></div>' +
      '<div class="amt"><strong>' + fmt(ex.amount, ex.cur) + '</strong><em class="' + ex.payer + '"><u></u>' + (ex.payer === 'co' ? 'Công ty' : 'Cá nhân') + '</em></div></div>' +
      (n ? '<div class="xv-pics n' + Math.min(n, 3) + '">' + attHTML(ex) + '</div>' : ''), true);
    s.classList.add('xv'); s.style.setProperty('--c', DAYC[Math.max(0, di) % DAYC.length]); fillAtt(s, ex);
    $('.xv-x', s).onclick = closeSheet;
    $('.xv-ed', s).onclick = function () { expSheet(t, null, ex); };
  }
  function exHTML(t, list) {
    var ds = xdays(t), PLUS = '<svg viewBox="0 0 12 12"><path d="M6 1.8v8.4M1.8 6h8.4"/></svg>', big = '', peek = null;
    var cols = ds.map(function (d, i) {
      var a = list.filter(function (e) { return e.date === d; }).sort(function (p, q) { return (q.ts || 0) - (p.ts || 0); });
      var col = DAYC[i % DAYC.length], hid = a.length - 3, inCol = R.open[d] && hid <= 5, inBig = R.open[d] && hid > 5;
      var vis = inBig ? [] : inCol ? a : a.slice(0, 3); // mở lưới thì cột không lặp lại khoản
      a.forEach(function (e) { if (e.id === R.peek && (inBig || vis.indexOf(e) >= 0)) peek = { e: e, c: col }; });
      if (inBig) big = '<div class="xb-big" style="--c:' + col + '"><div class="h"><b>' + dmw(d) + '</b><span>' + a.length + ' khoản · ' + esc(sumStr(a)) + '</span></div><div class="g">' + a.map(chip).join('') + '</div></div>';
      return '<div class="xb-c' + (R.selDay === d ? ' on' : '') + '" style="--c:' + col + '">' +
        '<button class="xb-d" data-a="selday" data-d="' + d + '" aria-pressed="' + (R.selDay === d) + '"><b>' + dm(d) + ' <small>(' + DOW[pd(d).getDay()] + ')</small></b></button>' +
        '<button class="xb-p" data-a="addex" data-d="' + d + '" aria-label="Thêm chi phí ' + dl(d) + '">' + PLUS + '</button>' +
        (a.length ? '<div class="xb-l">' + vis.map(chip).join('') + '</div>' : '') +
        (hid > 0 ? '<button class="xb-m" data-a="more" data-d="' + d + '">' + (R.open[d] ? 'Thu gọn' : '+' + hid + ' khoản') + '</button>' : '') + '</div>';
    }).join('');
    return '<div class="xb"><div class="xb-sc"><div class="xb-in" style="grid-template-columns:repeat(' + ds.length + ',minmax(112px,1fr))">' + cols + '</div></div>' + big +
      (peek ? '<div class="xb-info" style="--c:' + peek.c + '">' + infoHTML(peek.e) + '</div>' : '') + '</div>';
  }
  function expHTML(t) {
    var all = expsOf(t.id), co = all.filter(function (e) { return e.payer === 'co'; }), me = all.filter(function (e) { return e.payer === 'me'; });
    var na = all.reduce(function (n, e) { return n + (e.att || []).length; }, 0), tot = sumStr(all);
    function sum(l) { return l.reduce(function (n, e) { return n + (+e.amount || 0); }, 0); }
    var one = all.length && all.every(function (e) { return e.cur === all[0].cur; });
    function pay(p, nm, l) { return '<button class="xh-p ' + p + (R.flt[p] ? ' on' : '') + '" data-a="flt" data-p="' + p + '" aria-pressed="' + !!R.flt[p] + '"><small><i></i>' + nm + '</small><b>' + esc(sumStr(l)) + '</b></button>'; }
    var out = '<div class="xh"><div class="xh-top"><div><small>Tổng chi phí</small><div class="xh-n' + (tot.length > 12 ? ' long' : '') + '">' + esc(tot) + '</div></div>' +
      '<button class="xh-r" data-a="receipts" aria-label="Xuất ảnh chứng từ"' + (na ? '' : ' disabled') + '>' + SVG.clip + '<span>Xuất ảnh' + (na ? ' (' + na + ')' : '') + '</span></button></div>' +
      (one ? '<div class="xh-b"><i class="co" style="flex-grow:' + sum(co) + '"></i><i class="me" style="flex-grow:' + sum(me) + '"></i></div>' : '') +
      '<div class="xh-g">' + pay('co', 'Công ty', co) + pay('me', 'Cá nhân', me) + '</div></div>';
    var list = filtered(t);
    out += exHTML(t, list);
    var by = {}; list.forEach(function (e) { (by[e.date] = by[e.date] || []).push(e); });
    var only = xdays(t).indexOf(R.selDay) >= 0 ? R.selDay : null;
    xdays(t).forEach(function (d, di) {
      var a = by[d]; if (!a || (only && d !== only)) return;
      out += '<div class="tr-dh ex-dh' + (R.selDay === d ? ' on' : '') + '"><b><i style="background:' + DAYC[di % DAYC.length] + '"></i>' + dmw(d) + '</b><span>' + esc(sumStr(a)) + '</span></div><div class="tr-card">' + a.sort(function (p, q) { return (q.ts || 0) - (p.ts || 0); }).map(function (e) {
        return '<div class="tr-sw"><div class="tr-act one"><button class="rm" data-a="delex" data-id="' + e.id + '">Xoá</button></div><div class="tr-row" data-a="view" data-id="' + e.id + '"><div class="ic">' + catOf(e.cat).e + '</div><div><b>' + esc(e.note || catOf(e.cat).n) + '</b><span class="tg ' + e.payer + '">' + (e.payer === 'co' ? 'Công ty' : 'Cá nhân') + '</span>' + (e.att && e.att.length ? ' <span class="tg" style="background:#F1EDED">📎 ' + e.att.length + '</span>' : '') + '</div><div class="v">' + fmt(e.amount, e.cur) + '</div></div></div>';
      }).join('') + '</div>';
    });
    return out;
  }

  function afterRender(t) {
    var pos = !t ? {} : R.pos && R.pos.id === t.id ? R.pos : (R.pos = { id: t.id });
    var xs = $('.xb-sc');
    if (xs) {
      // Chuyến đang đi: mở ra ở ngày hôm nay
      var ti = xdays(t).indexOf(today()), col = xs.querySelectorAll('.xb-c')[ti];
      xs.scrollLeft = pos.xb != null ? pos.xb : col ? col.offsetLeft - 6 : 0;
      xs.addEventListener('scroll', function () { pos.xb = xs.scrollLeft; });
      var bx = $('.xb'); if (bx) { var info = $('.xb-info', bx); if (info) { var e = S.exps.filter(function (x) { return x.id === R.peek; })[0]; if (e) fillAtt(info, e); } }
    }
    var tl = $('#trTl');
    if (tl) {
      var sc = $('.tl-sc', tl), cw = +tl.dataset.cw, W = +tl.dataset.w, tot = +tl.dataset.tot, mini = $('#trMini');
      if (R.near) sc.scrollLeft = (R.first || 0) * cw;
      else sc.scrollLeft = pos.tl != null ? pos.tl : Math.max(0, days(t).indexOf(today())) * cw;
      var upd = function () {
        var f = Math.round(sc.scrollLeft / cw); if (!R.near) pos.tl = sc.scrollLeft;
        if (R.near && f !== (R.first || 0)) { R.first = f; $('#trList').innerHTML = schList(t, allOf(t.id), liveNow(t) && S.rt, new Date()); }
        if (mini) { var w = $('.win', mini); w.style.left = (sc.scrollLeft / tot * 100) + '%'; w.style.width = Math.min(100, sc.clientWidth / tot * 100) + '%'; } };
      sc.addEventListener('scroll', upd); upd();
      tl.querySelectorAll('.tag').forEach(function (g) { if ($('i', g).offsetWidth > $('b', g).clientWidth - 2) g.classList.add('of'); });
      var last = 0;
      var flip = function (px) { // phóng to đúng ngày vừa chạm
        var n = days(t).length, d = Math.floor((px - sc.getBoundingClientRect().left + sc.scrollLeft) / cw);
        R.near = !R.near; R.first = R.near ? Math.max(0, Math.min(n - nearN(n), d)) : 0; render();
      };
      sc.addEventListener('dblclick', function (e) { flip(e.clientX); });
      sc.addEventListener('touchend', function (e) { var n = Date.now(); if (n - last < 320) { e.preventDefault(); flip(e.changedTouches[0].clientX); last = 0; } else last = n; });
    }
  }

  /* ---------- actions ---------- */
  function onClick(e) {
    var rt = e.target.closest('[data-rt]');
    if (rt) { e.stopPropagation(); S.rt = !S.rt; save(); render(); return; }
    var el = e.target.closest('[data-a]'); if (!el) return;
    var a = el.dataset.a, t = R.trip && trip(R.trip);
    if (a === 'tag') runTag(el);
    else if (a === 'back') { R.trip = null; render(); }
    else if (a === 'deltrip') delTrip(trip(el.dataset.id));
    else if (a === 'newtrip') tripSheet();
    else if (a === 'opentrip') { R.trip = el.dataset.id; R.mode = 'sch'; R.near = false; R.first = 0; R.selDay = null; R.peek = null; R.open = {}; R.pos = null; render(); }
    else if (a === 'edittrip') tripSheet(t);
    else if (a === 'addit') itemSheet(t, null, 'man', null, el.dataset.d);
    else if (a === 'addphoto') { if (t.aiPending) itemSheet(t, null, 'ai'); else pickPhotoFor(t); }
    else if (a === 'skipev') { t.skipEv = (t.skipEv || []).concat(looseEv(t).map(function (x) { return x.id; })); save(); render(); }
    else if (a === 'it') { var its = S.items.filter(function (i) { return i.id === el.dataset.id; })[0]; if (its) itemSheet(t, its); else window.SalesHub.meet.open(el.dataset.id); }
    else if (a === 'linkev') window.SalesHub.meet.linkSheet(t);
    else if (a === 'addex') expSheet(t, el.dataset.d || R.selDay || clampDate(today(), t), null);
    else if (a === 'ex') expSheet(t, null, S.exps.filter(function (x) { return x.id === el.dataset.id; })[0]);
    else if (a === 'view') { var vx = S.exps.filter(function (x) { return x.id === el.dataset.id; })[0]; if (vx) expView(t, vx); }
    else if (a === 'peek') { R.peek = R.peek === el.dataset.id ? null : el.dataset.id; render(); }
    else if (a === 'delex') delExp(el.dataset.id);
    else if (a === 'selday') { R.selDay = R.selDay === el.dataset.d ? null : el.dataset.d; render(); }
    else if (a === 'flt') { R.flt[el.dataset.p] = !R.flt[el.dataset.p]; if (!R.flt.co && !R.flt.me) R.flt = { co: true, me: true }; render(); }
    else if (a === 'more') { R.open[el.dataset.d] = !R.open[el.dataset.d]; render(); }
    else if (a === 'receipts') exportReceipts(t);
    else if (a === 'share') shareSheet(trip(el.dataset.id));
    else if (a === 'recv') recvTrip();
    else if (a === 'payer') { R.stat.payer = R.stat.payer === el.dataset.p ? '' : el.dataset.p; render(); }
    else if (a === 'sort') { R.stat.sort = R.stat.sort === 'desc' ? 'asc' : 'desc'; render(); }
  }
  function clampDate(d, t) { return d < t.start ? t.start : d > t.end ? t.end : d; }

  function tripSheet(t) {
    var d0 = today(), d1 = addD(d0, 2), held = !t && S.draft && S.draft.aiPending;
    var s = sheet('<h2>' + (t ? 'Sửa chuyến công tác' : 'Chuyến công tác mới') + '</h2>' +
      '<div class="tr-f"><label>Tên chuyến</label><input class="tr-in" id="tn" placeholder="Khảo sát nhà máy A HN-HCM" value="' + esc(t ? t.name : '') + '"></div>' +
      '<div class="tr-f tr-2"><div><label style="display:block;font-size:12px;font-weight:700;color:var(--ink3);margin-bottom:4px">NGÀY ĐI</label><input class="tr-in" type="date" id="ts" value="' + (t ? t.start : d0) + '"></div>' +
      '<div><label style="display:block;font-size:12px;font-weight:700;color:var(--ink3);margin-bottom:4px">NGÀY VỀ</label><input class="tr-in" type="date" id="te" value="' + (t ? t.end : d1) + '"></div></div>' +
      (t ? '<div class="tr-save"><button class="tr-btn" id="tsv">Lưu</button></div><button class="tr-del" id="tdl">Xoá chuyến này</button>' : '<div class="tr-f" style="display:grid;gap:10px;margin-top:16px"><button class="tr-btn" id="tai" style="height:50px">📷 Tạo chuyến từ ảnh</button>' + (held ? '<button class="tr-btn ghost" id="thl" style="height:50px">↻ Thử lại với ảnh đã giữ</button>' : '') + '<button class="tr-btn ghost" id="tman" style="height:50px">Tạo chuyến thủ công</button></div>'));
    function create(next) {
      var n = $('#tn', s).value.trim(), a = $('#ts', s).value, b = $('#te', s).value;
      var fromAI = next === 'ai';
      if (fromAI) { if (!a) a = today(); if (!b || b < a) b = a; }
      else {
        if (!n) { toast('Nhập tên chuyến'); return; }
        if (!a || !b || b < a) { toast('Ngày về phải sau ngày đi'); return; }
      }
      if (t) { t.name = n || t.name; t.start = a || t.start; t.end = b || t.end; save(); closeSheet(); render(); return; }
      var nt = { id: uid(), name: n || 'Chuyến công tác mới', start: a, end: b, autoName: !n && fromAI };
      if (fromAI) { nt.autoDate = a === d0 && b === d1; closeSheet(); R.mode = 'sch'; pickPhotoFor(nt); return; } // chưa tạo chuyến, chờ xác nhận các mục
      S.trips.push(nt); save(); closeSheet();
      R.trip = nt.id; R.mode = 'sch'; R.near = false; R.first = 0; render();
      itemSheet(nt, null);
    }
    if (t) $('#tsv', s).onclick = function () { create(); };
    else { $('#tman', s).onclick = function () { create('man'); }; $('#tai', s).onclick = function () { create('ai'); }; if (held) $('#thl', s).onclick = function () { itemSheet(S.draft, null, 'ai'); }; }
    if (t) $('#tdl', s).onclick = function () { delTrip(t); };
  }
  function delTrip(t) {
    if (!t || !confirm('Xoá chuyến này cùng lịch trình và chi phí?' + (itemsOf(t.id).some(function (i) { return i.gcalId; }) ? '\nCác mục trên Google Calendar cũng bị xoá.' : ''))) return;
    S.exps.filter(function (e) { return e.tripId === t.id; }).forEach(function (e) { (e.att || []).forEach(function (f) { fdel(f.id); }); });
    var M = window.SalesHub.meet; itemsOf(t.id).forEach(M.dropGoogle); M.ofTrip(t.id).forEach(function (e) { e.tripId = ''; }); window.SalesHub.calendar.save();
    S.trips = S.trips.filter(function (x) { return x.id !== t.id; }); S.items = S.items.filter(function (i) { return i.tripId !== t.id; }); S.exps = S.exps.filter(function (e) { return e.tripId !== t.id; });
    save(); closeSheet(); R.trip = null; render();
  }
  // Chuyến từ ảnh chỉ là bản nháp cho tới khi có mục đầu tiên được lưu
  function commitTrip(t) {
    if (!trip(t.id)) S.trips.push(t);
    if (S.draft && S.draft.id === t.id) S.draft = null;
    R.trip = t.id;
  }
  // Chọn ảnh ngay trong cử chỉ chạm (iOS chỉ mở được bộ chọn file khi có chạm), rồi đọc luôn
  function pickPhotoFor(t) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.hidden = true;
    document.body.appendChild(inp);
    inp.onchange = function () { var f = inp.files[0]; inp.remove(); if (f) itemSheet(t, null, 'ai', f); };
    inp.oncancel = function () { inp.remove(); };
    inp.click();
  }
  function itemSheet(t, it, startTab, startFile, day) {
    var tab = startTab || 'man', pendingFile = startFile || null, ed = !!it, X = null;
    var e = it ? JSON.parse(JSON.stringify(it)) : { id: null, tripId: t.id, kind: kinds()[0].k, title: '', date: clampDate(day || R.selDay || today(), t), start: '09:00', end: '10:00', loc: '', gcal: false };
    function sync(s) { var g = function (id) { var x = $(id, s); return x ? x.value : null; }; if ($('#it_t', s)) { e.title = g('#it_t'); e.date = g('#it_d'); e.start = g('#it_s'); e.end = g('#it_e'); e.loc = g('#it_l'); if (X) { X.write(e); e.gcal = X.gcal(); } } }
    function draw() {
      var s = sheet('<h2>' + (ed ? 'Sửa lịch trình' : 'Thêm lịch trình') + '</h2>' +
        (ed ? '' : '<div class="tr-seg"><button data-tab="ai" class="' + (tab === 'ai' ? 'on' : '') + '">Từ ảnh (AI)</button><button data-tab="man" class="' + (tab === 'man' ? 'on' : '') + '">Thủ công</button></div>') +
        (tab === 'ai' ? '<div class="tr-note">Chọn ảnh vé máy bay, lịch họp hoặc email lịch trình. App tự đọc trên máy, chỉ dùng AI khi máy không đọc được.</div>' + (t.aiPending ? '<div class="tr-note" style="color:#B3261E">AI đang bận nên ảnh vừa chọn đang được giữ lại.</div><button class="tr-btn block" id="air">↻ Thử lại với ảnh đã giữ</button>' : '') + '<button class="tr-btn ' + (t.aiPending ? 'ghost ' : '') + 'block" id="aip" style="margin-top:8px">📷 Chọn ảnh lịch trình' + (t.aiPending ? ' khác' : '') + '</button><input type="file" id="aif" accept="image/*" hidden>' :
          '<div class="tr-f"><label>Loại</label><div class="tr-ty">' + kinds().map(function (k) { return '<button data-k="' + k.k + '" class="' + (e.kind === k.k ? 'on' : '') + '"><i>' + esc(k.e) + '</i>' + esc(k.n) + '</button>'; }).join('') + '</div></div>' +
          '<div class="tr-f"><label>Nội dung</label><input class="tr-in" id="it_t" value="' + esc(e.title) + '" placeholder="VD: Họp với Packaging Co."></div>' +
          '<div class="tr-f tr-3"><div><label>Ngày</label><input class="tr-in" type="date" id="it_d" min="' + t.start + '" max="' + t.end + '" value="' + e.date + '"></div><div><label>Bắt đầu</label><input class="tr-in" type="time" id="it_s" value="' + esc(e.start) + '"></div><div><label>Kết thúc</label><input class="tr-in" type="time" id="it_e" value="' + esc(e.end) + '"></div></div>' +
          '<div class="tr-f"><label>Địa điểm</label><div style="display:flex;gap:8px"><input class="tr-in" id="it_l" value="' + esc(e.loc) + '" placeholder="Địa chỉ hoặc tên nơi"><button class="tr-btn ghost" id="it_m" style="height:44px;padding:0 12px">🗺️</button></div></div>' +
          '<div class="tr-f" id="it_al"></div>' +
          '<div class="tr-f" id="it_x"></div>' +
          '<div class="tr-save"><button class="tr-btn" id="it_sv">Lưu</button></div>' + (ed ? '<button class="tr-del" id="it_dl">Xoá mục này</button>' : '')));
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.tab) { sync(s); tab = b.dataset.tab; draw(); }
        else if (b.dataset.k) { sync(s); e.kind = b.dataset.k; draw(); }
      });
      if (tab === 'ai') {
        $('#aip', s).onclick = function () {
          $('#aif', s).click();
        };
        var H = window.SalesHub; if (H.itin) H.itin.warm();
        if (pendingFile) { var pf = pendingFile; pendingFile = null; setTimeout(function () { readIt(pf); }, 0); }
        function readIt(f) { // máy tự đọc trước, chỉ hỏi AI khi máy không dựng được lịch trình
          if (!H.itin) return askAI(f);
          var b = $('#aip', s); b.disabled = true; b.textContent = 'Đang đọc ảnh trên máy...';
          H.itin.read(f, function (i, n) { b.textContent = 'Đang đọc ô ' + i + '/' + n; }).then(function (r) {
            if (!s.isConnected) return; // đã đóng cửa sổ
            if (r.ok) aiPick(t, r.items, function () { askAI(f); });
            else if (hasKey()) askAI(f);
            else if (r.items.length) aiPick(t, r.items);
            else { toast('Máy chưa đọc được lịch trình trong ảnh này. Dán khóa Gemini hoặc Groq ở Cài đặt để AI đọc giúp.', 5000); draw(); }
          }, function () { if (s.isConnected) askAI(f); });
        }
        function hasKey() { return !!((H.geminiKey && H.geminiKey()) || (H.groqKey && H.groqKey())); }
        function askAI(f) {
          if (!H.ai || !H.ai.extractItinerary || !hasKey()) { toast('Chưa có khóa AI. Vào Cài đặt để dán khóa Gemini hoặc Groq.'); draw(); return; }
          toast('AI đang đọc ảnh...');
          t.aiPending = true;
          if (!trip(t.id)) { if (S.draft && S.draft.id !== t.id) fdel('aipend:' + S.draft.id); S.draft = t; } // giữ bản nháp để Thử lại được cả khi đã đóng app
          save(); fput('aipend:' + t.id, f);
          Promise.resolve(H.ai.extractItinerary(f, t.autoName || t.autoDate ? null : t)).then(function (list) {
            t.aiPending = false; save(); fdel('aipend:' + t.id);
            if (!list || !list.length) { toast('AI không tìm thấy mục lịch trình nào trong ảnh'); draw(); return; }
            aiPick(t, list);
          }).catch(function (err) {
            if (err && err.busy) { toast('AI đang bận. Ảnh đã được giữ lại, bấm Thử lại hoặc quay lại sau.', 5000); draw(); return; }
            t.aiPending = false; save(); fdel('aipend:' + t.id); toast('Không đọc được ảnh: ' + ((err && err.message) || 'lỗi')); draw();
          });
        }
        $('#aif', s).onchange = function (ev) { var f = ev.target.files[0]; if (f) readIt(f); };
        var rb = $('#air', s); if (rb) rb.onclick = function () { fget('aipend:' + t.id).then(function (f) { if (!f) { t.aiPending = false; save(); toast('Không còn ảnh đã giữ, hãy chọn lại ảnh'); draw(); return; } askAI(f); }); };
        return;
      }
      var al = null;
      X = window.SalesHub.meet.extra($('#it_x', s), e, { gcal: !!e.gcal, gcalLock: !!e.gcalId, onGcal: function (on) { if (!on && al && al.get() >= 0) { al.set(-1); e.alarm = -1; } } });
      // Báo trước: chọn một mức thì bật luôn Google Calendar; mục đã đẩy từ trước giữ lời nhắc mặc định của Google
      al = window.SalesHub.meet.alarmRow($('#it_al', s), typeof e.alarm === 'number' ? e.alarm : (e.gcalId ? undefined : -1), function (v) { e.alarm = v; if (v >= 0) X.setGcal(true); });
      var m = $('#it_m', s); m.onclick = function () { var q = $('#it_l', s).value.trim(); if (q) window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q), '_blank'); };
      $('#it_sv', s).onclick = function () {
        sync(s); if (!e.title.trim()) { toast('Nhập nội dung'); return; }
        if (!e.date) { toast('Chọn ngày'); return; }
        if (e.start && e.end && e.end < e.start) { toast('Giờ kết thúc phải sau giờ bắt đầu'); return; }
        if (al.get() !== undefined) e.alarm = al.get();
        if (ed) { Object.assign(it, e); } else { e.id = uid(); commitTrip(t); S.items.push(e); }
        save(); closeSheet(); render();
        if (e.gcal) {
          var g = window.SalesHub && window.SalesHub.gcal;
          if (g && g.upsertEvent) { var tgt = S.items.filter(function (x) { return x.id === e.id; })[0] || e; Promise.resolve(g.upsertEvent(tgt, t)).then(function (id) { if (id) { tgt.gcalId = id; save(); } toast('Đã thêm vào Google Calendar'); }).catch(function (er) { toast('Chưa đồng bộ được Google Calendar: ' + ((er && er.message) || '')); }); }
          else toast('Sẽ đồng bộ Google Calendar khi kết nối Google');
        }
      };
      if (ed) $('#it_dl', s).onclick = function () { if (!window.SalesHub.meet.askDel(it)) return; window.SalesHub.meet.dropGoogle(it); S.items = S.items.filter(function (x) { return x.id !== it.id; }); save(); closeSheet(); render(); };
    }
    draw();
  }
  var PEN = '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  function pkRow(x, i, open) {
    return '<div class="tr-it" style="grid-template-columns:22px 44px 34px 1fr 36px"><input type="checkbox" ' + (x._off ? '' : 'checked ') + 'data-i="' + i + '" aria-label="Chọn mục"><div class="tm">' + esc(x.start || '--:--') + (x.end ? '<br><span style="font-weight:400;opacity:.7">' + esc(x.end) + '</span>' : '') + '</div><div class="ic">' + kindOf(x.kind).e + '</div><div><b>' + esc(x.title) + '</b>' + (x.loc ? '<div class="s">' + esc(x.loc) + '</div>' : '') + '</div>' +
      '<button type="button" class="tr-pen' + (open ? ' on' : '') + '" data-pen="' + i + '" aria-label="Sửa mục này">' + PEN + '</button></div>' +
      (open ? '<div class="tr-pe"><div class="tr-2"><div><label>Bắt đầu</label><input class="tr-in" type="time" data-f="start" value="' + esc(x.start || '') + '"></div><div><label>Kết thúc</label><input class="tr-in" type="time" data-f="end" value="' + esc(x.end || '') + '"></div></div>' +
        '<div class="tr-ty">' + kinds().map(function (k) { return '<button type="button" data-k="' + k.k + '" class="' + (x.kind === k.k ? 'on' : '') + '"><i>' + esc(k.e) + '</i>' + esc(k.n) + '</button>'; }).join('') + '</div>' +
        '<input class="tr-in" data-f="title" value="' + esc(x.title) + '" placeholder="Tiêu đề"></div>' : '');
  }
  function aiPick(t, list, retry) {
    if (!list.length) { toast('Không tìm thấy lịch trình trong ảnh'); return; }
    var last = '', s = sheet('<h2>Chọn mục muốn thêm</h2>' + list.map(function (x, i) {
      var h = x.date !== last ? (last ? '</div>' : '') + '<div class="tr-dh">' + (/^\d{4}-\d\d-\d\d$/.test(x.date) ? dl(x.date) : 'Chưa rõ ngày') + '</div><div class="tr-card">' : ''; last = x.date;
      return h + '<div class="tr-pk" data-r="' + i + '">' + pkRow(x, i) + '</div>';
    }).join('') + '</div><div class="tr-save"><button class="tr-btn" id="aiok">Tạo lịch trình công tác từ mục đã chọn</button></div>' + (retry ? '<button class="tr-del" id="aire" style="color:var(--ink3)">Chưa đúng? Đọc lại bằng AI</button>' : ''));
    if (retry) $('#aire', s).onclick = retry;
    var openI = -1;
    function redraw(i) { var r = s.querySelector('[data-r="' + i + '"]'); if (r) r.innerHTML = pkRow(list[i], i, openI === i); }
    s.addEventListener('change', function (ev) { var c = ev.target; if (c.type === 'checkbox') list[+c.dataset.i]._off = !c.checked; });
    s.addEventListener('input', function (ev) {
      var f = ev.target.dataset.f; if (!f) return; var r = ev.target.closest('[data-r]'), x = list[+r.dataset.r];
      x[f] = f === 'title' ? ev.target.value : ev.target.value;
      var tm = r.querySelector('.tm'), b = r.querySelector('.tr-it b');
      if (tm) tm.innerHTML = esc(x.start || '--:--') + (x.end ? '<br><span style="font-weight:400;opacity:.7">' + esc(x.end) + '</span>' : '');
      if (b) b.textContent = x.title;
    });
    s.addEventListener('click', function (ev) {
      var pen = ev.target.closest('[data-pen]'), kb = ev.target.closest('.tr-pe [data-k]');
      if (pen) { var i = +pen.dataset.pen, prev = openI; openI = openI === i ? -1 : i; if (prev >= 0 && prev !== i) redraw(prev); redraw(i); var ti = s.querySelector('[data-r="' + i + '"] input[data-f=title]'); if (ti && openI === i) ti.focus(); }
      else if (kb) { var r = kb.closest('[data-r]'), j = +r.dataset.r; list[j].kind = kb.dataset.k; redraw(j); }
    });
    $('#aiok', s).onclick = function () {
      var pick = []; list.forEach(function (x) { if (!x._off) pick.push(x); });
      if (!pick.length) { toast('Chọn ít nhất một mục'); return; }
      list = pick;
      // Ngày trên ảnh quyết định ngày của chuyến, phải đặt trước khi thêm mục (nếu không mục bị dồn về ngày tạm)
      var n = pick.length, ds = pick.map(function (x) { return x.date; }).filter(Boolean).sort();
      if (ds.length) {
        if (t.autoName || t.autoDate) { t.start = ds[0]; t.end = ds[ds.length - 1]; }
        else { var a = ds[0] < t.start ? ds[0] : t.start, z = ds[ds.length - 1] > t.end ? ds[ds.length - 1] : t.end; if (diff(a, z) < 31) { t.start = a; t.end = z; } }
      }
      commitTrip(t); delete t.autoDate;
      pick.forEach(function (x) { S.items.push({ id: uid(), tripId: t.id, kind: x.kind || 'other', title: x.title || 'Lịch trình', date: clampDate(x.date || t.start, t), start: x.start || '', end: x.end || '', loc: x.loc || '', note: x.note || '', gcal: false }); });
      if (t.autoName) {
        var place = (list.filter(function (x) { return x.loc; })[0] || {}).loc || '';
        t.name = (list[0] && list[0].tripName) || ((place ? place + ' · ' : '') + dm(t.start) + (t.end !== t.start ? ' – ' + dm(t.end) : ''));
        t.autoName = false;
      }
      save(); closeSheet(); render(); toast('Đã thêm ' + n + ' mục');
    };
  }

  // Xoá nhanh một khoản: xoá ngay, có 5 giây để hoàn tác; ảnh chứng từ chỉ xoá khi hết hạn hoàn tác
  function delExp(id) {
    var x = S.exps.filter(function (e) { return e.id === id; })[0]; if (!x) return;
    S.exps = S.exps.filter(function (e) { return e.id !== id; }); save(); render();
    document.querySelectorAll('.tr-undo').forEach(function (n) { n.remove(); });
    var n = document.createElement('div'); n.className = 'tr-toast tr-undo';
    n.innerHTML = '<span>Đã xoá ' + esc(x.note || catOf(x.cat).n) + '</span><button type="button">Hoàn tác</button>';
    document.body.appendChild(n);
    var tm = setTimeout(function () { n.remove(); (x.att || []).forEach(function (f) { fdel(f.id); }); }, 5000);
    $('button', n).onclick = function () { clearTimeout(tm); n.remove(); S.exps.push(x); save(); render(); };
  }
  // Bàn phím số trong app: iPhone không cho thêm phím 000 vào bàn phím của máy
  function padHTML(dec) {
    var k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000'].concat(dec ? ['.'] : [], ['0', 'del']);
    return '<div class="tr-pad' + (dec ? ' dec' : '') + '">' + k.map(function (c) {
      return '<button type="button" data-key="' + c + '"' + (c === 'del' ? ' aria-label="Xoá số"><svg viewBox="0 0 24 24"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/></svg>' : '>' + c) + '</button>';
    }).join('') + '</div>';
  }
  function padKey(v, k) {
    v = String(v == null ? '' : v);
    if (k === 'del') return v.slice(0, -1);
    if (k === '.') return v.indexOf('.') < 0 ? (v || '0') + '.' : v;
    if (k === '000' && !(+v)) return v;
    if ((v + k).replace('.', '').length > 12) return v;
    return v === '0' ? k : v + k;
  }

  function expSheet(t, date, ex) {
    var ed = !!ex, page = 0, pop = false, files = [];
    var e = ex ? JSON.parse(JSON.stringify(ex)) : { id: null, tripId: t.id, date: date, amount: '', cur: 'VND', payer: 'co', cat: cats()[0].k, note: '', att: [] };
    e.att = e.att || [];
    var CUR = { VND: '₫', JPY: '¥', USD: '$' };
    function sync(s) {
      var a = $('#ex_a', s), n = $('#ex_n', s), d = $('#ex_d', s);
      if (a) e.amount = a.value.replace(e.cur === 'USD' ? /[^\d.]/g : /\D/g, '');
      if (n) e.note = n.value; if (d && d.value) e.date = d.value;
    }
    function shown(v) { if (v === '' || v == null) return ''; if (e.cur === 'USD') return v; return (+v).toLocaleString('vi-VN'); }
    function draw() {
      var cs = cats(), pg = cs.slice(page * 5, page * 5 + 5), multi = cs.length > 5;
      var s = sheet('<h2>' + (ed ? 'Sửa chi phí' : 'Thêm chi phí') + '</h2>' +
        '<div class="tr-ex1">' +
        '<div class="tr-slider ' + e.payer + '" data-pay="1" role="button" tabindex="0"><i class="k"></i><span class="' + (e.payer === 'co' ? 'on' : '') + '">Công ty</span><span class="' + (e.payer === 'me' ? 'on' : '') + '">Cá nhân</span></div>' +
        '<div class="tr-d"><button data-s="-1">‹</button><label class="tr-dl"><span>' + dl(e.date) + '/' + e.date.slice(0, 4) + '</span><input type="date" id="ex_d" aria-label="Ngày" min="' + t.start + '" max="' + t.end + '" value="' + e.date + '"></label><button data-s="1">›</button></div></div>' +
        '<div class="tr-big"><input id="ex_a" aria-label="Số tiền" autocomplete="off" inputmode="none" placeholder="0" value="' + shown(e.amount) + '"><button class="tr-cur" data-cur="1" aria-label="Đổi loại tiền"><b>' + CUR[e.cur] + '</b><small>' + e.cur + ' ▾</small></button>' +
        (pop ? '<div class="tr-pop">' + ['VND', 'JPY', 'USD'].map(function (c) { return '<button data-c="' + c + '" class="' + (e.cur === c ? 'on' : '') + '"><span>' + CUR[c] + ' ' + c + '</span></button>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="tr-cats">' + pg.map(function (c) { return '<button class="tr-cat ' + (e.cat === c.k ? 'on' : '') + '" data-cat="' + c.k + '"><span class="e">' + esc(c.e) + '</span><span class="t">' + esc(c.n) + '</span></button>'; }).join('') + (multi ? '<button class="tr-arr" data-pg="1">' + (page ? '‹' : '›') + '</button>' : '<span></span>') + '</div>' +
        (multi ? '<div class="tr-dots"><i class="' + (page ? '' : 'on') + '"></i><i class="' + (page ? 'on' : '') + '"></i></div>' : '') +
        '<div class="tr-att" id="ex_at"></div>' +
        '<div class="tr-f"><input class="tr-in" id="ex_n" placeholder="Ghi chú" value="' + esc(e.note) + '"></div>' +
        padHTML(e.cur === 'USD') +
        '<div class="tr-save"><label class="tr-clip" aria-label="Đính kèm">' + SVG.clip + (e.att.length + files.length ? '<b>' + (e.att.length + files.length) + '</b>' : '') + '<input type="file" id="ex_f" multiple accept="image/*,application/pdf" hidden></label><button class="tr-btn" id="ex_sv">Lưu</button></div>' +
        (ed ? '<button class="tr-del" id="ex_dl">Xoá khoản chi này</button>' : ''), true);
      var at = $('#ex_at', s);
      e.att.forEach(function (f) { var d = document.createElement('div'); d.innerHTML = (f.type || '').indexOf('image') === 0 ? '' : 'PDF'; fget(f.id).then(function (b) { if (b && (f.type || '').indexOf('image') === 0) d.innerHTML = '<img src="' + URL.createObjectURL(b) + '">'; }); d.insertAdjacentHTML('beforeend', '<i data-rm="' + f.id + '">✕</i>'); at.appendChild(d); });
      files.forEach(function (f, i) { var d = document.createElement('div'); d.innerHTML = f.file.type.indexOf('image') === 0 ? '<img src="' + URL.createObjectURL(f.file) + '">' : 'PDF'; d.insertAdjacentHTML('beforeend', '<i data-rn="' + i + '">✕</i>'); at.appendChild(d); });
      var amt = $('#ex_a', s);
      // Cỡ chữ co theo độ dài để số tiền luôn hiện đủ
      function fitAmt() { var px = 38; function set() { amt.style.setProperty('font-size', px + 'px', 'important'); } set(); while (px > 16 && amt.scrollWidth > amt.clientWidth) { px -= 2; set(); } }
      amt.addEventListener('input', function () { var raw = amt.value.replace(e.cur === 'USD' ? /[^\d.]/g : /\D/g, ''); e.amount = raw; amt.value = shown(raw); fitAmt(); });
      fitAmt();
      $('#ex_d', s).onchange = function () { sync(s); draw(); };
      $('#ex_d', s).onclick = function () { try { this.showPicker(); } catch (er) { } };
      $('#ex_f', s).onchange = function (ev) { sync(s); Array.prototype.forEach.call(ev.target.files, function (f) { files.push({ id: uid(), file: f }); }); draw(); };
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-pay],button,i'); if (!b) return;
        var ds = b.dataset;
        if (ds.key) { e.amount = padKey(e.amount, ds.key); amt.value = shown(e.amount); fitAmt(); amt.focus({ preventScroll: true }); amt.setSelectionRange(amt.value.length, amt.value.length); return; }
        if (ds.s) { sync(s); var nd = addD(e.date, +ds.s); if (nd >= t.start && nd <= t.end) e.date = nd; draw(); }
        else if (ds.pay) { sync(s); e.payer = e.payer === 'co' ? 'me' : 'co'; draw(); }
        else if (ds.cur) { sync(s); pop = !pop; draw(); }
        else if (ds.c) { sync(s); e.cur = ds.c; pop = false; if (e.cur !== 'USD') e.amount = String(e.amount).replace(/\..*$/, ''); draw(); }
        else if (ds.cat) { sync(s); e.cat = ds.cat; draw(); }
        else if (ds.pg) { sync(s); page = page ? 0 : 1; draw(); }
        else if (ds.rm) { sync(s); e.att = e.att.filter(function (f) { return f.id !== ds.rm; }); draw(); }
        else if (ds.rn) { sync(s); files.splice(+ds.rn, 1); draw(); }
      });
      $('#ex_sv', s).onclick = function () {
        sync(s); var v = parseFloat(e.amount);
        if (!(v > 0)) { toast('Nhập số tiền'); return; }
        e.amount = v;
        files.forEach(function (f) { fput(f.id, f.file); e.att.push({ id: f.id, name: f.file.name, type: f.file.type }); });
        if (ed) { var removed = (ex.att || []).filter(function (o) { return !e.att.some(function (f) { return f.id === o.id; }); }); removed.forEach(function (f) { fdel(f.id); }); Object.assign(ex, e); }
        else { e.id = uid(); e.ts = Date.now(); S.exps.push(e); }
        R.selDay = e.date; save(); closeSheet(); render();
      };
      if (ed) $('#ex_dl', s).onclick = function () { (ex.att || []).forEach(function (f) { fdel(f.id); }); S.exps = S.exps.filter(function (x) { return x.id !== ex.id; }); save(); closeSheet(); render(); };
    }
    draw();
  }


  /* ---------- share a trip as a file (AirDrop, Zalo, Mail via the iOS share sheet) ---------- */
  function buildPkg(t, o) {
    var its = allOf(t.id).map(function (i) {
      var x = { kind: i.kind, title: i.title, date: i.date, start: i.start || '', end: i.end || '', loc: i.loc || '' };
      if (o.mom && i.mom) x.mom = i.mom;
      if (o.note && i.note) x.note = i.note;
      return x;
    });
    var pkg = { type: 'saleshub-trip', v: 1, exportedAt: new Date().toISOString(), trip: { name: t.name, start: t.start, end: t.end }, items: its };
    if (o.exp) pkg.exps = expsOf(t.id).map(function (e) { return { date: e.date, amount: e.amount, cur: e.cur, payer: e.payer, cat: e.cat, note: e.note || '' }; });
    return pkg;
  }
  function shareSheet(t) {
    var its = allOf(t.id), nMom = its.filter(function (i) { return i.mom; }).length, nNote = its.filter(function (i) { return i.note; }).length;
    var o = { mom: false, note: false, exp: false };
    function row(k, ic, title, sub, dis) { return '<div class="tr-tg" style="margin-top:8px"><span>' + ic + '</span><div>' + title + '<small>' + sub + '</small></div><button class="sw ' + (o[k] ? 'on' : '') + '" data-k="' + k + '" role="switch" ' + (dis ? 'disabled style="opacity:.4"' : '') + '></button></div>'; }
    function draw() {
      var risky = o.mom || o.note || o.exp;
      var s = sheet('<h2>Chia sẻ lịch trình</h2>' +
        '<div class="tr-tg" style="margin-top:8px;background:#F6F3F3;color:var(--ink)"><span>📅</span><div>Lịch trình các sự kiện<small>' + its.length + ' mục · luôn được gửi</small></div></div>' +
        row('mom', '📝', 'Kèm MOM', nMom ? nMom + ' mục có MOM đã lưu' : 'Chưa có MOM nào', !nMom) +
        row('note', '🔒', 'Kèm ghi chú cá nhân', nNote ? nNote + ' mục có ghi chú' : 'Chưa có ghi chú nào', !nNote) +
        row('exp', '💳', 'Kèm chi phí', 'Mặc định tắt') +
        (risky ? '<div class="tr-note" style="color:#B3261E">MOM, ghi chú và chi phí có thể chứa thông tin khách hàng hoặc nội bộ. Chỉ gửi cho người cần biết, theo chính sách bảo mật SESV.</div>' : '<div class="tr-note">Chỉ gửi lịch, giờ, địa điểm. Người nhận mở SalesHub rồi bấm “Nạp Data” ở tab Công tác.</div>') +
        '<div class="tr-save"><button class="tr-btn" id="shGo">Chia sẻ (AirDrop, Zalo, Mail...)</button></div>');
      s.addEventListener('click', function (ev) { var b = ev.target.closest('.sw'); if (!b || b.disabled) return; o[b.dataset.k] = !o[b.dataset.k]; draw(); });
      $('#shGo', s).onclick = function () {
        var blob = new Blob([JSON.stringify(buildPkg(t, o))], { type: 'application/json' });
        var nm = ('SalesHub-' + t.name).replace(/[^\w\u00C0-\u1EF9 -]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) + '.json';
        var f = new File([blob], nm, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) {
          navigator.share({ files: [f] }).then(closeSheet).catch(function (err) { if (err && err.name !== 'AbortError') toast('Không mở được bảng chia sẻ'); });
        } else {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nm; document.body.appendChild(a); a.click(); a.remove();
          toast('Đã tải file về máy'); closeSheet();
        }
      };
    }
    draw();
  }
  function recvTrip() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.style.display = 'none';
    inp.onchange = function () {
      var f = inp.files[0]; inp.remove(); if (!f) return;
      if (f.size > 2e6) { toast('File quá lớn'); return; }
      var r = new FileReader();
      r.onload = function () {
        var d; try { d = JSON.parse(r.result); } catch (e) { toast('File không đúng định dạng'); return; }
        var ok = function (x) { return /^\d{4}-\d\d-\d\d$/.test(String(x || '')); };
        if (!d || d.type !== 'saleshub-trip' || d.v !== 1 || !d.trip || !ok(d.trip.start) || !ok(d.trip.end) || !Array.isArray(d.items) || d.items.length > 500) { toast('Đây không phải file lịch trình SalesHub'); return; }
        var str = function (v, n) { return String(v == null ? '' : v).slice(0, n || 300); };
        var nt = { id: uid(), name: str(d.trip.name, 120) || 'Chuyến công tác nhận được', start: d.trip.start, end: d.trip.end };
        S.trips.push(nt); var n = 0;
        d.items.forEach(function (i) {
          if (!ok(i.date)) return;
          var it = { id: uid(), tripId: nt.id, kind: str(i.kind, 20) || 'other', title: str(i.title, 200) || 'Lịch trình', date: i.date, start: str(i.start, 5), end: str(i.end, 5), loc: str(i.loc, 300), gcal: false };
          if (i.mom) it.mom = str(i.mom, 5000); if (i.note) it.note = str(i.note, 2000);
          S.items.push(it); n++;
        });
        if (Array.isArray(d.exps)) d.exps.slice(0, 500).forEach(function (e, k) {
          if (!ok(e.date) || !(+e.amount > 0)) return;
          S.exps.push({ id: uid(), tripId: nt.id, date: e.date, amount: +e.amount, cur: ['VND', 'JPY', 'USD'].indexOf(e.cur) >= 0 ? e.cur : 'VND', payer: e.payer === 'me' ? 'me' : 'co', cat: str(e.cat, 20) || 'other', note: str(e.note, 300), att: [], ts: Date.now() + k });
        });
        save(); R.trip = nt.id; R.mode = 'sch'; R.near = false; R.first = 0; render(); toast('Đã nhận ' + n + ' mục lịch trình');
      };
      r.readAsText(f);
    };
    document.body.appendChild(inp); inp.click();
  }
  // Bánh răng: menu thả xuống ngay dưới nút, mỗi mục mở riêng một bộ icon
  function gearMenu() {
    if ($('#trMenu')) { closeMenu(); return; }
    var r = $('#hTrSet').getBoundingClientRect(), o = document.createElement('div'); o.id = 'trMenu';
    o.innerHTML = '<div class="tr-menu" role="menu" style="top:' + Math.round(r.bottom + 8) + 'px;right:' + Math.round(document.documentElement.clientWidth - r.right) + 'px">' +
      '<button role="menuitem" data-g="k">' + SVG.sch + '<span>Sửa icon lịch trình</span></button>' +
      '<button role="menuitem" data-g="c">' + SVG.exp + '<span>Sửa icon chi phí</span></button></div>';
    o.addEventListener('click', function (e) { var b = e.target.closest('button'); closeMenu(); if (b) iconSheet(b.dataset.g); });
    document.body.appendChild(o);
  }
  function iconSheet(g) {
    var K = kinds().map(function (x) { return Object.assign({}, x); }), C = cats().map(function (x) { return Object.assign({}, x); });
    function rows(a, g) {
      return a.map(function (x, i) { return '<div class="tr-ie"><input class="ib" data-g="' + g + '" data-i="' + i + '" data-f="e" value="' + esc(x.e) + '"><input data-g="' + g + '" data-i="' + i + '" data-f="n" value="' + esc(x.n) + '"><button data-mv="-1" data-g="' + g + '" data-i="' + i + '" ' + (i === 0 ? 'disabled' : '') + '>▲</button><button data-mv="1" data-g="' + g + '" data-i="' + i + '" ' + (i === a.length - 1 ? 'disabled' : '') + '>▼</button></div>'; }).join('');
    }
    function draw() {
      var s = sheet('<h2>' + (g === 'k' ? 'Sửa icon lịch trình' : 'Sửa icon chi phí') + '</h2><div class="tr-card">' + rows(g === 'k' ? K : C, g) + '</div>' +
        '<div class="tr-note">Xoá icon cũ rồi gõ hoặc chèn emoji từ bàn phím iPhone. Xoá trống tên để bỏ mục.</div><div class="tr-save"><button class="tr-btn ghost" id="ie_r">Mặc định</button><button class="tr-btn" id="ie_s">Lưu</button></div>');
      function rd() { s.querySelectorAll('input[data-g]').forEach(function (inp) { var a = inp.dataset.g === 'k' ? K : C, x = a[+inp.dataset.i]; var v = inp.value.trim(); if (inp.dataset.f === 'e') { var g = (window.Intl && Intl.Segmenter) ? Array.from(new Intl.Segmenter().segment(v), function (z) { return z.segment; })[0] : Array.from(v)[0]; x.e = g || x.e; } else x.n = inp.value; }); }
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('button'); if (!b || !b.dataset.mv) return; rd();
        var a = b.dataset.g === 'k' ? K : C, i = +b.dataset.i, j = i + +b.dataset.mv, tmp = a[i]; a[i] = a[j]; a[j] = tmp; draw();
      });
      $('#ie_r', s).onclick = function () { if (g === 'k') K = KINDS0.map(function (x) { return Object.assign({}, x); }); else C = CATS0.map(function (x) { return Object.assign({}, x); }); draw(); };
      $('#ie_s', s).onclick = function () {
        rd(); var fk = K.filter(function (x) { return x.n.trim(); }), fc = C.filter(function (x) { return x.n.trim(); });
        if (!fk.length || !fc.length) { toast('Cần giữ ít nhất một mục'); return; }
        S.icons = { kinds: fk, cats: fc }; save(); closeSheet(); render();
      };
    }
    draw();
  }

  /* ---------- tải chứng từ của chuyến: chia sẻ ảnh/PDF hóa đơn, tên file có ngày ---------- */
  function exportReceipts(t) {
    var list = [];
    expsOf(t.id).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (e) {
      (e.att || []).forEach(function (f, i) { list.push({ e: e, f: f, i: i }); });
    });
    if (!list.length) { toast('Chuyến này chưa có ảnh hóa đơn nào'); return; }
    toast('Đang chuẩn bị ' + list.length + ' chứng từ...');
    Promise.all(list.map(function (x) { return fget(x.f.id); })).then(function (blobs) {
      var files = [], cnt = {};
      blobs.forEach(function (b, k) {
        if (!b) return;
        var x = list[k], ext = ((x.f.name || '').match(/\.[a-z0-9]+$/i) || [(x.f.type || '').indexOf('pdf') >= 0 ? '.pdf' : '.jpg'])[0];
        var base = x.e.date + '_' + catOf(x.e.cat).n.replace(/[^\wÀ-ỹ]+/g, '-') + '_' + (x.e.payer === 'co' ? 'CongTy' : 'CaNhan');
        cnt[base] = (cnt[base] || 0) + 1;
        files.push(new File([b], base + (cnt[base] > 1 ? '_' + cnt[base] : '') + ext, { type: x.f.type || b.type || 'application/octet-stream' }));
      });
      if (!files.length) { toast('Không tìm thấy file hóa đơn trên máy'); return; }
      if (navigator.canShare && navigator.canShare({ files: files })) {
        navigator.share({ files: files }).catch(function () { });
      } else {
        files.forEach(function (f, i) { setTimeout(function () { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }, i * 300); });
      }
    });
  }
  // Tìm kiếm trong Công tác: tên chuyến, lịch trình, chi phí
  function search(q) {
    var SH = window.SalesHub, out = [];
    S.trips.forEach(function (t) { if (SH.match(q, [t.name])) out.push({ ic: '✈️', title: t.name, sub: dm(t.start) + ' – ' + dm(t.end), go: function () { R.trip = t.id; R.mode = 'sch'; render(); } }); });
    S.items.forEach(function (i) { var t = trip(i.tripId); if (t && SH.match(q, [i.title, i.loc])) out.push({ ic: kindOf(i.kind).e, title: i.title, sub: dl(i.date) + (i.start ? ' ' + i.start : '') + ' · ' + t.name, go: function () { R.trip = t.id; R.mode = 'sch'; render(); } }); });
    S.exps.forEach(function (e) { var t = trip(e.tripId); if (t && SH.match(q, [e.note, catOf(e.cat).n])) out.push({ ic: catOf(e.cat).e, title: (e.note || catOf(e.cat).n) + ' · ' + fmt(e.amount, e.cur), sub: dl(e.date) + ' · ' + t.name, go: function () { R.trip = t.id; R.mode = 'exp'; R.selDay = e.date; render(); } }); });
    return out;
  }
  // Chuyến tạo từ Lịch trước khi có module Công tác nằm ở calData.trips: chuyển hết sang kho chung
  function migrateCal() {
    if (DEMO) return;
    try {
      var c = JSON.parse(localStorage.getItem('calData')) || {};
      if (!c.trips || !c.trips.length) return;
      c.trips.forEach(function (x) { if (x && x.name && x.start && !S.trips.some(function (t) { return t.id === x.id; })) S.trips.push({ id: x.id || uid(), name: x.name, start: x.start, end: x.end || x.start }); });
      c.trips = []; localStorage.setItem('calData', JSON.stringify(c)); save();
    } catch (e) { }
  }

  /* ---------- shell integration ---------- */
  function enter() {
    if (active) return;
    view = $('#view'); if (!view) return;
    active = true; saved = view.innerHTML; document.body.classList.add('view-trips');
    if (!$('#trFilter')) { var fb = document.createElement('button'); fb.className = 'b'; fb.id = 'trFilter'; fb.setAttribute('aria-label', 'Lọc theo năm, tháng'); fb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8.2V19l-4 2v-7.8z"/></svg>'; fb.onclick = openPicker; var first = $('.hero .top .b'); if (first) first.parentNode.insertBefore(fb, first); else $('.hero .top').appendChild(fb); }
    if (!R.rot) { R.rot = true; document.addEventListener('sh:rotate', function () { if (active) { render(); } }); }
    if (!$('#trMode')) { var m = document.createElement('div'); m.className = 'tr-mode'; m.id = 'trMode'; $('.hero .in').appendChild(m); m.addEventListener('click', onMode); }
    render();
  }
  function goTrip(id) { if (!active) { var b = $('#tabs .tab[data-view=trips]'); if (b) b.click(); } R.trip = id; R.mode = 'sch'; R.near = false; R.first = 0; R.selDay = null; R.peek = null; R.open = {}; R.pos = null; render(); window.scrollTo(0, 0); }
  function onMode(e) {
    if (e.target.closest('[data-rt]')) { e.stopPropagation(); S.rt = !S.rt; save(); render(); return; }
    var b = e.target.closest('[data-m]'); if (b) { R.mode = b.dataset.m; render(); }
  }
  function leave() {
    if (!active) return; active = false; closeSheet();
    document.body.classList.remove('view-trips');
    var m = $('#trMode'); if (m) m.remove();
    var fbn = $('#trFilter'); if (fbn) fbn.remove();
    if (view && view.querySelector('.tr-wrap') && saved != null) view.innerHTML = saved;
    saved = null;
  }
  // Vuốt (hoặc kéo chuột): từ mép trái sang phải để về danh sách; sang trái trên một chuyến hoặc một khoản chi để hiện nút
  var swipe = { at: 0 };
  function bindSwipe(root) {
    var st = null;
    function start(p, target) {
      if (target.closest('.tr-act')) { st = null; return; } // đang bấm Chia sẻ hoặc Xoá, giữ hàng mở
      var row = target.closest('.tr-sw .tr-trip,.tr-sw .tr-row'), wrap = row && row.parentElement;
      st = { x: p.clientX, y: p.clientY, row: row, w: wrap ? wrap.querySelector('.tr-act').offsetWidth : 0, open: !!wrap && wrap.classList.contains('open'), edge: p.clientX < 28 && !!R.trip };
      root.querySelectorAll('.tr-sw.open').forEach(function (w) { if (w !== wrap) w.classList.remove('open'); });
    }
    function move(p) {
      if (!st) return; var dx = p.clientX - st.x, dy = p.clientY - st.y;
      if (Math.abs(dx) <= 10 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      swipe.at = Date.now();
      if (st.row) st.row.parentElement.classList.add('drag');
      if (st.row) st.row.style.transform = 'translateX(' + Math.min(0, Math.max(-st.w, dx - (st.open ? st.w : 0))) + 'px)';
    }
    function end(p) {
      if (!st) return; var dx = p.clientX - st.x, dy = p.clientY - st.y, s0 = st; st = null;
      if (s0.edge && dx > 70 && Math.abs(dy) < 50) { swipe.at = Date.now(); R.trip = null; render(); return; }
      if (!s0.row) return;
      var w = s0.row.parentElement, flat = Math.abs(dy) < 40; s0.row.style.transform = ''; w.classList.remove('drag');
      if (s0.open) { if (dx > 30 || Math.abs(dx) < 10) { w.classList.remove('open'); swipe.at = Date.now(); } }
      else if (dx < -40 && flat) { w.classList.add('open'); swipe.at = Date.now(); }
    }
    function cancel() { if (st && st.row) { st.row.style.transform = ''; st.row.parentElement.classList.remove('drag'); } st = null; }
    root.addEventListener('touchstart', function (e) { start(e.touches[0], e.target); }, { passive: true });
    root.addEventListener('touchmove', function (e) { move(e.touches[0]); }, { passive: true });
    root.addEventListener('touchend', function (e) { end(e.changedTouches[0]); }, { passive: true });
    root.addEventListener('touchcancel', cancel, { passive: true });
    root.addEventListener('mousedown', function (e) { if (e.button === 0 && Date.now() - swipe.at > 450) start(e, e.target); });
    document.addEventListener('mousemove', function (e) { if (e.buttons & 1) move(e); });
    document.addEventListener('mouseup', end);
  }
  function init() {
    load(); migrateCal(); view = $('#view');
    var tabs = $('#tabs'); if (!tabs || !view) return;
    view.addEventListener('click', function (e) { if (Date.now() - swipe.at < 450) return; if (active) onClick(e); });
    bindSwipe(view);
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      if (b.dataset.view === 'trips') { enter(); } else leave();
    });
    window.SalesHub = window.SalesHub || {};
    window.SalesHub.search = window.SalesHub.search || {};
    // Màn khác tự mở tab (quét thẻ xong, mở khách từ lịch trình) không qua nút tab: cũng phải dọn phần đầu trang của Công tác
    var show0 = window.SalesHub.show; if (show0) window.SalesHub.show = function (v, o) { if (v !== 'trips') leave(); return show0(v, o); };
    window.SalesHub.search.trips = function (q) { var r = search(q); return r.map(function (x) { var g = x.go; x.go = function () { if (!active) { var b = $('#tabs .tab[data-view=trips]'); if (b) b.click(); } g(); }; return x; }); };
    window.SalesHub.trips = {
      list: function () { return S.trips.slice(); },
      items: function (id) { return itemsOf(id); },
      allItems: function () { return S.items; },
      touch: function () { save(); if (active && !sheetEl) render(); },
      open: function (id) { goTrip(id); },
      editItem: function (id) { var i = S.items.filter(function (x) { return x.id === id; })[0]; if (i) { goTrip(i.tripId); itemSheet(trip(i.tripId), i); } },
      openCreate: function () { var b = $('#tabs .tab[data-view=trips]'); if (b) b.click(); tripSheet(); },
      add: function (o) {
        o = o || {};
        var n = String(o.name || '').trim(), a = o.start, b = o.end;
        if (!n || !a || !b || b < a) return null;
        var nt = { id: uid(), name: n, start: a, end: b };
        S.trips.push(nt); save();
        if (active) render();
        return nt;
      }
    };
    setInterval(function () { if (active && !sheetEl && R.trip && S.rt) render(); }, 60000);
    var on = $('#tabs .tab.on'); if ((on && on.dataset.view === 'trips') || DEMO) { var tb = $('#tabs .tab[data-view=trips]'); if (tb) tb.click(); }
    if (DEMO) { R.trip = 'demo'; render(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
