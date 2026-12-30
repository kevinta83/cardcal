/* MeishiDesk - Cong tac (business trips): itinerary timeline, expenses, icon editor.
   Self-contained module. Data is kept on this device (localStorage + IndexedDB for receipt files).
   Optional hooks other modules may provide: SalesHub.ai.extractItinerary(file), SalesHub.gcal.upsertEvent(item, trip),
   SalesHub.contacts.pick(). No keys or customer data live in this file. */
(function () {
  'use strict';
  var DEMO = location.hash.indexOf('trips/demo') >= 0;
  var KEY = DEMO ? 'sh.trips.demo' : 'sh.trips.v1';
  var KC = { flight: '#D9362B', move: '#B07A12', hotel: '#7B4FC9', meet: '#1C9A5B', meal: '#E0701A', other: '#0E93A3' };
  var DAYC = ['#E8392B', '#1A6FD6', '#0F8B7B', '#C27A00', '#6B4FBB', '#D6336C'];
  function T(vi, en, ja) { return window.SalesHub.t('', vi, en, ja); }
  function L() { return window.SalesHub.lang(); }
  var DOWS = { vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ja: ['日', '月', '火', '水', '木', '金', '土'] };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DOW = { length: 7 }; [0, 1, 2, 3, 4, 5, 6].forEach(function (i) { Object.defineProperty(DOW, i, { get: function () { return (DOWS[L()] || DOWS.vi)[i]; } }); });
  var KINDS0 = [{ k: 'flight', e: '✈️', n: 'Bay', en: 'Flight', ja: 'フライト' }, { k: 'move', e: '🚗', n: 'Di chuyển', en: 'Transfer', ja: '移動' }, { k: 'hotel', e: '🏨', n: 'Khách sạn', en: 'Hotel', ja: 'ホテル' },
    { k: 'meet', e: '🤝', n: 'Gặp khách', en: 'Meeting', ja: '面談' }, { k: 'meal', e: '🍽️', n: 'Ăn uống', en: 'Meal', ja: '食事' }, { k: 'other', e: '📌', n: 'Khác', en: 'Other', ja: 'その他' }];
  var CATS0 = [{ k: 'meal', e: '🍜', n: 'Ăn uống', en: 'Meals', ja: '食事代' }, { k: 'taxi', e: '🚕', n: 'Taxi', en: 'Taxi', ja: 'タクシー' }, { k: 'hotel', e: '🏨', n: 'Khách sạn', en: 'Hotel', ja: '宿泊費' },
    { k: 'fly', e: '✈️', n: 'Vé bay', en: 'Airfare', ja: '航空券' }, { k: 'gift', e: '🎁', n: 'Quà tặng', en: 'Gifts', ja: '手土産' }, { k: 'park', e: '🅿️', n: 'Gửi xe', en: 'Parking', ja: '駐車場代' },
    { k: 'tel', e: '📱', n: 'Điện thoại', en: 'Phone', ja: '通信費' }, { k: 'visa', e: '🛂', n: 'Visa', en: 'Visa', ja: 'ビザ' }, { k: 'print', e: '🖨️', n: 'In ấn', en: 'Printing', ja: '印刷代' }, { k: 'other', e: '🧾', n: 'Khác', en: 'Other', ja: 'その他' }];
  // Tên mặc định hiện theo ngôn ngữ app; tên người dùng tự đặt giữ nguyên
  function nmOf(list, x) {
    var d = list.filter(function (o) { return o.k === x.k; })[0], n = String(x.n || '');
    return d && (n === d.n || n === d.en || n === d.ja) ? T(d.n, d.en, d.ja) : n;
  }
  function nmK(x) { return nmOf(KINDS0, x); }
  function nmC(x) { return nmOf(CATS0, x); }
  var SVG = {
    sch: '<svg viewBox="0 0 24 24"><path d="M8 2v4M16 2v4M3 9h18"/><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M12 13v3l2 1"/></svg>',
    exp: '<svg viewBox="0 0 24 24"><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 13.5h.01"/></svg>',
    xls: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/></svg>',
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
  function dm(s) { var d = pd(s), l = L(); return l === 'en' ? d.getDate() + ' ' + MON[d.getMonth()] : l === 'ja' ? (d.getMonth() + 1) + '/' + d.getDate() : d.getDate() + '/' + (d.getMonth() + 1); }
  function dl(s) { var d = pd(s), l = L(); return l === 'ja' ? dm(s) + '(' + DOW[d.getDay()] + ')' : DOW[d.getDay()] + ' ' + dm(s); }
  function dly(s) { var l = L(), y = s.slice(0, 4); return l === 'ja' ? y + '/' + dl(s) : l === 'en' ? dl(s) + ' ' + y : dl(s) + '/' + y; }
  function nDays(n) { return T(n + ' ngày', n + (n === 1 ? ' day' : ' days'), n + '日'); }
  function nItems(n) { return T(n + ' mục', n + (n === 1 ? ' item' : ' items'), n + '件'); }
  function today() { return ymd(new Date()); }
  function days(t) { var n = Math.min(31, diff(t.start, t.end) + 1), a = []; for (var i = 0; i < n; i++) a.push(addD(t.start, i)); return a; }
  // Ngày của chuyến + ngày có chi phí nằm ngoài khoảng (sau khi rút ngắn chuyến): khoản đã nhập không bao giờ bị ẩn
  function xdays(t) { return days(t).concat(expsOf(t.id).map(function (e) { return e.date; })).filter(function (d, i, l) { return d && l.indexOf(d) === i; }).sort(); }
  function tmin(s) { if (!s) return null; var a = s.split(':'); return +a[0] * 60 + +a[1]; }
  function frac(s) { var m = tmin(s); if (m == null) m = 540; return Math.max(0, Math.min(1, (m / 60 - 6) / 16)); }
  function toast(m, ms) { window.SalesHub.toast(m, ms); }
  // Một kiểu viết tiền cho cả app: 600K, 1,2 triệu, 300 USD, 30.000 JPY. dec = số lẻ của phần triệu (mặc định đủ đến nghìn đồng)
  function fmt(a, c, dec) {
    a = +a || 0; var lc = L() === 'vi' ? 'vi-VN' : 'en-US', f = function (v, d) { return v.toLocaleString(lc, { maximumFractionDigits: d }); };
    if (c === 'JPY') return f(Math.round(a), 0) + ' JPY';
    if (c === 'USD') return f(a, 2) + ' USD';
    if (Math.round(a / 100) >= 10000) return f(a / 1e6, dec == null ? 3 : dec) + T(' triệu', 'M', 'M');
    return a >= 1000 ? f(a / 1000, 1) + 'K' : Math.round(a) + 'đ';
  }
  // Tổng theo từng loại tiền, không quy đổi: ['750K', '300 USD']
  function sums(list, dec) {
    var m = {}; list.forEach(function (e) { var c = e.cur || 'VND'; m[c] = (m[c] || 0) + (+e.amount || 0); });
    var o = ['VND', 'USD', 'JPY'].filter(function (c) { return m[c]; }).map(function (c) { return fmt(m[c], c, dec); });
    return o.length ? o : ['0đ'];
  }
  function sumStr(list) { return sums(list).join(' + '); }
  function sumHTML(list, dec) { var a = sums(list, dec); return '<b>' + esc(a[0]) + '</b>' + a.slice(1).map(function (x) { return '<em class="fx">+ ' + esc(x) + '</em>'; }).join(''); }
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
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } document.dispatchEvent(new Event('sh:tripsave')); }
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
  function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }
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
    var gear = $('#hTrSet'); if (gear) { gear.hidden = false; gear.onclick = function () { iconSheet(R.mode === 'exp' && R.trip ? 'c' : 'k'); }; }
    renderMode(t);
    gHead(t);
    view.innerHTML = '<div class="tr-wrap' + (t ? '' : ' lst') + '">' + (t ? detailHTML(t) : listHTML()) + '</div>' + (t ? '' : '<div class="tr-bar"><button class="btn3d tr-b1" data-a="newtrip">' + T('＋ Tạo công tác', '＋ New trip', '＋ 出張の作成') + '</button><button class="tr-btn ghost tr-b2" data-a="vna">' + T('✈ Hóa đơn VAT VMB', '✈ Flight invoice', '✈ 航空券請求書') + '</button></div>');
    afterRender(t);
  }
  function renderMode(t) {
    var m = $('#trMode'); if (!m) return;
    if (!t) { m.innerHTML = ''; m.style.display = 'none'; return; }
    m.style.display = '';
    var live = liveNow(t), its = allOf(t.id), ex = expsOf(t.id), nm = its.filter(function (i) { return i.kind === 'meet'; }).length;
    m.innerHTML = '<button class="tr-mb ' + (R.mode === 'sch' ? 'on' : '') + '" data-m="sch">' + SVG.sch + '<div><b>' + T('Lịch trình', 'Itinerary', '行程') + '</b><span>' + nItems(its.length) + (nm ? ' · ' + T(nm + ' buổi gặp', nm + (nm === 1 ? ' meeting' : ' meetings'), '面談' + nm + '件') : '') + '</span></div>' +
      (live ? '<span class="tr-rt ' + (S.rt ? 'on' : '') + '" data-rt="1" role="switch" aria-checked="' + !!S.rt + '"></span>' : '') + '</button>' +
      '<button class="tr-mb ' + (R.mode === 'exp' ? 'on' : '') + '" data-m="exp">' + SVG.exp + '<div><b>' + T('Chi phí', 'Expenses', '経費') + '</b><span>' + esc(sumStr(ex)) + '</span></div></button>';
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
    if (q.scope === 'all') return T('Tất cả chuyến', 'All trips', 'すべての出張');
    if (q.scope === 'year') return T('Năm ' + q.year, String(q.year), q.year + '年');
    return T('Tháng ' + pad(q.month) + '/' + q.year, MON[q.month - 1] + ' ' + q.year, q.year + '年' + q.month + '月');
  }
  // ---- Màn danh sách: thẻ vé cho chuyến đáng chú ý nhất, dải số liệu, các chuyến còn lại ----
  var CITY = { HAN: ['Hà Nội', 'ha ?noi|noi bai|hn'], SGN: ['TP. HCM', 'ho chi minh|tp\\.? ?hcmc?|hcmc?|sai ?gon|tan son nhat'], DAD: ['Đà Nẵng', 'da ?nang'], HPH: ['Hải Phòng', 'hai ?phong|cat bi'],
    VII: ['Vinh', 'vinh|nghe an'], VCA: ['Cần Thơ', 'can tho'], HUI: ['Huế', 'hue|phu bai'], CXR: ['Nha Trang', 'nha trang|cam ranh'], DLI: ['Đà Lạt', 'da lat|lien khuong'], PQC: ['Phú Quốc', 'phu quoc'],
    THD: ['Thanh Hóa', 'thanh hoa|tho xuan'], UIH: ['Quy Nhơn', 'quy nhon|phu cat'], BMV: ['Buôn Ma Thuột', 'buon ma thuot'], PXU: ['Pleiku', 'pleiku'], VDH: ['Đồng Hới', 'dong hoi'], VDO: ['Vân Đồn', 'van don'],
    VCL: ['Chu Lai', 'chu lai'], TBB: ['Tuy Hòa', 'tuy hoa'], DIN: ['Điện Biên', 'dien bien'], VCS: ['Côn Đảo', 'con dao'], VKG: ['Rạch Giá', 'rach gia'], CAH: ['Cà Mau', 'ca mau'],
    NRT: ['Tokyo', 'narita'], HND: ['Tokyo', 'haneda'], KIX: ['Osaka', 'osaka|kansai'], NGO: ['Nagoya', 'nagoya'], FUK: ['Fukuoka', 'fukuoka'], BKK: ['Bangkok', 'bangkok'], SIN: ['Singapore', 'singapore'], ICN: ['Seoul', 'seoul|incheon'], TPE: ['Đài Bắc', 'taipei'], HKG: ['Hong Kong', 'hong ?kong'] };
  // Tên thành phố trên vé theo ngôn ngữ app (tiếng Việt lấy từ CITY)
  var CITYL = { HAN: ['Hanoi', 'ハノイ'], SGN: ['Ho Chi Minh', 'ホーチミン'], DAD: ['Da Nang', 'ダナン'], HPH: ['Hai Phong', 'ハイフォン'], VII: ['Vinh', 'ヴィン'], VCA: ['Can Tho', 'カントー'], HUI: ['Hue', 'フエ'], CXR: ['Nha Trang', 'ニャチャン'], DLI: ['Da Lat', 'ダラット'], PQC: ['Phu Quoc', 'フーコック'],
    THD: ['Thanh Hoa', 'タインホア'], UIH: ['Quy Nhon', 'クイニョン'], BMV: ['Buon Ma Thuot', 'バンメトート'], PXU: ['Pleiku', 'プレイク'], VDH: ['Dong Hoi', 'ドンホイ'], VDO: ['Van Don', 'ヴァンドン'], VCL: ['Chu Lai', 'チューライ'], TBB: ['Tuy Hoa', 'トゥイホア'], DIN: ['Dien Bien', 'ディエンビエン'], VCS: ['Con Dao', 'コンダオ'], VKG: ['Rach Gia', 'ラックザー'], CAH: ['Ca Mau', 'カマウ'],
    NRT: ['Tokyo', '東京'], HND: ['Tokyo', '東京'], KIX: ['Osaka', '大阪'], NGO: ['Nagoya', '名古屋'], FUK: ['Fukuoka', '福岡'], BKK: ['Bangkok', 'バンコク'], SIN: ['Singapore', 'シンガポール'], ICN: ['Seoul', 'ソウル'], TPE: ['Taipei', '台北'], HKG: ['Hong Kong', '香港'] };
  function cityNm(c) { var l = L(), x = CITYL[c]; return l === 'en' && x ? x[0] : l === 'ja' && x ? x[1] : CITY[c][0]; }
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
  function end(c, right) { return '<span class="ta-end' + (right ? ' r' : '') + '"><b>' + c + '</b><i>' + cityNm(c) + '</i></span>'; }
  function line(no, back) { return '<span class="ta-leg' + (back ? ' back' : '') + '">' + (no ? '<em>' + no + '</em>' : '') + '<span class="ta-fly">' + PLANE + '</span></span>'; }
  // Vẽ lộ trình: khứ hồi gộp một vé hai đường; một chiều một đường; nhiều chặng thì mỗi chặng một hàng
  function routeHTML(a) {
    var go = a[0], back = a[1];
    if (a.length === 1) return '<span class="ta-route">' + end(go.from) + '<span class="ta-mid">' + line(go.no) + '</span>' + end(go.to, true) + '</span><span class="ta-times"><span>' + T('Đi ', 'Depart ', '出発 ') + when(go) + '</span></span>';
    if (a.length === 2 && back.from === go.to && back.to === go.from) {
      return '<span class="ta-route">' + end(go.from) + '<span class="ta-mid">' + line(go.no) + line(back.no, true) + '</span>' + end(go.to, true) + '</span>' +
        '<span class="ta-times"><span>' + T('Đi ', 'Depart ', '往路 ') + when(go) + '</span><span>' + T('Về ', 'Return ', '復路 ') + when(back) + '</span></span>';
    }
    return '<span class="ta-legs">' + a.slice(0, 5).map(function (l) {
      return '<span><b>' + l.from + ' → ' + l.to + '</b><em>' + l.no + '</em><i>' + when(l) + '</i></span>';
    }).join('') + '</span>';
  }
  function destName(t) { return String(t.name || '').replace(/\s*[·–-]\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?(\s*[–-]\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?)?\s*$/, '') || t.name; }
  function span(t) {
    var y = +t.end.slice(0, 4), tail = y === new Date().getFullYear() ? '' : T('/' + y, ' ' + y, ' (' + y + '年)');
    return (t.start === t.end ? dm(t.start) : dm(t.start) + ' – ' + dm(t.end)) + tail;
  }
  function swRow(t, cls, inner) {
    return '<div class="tr-sw ' + cls + '"><div class="tr-act"><button class="sh" data-a="share" data-id="' + t.id + '">' + T('Chia sẻ', 'Share', '共有') + '</button><button class="rm" data-a="deltrip" data-id="' + t.id + '">' + T('Xóa', 'Delete', '削除') + '</button></div><button class="tr-trip" data-a="opentrip" data-id="' + t.id + '">' + inner + '</button></div>';
  }
  function heroHTML(t) {
    var st = state(t), now = today(), n = diff(t.start, t.end) + 1, its = allOf(t.id), a = legs(its), name = destName(t);
    var ago = diff(t.end, now);
    var dd = diff(now, t.start), di = diff(t.start, now) + 1;
    var pill = st === 'live' ? T('Ngày ' + di + '/' + n, 'Day ' + di + '/' + n, di + '/' + n + '日目') : st === 'future' ? (dd === 1 ? T('Ngày mai', 'Tomorrow', '明日') : T('Còn ' + dd + ' ngày', 'In ' + dd + ' days', 'あと' + dd + '日')) : (ago === 1 ? T('Hôm qua', 'Yesterday', '昨日') : T(ago + ' ngày trước', ago + ' days ago', ago + '日前'));
    var label = st === 'live' ? T('Đang công tác', 'On trip', '出張中') : st === 'future' ? T('Chuyến sắp tới', 'Upcoming trip', '次の出張') : T('Chuyến gần nhất', 'Latest trip', '直近の出張');
    var isCity = a.length && new RegExp('^(?:' + CITY[a[0].to][1] + ')$').test(plain(name).toLowerCase());
    var body = a.length ? routeHTML(a) + (isCity ? '' : '<span class="ta-sub">' + esc(name) + '</span>')
      : '<span class="ta-dest' + (name.length > 14 ? ' long' : '') + '">' + esc(name) + '</span><span class="ta-sub">' + dl(t.start) + (n > 1 ? ' – ' + dl(t.end) : '') + '</span>';
    return swRow(t, 'ta-hero ' + st, '<span class="ta-top"><span class="ta-head"><span class="ta-pill">' + pill + '</span><em>' + label + '</em></span>' + body + '</span>' +
      '<span class="ta-cut"></span><span class="ta-bot"><span><small>' + T('Thời gian', 'Dates', '期間') + '</small><b>' + span(t) + '</b></span><span><small>' + T('Số ngày', 'Days', '日数') + '</small><b>' + nDays(n) + '</b></span><span><small>' + T('Sự kiện', 'Events', '予定') + '</small><b>' + nItems(its.length) + '</b></span></span>');
  }
  function rowHTML(t, payer) {
    var st = state(t), n = diff(t.start, t.end) + 1;
    var cost = expsOf(t.id).filter(function (e) { return e.payer === payer; });
    return swRow(t, 'ta-row', '<span class="ta-day"><b>' + pd(t.start).getDate() + '</b><small>' + T('THG ' + (pd(t.start).getMonth() + 1), MON[pd(t.start).getMonth()].toUpperCase(), (pd(t.start).getMonth() + 1) + '月') + '</small></span>' +
      '<span class="ta-t"><b>' + esc(destName(t)) + '</b><span>' + nDays(n) + ' · ' + span(t) + '</span></span>' +
      (st === 'live' ? '<span class="tr-play" title="' + T('Đang diễn ra', 'In progress', '進行中') + '" aria-label="' + T('Đang diễn ra', 'In progress', '進行中') + '"><svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg></span>' : '<span class="ta-c">' + sumHTML(cost, 1) + '</span>'));
  }
  function statsHTML() {
    var pf = R.stat.payer || '', now = today(), dayN = 0;
    var trips = S.trips.filter(inScopeTrip).filter(function (t) { return !pf || expsOf(t.id).some(function (e) { return e.payer === pf && inScopeDay(e.date); }); });
    trips.forEach(function (t) { dayN += days(t).filter(inScopeDay).length; });
    var exps = S.exps.filter(function (e) { return inScopeDay(e.date) && trips.some(function (t) { return t.id === e.tripId; }); });
    function money(p, label) {
      var l = exps.filter(function (e) { return e.payer === p; });
      return '<div class="tr-tile ' + p + (pf === p ? ' sel' : pf ? ' dim' : '') + '" data-a="payer" data-p="' + p + '" role="button" aria-pressed="' + (pf === p) + '">' + sumHTML(l, 1) + '<small>' + label + '</small></div>';
    }
    var tiles = '<div class="tr-stats"><div class="tr-tile"><b>' + trips.length + '</b><small>' + T('Chuyến', 'Trips', '出張') + '</small></div><div class="tr-tile"><b>' + dayN + '</b><small>' + T('Ngày CT', 'Trip days', '出張日数') + '</small></div>' + money('co', T('Công ty', 'Company', '会社')) + money('me', T('Cá nhân', 'Personal', '自費')) + '</div>';
    function byStart(x, y) { return x.start < y.start ? -1 : x.start > y.start ? 1 : 0; }
    var upcoming = trips.filter(function (t) { return t.end >= now; }).sort(byStart);
    var past = trips.filter(function (t) { return t.end < now; }).sort(byStart);
    // Điểm nhấn: chuyến đang đi, rồi chuyến sắp tới gần nhất; không có thì chuyến vừa đi gần đây nhất
    var hero = upcoming[0] || past.reduce(function (m, t) { return !m || t.end > m.end ? t : m; }, null);
    // Danh sách dưới luôn có đủ mọi chuyến, kể cả chuyến đang ở thẻ trên cùng và chuyến được chia sẻ (có src)
    if (R.stat.sort === 'desc') past.reverse();
    var scope = (R.stat.scope === 'all' ? '' : scopeLabel()) + (pf ? (R.stat.scope === 'all' ? '' : ' · ') + (pf === 'co' ? T('Công ty', 'Company', '会社払い') : T('Cá nhân', 'Personal', '自費')) : '');
    var sortBtn = '<button class="tr-sortb" data-a="sort" aria-label="' + T('Đổi thứ tự', 'Change order', '並び替え') + '" title="' + T('Đổi thứ tự', 'Change order', '並び替え') + '"><svg viewBox="0 0 24 24"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg></button>';
    function section(title, list, btn) {
      return list.length ? '<div class="tr-lb ta-sec"><span>' + title + '</span>' + (btn || '') + '</div>' + list.map(function (t) { return rowHTML(t, pf || 'co'); }).join('') : '';
    }
    var top = (scope ? '<div class="tr-lb ta-scope"><span>' + esc(scope) + '</span></div>' : '') + (hero ? heroHTML(hero) : '') + tiles;
    var rest = trips.length ? section(T('Sắp tới', 'Upcoming', '今後'), upcoming) + section(T('Đã đi', 'Past', '過去'), past, past.length > 1 ? sortBtn : '') : '<div class="tr-empty">' + T('Không có chuyến công tác trong kỳ này.', 'No trips in this period.', 'この期間の出張はありません。') + '</div>';
    return '<div class="ta"><div>' + top + '</div><div>' + rest + '</div></div>';
  }
  function listHTML() {
    // Không có chuyến nào: vẫn giữ khung thẻ trên cùng, chỉ không có chữ
    if (!S.trips.length) return '<div class="ta"><div><div class="ta-blank"><span class="ta-top"></span><span class="ta-cut"></span><span class="ta-bot"></span></div></div><div></div></div>';
    return statsHTML();
  }
  function openPicker() {
    var cur = new Date().getFullYear(), ys = {}; ys[cur] = 1;
    S.trips.forEach(function (t) { ys[+t.start.slice(0, 4)] = 1; ys[+t.end.slice(0, 4)] = 1; });
    var years = Object.keys(ys).map(Number).sort(function (a, b) { return a - b; });
    var q = JSON.parse(JSON.stringify(R.stat));
    function draw() {
      var s = sheet('<h2>' + T('Chọn thời gian thống kê', 'Select period', '集計期間の選択') + '</h2>' +
        '<button class="tr-opt ' + (q.scope === 'all' ? 'pri' : '') + '" data-p="all" style="grid-template-columns:1fr;justify-items:center"><b>' + T('Tất cả chuyến', 'All trips', 'すべての出張') + '</b></button>' +
        '<div class="tr-lb" style="margin-top:14px">' + T('Năm · vuốt để chọn', 'Year · swipe to choose', '年（スワイプで選択）') + '</div><div class="tr-strip">' + years.map(function (y) {
          return '<button data-y="' + y + '" class="' + (q.scope !== 'all' && q.year === y ? 'on' : '') + '">' + y + '</button>';
        }).join('') + '</div>' +
        '<div class="tr-lb" style="margin-top:14px">' + T('Tháng trong năm ' + q.year + ' · vuốt để chọn', 'Months of ' + q.year + ' · swipe to choose', q.year + '年の月（スワイプで選択）') + '</div><div class="tr-strip">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (m) {
          var has = S.trips.some(function (t) { return t.start.slice(0, 7) === q.year + '-' + pad(m) || t.end.slice(0, 7) === q.year + '-' + pad(m); });
          return '<button data-mo="' + m + '" class="' + (q.scope === 'month' && q.month === m ? 'on' : '') + (has ? '' : ' dis') + '">' + T('T' + m, MON[m - 1], m + '月') + '</button>';
        }).join('') + '</div>' +
        '<div class="tr-save"><button class="tr-btn" id="pk-ok">' + T('Xem thống kê', 'Show stats', '集計の表示') + '</button></div>');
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
    var head = '<div class="tr-hd"><button class="tr-back" data-a="back" aria-label="' + T('Về List công tác', 'Back to trips', '出張一覧に戻る') + '"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button class="tr-nm" data-a="edittrip" aria-label="' + T('Sửa tên và ngày', 'Edit name and dates', '名前・日付の編集') + '"><b>' + esc(t.name) + '</b><span>' + (t.name.indexOf(dm(t.start)) >= 0 ? '' : dm(t.start) + ' – ' + dm(t.end)) + '</span></button>' + '<button class="tr-plain" data-a="share" data-id="' + t.id + '" aria-label="' + T('Chia sẻ', 'Share', '共有') + '"><svg viewBox="0 0 24 24"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v7.5h14V12"/></svg></button>' + '<button class="tr-note' + (t.note ? ' on' : '') + '" data-a="tnote" data-id="' + t.id + '" aria-label="' + T('Ghi chú chuyến', 'Trip note', '出張メモ') + '" title="' + T('Ghi chú chuyến', 'Trip note', '出張メモ') + '"><svg viewBox="0 0 24 24"><path d="M6.5 4h11a1.5 1.5 0 0 1 1.5 1.5V13l-6 6H6.5A1.5 1.5 0 0 1 5 17.5v-12A1.5 1.5 0 0 1 6.5 4z"/><path d="M13 19v-4.2a1.2 1.2 0 0 1 1.2-1.2H19"/><path d="M8.5 8.5h7M8.5 11.5h4"/></svg></button>' + (window.SalesHub.share && !DEMO ? window.SalesHub.share.pill(t) : '') + '<button class="tr-plain" data-a="deltrip" data-id="' + t.id + '" aria-label="' + T('Xóa chuyến', 'Delete trip', '削除') + '"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div>';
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
    if (rt && di >= 0 && di < n) { var nx2 = di * cw + 6 + frac(pad(now.getHours()) + ':' + pad(now.getMinutes())) * (cw - 12); nowX = '<div class="now' + (nx2 > tot - 50 ? ' r' : '') + '" style="left:' + nx2 + 'px;top:' + top0 + 'px;height:' + (H - top0) + 'px"><b>' + T('Bây giờ', 'Now', '現在') + '</b></div>'; }
    var mini = '';
    if (near ? n > nearN(n) : tot > W + 1) mini = '<div class="tl-mini" id="trMini">' + ds.map(function (d) { return '<i>' + dm(d) + '</i>'; }).join('') + '<div class="win"></div></div>';
    return '<div class="tl' + (rt ? ' glow' : '') + (near ? ' near' : tot > W + 1 ? ' snap' : '') + '" id="trTl" data-cw="' + cw + '" data-tot="' + tot + '" data-w="' + W + '"><div class="tl-sc"><div class="tl-in" style="width:' + tot + 'px;height:' + H + 'px">' +
      cols + lbl + '<div class="axis" style="top:' + (ax - 1.5) + 'px"></div>' + stems + bars + nowX + tags + '</div></div>' + mini + (window.SalesHub.share ? window.SalesHub.share.clock(t) : '') + '</div>';
  }
  // Tag dài hơn ô: chạm để chữ chạy ngang đến hết rồi trở về
  function runTag(tag) {
    var b = $('b', tag), i = $('i', tag), over = i.offsetWidth - b.clientWidth + 8;
    if (over <= 8 || !i.animate || tag.classList.contains('run')) return;
    tag.classList.add('run'); var ms = over * 15, all = ms + 1500;
    i.animate([{ transform: 'none', offset: 0 }, { transform: 'none', offset: 250 / all }, { transform: 'translateX(' + -over + 'px)', offset: (250 + ms) / all }, { transform: 'translateX(' + -over + 'px)', offset: (1150 + ms) / all }, { transform: 'none', offset: 1 }], { duration: all })
      .onfinish = function () { tag.classList.remove('run'); };
  }
  /* ---------- Google Calendar + Báo trước cho cả chuyến (một nút gạt) ---------- */
  var gBusy = false;
  function gAll(t) { return itemsOf(t.id).concat(window.SalesHub.meet.ofTrip(t.id)); }
  function gDone(x) { return !!x.gcalId; }
  function gKeep() { save(); if (window.SalesHub.calendar) window.SalesHub.calendar.save(); }
  // Đẩy lần lượt từng mục; lỗi (mất mạng, hết phiên Google) thì dừng và báo, mục còn lại đẩy sau
  function gPush(t, list) {
    var g = window.SalesHub.gcal;
    if (!g || !g.upsertEvent) { toast(T('Sẽ đồng bộ Google Calendar khi kết nối Google', 'Will sync to Google Calendar once Google is connected', 'Googleに接続するとカレンダーに同期されます')); return; }
    gBusy = true; render();
    list.reduce(function (p, x) {
      return p.then(function () {
        var own = !!x.tripId && S.items.indexOf(x) >= 0, fresh = !x.gcalId;
        return g.upsertEvent(x, own ? t : undefined).then(function (id) { if (!id) return; x.gcalId = id; if (own) x.gcal = true; else if (fresh) x.byTrip = true; gKeep(); });
      });
    }, Promise.resolve()).then(function () { toast(T('Đã đồng bộ Google Calendar', 'Synced to Google Calendar', 'Googleカレンダーに同期しました')); })
      .catch(function (er) { toast(T('Chưa đồng bộ được Google Calendar: ', 'Couldn’t sync with Google Calendar: ', 'Googleカレンダーと同期できませんでした：') + ((er && er.message) || '')); })
      .then(function () { gBusy = false; if (!gAll(t).some(gDone)) t.gsync = false; save(); render(); });
  }
  function gToggle(t) {
    if (gBusy) return;
    if (!t.gsync) {
      if (typeof t.alarm !== 'number') t.alarm = 30;
      t.gsync = true; gAll(t).forEach(function (x) { x.alarm = t.alarm; }); gKeep(); gPush(t, gAll(t)); return;
    }
    // Tắt: gỡ khỏi Google Calendar. Sự kiện của Lịch đã tự đẩy từ trước thì giữ nguyên
    var out = gAll(t).filter(function (x) { return x.gcalId && (S.items.indexOf(x) >= 0 || x.byTrip); });
    if (out.length && !confirm(T('Gỡ ' + out.length + ' mục của chuyến này khỏi Google Calendar?', 'Remove ' + out.length + ' item(s) of this trip from Google Calendar?', 'この出張の' + out.length + '件をGoogleカレンダーから削除しますか？'))) return;
    if (out.length) window.SalesHub.gcal.drop(out.map(function (x) { return x.gcalId; })); // gọi một lần để xoá hết trong một lượt
    out.forEach(function (x) { x.gcalId = null; delete x.byTrip; });
    itemsOf(t.id).forEach(function (x) { x.gcal = false; });
    t.gsync = false; gKeep(); render();
  }
  function gRetry(t) {
    var gl = gAll(t).filter(function (x) { return !x.gcalId; });
    if (!t.gsync) gToggle(t); else if (gBusy) return; else if (gl.length) gPush(t, gl); else toast(T('Đã đồng bộ Google Calendar', 'Synced to Google Calendar', 'Googleカレンダーに同期しました'));
  }
  function gAlarm(t, v) {
    t.alarm = v; gAll(t).forEach(function (x) { x.alarm = v; }); gKeep(); gPush(t, gAll(t));
  }
  // Gọn trên dòng tên chuyến: [lịch ✓] [chuông 30 phút ▾] [nút gạt]
  var CAL = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  function gHTML(t) {
    var all = gAll(t), n = all.filter(gDone).length, left = all.length - n;
    if (!all.length) return '';
    var mark = gBusy ? '<em class="busy"></em>' : !t.gsync ? '' : left ? '<em class="left">' + left + '</em>' : '<em class="ok">✓</em>';
    var say = !t.gsync ? 'Google Calendar' : left ? T('Còn ' + left + ' mục chưa đồng bộ', left + ' item(s) not synced', '未同期 ' + left + '件') : T('Đã đồng bộ ' + n + ' mục', n + ' item(s) synced', n + '件同期済み');
    return '<div class="tr-gs' + (t.gsync ? ' on' : '') + '"><button class="ic" data-a="gretry" aria-label="' + say + '">' + CAL + mark + '</button>' + (t.gsync ? '<div id="trAl"></div>' : '') +
      '<button class="mt-sw' + (t.gsync ? ' on' : '') + '" data-a="gsync" role="switch" aria-checked="' + !!t.gsync + '" aria-label="Google Calendar"></button></div>';
  }
  // Cụm Google Calendar luôn nằm trên đầu trang, cạnh kính lúp (tên chuyến hiện đủ)
  function gHead(t) {
    var h = $('#hTrG'); if (!h) return;
    var html = t && R.mode === 'sch' ? gHTML(t) : '';
    h.hidden = !html; h.innerHTML = html; h.onclick = onClick;
    var al = h.querySelector('#trAl');
    if (!al) return;
    window.SalesHub.meet.alarmRow(al, typeof t.alarm === 'number' ? t.alarm : 30, function (v) { gAlarm(t, v); });
    var em = al.querySelector('em'); if (em) em.textContent = em.textContent.replace(/ (phút|min)\b|分/, '′'); // đầu trang hẹp: 30′
  }
  function schHTML(t) {
    var its = allOf(t.id), M = window.SalesHub.meet, live = liveNow(t), now = new Date(), rt = live && S.rt, out = '';
    out += tlHTML(t, its, live);
    var le = looseEv(t);
    if (le.length) out += '<div class="tr-link"><button data-a="linkev"><span>' + T('Có ' + le.length + ' sự kiện trong Lịch trùng ngày', le.length + (le.length === 1 ? ' calendar event falls' : ' calendar events fall') + ' on these dates', '同じ日の予定が' + le.length + '件あります') + '</span><b>' + T('Gắn vào', 'Add', '取り込み') + '</b></button><button class="x" data-a="skipev" aria-label="' + T('Bỏ qua', 'Dismiss', '閉じる') + '">✕</button></div>';
    if (!its.length) out += '<div class="tr-new"><button data-a="addphoto"><i>📷</i><b>' + T('Từ ảnh', 'From photo', '写真から') + '</b></button><button data-a="addfile"><i>📄</i><b>' + T('Từ file', 'From file', 'ファイルから') + '</b></button><button data-a="addit"><i>✍️</i><b>' + T('Nhập tay', 'Manual', '手入力') + '</b></button></div>';
    var nx = live ? nextItem(its, now) : null;
    if (nx) out += '<div class="nxt"><div class="h">' + T('SẮP TỚI', 'NEXT', '次の予定') + '<em>' + dm(nx.date) + ' · ' + esc(nx.start || '') + '</em></div><b>' + esc(nx.title) + '</b><span>' + esc(kindOf(nx.kind).e + ' ' + (nx.loc || nmK(kindOf(nx.kind)))) + '</span></div>';
    return out + '<div id="trList">' + schList(t, its, rt, now) + '</div>';
  }
  function schList(t, its, rt, now) {
    var M = window.SalesHub.meet, out = '', only = R.near && days(t).length > nearN(days(t).length) ? days(t).slice(R.first || 0, (R.first || 0) + nearN(days(t).length)) : null;
    var by = {}; its.forEach(function (i) { (by[i.date] = by[i.date] || []).push(i); });
    var xb = {}; expsOf(t.id).forEach(function (e) { (xb[e.date] = xb[e.date] || []).push(e); });
    days(t).concat(Object.keys(by), Object.keys(xb)).filter(function (d, i, l) { return l.indexOf(d) === i && (!only || only.indexOf(d) >= 0); }).sort().forEach(function (d) {
      var a = by[d] || [], xs = xb[d] || []; if (!its.length && !xs.length) return;
      out += '<div class="tr-dh add">' + dl(d) + '<span>' + (xs.length ? nItems(xs.length) + ' · ' + esc(sumStr(xs)) : '') + '</span><button class="tr-plus" data-a="addit" data-d="' + d + '" aria-label="' + T('Thêm sự kiện ngày ' + dm(d), 'Add event on ' + dm(d), dm(d) + 'の予定の追加') + '">＋</button></div>';
      if (a.length || xs.length) out += '<div class="tr-card">' + a.map(function (i) {
        var done = rt && isDone(i, now), src = M.find(i.id), sb = [M.names(src), i.loc].filter(Boolean).join(' · '), bd = M.badges(src, { noTrip: true });
        var row = '<div class="tr-it ' + (done ? 'dn' : '') + '" data-a="it" data-id="' + i.id + '"><div class="tm">' + esc(i.start || '--:--') + '</div><div class="ic">' + kindOf(i.kind).e + '</div><div><b>' + esc(i.title) + '</b>' +
          (sb ? '<div class="s">' + esc(sb) + '</div>' : '') + '</div>' + (done && !bd ? '<span class="tr-ok">✓</span>' : bd ? '<span class="mt-bs">' + bd + '</span>' : '') + '</div>';
        return row;
      }).join('') + xs.map(function (e) { return '<div class="tr-ex" data-a="view" data-id="' + e.id + '">' + catOf(e.cat).e + ' ' + esc(e.note || nmC(catOf(e.cat))) + '<b>' + fmt(e.amount, e.cur) + '</b></div>'; }).join('') + '</div>';
    });
    return out;
  }

  /* ---------- expenses ---------- */
  function filtered(t) { return expsOf(t.id).filter(function (e) { return R.flt[e.payer]; }); }
  var CK = '<svg viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.7l4.5-5"/></svg>';
  // Bảng ngày: mỗi ngày một cột (ngày, ＋) và tối đa 3 khoản. Chạm đầu cột để chỉ xem ngày đó, chạm một khoản để xem đủ thông tin.
  // Ẩn ít (≤5) thì mở ngay trong cột; ẩn nhiều thì mở lưới 3 cột rộng hết thẻ để cột không kéo dài.
  function dmw(s) { return dm(s) + ' (' + DOW[pd(s).getDay()] + ')'; }
  function chip(e) { return '<button class="xb-e ' + e.payer + '" data-a="view" data-id="' + e.id + '"><i>' + catOf(e.cat).e + '</i><span>' + fmt(e.amount, e.cur) + '</span></button>'; }
  function attHTML(e) { return (e.att || []).map(function (f) { return '<span class="xv-w"><button class="xv-f" data-f="' + f.id + '" aria-label="' + T('Xem ', 'View ', '表示：') + esc(f.name || T('ảnh', 'photo', '画像')) + '">' + ((f.type || '').indexOf('image') === 0 ? '' : 'PDF') + '</button><i class="xv-del" data-d="' + f.id + '" role="button" aria-label="' + T('Xóa file', 'Delete file', 'ファイルの削除') + '">✕</i></span>'; }).join(''); }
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
          var o = document.createElement('div'); o.className = 'xv-full'; o.innerHTML = '<img alt="" src="' + url + '"><button aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button>';
          o.onclick = function () { o.remove(); }; document.body.appendChild(o);
        };
      });
    });
  }
  function expView(t, ex) {
    var n = (ex.att || []).length, c = catOf(ex.cat), di = xdays(t).indexOf(ex.date);
    var s = sheet('<div class="xv-hero"><div class="bar"><i>' + c.e + '</i><h3>' + esc(ex.note || nmC(c)) + '<small>' + (ex.note ? esc(nmC(c)) + ' · ' : '') + dmw(ex.date) + '</small></h3><button class="xv-ed" data-a="ex" aria-label="' + T('Sửa', 'Edit', '編集') + '">' + PEN + '</button><button class="xv-x" aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button></div>' +
      '<div class="amt"><strong>' + fmt(ex.amount, ex.cur) + '</strong><em class="' + ex.payer + '"><u></u>' + (ex.payer === 'co' ? T('Công ty', 'Company', '会社払い') : T('Cá nhân', 'Personal', '自費')) + '</em></div></div>' +
      (n ? '<div class="xv-pics n' + Math.min(n, 3) + '">' + attHTML(ex) + '</div>' : '') +
      (ex.cat === 'fly' && n ? '<button class="tr-btn vn-btn">' + T('Xuất hóa đơn VAT', 'Get VAT invoice', 'VAT請求書の発行') + '</button>' : ''), true);
    var vb = $('.vn-btn', s); if (vb) vb.onclick = function () { closeSheet(); window.SalesHub.vna.openExpense(ex.att); };
    s.classList.add('xv'); s.style.setProperty('--c', DAYC[Math.max(0, di) % DAYC.length]); fillAtt(s, ex);
    Array.prototype.forEach.call(s.querySelectorAll('.xv-del[data-d]'), function (x) { x.onclick = function (ev) { ev.stopPropagation(); var id = x.dataset.d; ex.att = (ex.att || []).filter(function (a) { return a.id !== id; }); fdel(id); save(); closeSheet(); if (ex.att.length) expView(t, ex); }; });
    $('.xv-x', s).onclick = closeSheet;
    $('.xv-ed', s).onclick = function () { expSheet(t, null, ex); };
  }
  function exHTML(t, list) {
    var ds = xdays(t), PLUS = '<svg viewBox="0 0 12 12"><path d="M6 1.8v8.4M1.8 6h8.4"/></svg>', big = '';
    var cols = ds.map(function (d, i) {
      var a = list.filter(function (e) { return e.date === d; }).sort(function (p, q) { return (q.ts || 0) - (p.ts || 0); });
      var col = DAYC[i % DAYC.length], hid = a.length - 3, inCol = R.open[d] && hid <= 5, inBig = R.open[d] && hid > 5;
      var vis = inBig ? [] : inCol ? a : a.slice(0, 3); // mở lưới thì cột không lặp lại khoản
      if (inBig) big = '<div class="xb-big" style="--c:' + col + '"><div class="h"><b>' + dmw(d) + '</b><span>' + nItems(a.length) + ' · ' + esc(sumStr(a)) + '</span></div><div class="g">' + a.map(chip).join('') + '</div></div>';
      return '<div class="xb-c' + (R.selDay === d ? ' on' : '') + '" style="--c:' + col + '">' +
        '<button class="xb-d" data-a="selday" data-d="' + d + '" aria-pressed="' + (R.selDay === d) + '"><b>' + dm(d) + ' <small>(' + DOW[pd(d).getDay()] + ')</small></b></button>' +
        '<button class="xb-p" data-a="addex" data-d="' + d + '" aria-label="' + T('Thêm chi phí ', 'Add expense ', '経費の追加 ') + dl(d) + '">' + PLUS + '</button>' +
        (a.length ? '<div class="xb-l">' + vis.map(chip).join('') + '</div>' : '') +
        (hid > 0 ? '<button class="xb-m" data-a="more" data-d="' + d + '">' + (R.open[d] ? T('Thu gọn', 'Show less', '閉じる') : T('+' + hid + ' khoản', '+' + hid + ' more', '他' + hid + '件')) + '</button>' : '') + '</div>';
    }).join('');
    return '<div class="xb"><div class="xb-sc"><div class="xb-in" style="grid-template-columns:repeat(' + ds.length + ',minmax(138px,1fr))">' + cols + '</div></div>' + big + '</div>';
  }
  function expHTML(t) {
    var all = expsOf(t.id), co = all.filter(function (e) { return e.payer === 'co'; }), me = all.filter(function (e) { return e.payer === 'me'; });
    var na = all.reduce(function (n, e) { return n + (e.att || []).length; }, 0), tot = sums(all), base = all.some(function (e) { return e.cur === 'VND'; }) ? 'VND' : all.length ? all[0].cur : '';
    function sum(l) { return l.reduce(function (n, e) { return n + (e.cur === base ? +e.amount || 0 : 0); }, 0); }
    var one = !!all.length;
    function pay(p, nm, l) { return '<button class="xh-p ' + p + (R.flt[p] ? ' on' : '') + '" data-a="flt" data-p="' + p + '" aria-pressed="' + !!R.flt[p] + '"><small><i></i>' + nm + '</small><span class="xh-v">' + sumHTML(l) + '</span></button>'; }
    var out = '<div class="xh"><div class="xh-top"><div><small>' + T('Tổng chi phí', 'Total', '合計') + '</small><div class="xh-n' + (tot[0].length > 9 ? ' long' : '') + '">' + sumHTML(all) + '</div></div>' +
      '<div class="xh-rs"><button class="xh-r" data-a="excel" aria-label="' + T('Xuất Excel', 'Export to Excel', 'Excelへの書き出し') + '"' + (all.length ? '' : ' disabled') + '>' + SVG.xls + '<span>' + T('Xuất Excel', 'Excel', 'Excel') + '</span></button>' +
      '<button class="xh-r" data-a="receipts" aria-label="' + T('Xuất ảnh chứng từ', 'Export receipts', '領収書の書き出し') + '"' + (na ? '' : ' disabled') + '>' + SVG.clip + '<span>' + T('Xuất ảnh', 'Receipts', '領収書') + (na ? ' (' + na + ')' : '') + '</span></button></div></div>' +
      (one ? '<div class="xh-b"><i class="co" style="flex-grow:' + sum(co) + '"></i><i class="me" style="flex-grow:' + sum(me) + '"></i></div>' : '') +
      '<div class="xh-g">' + pay('co', T('Công ty', 'Company', '会社払い'), co) + pay('me', T('Cá nhân', 'Personal', '自費'), me) + '</div></div>';
    var list = filtered(t);
    out += exHTML(t, list);
    var by = {}; list.forEach(function (e) { (by[e.date] = by[e.date] || []).push(e); });
    var only = xdays(t).indexOf(R.selDay) >= 0 ? R.selDay : null;
    xdays(t).forEach(function (d, di) {
      var a = by[d]; if (!a || (only && d !== only)) return;
      out += '<div class="tr-dh ex-dh' + (R.selDay === d ? ' on' : '') + '"><b><i style="background:' + DAYC[di % DAYC.length] + '"></i>' + dmw(d) + '</b><span>' + esc(sumStr(a)) + '</span></div><div class="tr-card">' + a.sort(function (p, q) { return (q.ts || 0) - (p.ts || 0); }).map(function (e) {
        return '<div class="tr-sw"><div class="tr-act one"><button class="rm" data-a="delex" data-id="' + e.id + '">' + T('Xóa', 'Delete', '削除') + '</button></div><div class="tr-row" data-a="view" data-id="' + e.id + '"><div class="ic">' + catOf(e.cat).e + '</div><div><b>' + esc(e.note || nmC(catOf(e.cat))) + '</b><span class="tg ' + e.payer + '">' + (e.payer === 'co' ? T('Công ty', 'Company', '会社払い') : T('Cá nhân', 'Personal', '自費')) + '</span>' + (e.att && e.att.length ? ' <span class="tg" style="background:#F1EDED">📎 ' + e.att.length + '</span>' : '') + '</div><div class="v">' + fmt(e.amount, e.cur) + '</div></div></div>';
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
    else if (a === 'tnote') tripNote(trip(el.dataset.id));
    else if (a === 'deltrip') delTrip(trip(el.dataset.id));
    else if (a === 'newtrip') newTrip();
    else if (a === 'vna') window.SalesHub.vna.open();
    else if (a === 'opentrip') { R.trip = el.dataset.id; R.mode = 'sch'; R.near = false; R.first = 0; R.selDay = null; R.open = {}; R.pos = null; render(); }
    else if (a === 'edittrip') tripSheet(t);
    else if (a === 'tshare') window.SalesHub.share.open(t.id);
    else if (a === 'thist') window.SalesHub.share.history(t.id);
    else if (a === 'addit') itemSheet(t, null, 'man', null, el.dataset.d);
    else if (a === 'addphoto') { if (t.aiPending) itemSheet(t, null, 'ai'); else pickFor(t, 'img'); }
    else if (a === 'addfile') { if (t.aiPending) itemSheet(t, null, 'ai'); else pickFor(t, 'file'); }
    else if (a === 'skipev') { t.skipEv = (t.skipEv || []).concat(looseEv(t).map(function (x) { return x.id; })); save(); render(); }
    else if (a === 'it') { var its = S.items.filter(function (i) { return i.id === el.dataset.id; })[0]; if (its) itemSheet(t, its); else window.SalesHub.meet.open(el.dataset.id); }
    else if (a === 'linkev') window.SalesHub.meet.linkSheet(t);
    else if (a === 'gsync') gToggle(t);
    else if (a === 'gretry') gRetry(t);
    else if (a === 'addex') expSheet(t, el.dataset.d || R.selDay || clampDate(today(), t), null);
    else if (a === 'ex') expSheet(t, null, S.exps.filter(function (x) { return x.id === el.dataset.id; })[0]);
    else if (a === 'view') { var vx = S.exps.filter(function (x) { return x.id === el.dataset.id; })[0]; if (vx) expView(t, vx); }
    else if (a === 'delex') delExp(el.dataset.id);
    else if (a === 'selday') { R.selDay = R.selDay === el.dataset.d ? null : el.dataset.d; render(); }
    else if (a === 'flt') { R.flt[el.dataset.p] = !R.flt[el.dataset.p]; if (!R.flt.co && !R.flt.me) R.flt = { co: true, me: true }; render(); }
    else if (a === 'more') { R.open[el.dataset.d] = !R.open[el.dataset.d]; render(); }
    else if (a === 'receipts') exportReceipts(t);
    else if (a === 'excel') exportExcel(t);
    else if (a === 'share') shareSheet(trip(el.dataset.id));
    else if (a === 'payer') { R.stat.payer = R.stat.payer === el.dataset.p ? '' : el.dataset.p; render(); }
    else if (a === 'sort') { R.stat.sort = R.stat.sort === 'desc' ? 'asc' : 'desc'; render(); }
  }
  function clampDate(d, t) { return d < t.start ? t.start : d > t.end ? t.end : d; }

  // Tạo công tác: hỏi cách nhập trước (đọc từ ảnh, nhập tay, nhập từ file), chọn nhập tay mới hiện ô nhập
  function newTrip() {
    var held = S.draft && S.draft.aiPending, it = function (id, ic, tx) { return '<button class="tr-btn ghost tr-way" id="' + id + '"><i>' + ic + '</i><span>' + tx + '</span><em>›</em></button>'; };
    var PC = SalesHub.noCam, s = sheet('<h2>' + T('Tạo công tác', 'New trip', '出張の作成') + '</h2><div class="tr-ways">' + (PC ? SalesHub.add.btns('w') : it('tai', '📷', T('Đọc từ ảnh', 'From a photo', '写真から読み取り')) + it('tpdf', '📄', T('Đọc từ file PDF', 'From a PDF', 'PDFから読み取り'))) +
      (held ? it('thl', '↻', T('Thử lại với ảnh đã giữ', 'Retry with saved photo', '保存した写真で再試行')) : '') +
      it('tman', '✏️', T('Nhập tay', 'Enter manually', '手入力')) + it('trc', '📥', T('Nhập từ file', 'Import from file', 'ファイルから取り込み')) + '</div>');
    if (PC) SalesHub.add.bind(s, { multi: false, accept: 'doc', done: function (fs) { closeSheet(); itemSheet(blank(), null, 'ai', fs[0]); } });
    else $('#tai', s).onclick = function () { closeSheet(); tripFrom('img'); };
    if (!PC) $('#tpdf', s).onclick = function () { closeSheet(); tripFrom('file'); };
    $('#tman', s).onclick = function () { tripSheet(); };
    $('#trc', s).onclick = function () { closeSheet(); recvTrip(); };
    if (held) $('#thl', s).onclick = function () { itemSheet(S.draft, null, 'ai'); };
  }
  // Chưa tạo chuyến, chờ xác nhận các mục đọc được
  function tripFrom(kind) {
    R.mode = 'sch'; pickFor(blank(), kind);
  }
  function blank() { var d = today(); return { id: uid(), name: T('Chuyến công tác mới', 'New trip', '新規出張'), start: d, end: addD(d, 2), autoName: true, autoDate: true }; }
  function tripSheet(t) {
    var d0 = today(), d1 = addD(d0, 2);
    var s = sheet('<h2>' + (t ? T('Sửa chuyến công tác', 'Edit trip', '出張の編集') : T('Chuyến công tác mới', 'New trip', '新規出張')) + '</h2>' +
      '<div class="tr-f"><label>' + T('Tên chuyến', 'Trip name', '出張名') + '</label><input class="tr-in" id="tn" placeholder="' + T('Khảo sát nhà máy A HN-HCM', 'e.g. Plant A site survey', '例：A工場 現地調査') + '" value="' + esc(t ? t.name : '') + '"></div>' +
      '<div class="tr-f tr-2"><div><label style="display:block;font-size:12px;font-weight:700;color:var(--ink3);margin-bottom:4px">' + T('NGÀY ĐI', 'DEPART', '出発日') + '</label><input class="tr-in" type="date" id="ts" value="' + (t ? t.start : d0) + '"></div>' +
      '<div><label style="display:block;font-size:12px;font-weight:700;color:var(--ink3);margin-bottom:4px">' + T('NGÀY VỀ', 'RETURN', '帰着日') + '</label><input class="tr-in" type="date" id="te" value="' + (t ? t.end : d1) + '"></div></div>' +
      '<div class="tr-save"><button class="tr-btn" id="tsv">' + (t ? T('Lưu', 'Save', '保存') : T('Tạo chuyến', 'Create trip', '作成')) + '</button></div>' + (t ? '<button class="tr-del" id="tdl">' + T('Xóa chuyến này', 'Delete trip', '出張の削除') + '</button>' : ''));
    function create() {
      var n = $('#tn', s).value.trim(), a = $('#ts', s).value, b = $('#te', s).value;
      if (!n) { toast(T('Nhập tên chuyến', 'Enter a trip name', '出張名を入力してください')); return; }
      if (!a || !b || b < a) { toast(T('Ngày về phải sau ngày đi', 'Return date must be after departure', '帰着日は出発日以降にしてください')); return; }
      if (t) { var renamed = !!n && n !== t.name; t.name = n || t.name; t.start = a || t.start; t.end = b || t.end; save(); closeSheet(); render(); if (renamed && t.gsync) gPush(t, gAll(t).filter(function (x) { return x.gcalId; })); return; }
      var nt = { id: uid(), name: n, start: a, end: b };
      S.trips.push(nt); save(); closeSheet(); made(nt.id);
      R.trip = nt.id; R.mode = 'sch'; R.near = false; R.first = 0; render();
      itemSheet(nt, null);
    }
    $('#tsv', s).onclick = create;
    if (t) $('#tdl', s).onclick = function () { delTrip(t); };
  }
  // Ghi chú riêng của chuyến: nền vàng nhạt, bút để sửa (đổi thành dấu tick khi đang sửa), sọt rác để xoá
  function tripNote(t) {
    if (!t) return;
    var P = { pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', tick: '<path d="M5 12l5 5 9-10"/>' };
    var edit = !t.note, draft = t.note || '';
    function ic(p) { return '<svg viewBox="0 0 24 24">' + p + '</svg>'; }
    function draw() {
      var s = sheet('<div class="tn-card"><div class="tn-bar"><b class="tn-t">' + T('Ghi chú chuyến công tác', 'Trip notes', '出張メモ') + '</b><span class="tn-acts"><button class="tn-ic" data-k="' + (edit ? 'save' : 'edit') + '" aria-label="' + (edit ? T('Lưu', 'Save', '保存') : T('Sửa', 'Edit', '編集')) + '">' + ic(edit ? P.tick : P.pen) + '</button>' +
        (t.note ? '<button class="tn-ic" data-k="del" aria-label="' + T('Xoá ghi chú', 'Delete note', 'メモの削除') + '">' + ic(P.bin) + '</button>' : '') + '</span></div>' +
        (edit ? '<textarea class="tn-ta" id="tnTa" placeholder="' + T('Người tham gia, lưu ý của chuyến…', 'People, reminders for this trip…', '参加者、この出張の注意…') + '">' + esc(draft) + '</textarea>'
              : '<div class="tn-tx">' + esc(t.note) + '</div>') + '</div>', true);
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('.tn-ic'); if (!b) return;
        if (b.dataset.k === 'edit') { edit = true; draft = t.note || ''; draw(); $('#tnTa').focus(); }
        else if (b.dataset.k === 'save') { var ta = $('#tnTa'); t.note = ta ? ta.value.trim() : ''; save(); edit = false; closeSheet(); render(); }
        else if (b.dataset.k === 'del') { if (!confirm(T('Xoá ghi chú của chuyến này?', 'Delete this trip note?', 'この出張のメモを削除しますか？'))) return; delete t.note; save(); closeSheet(); render(); }
      });
      if (edit) { var ta2 = $('#tnTa'); if (ta2) ta2.addEventListener('input', function () { draft = ta2.value; }); }
    }
    draw();
  }
  function delTrip(t) {
    if (!t || !confirm(T('Xóa chuyến này cùng lịch trình và chi phí?', 'Delete this trip with its itinerary and expenses?', 'この出張を行程・経費ごと削除しますか？') + (itemsOf(t.id).some(function (i) { return i.gcalId; }) ? T('\nCác mục trên Google Calendar cũng bị xóa.', '\nMatching Google Calendar events will also be deleted.', '\nGoogleカレンダーの予定も削除されます。') : ''))) return;
    S.exps.filter(function (e) { return e.tripId === t.id; }).forEach(function (e) { (e.att || []).forEach(function (f) { fdel(f.id); }); });
    var M = window.SalesHub.meet; itemsOf(t.id).forEach(M.dropGoogle); M.ofTrip(t.id).forEach(function (e) { e.tripId = ''; }); window.SalesHub.calendar.save();
    S.trips = S.trips.filter(function (x) { return x.id !== t.id; }); S.items = S.items.filter(function (i) { return i.tripId !== t.id; }); S.exps = S.exps.filter(function (e) { return e.tripId !== t.id; });
    save(); closeSheet(); R.trip = null; render();
  }
  // Chuyến từ ảnh chỉ là bản nháp cho tới khi có mục đầu tiên được lưu
  function made(id) { document.dispatchEvent(new CustomEvent('sh:trip', { detail: id })); } // bản máy tính mở chuyến vừa tạo
  function commitTrip(t) {
    if (!trip(t.id)) S.trips.push(t);
    if (S.draft && S.draft.id === t.id) S.draft = null;
    R.trip = t.id; made(t.id);
  }
  // Chọn xong là đọc luôn. kind: 'img' hoặc 'file' (PDF, ảnh)
  function pickFor(t, kind) {
    SalesHub.add[kind === 'file' ? 'file' : 'photo']({ multi: false, accept: kind === 'file' ? 'doc' : '', done: function (fs) { itemSheet(t, null, 'ai', fs[0]); } });
  }
  function itemSheet(t, it, startTab, startFile, day) {
    var tab = startTab || 'man', pendingFile = startFile || null, ed = !!it, X = null;
    var e = it ? JSON.parse(JSON.stringify(it)) : { id: null, tripId: t.id, kind: kinds()[0].k, title: '', date: clampDate(day || R.selDay || today(), t), start: '09:00', end: '10:00', loc: '', gcal: !!t.gsync };
    if (!it && t.gsync) e.alarm = t.alarm;
    function sync(s) { var g = function (id) { var x = $(id, s); return x ? x.value : null; }; if ($('#it_t', s)) { e.title = g('#it_t'); e.date = g('#it_d'); e.start = g('#it_s'); e.end = g('#it_e'); e.loc = g('#it_l'); if (X) { X.write(e); e.gcal = X.gcal(); } } }
    function draw() {
      var s = sheet('<h2>' + (ed ? T('Sửa sự kiện', 'Edit event', '予定の編集') : T('Thêm sự kiện', 'Add event', '予定の追加')) + '</h2>' +
        (ed ? '' : '<div class="tr-seg"><button data-tab="ai" class="' + (tab === 'ai' ? 'on' : '') + '">' + T('Từ ảnh (AI)', 'From photo (AI)', '写真から（AI）') + '</button><button data-tab="man" class="' + (tab === 'man' ? 'on' : '') + '">' + T('Thủ công', 'Manual', '手入力') + '</button></div>') +
        (tab === 'ai' ? '<div class="tr-note">' + T('Chọn ảnh hoặc PDF vé máy bay, lịch họp, email lịch trình. App tự đọc trên máy, chỉ dùng AI khi máy không đọc được.', 'Pick a photo or PDF of a flight ticket, meeting schedule or itinerary email. The app reads it on your device and uses AI only if that fails.', '航空券・会議予定・行程メールの写真かPDFを選んでください。端末で読み取り、読めない場合のみAIを使います。') + '</div>' + (t.aiPending ? '<div class="tr-note" style="color:#B3261E">' + T('AI đang bận nên ảnh vừa chọn đang được giữ lại.', 'AI is busy, so your photo has been kept.', 'AIが混み合っているため、写真を保存しました。') + '</div><button class="tr-btn block" id="air">' + T('↻ Thử lại với ảnh đã giữ', '↻ Retry with saved photo', '↻ 保存した写真で再試行') + '</button>' : '') + '<div class="ad-two">' + SalesHub.add.btns('w') + '</div><button class="tr-btn block" id="aip" disabled hidden></button>' :
          '<div class="tr-f"><label>' + T('Loại', 'Type', '種類') + '</label><div class="tr-ty">' + kinds().map(function (k) { return '<button data-k="' + k.k + '" class="' + (e.kind === k.k ? 'on' : '') + '"><i>' + esc(k.e) + '</i>' + esc(nmK(k)) + '</button>'; }).join('') + '</div></div>' +
          '<div class="tr-f"><label>' + T('Nội dung', 'Title', '内容') + '</label><input class="tr-in" id="it_t" value="' + esc(e.title) + '" placeholder="' + T('VD: Họp với Packaging Co.', 'e.g. Meeting with Packaging Co.', '例：Packaging社と打ち合わせ') + '"></div>' +
          '<div class="tr-f tr-3"><div><label>' + T('Ngày', 'Date', '日付') + '</label><input class="tr-in" type="date" id="it_d" min="' + t.start + '" max="' + t.end + '" value="' + e.date + '"></div><div><label>' + T('Bắt đầu', 'Start', '開始') + '</label><input class="tr-in" type="time" id="it_s" value="' + esc(e.start) + '"></div><div><label>' + T('Kết thúc', 'End', '終了') + '</label><input class="tr-in" type="time" id="it_e" value="' + esc(e.end) + '"></div></div>' +
          '<div class="tr-f"><label>' + T('Địa điểm', 'Location', '場所') + '</label><div style="display:flex;gap:8px"><input class="tr-in" id="it_l" value="' + esc(e.loc) + '" placeholder="' + T('Địa chỉ hoặc tên nơi', 'Address or place name', '住所または場所名') + '"><button class="tr-btn ghost" id="it_m" style="height:44px;padding:0 12px">🗺️</button></div></div>' +
          '<div class="tr-f" id="it_al"></div>' +
          '<div class="tr-f" id="it_x"></div>' +
          '<div class="tr-save"><button class="tr-btn" id="it_sv">' + T('Lưu', 'Save', '保存') + '</button></div>' + (ed ? '<button class="tr-del" id="it_dl">' + T('Xóa sự kiện này', 'Delete event', '予定の削除') + '</button>' : '')));
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.tab) { sync(s); tab = b.dataset.tab; draw(); }
        else if (b.dataset.k) { sync(s); e.kind = b.dataset.k; draw(); }
      });
      if (tab === 'ai') {
        SalesHub.add.bind(s, { multi: false, accept: 'doc', done: function (fs) { readIt(fs[0]); } });
        var H = window.SalesHub; if (H.itin) H.itin.warm();
        if (pendingFile) { var pf = pendingFile; pendingFile = null; setTimeout(function () { readIt(pf); }, 0); }
        function readIt(f0) {
          var w = $('.ad-two', s), b = $('#aip', s); if (w) w.hidden = true; b.hidden = false; b.textContent = T('Đang đọc trên thiết bị...', 'Reading on device…', '端末で読み取り中…');
          H.coFile.image(f0).then(function (f) { if (s.isConnected) readImg(f); }, function () { if (!s.isConnected) return; toast(T('Không đọc được file', 'Couldn’t read the file', 'ファイルを読み込めません'), 4000); draw(); });
        }
        function readImg(f) { // máy tự đọc trước, chỉ hỏi AI khi máy không dựng được lịch trình
          if (!H.itin) return askAI(f);
          var b = $('#aip', s);
          H.itin.read(f, function (i, n) { b.textContent = T('Đang đọc ô ' + i + '/' + n, 'Reading ' + i + '/' + n + '…', '読み取り中 ' + i + '/' + n); }).then(function (r) {
            if (!s.isConnected) return; // đã đóng cửa sổ
            if (r.ok) aiPick(t, r.items, function () { askAI(f); });
            else if (hasKey()) askAI(f);
            else if (r.items.length) aiPick(t, r.items);
            else { toast(T('Máy chưa đọc được lịch trình trong ảnh này. Dán mã API Gemini hoặc Groq ở Cài đặt để AI đọc giúp.', 'Couldn’t read an itinerary from this photo. Add a Gemini or Groq key in Settings to let AI read it.', 'この写真から行程を読み取れませんでした。設定でGeminiまたはGroqのキーを入力すると、AIで読み取れます。'), 5000); draw(); }
          }, function () { if (s.isConnected) askAI(f); });
        }
        function hasKey() { return !!((H.geminiKey && H.geminiKey()) || (H.groqKey && H.groqKey())); }
        function askAI(f) {
          if (!H.ai || !H.ai.extractItinerary || !hasKey()) { toast(T('Chưa bật AI. Vào Cài đặt, đăng nhập Google.', 'AI isn’t on yet. Sign in with Google in Settings.', 'AIが未設定です。設定でGoogleにログインしてください。')); draw(); return; }
          toast(T('AI đang đọc ảnh...', 'AI is reading the photo…', 'AIで読み取り中…'));
          t.aiPending = true;
          if (!trip(t.id)) { if (S.draft && S.draft.id !== t.id) fdel('aipend:' + S.draft.id); S.draft = t; } // giữ bản nháp để Thử lại được cả khi đã đóng app
          save(); fput('aipend:' + t.id, f);
          Promise.resolve(H.ai.extractItinerary(f, t.autoName || t.autoDate ? null : t)).then(function (list) {
            t.aiPending = false; save(); fdel('aipend:' + t.id);
            if (!list || !list.length) { toast(T('AI không tìm thấy sự kiện nào trong ảnh', 'AI found no events in the photo', '写真から行程が見つかりませんでした')); draw(); return; }
            aiPick(t, list);
          }).catch(function (err) {
            if (err && err.busy) { toast(T('AI đang bận. Ảnh đã được giữ lại, bấm Thử lại hoặc quay lại sau.', 'AI is busy. Your photo is saved, so tap Retry or try again later.', 'AIが混み合っています。写真は保存済みです。再試行するか、しばらくしてからお試しください。'), 5000); draw(); return; }
            t.aiPending = false; save(); fdel('aipend:' + t.id); toast(T('Không đọc được ảnh: ', 'Couldn’t read the photo: ', '写真を読み取れません：') + ((err && err.message) || T('lỗi', 'error', 'エラー'))); draw();
          });
        }
        var rb = $('#air', s); if (rb) rb.onclick = function () { fget('aipend:' + t.id).then(function (f) { if (!f) { t.aiPending = false; save(); toast(T('Không còn ảnh đã giữ, hãy chọn lại ảnh', 'The saved photo is gone. Please choose it again.', '保存した写真がありません。もう一度選んでください。')); draw(); return; } askAI(f); }); };
        return;
      }
      var al = null;
      X = window.SalesHub.meet.extra($('#it_x', s), e, { gcal: !!e.gcal || !!t.gsync, gcalLock: !!e.gcalId || !!t.gsync, onGcal: function (on) { if (!on && al && al.get() >= 0) { al.set(-1); e.alarm = -1; } } });
      // Báo trước: chọn một mức thì bật luôn Google Calendar; mục đã đẩy từ trước giữ lời nhắc mặc định của Google
      al = window.SalesHub.meet.alarmRow($('#it_al', s), typeof e.alarm === 'number' ? e.alarm : (e.gcalId ? undefined : -1), function (v) { e.alarm = v; if (v >= 0) X.setGcal(true); });
      var m = $('#it_m', s); m.onclick = function () { var q = $('#it_l', s).value.trim(); if (q) window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q), '_blank'); };
      $('#it_sv', s).onclick = function () {
        sync(s); if (!e.title.trim()) { toast(T('Nhập nội dung', 'Enter a title', '内容を入力してください')); return; }
        if (!e.date) { toast(T('Chọn ngày', 'Choose a date', '日付を選んでください')); return; }
        if (e.start && e.end && e.end < e.start) { toast(T('Giờ kết thúc phải sau giờ bắt đầu', 'End time must be after start time', '終了時刻は開始時刻より後にしてください')); return; }
        if (al.get() !== undefined) e.alarm = al.get();
        if (t.gsync) { e.gcal = true; if (typeof e.alarm !== 'number' && typeof t.alarm === 'number') e.alarm = t.alarm; }
        var wasOn = !!(it && it.gcalId);
        if (ed) { Object.assign(it, e); } else { e.id = uid(); commitTrip(t); S.items.push(e); }
        save(); closeSheet(); render();
        if (e.gcal) {
          var g = window.SalesHub && window.SalesHub.gcal;
          if (g && g.upsertEvent) { var tgt = S.items.filter(function (x) { return x.id === e.id; })[0] || e; Promise.resolve(g.upsertEvent(tgt, t)).then(function (id) { if (id) { tgt.gcalId = id; save(); } toast(wasOn ? T('Đã cập nhật Google Calendar', 'Google Calendar updated', 'Googleカレンダーを更新しました') : T('Đã thêm vào Google Calendar', 'Added to Google Calendar', 'Googleカレンダーに追加しました')); }).catch(function (er) { toast(T('Chưa đồng bộ được Google Calendar: ', 'Couldn’t sync with Google Calendar: ', 'Googleカレンダーと同期できませんでした：') + ((er && er.message) || '')); }); }
          else toast(T('Sẽ đồng bộ Google Calendar khi kết nối Google', 'Will sync to Google Calendar once Google is connected', 'Googleに接続するとカレンダーに同期されます'));
        }
      };
      if (ed) $('#it_dl', s).onclick = function () { if (!window.SalesHub.meet.askDel(it)) return; window.SalesHub.meet.dropGoogle(it); S.items = S.items.filter(function (x) { return x.id !== it.id; }); save(); closeSheet(); render(); };
    }
    draw();
  }
  var PEN = '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  function pkRow(x, i, open) {
    return '<div class="tr-it" style="grid-template-columns:22px 44px 34px 1fr 36px"><input type="checkbox" ' + (x._off ? '' : 'checked ') + 'data-i="' + i + '" aria-label="' + T('Chọn mục', 'Select', '選択') + '"><div class="tm">' + esc(x.start || '--:--') + (x.end ? '<br><span style="font-weight:400;opacity:.7">' + esc(x.end) + '</span>' : '') + '</div><div class="ic">' + kindOf(x.kind).e + '</div><div><b>' + esc(x.title) + '</b>' + (x.loc ? '<div class="s">' + esc(x.loc) + '</div>' : '') + '</div>' +
      '<button type="button" class="tr-pen' + (open ? ' on' : '') + '" data-pen="' + i + '" aria-label="' + T('Sửa sự kiện này', 'Edit', '編集') + '">' + PEN + '</button></div>' +
      (open ? '<div class="tr-pe"><div class="tr-2"><div><label>' + T('Bắt đầu', 'Start', '開始') + '</label><input class="tr-in" type="time" data-f="start" value="' + esc(x.start || '') + '"></div><div><label>' + T('Kết thúc', 'End', '終了') + '</label><input class="tr-in" type="time" data-f="end" value="' + esc(x.end || '') + '"></div></div>' +
        '<div class="tr-ty">' + kinds().map(function (k) { return '<button type="button" data-k="' + k.k + '" class="' + (x.kind === k.k ? 'on' : '') + '"><i>' + esc(k.e) + '</i>' + esc(nmK(k)) + '</button>'; }).join('') + '</div>' +
        '<input class="tr-in" data-f="title" value="' + esc(x.title) + '" placeholder="' + T('Tiêu đề', 'Title', 'タイトル') + '"></div>' : '');
  }
  function aiPick(t, list, retry) {
    if (!list.length) { toast(T('Không tìm thấy lịch trình trong ảnh', 'No itinerary found in the photo', '写真に行程が見つかりません')); return; }
    var last = '', s = sheet('<h2>' + T('Chọn sự kiện muốn thêm', 'Choose events to add', '追加する予定の選択') + '</h2>' + list.map(function (x, i) {
      var h = x.date !== last ? (last ? '</div>' : '') + '<div class="tr-dh">' + (/^\d{4}-\d\d-\d\d$/.test(x.date) ? dl(x.date) : T('Chưa rõ ngày', 'Date unknown', '日付不明')) + '</div><div class="tr-card">' : ''; last = x.date;
      return h + '<div class="tr-pk" data-r="' + i + '">' + pkRow(x, i) + '</div>';
    }).join('') + '</div><div class="tr-save"><button class="tr-btn" id="aiok">' + T('Thêm sự kiện đã chọn', 'Add selected events', '選択した予定の追加') + '</button></div>' + (retry ? '<button class="tr-del" id="aire" style="color:var(--ink3)">' + T('Chưa đúng? Đọc lại bằng AI', 'Not right? Read again with AI', 'AIで再読み取り') + '</button>' : ''));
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
      if (!pick.length) { toast(T('Chọn ít nhất một mục', 'Select at least one item', '1件以上選択してください')); return; }
      list = pick;
      // Ngày trên ảnh quyết định ngày của chuyến, phải đặt trước khi thêm mục (nếu không mục bị dồn về ngày tạm)
      var n = pick.length, ds = pick.map(function (x) { return x.date; }).filter(Boolean).sort();
      if (ds.length) {
        if (t.autoName || t.autoDate) { t.start = ds[0]; t.end = ds[ds.length - 1]; }
        else { var a = ds[0] < t.start ? ds[0] : t.start, z = ds[ds.length - 1] > t.end ? ds[ds.length - 1] : t.end; if (diff(a, z) < 31) { t.start = a; t.end = z; } }
      }
      commitTrip(t); delete t.autoDate;
      pick.forEach(function (x) { S.items.push({ id: uid(), tripId: t.id, kind: x.kind || 'other', title: x.title || T('Lịch trình', 'Itinerary item', '行程'), date: clampDate(x.date || t.start, t), start: x.start || '', end: x.end || '', loc: x.loc || '', note: x.note || '', gcal: !!t.gsync, alarm: t.gsync ? t.alarm : undefined }); });
      if (t.autoName) {
        var place = (list.filter(function (x) { return x.loc; })[0] || {}).loc || '';
        t.name = (list[0] && list[0].tripName) || ((place ? place + ' · ' : '') + dm(t.start) + (t.end !== t.start ? ' – ' + dm(t.end) : ''));
        t.autoName = false;
      }
      save(); closeSheet(); render(); toast(T('Đã thêm ' + n + ' mục', 'Added ' + nItems(n), n + '件を追加しました'));
      if (t.gsync) setTimeout(function () { gPush(t, gAll(t).filter(function (x) { return !x.gcalId; })); }, 300);
    };
  }

  // Xoá nhanh một khoản: xoá ngay, có 5 giây để hoàn tác; ảnh chứng từ chỉ xoá khi hết hạn hoàn tác
  function delExp(id) {
    var x = S.exps.filter(function (e) { return e.id === id; })[0]; if (!x) return;
    S.exps = S.exps.filter(function (e) { return e.id !== id; }); save(); render();
    document.querySelectorAll('.tr-undo').forEach(function (n) { n.remove(); });
    var n = document.createElement('div'); n.className = 'tr-toast tr-undo';
    n.innerHTML = '<span>' + T('Đã xóa ', 'Deleted ', '削除しました：') + esc(x.note || nmC(catOf(x.cat))) + '</span><button type="button">' + T('Hoàn tác', 'Undo', '元に戻す') + '</button>';
    document.body.appendChild(n);
    var tm = setTimeout(function () { n.remove(); (x.att || []).forEach(function (f) { fdel(f.id); }); }, 5000);
    $('button', n).onclick = function () { clearTimeout(tm); n.remove(); S.exps.push(x); save(); render(); };
  }
  // Bàn phím số trong app: iPhone không cho thêm phím 000 vào bàn phím của máy
  function padHTML(dec) {
    var k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000'].concat(dec ? ['.'] : [], ['0', 'del']);
    return '<div class="tr-pad' + (dec ? ' dec' : '') + '">' + k.map(function (c) {
      return '<button type="button" data-key="' + c + '"' + (c === 'del' ? ' aria-label="' + T('Xóa số', 'Backspace', '1文字削除') + '"><svg viewBox="0 0 24 24"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/></svg>' : '>' + c) + '</button>';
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
    var ed = !!ex, page = ex && cats().map(function (c) { return c.k; }).indexOf(ex.cat) >= 5 ? 1 : 0, pop = false, files = [];
    var e = ex ? JSON.parse(JSON.stringify(ex)) : { id: null, tripId: t.id, date: date, amount: '', cur: 'VND', payer: 'co', cat: '', note: '', att: [] };
    e.att = e.att || [];
    var CUR = { VND: '₫', JPY: '¥', USD: '$' }, PC = !!window.DK && !document.body.classList.contains('dkp');
    function sync(s) {
      var a = $('#ex_a', s), n = $('#ex_n', s), d = $('#ex_d', s);
      if (a) e.amount = a.value.replace(e.cur === 'USD' ? /[^\d.]/g : /\D/g, '');
      if (n) e.note = n.value; if (d && d.value) e.date = d.value;
    }
    function shown(v) { if (v === '' || v == null) return ''; if (e.cur === 'USD') return v; return (+v).toLocaleString('vi-VN'); }
    function form() {
      if (PC) {
        var sg = function (l, on, k) { return '<div class="sg">' + l.map(function (x) { return '<button type="button" data-' + k + '="' + x[0] + '" class="' + (on === x[0] ? 'on' : '') + '" aria-pressed="' + (on === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }, lb = function (x) { return '<label class="l">' + x + '</label>'; };
        return '<div class="pc2"><div><div class="f">' + lb(T('Số tiền', 'Amount', '金額')) + '<div class="am"><input id="ex_a" aria-label="' + T('Số tiền', 'Amount', '金額') + '" autocomplete="off" placeholder="0" value="' + shown(e.amount) + '">' + sg([['VND', 'VND'], ['JPY', 'JPY'], ['USD', 'USD']], e.cur, 'c') + '</div></div>' +
          '<div class="f f2"><div>' + lb(T('Người chi', 'Paid by', '支払')) + sg([['co', T('Công ty', 'Company', '会社払い')], ['me', T('Cá nhân', 'Personal', '自費')]], e.payer, 'py') + '</div><div>' + lb(T('Ngày', 'Date', '日付')) + '<input class="in" type="date" id="ex_d" min="' + t.start + '" max="' + t.end + '" value="' + e.date + '"></div></div>' +
          '<div class="f">' + lb(T('Loại chi phí', 'Category', '費目')) + '<div class="ct">' + cats().map(function (c) { return '<button type="button" class="' + (e.cat === c.k ? 'on' : '') + '" data-cat="' + c.k + '"><i>' + esc(c.e) + '</i><span>' + esc(nmC(c)) + '</span></button>'; }).join('') + '</div></div>' +
          '<div>' + lb(T('Ghi chú', 'Note', 'メモ')) + '<input class="in" id="ex_n" value="' + esc(e.note) + '"></div></div>' +
          '<div>' + lb(T('Chứng từ', 'Receipts', '領収書')) + SalesHub.add.btns('w') + '<div class="tr-att" id="ex_at"></div></div></div>' +
          '<div class="tr-save"><button class="tr-btn" id="ex_sv">' + T('Lưu', 'Save', '保存') + '</button></div>';
      }
      var cs = cats(), pg = cs.slice(page * 5, page * 5 + 5), multi = cs.length > 5;
      return '<div class="tr-ex1">' +
        '<div class="tr-slider ' + e.payer + '" data-pay="1" role="button" tabindex="0"><i class="k"></i><span class="' + (e.payer === 'co' ? 'on' : '') + '">' + T('Công ty', 'Company', '会社払い') + '</span><span class="' + (e.payer === 'me' ? 'on' : '') + '">' + T('Cá nhân', 'Personal', '自費') + '</span></div>' +
        '<div class="tr-d"><button data-s="-1">‹</button><label class="tr-dl"><span>' + dly(e.date) + '</span><input type="date" id="ex_d" aria-label="' + T('Ngày', 'Date', '日付') + '" min="' + t.start + '" max="' + t.end + '" value="' + e.date + '"></label><button data-s="1">›</button></div></div>' +
        '<div class="tr-big"><input id="ex_a" aria-label="' + T('Số tiền', 'Amount', '金額') + '" autocomplete="off" inputmode="none" placeholder="0" value="' + shown(e.amount) + '"><button class="tr-cur" data-cur="1" aria-label="' + T('Đổi loại tiền', 'Change currency', '通貨の変更') + '"><b>' + CUR[e.cur] + '</b><small>' + e.cur + ' ▾</small></button>' +
        (pop ? '<div class="tr-pop">' + ['VND', 'JPY', 'USD'].map(function (c) { return '<button data-c="' + c + '" class="' + (e.cur === c ? 'on' : '') + '"><span>' + CUR[c] + ' ' + c + '</span></button>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="tr-cats">' + pg.map(function (c) { return '<button class="tr-cat ' + (e.cat === c.k ? 'on' : '') + '" data-cat="' + c.k + '"><span class="e">' + esc(c.e) + '</span><span class="t">' + esc(nmC(c)) + '</span></button>'; }).join('') + (multi ? '<button class="tr-arr" data-pg="1">' + (page ? '‹' : '›') + '</button>' : '<span></span>') + '</div>' +
        (multi ? '<div class="tr-dots"><i class="' + (page ? '' : 'on') + '"></i><i class="' + (page ? 'on' : '') + '"></i></div>' : '') +
        '<div class="tr-f"><input class="tr-in" id="ex_n" placeholder="' + T('Ghi chú', 'Note', 'メモ') + '" value="' + esc(e.note) + '"></div>' +
        padHTML(e.cur === 'USD') +
        '<div class="tr-att" id="ex_at"></div>' +
        '<div class="tr-save">' + SalesHub.add.btns() + '<button class="tr-btn' + (e.cat ? '' : ' dim') + '" id="ex_sv">' + T('Lưu', 'Save', '保存') + '</button></div>';
    }
    function draw() {
      var s = sheet('<h2>' + (ed ? T('Sửa chi phí', 'Edit expense', '経費の編集') : T('Thêm chi phí', 'Add expense', '経費の追加')) + '</h2>' + form() +
        (ed ? '<button class="tr-del" id="ex_dl">' + T('Xóa khoản chi này', 'Delete expense', '経費の削除') + '</button>' : ''), true);
      if (PC) s.classList.add('xe');
      var at = $('#ex_at', s);
      e.att.forEach(function (f) { var d = document.createElement('div'); d.innerHTML = (f.type || '').indexOf('image') === 0 ? '' : 'PDF'; fget(f.id).then(function (b) { if (b && (f.type || '').indexOf('image') === 0) d.insertAdjacentHTML('afterbegin', '<img src="' + URL.createObjectURL(b) + '">'); }); if (PC) d.insertAdjacentHTML('beforeend', '<b>' + esc(f.name || '') + '</b>'); d.insertAdjacentHTML('beforeend', '<i data-rm="' + f.id + '">✕</i>'); d.addEventListener('click', function (ev) { if (ev.target.tagName === 'I') return; fget(f.id).then(function (b) { if (!b) return; var url = URL.createObjectURL(b); if ((f.type || '').indexOf('image') !== 0) { window.open(url, '_blank'); return; } var o = document.createElement('div'); o.className = 'xv-full'; o.innerHTML = '<img alt="" src="' + url + '"><button aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button>'; o.onclick = function () { o.remove(); }; document.body.appendChild(o); }); }); at.appendChild(d); });
      files.forEach(function (f, i) { var d = document.createElement('div'); d.innerHTML = f.file.type.indexOf('image') === 0 ? '<img src="' + URL.createObjectURL(f.file) + '">' : 'PDF'; if (PC) d.insertAdjacentHTML('beforeend', '<b>' + esc(f.file.name) + '</b>'); d.insertAdjacentHTML('beforeend', '<i data-rn="' + i + '">✕</i>'); at.appendChild(d); });
      var amt = $('#ex_a', s);
      // Cỡ chữ co theo độ dài để số tiền luôn hiện đủ
      function fitAmt() { var px = PC ? 26 : 38; function set() { amt.style.setProperty('font-size', px + 'px', 'important'); } set(); while (px > 16 && amt.scrollWidth > amt.clientWidth) { px -= 2; set(); } }
      amt.addEventListener('input', function () { var raw = amt.value.replace(e.cur === 'USD' ? /[^\d.]/g : /\D/g, ''); e.amount = raw; amt.value = shown(raw); fitAmt(); });
      fitAmt();
      $('#ex_d', s).onchange = function () { sync(s); if (!PC) draw(); };
      $('#ex_d', s).onclick = function () { try { this.showPicker(); } catch (er) { } };
      SalesHub.add.bind(s, { accept: 'doc', done: function (fs) { sync(s); fs.forEach(function (f) { files.push({ id: uid(), file: f }); }); draw(); } });
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-pay],button,i'); if (!b) return;
        var ds = b.dataset;
        if (ds.key) { e.amount = padKey(e.amount, ds.key); amt.value = shown(e.amount); fitAmt(); amt.focus({ preventScroll: true }); amt.setSelectionRange(amt.value.length, amt.value.length); return; }
        if (ds.s) { sync(s); var nd = addD(e.date, +ds.s); if (nd >= t.start && nd <= t.end) e.date = nd; draw(); }
        else if (ds.py) { sync(s); e.payer = ds.py; draw(); }
        else if (ds.pay) { sync(s); e.payer = e.payer === 'co' ? 'me' : 'co'; draw(); }
        else if (ds.cur) { sync(s); pop = !pop; draw(); }
        else if (ds.c) { sync(s); e.cur = ds.c; pop = false; if (e.cur !== 'USD') e.amount = String(e.amount).replace(/\..*$/, ''); draw(); }
        else if (ds.cat) { sync(s); e.cat = ds.cat; draw(); }
        else if (ds.pg) { sync(s); page = page ? 0 : 1; draw(); }
        else if (ds.rm) { sync(s); e.att = e.att.filter(function (f) { return f.id !== ds.rm; }); draw(); }
        else if (ds.rn) { sync(s); files.splice(+ds.rn, 1); draw(); }
      });
      if (PC) s.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && !ev.isComposing) $('#ex_sv', s).click(); });
      $('#ex_sv', s).onclick = function () {
        sync(s); var v = parseFloat(e.amount);
        if (!(v > 0)) { toast(T('Nhập số tiền', 'Enter an amount', '金額を入力してください')); return; }
        if (!e.cat) { toast(T('Chọn loại chi phí', 'Choose a category', '費目を選んでください')); return; }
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
      var x = { ref: i.src || i.id, kind: i.kind, title: i.title, date: i.date, start: i.start || '', end: i.end || '', loc: i.loc || '' };
      if (o.mom && i.mom) x.mom = i.mom;
      if (o.note && i.note) x.note = i.note;
      return x;
    });
    var pkg = { type: 'saleshub-trip', v: 1, exportedAt: new Date().toISOString(), trip: { ref: t.src || t.id, name: t.name, start: t.start, end: t.end }, items: its };
    if (o.exp) pkg.exps = expsOf(t.id).map(function (e) { return { ref: e.src || e.id, date: e.date, amount: e.amount, cur: e.cur, payer: e.payer, cat: e.cat, note: e.note || '' }; });
    return pkg;
  }
  // Tên file giữ chữ Nhật, chữ Việt; chỉ bỏ ký tự máy không cho đặt tên. Số mục đi kèm để màn chat hiện "6 mục" thay cho dung lượng
  function packTrip(t, o) {
    var p = buildPkg(t, o || {}), f = new File([JSON.stringify(p)], ('MeishiDesk-' + t.name).replace(/[\\/:*?"<>|,]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60) + '.json', { type: 'application/json' });
    f.items = p.items.length; return f;
  }
  function shareSheet(t) {
    var its = allOf(t.id), nMom = its.filter(function (i) { return i.mom; }).length, nNote = its.filter(function (i) { return i.note; }).length;
    var o = { mom: false, note: false, exp: false };
    function row(k, ic, title, sub, dis) { return '<div class="tr-tg" style="margin-top:8px"><span>' + ic + '</span><div>' + title + '<small>' + sub + '</small></div><button class="sw ' + (o[k] ? 'on' : '') + '" data-k="' + k + '" role="switch" ' + (dis ? 'disabled style="opacity:.4"' : '') + '></button></div>'; }
    function draw() {
      var risky = o.mom || o.note || o.exp;
      var s = sheet('<h2>' + T('Chia sẻ lịch trình', 'Share itinerary', '行程の共有') + '</h2>' +
        '<div class="tr-tg" style="margin-top:8px;background:#F6F3F3;color:var(--ink)"><span>📅</span><div>' + T('Lịch trình các sự kiện', 'Itinerary', '行程') + '<small>' + nItems(its.length) + T(' · luôn được gửi', ' · always included', ' · 常に送信') + '</small></div></div>' +
        row('mom', '📝', T('Kèm MOM', 'Include MOM', '議事録の共有'), nMom ? T(nMom + ' mục có MOM đã lưu', nMom + ' with MOM', '議事録あり ' + nMom + '件') : T('Chưa có MOM nào', 'No MOM yet', '議事録はまだありません'), !nMom) +
        row('note', '🔒', T('Kèm ghi chú cá nhân', 'Include private notes', '自分用メモの共有'), nNote ? T(nNote + ' mục có ghi chú', nNote + ' with notes', 'メモあり ' + nNote + '件') : T('Chưa có ghi chú nào', 'No notes yet', 'メモはまだありません'), !nNote) +
        row('exp', '💳', T('Kèm chi phí', 'Include expenses', '経費の共有'), T('Mặc định tắt', 'Off by default', '初期設定はオフ')) +
        (risky ? '<div class="tr-note" style="color:#B3261E">' + T('MOM, ghi chú và chi phí có thể chứa thông tin khách hàng hoặc nội bộ. Chỉ gửi cho người cần biết, theo quy định bảo mật của công ty bạn.', 'MOM, notes and expenses may include customer or internal information. Share only with people who need it, in line with your company’s security policy.', '議事録・メモ・経費には顧客情報や社内情報が含まれる場合があります。勤務先の情報セキュリティ方針に従い、必要な人にだけ共有してください。') + '</div>' : '<div class="tr-note">' + T('Chỉ gửi lịch, giờ, địa điểm. Người nhận mở MeishiDesk vào Công tác → “Tạo công tác” → “Nhận từ file”.', 'Only dates, times and places are sent. The recipient opens MeishiDesk → Trips → “New trip” → “Import a shared file”.', '送信されるのは日付・時刻・場所のみです。受け取った人は MeishiDeskの「出張」→「出張の作成」→「ファイルから取り込み」で開きます。') + '</div>') +
        '<div class="tr-save">' + (window.SalesHub.chat ? '<button class="tr-btn ghost" id="shChat">' + T('Gửi qua chat', 'Send in chat', 'チャットで送信') + '</button>' : '') + '<button class="tr-btn" id="shGo">' + (window.DK ? T('Lưu file về máy', 'Save file', 'ファイルの保存') : T('Chia sẻ', 'Share', '共有')) + '</button></div>');
      s.addEventListener('click', function (ev) { var b = ev.target.closest('.sw'); if (!b || b.disabled) return; o[b.dataset.k] = !o[b.dataset.k]; draw(); });
      if ($('#shChat', s)) $('#shChat', s).onclick = function () { closeSheet(); window.SalesHub.chat.sendTo([packTrip(t, o)]); };
      $('#shGo', s).onclick = function () {
        var f = packTrip(t, o), blob = f, nm = f.name;
        if (navigator.canShare && navigator.canShare({ files: [f] })) {
          navigator.share({ files: [f] }).then(closeSheet).catch(function (err) { if (err && err.name !== 'AbortError') toast(T('Không mở được bảng chia sẻ', 'Couldn’t open the share sheet', '共有画面を開けません')); });
        } else {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nm; document.body.appendChild(a); a.click(); a.remove();
          toast(T('Đã tải file về máy', 'File downloaded', 'ファイルを保存しました')); closeSheet();
        }
      };
    }
    draw();
  }
  function importTrip(f) {
      if (!f) return;
      if (f.size > 2e6) { toast(T('File quá lớn', 'File is too large', 'ファイルが大きすぎます')); return; }
      var r = new FileReader();
      r.onload = function () {
        var d; try { d = JSON.parse(r.result); } catch (e) { toast(T('File không đúng định dạng', 'Unsupported file format', 'ファイル形式が正しくありません')); return; }
        var ok = function (x) { return /^\d{4}-\d\d-\d\d$/.test(String(x || '')); };
        if (!d || d.type !== 'saleshub-trip' || d.v !== 1 || !d.trip || !ok(d.trip.start) || !ok(d.trip.end) || !Array.isArray(d.items) || d.items.length > 500) { toast(T('Đây không phải file lịch trình MeishiDesk', 'This isn’t a MeishiDesk itinerary file', 'MeishiDeskの行程ファイルではありません')); return; }
        var str = function (v, n) { return String(v == null ? '' : v).slice(0, n || 300); };
        var nt = { id: uid(), name: str(d.trip.name, 120) || T('Chuyến công tác nhận được', 'Received trip', '受け取った出張'), start: d.trip.start, end: d.trip.end };
        // Nhận lại chuyến đã có (người gửi vừa sửa, hoặc bấm nhầm hai lần): cập nhật chuyến cũ, không tạo thêm chuyến trùng
        var from = function (l, ref) { return ref && l.filter(function (x) { return x.src === ref || x.id === ref; })[0]; };
        var ref = str(d.trip.ref, 40), old = from(S.trips, ref);
        if (old) { old.name = nt.name; old.start = nt.start; old.end = nt.end; nt = old; } else { if (ref) nt.src = ref; S.trips.push(nt); }
        var n = 0;
        d.items.forEach(function (i) {
          if (!ok(i.date)) return;
          var it = { id: uid(), tripId: nt.id, kind: str(i.kind, 20) || 'other', title: str(i.title, 200) || T('Lịch trình', 'Itinerary item', '行程'), date: i.date, start: str(i.start, 5), end: str(i.end, 5), loc: str(i.loc, 300), gcal: false };
          if (i.mom) it.mom = str(i.mom, 5000); if (i.note) it.note = str(i.note, 2000);
          var r = str(i.ref, 40), had = old && from(S.items.filter(function (x) { return x.tripId === nt.id; }), r); n++;
          if (had) { ['kind', 'title', 'date', 'start', 'end', 'loc', 'mom', 'note'].forEach(function (k) { if (it[k] !== undefined) had[k] = it[k]; }); return; }
          if (r) it.src = r; S.items.push(it);
        });
        if (Array.isArray(d.exps)) d.exps.slice(0, 500).forEach(function (e, k) {
          if (!ok(e.date) || !(+e.amount > 0)) return;
          var r = str(e.ref, 40); if (old && from(S.exps.filter(function (x) { return x.tripId === nt.id; }), r)) return;
          S.exps.push({ id: uid(), src: r || undefined, tripId: nt.id, date: e.date, amount: +e.amount, cur: ['VND', 'JPY', 'USD'].indexOf(e.cur) >= 0 ? e.cur : 'VND', payer: e.payer === 'me' ? 'me' : 'co', cat: str(e.cat, 20) || 'other', note: str(e.note, 300), att: [], ts: Date.now() + k });
        });
        save(); made(nt.id); R.trip = nt.id; R.mode = 'sch'; R.near = false; R.first = 0; render(); toast(old ? T('Đã cập nhật chuyến ' + nt.name, 'Updated ' + nt.name, nt.name + 'を更新しました') : T('Đã nhận ' + n + ' mục lịch trình', 'Imported ' + nItems(n), n + '件の行程を取り込みました'));
      };
      r.readAsText(f);
  }
  function recvTrip() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.style.display = 'none';
    inp.onchange = function () { var f = inp.files[0]; inp.remove(); importTrip(f); };
    document.body.appendChild(inp); inp.click();
  }
  // Bánh răng: một cửa sổ sửa icon, hai mục Lịch trình / Chi phí
  function iconSheet(g) {
    var K = kinds().map(function (x) { return Object.assign({}, x); }), C = cats().map(function (x) { return Object.assign({}, x); });
    function rows(a, g) {
      return a.map(function (x, i) { return '<div class="tr-ie"><input class="ib" data-g="' + g + '" data-i="' + i + '" data-f="e" value="' + esc(x.e) + '"><input data-g="' + g + '" data-i="' + i + '" data-f="n" value="' + esc(g === 'k' ? nmK(x) : nmC(x)) + '"><button data-mv="-1" data-g="' + g + '" data-i="' + i + '" ' + (i === 0 ? 'disabled' : '') + '>▲</button><button data-mv="1" data-g="' + g + '" data-i="' + i + '" ' + (i === a.length - 1 ? 'disabled' : '') + '>▼</button></div>'; }).join('');
    }
    function draw() {
      var s = sheet('<h2>' + T('Sửa icon', 'Edit icons', 'アイコンの編集') + '</h2><div class="tr-seg"><button data-tab="k" class="' + (g === 'k' ? 'on' : '') + '">' + T('Lịch trình', 'Itinerary', '行程') + '</button><button data-tab="c" class="' + (g === 'c' ? 'on' : '') + '">' + T('Chi phí', 'Expenses', '経費') + '</button></div><div class="tr-card">' + rows(g === 'k' ? K : C, g) + '</div>' +
        '<div class="tr-note">' + T('Xóa icon cũ rồi gõ hoặc chèn emoji từ bàn phím iPhone. Xóa trống tên để bỏ mục.', 'Delete the old icon, then type an emoji from the iPhone keyboard. Clear a name to remove that item.', '古いアイコンを消して、iPhoneのキーボードから絵文字を入力してください。名前を空にすると項目を削除します。') + '</div><div class="tr-save"><button class="tr-btn ghost" id="ie_r">' + T('Mặc định', 'Reset', '初期設定') + '</button><button class="tr-btn" id="ie_s">' + T('Lưu', 'Save', '保存') + '</button></div>');
      function rd() { s.querySelectorAll('input[data-g]').forEach(function (inp) { var a = inp.dataset.g === 'k' ? K : C, x = a[+inp.dataset.i]; var v = inp.value.trim(); if (inp.dataset.f === 'e') { var g = (window.Intl && Intl.Segmenter) ? Array.from(new Intl.Segmenter().segment(v), function (z) { return z.segment; })[0] : Array.from(v)[0]; x.e = g || x.e; } else x.n = inp.value; }); }
      s.addEventListener('click', function (ev) {
        var b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.tab) { rd(); g = b.dataset.tab; draw(); return; } // chữ đang sửa ở mục kia vẫn giữ
        if (!b.dataset.mv) return; rd();
        var a = b.dataset.g === 'k' ? K : C, i = +b.dataset.i, j = i + +b.dataset.mv, tmp = a[i]; a[i] = a[j]; a[j] = tmp; draw();
      });
      $('#ie_r', s).onclick = function () { if (g === 'k') K = KINDS0.map(function (x) { return Object.assign({}, x); }); else C = CATS0.map(function (x) { return Object.assign({}, x); }); draw(); };
      $('#ie_s', s).onclick = function () {
        rd(); var fk = K.filter(function (x) { return x.n.trim(); }), fc = C.filter(function (x) { return x.n.trim(); });
        if (!fk.length || !fc.length) { toast(T('Cần giữ ít nhất một mục', 'Keep at least one item', '1つ以上の項目が必要です')); return; }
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
    if (!list.length) { toast(T('Chuyến này chưa có ảnh hóa đơn nào', 'No receipts in this trip yet', 'この出張には領収書がありません')); return; }
    toast(T('Đang chuẩn bị ' + list.length + ' chứng từ...', 'Preparing ' + list.length + ' receipts…', '領収書' + list.length + '件を準備中…'));
    Promise.all(list.map(function (x) { return fget(x.f.id); })).then(function (blobs) {
      var files = [], cnt = {};
      blobs.forEach(function (b, k) {
        if (!b) return;
        var x = list[k], ext = ((x.f.name || '').match(/\.[a-z0-9]+$/i) || [(x.f.type || '').indexOf('pdf') >= 0 ? '.pdf' : '.jpg'])[0];
        var base = x.e.date + '_' + catOf(x.e.cat).n.replace(/[^\wÀ-ỹ]+/g, '-') + '_' + (x.e.payer === 'co' ? 'CongTy' : 'CaNhan');
        cnt[base] = (cnt[base] || 0) + 1;
        files.push(new File([b], base + (cnt[base] > 1 ? '_' + cnt[base] : '') + ext, { type: x.f.type || b.type || 'application/octet-stream' }));
      });
      if (!files.length) { toast(T('Không tìm thấy file hóa đơn trên máy', 'Receipt files not found on this device', '端末に領収書ファイルが見つかりません')); return; }
      if (navigator.canShare && navigator.canShare({ files: files })) {
        navigator.share({ files: files }).catch(function () { });
      } else {
        files.forEach(function (f, i) { setTimeout(function () { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }, i * 300); });
      }
    });
  }
  // Bảng chi phí của chuyến ra Excel: hai bảng riêng, công ty ở trên, cá nhân ở dưới (Kevin 24/12); tổng theo từng loại tiền, không quy đổi
  function xlsBytes(t) {
    var X = window.SalesHub.xlsx, list = expsOf(t.id).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var num = function (c, tot) { return (tot ? 'tot' : '') + (c === 'USD' ? (tot ? 'u' : 'usd') : (tot ? 'v' : 'vnd')); };
    var rows = [{ h: 28, c: [{ v: T('BẢNG CHI PHÍ CÔNG TÁC', 'TRIP EXPENSES', '出張経費一覧'), s: 'title' }] },
      [{ v: t.name, s: 'sub' }], [{ v: dly(t.start) + ' – ' + dly(t.end) + ' (' + nDays(diff(t.start, t.end) + 1) + ')', s: 'sub' }]], merges = ['A1:G1', 'A2:G2', 'A3:G3'];
    [['co', T('CHI PHÍ CÔNG TY', 'COMPANY EXPENSES', '会社払い')], ['me', T('CHI PHÍ CÁ NHÂN', 'PERSONAL EXPENSES', '自費')]].forEach(function (p) {
      var l = list.filter(function (e) { return (e.payer === 'co') === (p[0] === 'co'); }); if (!l.length) return;
      rows.push([], { h: 24, c: [{ v: p[1], s: p[0] + 'T' }] }); merges.push('A' + rows.length + ':G' + rows.length);
      rows.push({ h: 26, c: [T('STT', 'No.', 'No.'), T('Ngày', 'Date', '日付'), T('Loại chi phí', 'Category', '費目'), T('Nội dung', 'Description', '内容'), T('Số tiền', 'Amount', '金額'), T('Loại tiền', 'Currency', '通貨'), T('Số chứng từ', 'Receipts', '領収書数')].map(function (v) { return { v: v, s: p[0] + 'H' }; }) });
      var a = rows.length + 1, b = rows.length + l.length;
      l.forEach(function (e, i) {
        rows.push([{ v: i + 1, s: 'center' }, { v: X.serial(e.date), s: 'date' }, { v: nmC(catOf(e.cat)), s: 'cell' }, { v: e.note || '', s: 'wrap' },
          { v: +e.amount || 0, s: num(e.cur) }, { v: e.cur || 'VND', s: 'center' }, { v: (e.att || []).length, s: 'center' }]);
      });
      ['VND', 'USD', 'JPY'].forEach(function (c) {
        var of = l.filter(function (e) { return (e.cur || 'VND') === c; }); if (!of.length) return;
        var r = rows.length + 1, rg = function (k) { return '$' + k + '$' + a + ':$' + k + '$' + b; };
        rows.push([{ v: T('Tổng', 'Total', '合計'), s: 'totl' }, { s: 'totl' }, { s: 'totl' }, { s: 'totl' }, { v: Math.round(of.reduce(function (n, e) { return n + (+e.amount || 0); }, 0) * 100) / 100, s: num(c, true), f: 'SUMIFS(' + rg('E') + ',' + rg('F') + ',F' + r + ')' },
          { v: c, s: 'totc' }, { v: of.reduce(function (n, e) { return n + (e.att || []).length; }, 0), s: 'totc', f: 'SUMIFS(' + rg('G') + ',' + rg('F') + ',F' + r + ')' }]);
        merges.push('A' + r + ':D' + r);
      });
    });
    return X.build({ name: T('Chi phí', 'Expenses', '経費'), cols: [6, 13, 18, 42, 17, 11, 14], rows: rows, merges: merges });
  }
  function exportExcel(t) {
    if (!expsOf(t.id).length) { toast(T('Chuyến này chưa có chi phí nào', 'No expenses in this trip yet', 'この出張には経費がありません')); return; }
    var X = window.SalesHub.xlsx, name = T('ChiPhi', 'Expenses', '経費') + '_' + t.start + '_' + (plain(t.name).normalize('NFC').replace(/[^\w\u3040-\u9fff]+/g, '-').replace(/^-|-$/g, '') || 'trip') + '.xlsx';
    var f = new File([xlsBytes(t)], name, { type: X.TYPE });
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function (err) { if (err && err.name !== 'AbortError') toast(T('Không mở được bảng chia sẻ', 'Couldn’t open the share sheet', '共有画面を開けません')); });
    else { var a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000); }
  }
  // Tìm kiếm trong Công tác: tên chuyến, lịch trình, chi phí
  function search(q) {
    var SH = window.SalesHub, out = [];
    S.trips.forEach(function (t) { if (SH.match(q, [t.name])) out.push({ ic: '✈️', title: t.name, sub: dm(t.start) + ' – ' + dm(t.end), go: function () { R.trip = t.id; R.mode = 'sch'; render(); } }); });
    S.items.forEach(function (i) { var t = trip(i.tripId); if (t && SH.match(q, [i.title, i.loc])) out.push({ ic: kindOf(i.kind).e, title: i.title, sub: dl(i.date) + (i.start ? ' ' + i.start : '') + ' · ' + t.name, go: function () { R.trip = t.id; R.mode = 'sch'; render(); } }); });
    S.exps.forEach(function (e) { var t = trip(e.tripId); if (t && SH.match(q, [e.note, catOf(e.cat).n, nmC(catOf(e.cat))])) out.push({ ic: catOf(e.cat).e, title: (e.note || nmC(catOf(e.cat))) + ' · ' + fmt(e.amount, e.cur), sub: dl(e.date) + ' · ' + t.name, go: function () { R.trip = t.id; R.mode = 'exp'; R.selDay = e.date; render(); } }); });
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
    if (!$('#trFilter')) { var fb = document.createElement('button'); fb.className = 'b'; fb.id = 'trFilter'; fb.setAttribute('aria-label', T('Lọc theo năm, tháng', 'Filter by year or month', '年・月で絞り込み')); fb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8.2V19l-4 2v-7.8z"/></svg>'; fb.onclick = openPicker; var first = $('.hero .top .b'); if (first) first.parentNode.insertBefore(fb, first); else $('.hero .top').appendChild(fb); }
    if (!R.rot) { R.rot = true; document.addEventListener('sh:rotate', function () { if (active) { render(); } }); }
    if (!$('#trMode')) { var m = document.createElement('div'); m.className = 'tr-mode'; m.id = 'trMode'; $('.hero .in').appendChild(m); m.addEventListener('click', onMode); }
    render();
  }
  function goTrip(id) { if (!active) { var b = $('#tabs .tab[data-view=trips]'); if (b) b.click(); } R.trip = id; R.mode = 'sch'; R.near = false; R.first = 0; R.selDay = null; R.open = {}; R.pos = null; render(); window.scrollTo(0, 0); }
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
      st = { x: p.clientX, y: p.clientY, row: row, w: wrap ? wrap.querySelector('.tr-act').offsetWidth : 0, open: !!wrap && wrap.classList.contains('open'), edge: p.clientX < 28 && !!R.trip && p.identifier === undefined }; // cảm ứng: SH.backPage lo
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
    if (window.SalesHub && window.SalesHub.backPage) window.SalesHub.backPage(function () { return active && R.trip && view.offsetHeight ? { el: view, back: function () { R.trip = null; render(); } } : null; });
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      if (b.dataset.view === 'trips') { enter(); } else leave();
    });
    window.SalesHub = window.SalesHub || {};
    window.SalesHub.search = window.SalesHub.search || {};
    // Màn khác tự mở tab (quét thẻ xong, mở khách từ lịch trình) không qua nút tab: cũng phải dọn phần đầu trang của Công tác
    var show0 = window.SalesHub.show; if (show0) window.SalesHub.show = function (v, o) { if (v !== 'trips') leave(); show0(v, o); if (v === 'trips' && !window.DK) enter(); };
    window.SalesHub.search.trips = function (q) { var r = search(q); return r.map(function (x) { var g = x.go; x.go = function () { if (!active) { var b = $('#tabs .tab[data-view=trips]'); if (b) b.click(); } g(); }; return x; }); };
    window.SalesHub.trips = {
      list: function () { return S.trips.slice(); },
      items: function (id) { return itemsOf(id); },
      allItems: function () { return S.items; },
      data: function () { return S; }, // phần đồng bộ đọc và ghi trực tiếp, xong gọi touch()
      reload: function () { load(); if (active && !sheetEl) render(); },
      importFile: importTrip,
      // Dùng cho bản máy tính: các cửa sổ nhập liệu có sẵn, mở thẳng không qua màn chuyến đi
      kit: { blob: function (id) { return fget(id); }, expView: function (tid, eid) { var ex = S.exps.filter(function (e) { return e.id === eid; })[0]; if (ex) expView(trip(tid), ex); }, addReceipts: function (tid, eid, files) { var ex = S.exps.filter(function (e) { return e.id === eid; })[0]; if (!ex || !files || !files.length) return Promise.resolve(); ex.att = ex.att || []; var puts = Array.prototype.map.call(files, function (f) { var id = uid(); ex.att.push({ id: id, name: f.name, type: f.type }); return fput(id, f); }); return Promise.all(puts).then(function () { save(); }); }, note: function (id) { tripNote(trip(id)); }, trip: function (id) { return tripSheet(id && trip(id)); }, item: function (id, it, day) { itemSheet(trip(id), it || null, null, null, day); }, exp: function (id, ex, day) { expSheet(trip(id), day || (ex && ex.date) || trip(id).start, ex); }, create: newTrip, read: function (id, f, day) { itemSheet(trip(id), null, 'ai', f, day); }, photo: function () { tripFrom('img'); }, file: function () { tripFrom('file'); }, manual: function () { tripSheet(); }, share: function (id) { shareSheet(trip(id)); }, remove: function (id) { delTrip(trip(id)); }, icons: iconSheet, receive: recvTrip, excel: function (id) { exportExcel(trip(id)); }, receipts: function (id) { exportReceipts(trip(id)); },
        all: allOf, exps: expsOf, gToggle: function (id) { gToggle(trip(id)); }, gRetry: function (id) { gRetry(trip(id)); }, gAlarm: function (id, v) { gAlarm(trip(id), v); }, gInfo: function (id) { var t = trip(id), a = gAll(t); return { on: !!t.gsync, n: a.length, left: a.filter(function (x) { return !x.gcalId; }).length, busy: gBusy, alarm: typeof t.alarm === 'number' ? t.alarm : 30 }; }, legs: function (id) { return legs(allOf(id)); }, city: cityNm, kind: kindOf, cat: catOf, kindName: nmK, catName: nmC, colors: KC, fmt: fmt, day: dl, file: fget },
      pack: function (id, o) { return packTrip(trip(id), o); },
      touch: function () { save(); if (active && !sheetEl) render(); },
      open: function (id) { goTrip(id); },
      editItem: function (id) { var i = S.items.filter(function (x) { return x.id === id; })[0]; if (i) { goTrip(i.tripId); itemSheet(trip(i.tripId), i); } },
      openCreate: function () { var b = $('#tabs .tab[data-view=trips]'); if (b) b.click(); newTrip(); },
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
    document.addEventListener('sh:share', function () { if (active && !sheetEl) render(); });
    var on = $('#tabs .tab.on'); if ((on && on.dataset.view === 'trips') || DEMO) { var tb = $('#tabs .tab[data-view=trips]'); if (tb) tb.click(); }
    if (DEMO) { R.trip = 'demo'; render(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
