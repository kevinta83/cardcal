/* MeishiDesk bản máy tính — các màn của cửa sổ lớn. Mỗi màn là một hàm trả về HTML; .after chạy sau khi đã hiện.
 * Nút gắn data-a="việc:tham số" (xử lý trong app.js). */
(function () {
  'use strict';
  var D = window.DK, S = window.DKS, SH = window.SalesHub, K = SH.calendar.kit, TR = SH.trips.kit, CK = SH.contacts.kit, C = SH.chat, esc = SH.esc;
  var T = D.T, ic = D.ic, $ = D.$, dm = D.dm, today = D.today, none = D.none, V = D.V;
  var P = D.P = {}, st = D.st = { slot: 0, gal: 'all', con: '', conQ: '', conM: 'az', conS: null, trip: '', tday: '', note: '', noteF: 'all', noteQ: '', doc: '', docQ: '', conv: '', docs: [], files: [], fk: '', fpor: '', file: '', fileQ: '', busy: [], rec: '', up: '' };
  function b3(i, t, a, x) { return '<button class="b3" data-a="' + a + '" ' + (x || '') + '>' + (i ? ic(i) : '') + t + '</button>'; }
  function gh(i, t, a, x) { return '<button class="gh" data-a="' + a + '" ' + (x || '') + '>' + (i ? ic(i) : '') + t + '</button>'; }
  function nv(i, a, label, c) { return '<button class="nv ' + (c || '') + '" data-a="' + a + '" aria-label="' + label + '" title="' + label + '">' + ic(i) + '</button>'; }
  function seg(a, list, on, c, css) { return '<div class="seg ' + (c || '') + '" style="' + (css || '') + '">' + list.map(function (x) { return '<button class="' + (x[0] === on ? 'on' : '') + '" data-a="' + a + ':' + x[0] + '" aria-pressed="' + (x[0] === on) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function head(t, r) { return '<header class="hd"><h1>' + t + '</h1><div class="r">' + (r || '') + '</div></header>'; }
  function find(id, v, ph) { return '<div class="f" style="margin:0"><div class="in">' + ic('search') + '<input id="' + id + '" type="search" value="' + esc(v) + '" placeholder="' + ph + '" aria-label="' + ph + '"></div></div>'; }
  function empty(i, t, s, btn) { return '<div class="none c">' + ic(i) + '<b>' + t + '</b>' + (s || '') + (btn || '') + '</div>'; }
  function money(o) { return Object.keys(o).map(function (c) { return TR.fmt(o[c], c); }).join(' + '); }
  D.ui = { b3: b3, gh: gh, nv: nv, seg: seg, empty: empty };

  /* ---------- lịch ---------- */
  function calBox(right) {
    var d = D.dt(V.d), y = d.getFullYear(), m = d.getMonth(), a = D.weekStart(V.d), t = V.view === 'month' ? D.monthName(y, m) : V.view === 'year' ? String(y) : V.view === 'day' ? D.longDay(V.d) : D.range(a, D.add(a, 6));
    var here = V.view === 'month' ? V.d.slice(0, 7) === today().slice(0, 7) : V.view === 'year' ? V.d.slice(0, 4) === today().slice(0, 4) : V.view === 'week' ? a === D.weekStart(today()) : V.d === today();
    return '<section class="p cal" id="calP"><div class="ch"><h1>' + t + '</h1>' + nv('l', 'prev', T('Trước', 'Previous', '前へ')) + nv('r', 'next', T('Sau', 'Next', '次へ')) + (here ? '' : gh('', T('Hôm nay', 'Today', '今日'), 'now', 'style="height:34px"')) +
      seg('view', [['day', T('Ngày', 'Day', '日')], ['week', T('Tuần', 'Week', '週')], ['month', T('Tháng', 'Month', '月')], ['year', T('Năm', 'Year', '年')]], V.view, '', 'margin-left:auto') + nv('search', 'find', T('Tìm trong lịch', 'Search the calendar', 'カレンダーを検索')) + right + '</div>' + D.layerBar() + '<div id="calG" style="flex:1;min-height:0;display:flex;flex-direction:column"></div></section>';
  }
  D.fillCal = function () {
    var g = $('#calG'); if (!g) return; var d = D.dt(V.d), y = d.getFullYear(), m = d.getMonth(), w = $('.wsc', g), top = w ? w.scrollTop : D.H * 7 - 12;
    g.innerHTML = V.view === 'month' ? D.monthGrid(y, m, g.clientHeight) : V.view === 'year' ? D.yearGrid(y) : D.hourGrid(V.view === 'day' ? V.d : D.weekStart(V.d), V.view === 'day' ? 1 : 7);
    w = $('.wsc', g); if (w) w.scrollTop = top;
  };
  // Số ngày cần khai chấm công: app điện thoại đã tính sẵn cho tháng đang xem
  // Số ngày khai chấm công do lịch điện thoại (ẩn) tính: đổi tháng hoặc đổi dữ liệu thì tính lại
  var workSig = '';
  D.syncMonth = function () {
    if (!document.getElementById('calRoot')) return; // dữ liệu mới tới lúc trang còn đang dựng
    var s = SH.calendar.state, d = D.dt(V.d), k = [d.getFullYear(), d.getMonth()].concat(['calData', 'sh.trips.v1', 'saleshub.cal.companyDays', 'saleshub.cal.holidays'].map(function (x) { return localStorage.getItem(x); })).join('|') + SH.lang();
    if (k === workSig) return; workSig = k; s.y = d.getFullYear(); s.m = d.getMonth(); SH.calendar.render();
  };
  function work() { var t = $('#missingTotal'); return { total: t ? t.textContent.replace(/[^\d,.]/g, '') || '0' : '0', rows: [].map.call(document.querySelectorAll('#missingRows .sr:not(.sub)'), function (r) { return [r.children[1].textContent, r.children[2].textContent.trim()]; }) }; }

  /* ---------- các khối chọn được cho 3 ô ---------- */
  function perWeek() { var d = D.dt(V.d), y = d.getFullYear(), m = d.getMonth(), a = D.weekStart(y + '-' + D.p2(m + 1) + '-01'), r = []; for (var i = 0; i < D.weeksIn(y, m); i++) r.push([0, today() >= D.add(a, i * 7) && today() <= D.add(a, i * 7 + 6)]); D.events().concat(K.items()).forEach(function (e) { if ((e.contactIds || []).length && e.date.slice(0, 7) === V.d.slice(0, 7)) r[Math.floor(D.gap(a, e.date) / 7)][0]++; }); return r; }
  function bars(h) { var w = perWeek(), mx = Math.max.apply(null, w.map(function (x) { return x[0]; }).concat(1)); return '<div class="bs" style="height:' + (h + 22) + 'px">' + w.map(function (x) { return '<div class="' + (x[1] ? 'on' : '') + '" style="height:' + Math.round(5 + x[0] / mx * (h - 5)) + 'px"><b>' + x[0] + '</b></div>'; }).join('') + '</div><div class="bx">' + w.map(function (x, i) { return '<span class="' + (x[1] ? 'on' : '') + '">' + T('Tuần ' + (i + 1), 'Wk ' + (i + 1), '第' + (i + 1) + '週') + '</span>'; }).join('') + '</div>'; }
  function when(e) { return (e.start ? e.start + ' ' : '') + (e.date === today() ? T('hôm nay', 'today', '今日') : e.date === D.add(today(), 1) ? T('ngày mai', 'tomorrow', '明日') : D.dow(D.dt(e.date)) + ' ' + dm(e.date)); }
  var NOEV = function () { return T('Chưa có lịch hẹn', 'Nothing scheduled', '予定なし'); }, NOTR = function () { return T('Chưa có chuyến nào', 'No upcoming trips', '予定なし'); };
  var W = {
    next: { g: 'cal', n: function () { return T('Cuộc hẹn tiếp theo', 'Next appointment', '次の予定'); },
      full: function () {
        var e = D.upcoming()[0], c = e && SH.meet.people(e)[0]; if (!e) return ['vc', '<p>' + W.next.n() + '</p><h2>' + NOEV() + '</h2>'];
        return ['vc', '<p>' + when(e) + '</p><h2 data-a="ev:' + e.id + '">' + esc(c ? SH.contactName(c) : e.title) + '</h2>' + (c ? '<div class="ro">' + esc(CK.role(c)) + '</div><div class="co">' + esc(D.comp(c)) + '</div><div class="ad">' + esc(e.loc || e.title) + '</div><div class="ac">' + D.contactBtns(c) + '</div>' : '<div class="co">' + esc(e.loc || '') + '</div>')];
      },
      body: function () { var e = D.upcoming()[0], c = e && SH.meet.people(e)[0]; return e ? '<div class="w1"><b>' + (e.start || dm(e.date)) + '</b><span>' + esc(c ? SH.contactName(c) : e.title) + '<br>' + esc(c ? D.comp(c) : e.loc || '') + '</span></div>' : none(NOEV()); } },
    trip: { g: 'trip', n: function () { return T('Chuyến bay, công tác', 'Flights and trips', 'フライト・出張'); },
      full: function () {
        var t = D.nextTrip(); if (!t) return ['bp nof', '<p>' + T('Chuyến công tác', 'Business trip', '出張') + '</p><div class="rt"><b>' + NOTR() + '</b></div>'];
        var l = TR.legs(t.id), g = l.filter(function (x) { return x.date >= today(); })[0], live = t.start <= today(), n = live ? D.gap(t.start, today()) + 1 : D.gap(today(), t.start), k = TR.all(t.id).length;
        var stub = '<div class="st"><b>' + n + '</b><span>' + (live ? T('ngày thứ', 'day', '日目') : T('ngày nữa', n === 1 ? 'day to go' : 'days to go', '日後')) + '</span></div><i class="cut"></i>';
        var fl = '<div class="fl"' + (g ? '' : ' style="margin-top:26px"') + '><div>' + T('Ngày', 'Dates', '日程') + '<b>' + D.range(t.start, t.end) + '</b></div>' + (g && g.start ? '<div>' + T('Cất cánh', 'Departs', '出発') + '<b>' + g.start + '</b></div>' : '') + '<div>' + T('Lịch trình', 'Itinerary', '行程') + '<b>' + T(k + ' mục', k + ' items', k + '件') + '</b></div></div>';
        if (!g) return ['bp nof', '<p>' + T('Chuyến công tác', 'Business trip', '出張') + '</p><div class="rt" data-a="trip:' + t.id + '"><b>' + esc(t.name) + '</b></div>' + fl + stub];
        return ['bp', '<p>' + T('Chuyến bay sắp tới', 'Next flight', '次のフライト') + '</p><div class="rt" data-a="trip:' + t.id + '"><b>' + g.from + '</b><span>' + ic('plane') + '</span><b>' + g.to + '</b></div><div class="ct"><span>' + esc(TR.city(g.from)) + '</span><span>' + esc(TR.city(g.to)) + '</span></div>' + fl + stub];
      },
      body: function () { var t = D.nextTrip(); if (!t) return none(NOTR()); var g = TR.legs(t.id)[0]; return '<div class="w2">' + (g ? '<b>' + g.from + '</b>' + ic('plane') + '<b>' + g.to + '</b>' : '<b style="font-size:17px">' + esc(t.name) + '</b>') + '<span>' + D.left(t.start) + '</span></div>'; } },
    bar: { g: 'cal', n: function () { return T('Cuộc gặp khách theo tuần', 'Customer meetings by week', '週別の面談数'); }, full: function () { var m = +V.d.slice(5, 7) - 1; return ['lo', '<h3>' + T('Cuộc gặp khách tháng ' + (m + 1), 'Customer meetings, ' + D.monthOnly(m), D.monthOnly(m) + 'の面談数') + '</h3><div style="margin-top:4px">' + bars(74) + '</div>']; }, body: function () { return bars(40); } },
    cc: { g: 'cal', n: function () { return T('Ngày cần khai chấm công', 'Days to report', '勤怠申告が必要な日'); }, body: function () { var w = work(); return '<div class="w3" data-a="work"><b>' + w.total + '</b><span>' + w.rows.filter(function (r) { return r[1] !== '0'; }).slice(0, 3).map(function (r) { return esc(r[0]) + ': ' + r[1]; }).join('<br>') + '</span></div>'; } },
    fu: { g: 'cal', n: function () { return T('Cần theo dõi', 'Follow up', 'フォロー'); }, body: function () { return '<div>' + D.followHTML(3) + '</div>'; } },
    bd: { g: 'cal', n: function () { return T('Sinh nhật sắp tới', 'Next birthday', '次の誕生日'); }, body: function () { var y = new Date().getFullYear(), b = K.allBirthdays().filter(function (b) { return b.m && b.d; }).map(function (b) { var s = y + '-' + D.p2(b.m) + '-' + D.p2(b.d); return [s < today() ? (y + 1) + s.slice(4) : s, b.name]; }).sort()[0]; return b ? '<div class="w4">' + ic('cake') + '<div><b>' + esc(b[1]) + '</b>' + dm(b[0]) + ', ' + D.left(b[0]).toLowerCase() + '</div></div>' : none(T('Chưa có sinh nhật nào', 'No birthdays saved', '誕生日の登録なし')); } },
    cp: { g: 'trip', n: function () { return T('Chi phí chuyến đi', 'Trip expenses', '出張経費'); }, body: function () { var t = D.trips().reverse().filter(function (t) { return TR.exps(t.id).length; })[0]; if (!t) return none(T('Chưa có khoản nào', 'No expenses yet', '経費なし')); var s = { co: {}, me: {} }; TR.exps(t.id).forEach(function (e) { var p = s[e.payer === 'me' ? 'me' : 'co']; p[e.cur] = (p[e.cur] || 0) + +e.amount; }); return '<div class="w5" data-a="trip:' + t.id + '"><b>' + esc(t.name) + '</b><div class="t"><span>' + T('Công ty', 'Company', '会社') + '</span><em>' + (money(s.co) || 0) + '</em></div><div class="t"><span>' + T('Cá nhân', 'Personal', '個人') + '</span><em>' + (money(s.me) || 0) + '</em></div></div>'; } },
    nt: { g: 'pc', n: function () { return T('Ghi chú đã ghim', 'Pinned note', '固定メモ'); }, body: function () { var n = D.notes()[0]; return n ? D.noteHTML(n, false, 2) : none(T('Chưa có ghi chú', 'No notes yet', 'メモなし')); } },
    fx: { g: 'pc', n: function () { return T('Thả file sang điện thoại', 'Send files to phone', 'スマホへ送信'); }, body: function () { return '<button class="w6" style="width:100%" data-drop="me" data-a="sendme">' + ic('up') + T('Kéo file vào đây', 'Drop files here', 'ここにドロップ') + '</button>'; } },
    ck: { g: 'pc', n: function () { return T('Giờ Việt Nam và Nhật', 'Vietnam and Japan time', 'ベトナム・日本時間'); }, body: function () { return '<div class="w7"><div><b data-tz="Asia/Ho_Chi_Minh">' + D.clockAt('Asia/Ho_Chi_Minh') + '</b>' + T('Việt Nam', 'Vietnam', 'ベトナム') + '</div><div><b data-tz="Asia/Tokyo">' + D.clockAt('Asia/Tokyo') + '</b>' + T('Nhật Bản', 'Japan', '日本') + '</div></div>'; } },
    dl: { g: 'pc', n: function () { return T('Tài liệu gần đây', 'Recent documents', '最近の書類'); }, body: function () { return '<div>' + (st.docs.slice(0, 3).map(function (d) { return '<button class="t" data-a="doc:' + d.id + '">' + ic('doc') + '<span>' + esc(d.name) + '</span><em>' + C.day(d.created) + '</em></button>'; }).join('') || none(T('Chưa có tài liệu', 'No documents yet', '書類なし'))) + '</div>'; } }
  };
  function slot(i) { var w = W[S.get().slots[i]] || W.next, r = w.full ? w.full() : ['w0', '<h3>' + w.n() + '</h3><div class="wb">' + w.body() + '</div>']; return '<section class="p ' + r[0] + '">' + r[1] + '<button class="sw" data-a="slot:' + i + '" aria-label="' + T('Đổi khối', 'Change block', 'ブロックを変更') + '">' + ic('dots') + '</button></section>'; }

  P.home = function () {
    var t = today(), l = D.onDay(t), ns = D.notes().slice(0, 3);
    return '<div class="main home"><div class="slots">' + slot(0) + slot(1) + slot(2) + '</div>' + calBox(b3('plus', T('Thêm mới', 'Add', '追加'), 'add')) + '<aside class="p y"><h3>' + T('Hôm nay, ', 'Today, ', '今日 ') + dm(t) + '</h3>' +
      (l.map(function (e) { return '<button class="a' + (D.over(e) ? ' p0' : '') + '" data-a="' + (e.goog ? 'day:' + t : 'ev:' + e.id) + '"><time>' + (e.start || '') + '</time><div><b>' + esc(e.title) + '</b><small>' + esc(e.loc || SH.meet.names(e) || '') + '</small></div></button>'; }).join('') || none(T('Hôm nay chưa có lịch', 'Nothing scheduled today', '今日の予定はありません'))) +
      '<div class="dv"></div><h3>' + W.fu.n() + '</h3>' + D.followHTML(6) + '<div class="dv"></div><div class="ch" style="margin-bottom:8px"><h3>' + T('Ghi chú', 'Notes', 'メモ') + '</h3><span style="flex:1"></span>' + nv('plus', 'newnote', T('Ghi chú mới', 'New note', '新規メモ')) + '</div>' + (ns.map(function (n) { return D.noteHTML(n, false, 4); }).join('') || none(T('Chưa có ghi chú', 'No notes yet', 'メモはありません'))) + '</aside></div>';
  };
  P.pick = function () {
    var i = st.slot, cur = S.get().slots[i];
    return '<div class="main home" style="grid-template-columns:minmax(0,1fr)"><div class="slots">' + [0, 1, 2].map(function (k) { return '<div class="pk1"><div class="dim">' + slot(k) + '</div><button class="slot ' + (k === i ? 'sel' : '') + '" data-a="slot:' + k + '"><span>' + T('Ô ', 'Slot ', '枠') + (k + 1) + '</span></button></div>'; }).join('') + '</div><section class="p y"><div class="ch"><h1>' + T('Chọn khối cho ô ' + (i + 1), 'Choose a block for slot ' + (i + 1), '枠' + (i + 1) + 'に表示する内容') + '</h1>' +
      seg('gal', [['all', T('Tất cả', 'All', 'すべて')], ['cal', T('Lịch và khách', 'Calendar', '予定・顧客')], ['trip', T('Công tác', 'Trips', '出張')], ['pc', T('Tiện ích máy tính', 'Desktop tools', 'PCツール')]], st.gal, '', 'margin-left:14px') + '<span style="flex:1"></span>' + gh('', T('Về mặc định', 'Reset', '初期設定に戻す'), 'slotdef') + b3('', T('Xong', 'Done', '完了'), 'go:home') + '</div><div class="gal">' +
      Object.keys(W).filter(function (k) { return st.gal === 'all' || W[k].g === st.gal; }).map(function (k) { return '<div class="g' + (k === cur ? ' on' : '') + '" role="button" tabindex="0" data-a="block:' + k + '"><h4>' + W[k].n() + (k === cur ? '<s>' + ic('check') + '</s>' : '') + '</h4>' + W[k].body() + '</div>'; }).join('') + '</div></section></div>';
  };
  // Ô "Thêm vào lịch": sự kiện, chuyến công tác (từ ảnh, từ file, nhập tay), ngày nghỉ. Cả ba nhập ngay tại chỗ.
  function dates(a, b) { return '<div class="q1"><label>' + T('Từ ngày', 'From', '開始日') + '<input class="mt-in" type="date" data-q="start" value="' + a + '"></label><label>' + T('Đến ngày', 'To', '終了日') + '<input class="mt-in" type="date" data-q="end" value="' + b + '"></label></div>'; }
  var QA = {
    event: { n: function () { return T('Lưu sự kiện', 'Save event', '予定を保存'); } },
    trip: { n: function () { return T('Tạo công tác', 'Create trip', '出張を作成'); }, f: function (d) {
      return '<div class="q2">' + gh('img', T('Từ ảnh', 'From photo', '写真から'), 'tripai') + gh('down', T('Từ file', 'From file', 'ファイルから'), 'tripin') + '</div><input class="mt-in" data-q="name" maxlength="120" placeholder="' + T('Tên chuyến', 'Trip name', '出張名') + '" aria-label="' + T('Tên chuyến', 'Trip name', '出張名') + '">' + dates(d, d);
    } },
    leave: { n: function () { return T('Lưu ngày nghỉ', 'Save leave', '休暇を保存'); }, f: function (d) {
      return seg('qtype', [['paid', T('Có phép', 'Paid', '有給')], ['unpaid', T('Không phép', 'Unpaid', '無給')]], st.qtype, 'w') + dates(d, d) + seg('qpart', [['full', T('Cả ngày', 'Full day', '終日')], ['am', T('Sáng', 'Morning', '午前')], ['pm', T('Chiều', 'Afternoon', '午後')]], st.qpart, 'w') + '<input class="mt-in" data-q="note" maxlength="200" placeholder="' + T('Lý do, người duyệt', 'Reason, approver', '理由・承認者') + '" aria-label="' + T('Ghi chú', 'Note', 'メモ') + '" style="margin-top:8px">';
    } }
  };
  st.qk = 'event'; st.qtype = 'paid'; st.qpart = 'full';
  P.lich = function () {
    var w = work();
    return '<div class="main lich">' + calBox(nv('set', 'gear', T('Cài đặt lịch', 'Calendar settings', 'カレンダー設定'))) + '<div class="col" style="grid-template-rows:minmax(0,1fr) auto"><section class="p qa"><h3>' + T('Thêm vào lịch', 'Add to calendar', 'カレンダーに追加') + '</h3><div style="margin-top:11px">' + seg('newkind', [['event', T('Sự kiện', 'Event', '予定')], ['trip', T('Công tác', 'Trip', '出張')], ['leave', T('Ngày nghỉ', 'Leave', '休暇')]], st.qk, 'w') + '</div><div class="mt-form" id="qaF"></div><footer>' + b3('', QA[st.qk].n(), 'qasave') + '</footer></section>' +
      '<section class="p wkp" data-a="work" role="button" tabindex="0"><div class="wkh"><h3>' + T('Cần khai chấm công', 'Days to report', '勤怠申告') + '</h3><div class="big"><b>' + w.total + '</b> ' + T('ngày trong ', 'days in ', '日（') + (SH.lang() === 'vi' ? 'tháng ' + +V.d.slice(5, 7) : D.monthOnly(V.d.slice(5, 7) - 1)) + T('', '', '）') + '</div></div><div class="wkg">' + w.rows.map(function (r) { return '<div class="t"><span>' + esc(r[0]) + '</span><em>' + r[1] + '</em></div>'; }).join('') + '</div></section></div></div>';
  };
  P.lich.after = function () {
    var el = $('#qaF'), d = V.d < today() ? today() : V.d, k = st.qk; if (k === 'event') { st.qa = SH.meet.form(el, { date: d }); return; }
    el.innerHTML = QA[k].f(d); function v(n) { return el.querySelector('[data-q=' + n + ']').value; }
    var a = el.querySelector('[data-q=start]'), b = el.querySelector('[data-q=end]'); a.onchange = function () { if (b.value < a.value) b.value = a.value; };
    st.qa = { save: function () {
      if (k === 'leave') { if (!K.addLeave({ start: v('start'), end: v('end'), type: st.qtype, part: st.qpart, note: v('note').trim() })) return false; SH.calendar.save(); V.d = v('start'); return true; }
      if (!v('name').trim()) { SH.toast(T('Nhập tên chuyến', 'Enter a trip name', '出張名を入力してください')); return false; }
      if (!v('start') || v('end') < v('start')) { SH.toast(T('Ngày về phải sau ngày đi', 'Return date must be after departure', '帰着日は出発日以降にしてください')); return false; }
      V.d = v('start'); return !!SH.trips.add({ name: v('name'), start: v('start'), end: v('end') });
    } };
  };

  /* ---------- công tác ---------- */
  st.tlm = 'ev';
  var QCLIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  var QPLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>', QBIG = '<svg viewBox="0 0 24 24" fill="none" stroke="#DA251D" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  function mins(t) { var p = String(t || '').split(':'); return +p[0] * 60 + +(p[1] || 0); }
  function dayHeads(ds, dw) { return ds.map(function (s, i) { return '<button class="td1' + (s === st.tday ? ' on' : '') + (s === today() ? ' now' : '') + '" style="flex:' + (i === ds.length - 1 ? 1 : 0) + ' 0 ' + dw + 'px" data-a="tday:' + s + '">' + D.dow(D.dt(s)) + ' ' + dm(s) + '</button>'; }).join(''); }
  // Timeline sự kiện: mỗi ngày trải từ 5h tới 24h. Mọi dải màu nằm trên cùng một đường, dài đúng bằng thời gian diễn ra; thẻ tên ở trên và dưới, có đường dẫn tới dải
  function tlEvents(ds, dw, its) {
    var H0 = 5 * 60, k = dw / (19 * 60), W = dw * ds.length, l = [], h = '', STEP = 52, CH = 44;
    // Không ghi giờ mà trong ngày có việc ghi giờ: là một thời điểm trước việc đó, không phải cả ngày
    var one = {}; ds.forEach(function (d) {
      var l = its.filter(function (x) { return x.date === d; }), f = l.filter(function (x) { return x.start; }).map(function (x) { return x.start; }).sort()[0], u = l.filter(function (x) { return !x.start; }); if (!f) return;
      var gap = Math.min(20 / k, (mins(f) - H0) / (u.length + .5)); u.forEach(function (x, i) { one[x.id] = { m: mins(f) - gap * (u.length - i), f: f }; });
    });
    its.forEach(function (x) {
      var i = ds.indexOf(x.date); if (i < 0) return;
      if (one[x.id]) { var o1 = one[x.id], ax = Math.max(8, i * dw + Math.max(0, o1.m - H0) * k), tx = x.loc || T('Trước ' + o1.f, 'Before ' + o1.f, o1.f + 'より前'); l.push({ e: x, x: ax - 7, w: 14, beg: o1.m + i * 1440, end: o1.m + i * 1440 + 1, pt: true, ax: ax, cw: Math.max(112, Math.min(190, Math.max(x.title.length * 7.4 + x.title.replace(/[^\u3000-\u9fff]/g, '').length * 6, tx.length * 6.6) + 40)), t: tx }); return; }
      var a = x.start ? mins(x.start) : H0, b = x.end ? mins(x.end) : x.start ? a + 60 : 24 * 60; if (b < a) b += 24 * 60; // qua đêm: kéo sang ngày sau
      function at(m) { return i * dw + (m > 24 * 60 ? dw + Math.max(0, m - 24 * 60 - H0) * k : Math.max(0, m - H0) * k); }
      var x0 = Math.min(at(a), W - 12), w = Math.max(12, Math.min(W, at(b)) - x0), t = x.start ? x.start + (x.end ? T(' đến ', ' to ', '～') + x.end : '') : T('Cả ngày', 'All day', '終日');
      l.push({ e: x, x: x0, w: w, end: Math.max(b, a + 1) + i * 1440, beg: a + i * 1440, all: !x.start, ax: x0 + Math.min(w / 2, 14), cw: Math.max(x.end ? 134 : 104, Math.min(190, x.title.length * 7.4 + x.title.replace(/[^\u3000-\u9fff]/g, '').length * 6 + 40)), t: t });
    });
    l.sort(function (p, q) { return p.beg - q.beg || q.end - p.end; });
    // Trùng giờ: chia đôi, chia ba bề dày của dải để vẫn nằm trên một đường
    var grp = []; function split() { var n = Math.min(3, grp.length); grp.forEach(function (o, i) { o.n = n; o.i = i % n; }); grp = []; }
    var till = 0; l.forEach(function (o) { if (o.all || o.pt) return; if (grp.length && o.beg >= till) { split(); till = 0; } grp.push(o); till = Math.max(till, o.end); }); split();
    // Xếp thẻ từ phải sang trái, thẻ sớm hơn ra lớp ngoài: đường dẫn không cắt qua thẻ khác
    var side = [[], []], last = 1;
    l.slice().sort(function (p, q) { return q.ax - p.ax; }).forEach(function (o) {
      o.cx = Math.max(0, Math.min(o.ax - 16, W - o.cw - 6)); var best;
      [1 - last, last].forEach(function (s) {
        var c = side[s], v = 0; while (c[v] && c[v].some(function (z) { return z.cx < o.cx + o.cw + 8 && o.cx < z.cx + z.cw + 8; })) v++;
        var cut = c.slice(0, v).some(function (r) { return r.some(function (z) { return o.ax > z.cx - 3 && o.ax < z.cx + z.cw + 3; }); }) || c.slice(v + 1).some(function (r) { return r.some(function (z) { return z.ax > o.cx - 3 && z.ax < o.cx + o.cw + 3; }); }), cost = v + (cut ? 2.5 : 0);
        if (!best || cost < best.cost) best = { s: s, v: v, cost: cost };
      });
      o.s = last = best.s; o.v = best.v; (side[o.s][o.v] = side[o.s][o.v] || []).push(o);
    });
    var Y = 58 + Math.max(1, side[0].length) * STEP + 14, hgt = Y + 20 + Math.max(1, side[1].length) * STEP + 4;
    for (var d = 0; d < ds.length; d++) for (var q = 6; q <= 21; q += 3) h += '<span class="hr" style="left:' + (d * dw + (q * 60 - H0) * k) + 'px">' + q + '</span>';
    if (ds.indexOf(today()) >= 0) { var z = new Date(), m = z.getHours() * 60 + z.getMinutes(); if (m > H0) h += '<i class="nowl" style="left:' + (ds.indexOf(today()) * dw + (m - H0) * k) + 'px"></i>'; }
    h += '<i class="axl" style="top:' + (Y - 2) + 'px"></i>';
    function bar(o) { if (o.pt) return '<i class="gb one" data-a="ev:' + o.e.id + '" title="' + o.tip + '" style="left:' + o.x + 'px;top:' + (Y - 7) + 'px;--c:' + o.c + '"></i>'; var f = o.all ? 8 : 18, ht = o.all ? f : f / o.n, y = o.all ? Y - 4 : Y - 9 + o.i * ht; return '<i class="gb' + (o.all ? ' all' : '') + '" data-a="ev:' + o.e.id + '" title="' + o.tip + '" style="left:' + o.x + 'px;top:' + y + 'px;width:' + o.w + 'px;height:' + ht + 'px;--c:' + o.c + '"></i>'; }
    l.forEach(function (o) { o.c = TR.colors[o.e.kind] || TR.colors.other; o.tip = esc(o.e.title + ', ' + o.t + (o.e.loc ? ', ' + o.e.loc : '')); });
    h += l.filter(function (o) { return o.all; }).map(bar).join('') + l.map(function (o) {
      var y = o.s ? Y + 20 + o.v * STEP : Y - 20 - CH - o.v * STEP, g = o.all ? 4 : 9;
      return '<i class="gl" style="left:' + (o.ax - 1) + 'px;top:' + (o.s ? Y + g : y + CH) + 'px;height:' + (o.s ? y - Y - g : Y - g - y - CH) + 'px;background:' + o.c + '"></i>' +
        '<button class="gt" style="left:' + o.cx + 'px;top:' + y + 'px;width:' + o.cw + 'px;--c:' + o.c + '" data-a="ev:' + o.e.id + '" title="' + o.tip + '"><b>' + esc(o.e.title) + '</b><small>' + o.t + '</small></button>';
    }).join('') + l.filter(function (o) { return !o.all; }).map(bar).join('');
    return { hgt: hgt, h: h };
  }
  function sums(l) { var s = {}; l.forEach(function (e) { s[e.cur] = (s[e.cur] || 0) + +e.amount; }); return s; }
  // Timeline chi phí: mỗi ngày một cột, tổng của ngày ở trên, từng khoản ở dưới; xanh = công ty, cam = cá nhân
  function tlExp(ds, dw, ex) {
    var n = 0, h = ds.map(function (d, i) {
      var l = ex.filter(function (e) { return (e.date < ds[0] ? ds[0] : e.date > ds[ds.length - 1] ? ds[ds.length - 1] : e.date) === d; }); n = Math.max(n, l.length);
      return '<div class="xd" style="left:' + i * dw + 'px;width:' + dw + 'px"><em>' + (l.length ? money(sums(l)) : '') + '</em>' + l.map(function (e) { var c = TR.cat(e.cat); return '<button class="xb ' + (e.payer === 'me' ? 'me' : 'co') + '" data-a="exp:' + e.id + '"><i>' + esc(c.e) + '</i><span>' + esc(e.note || TR.catName(c)) + '</span><b>' + TR.fmt(e.amount, e.cur) + '</b></button>'; }).join('') + '<button class="xa" data-a="texp:' + d + '" aria-label="' + T('Thêm chi phí', 'Add expense', '経費を追加') + '">' + ic('plus') + '</button></div>';
    }).join(''); return { n: n, h: h };
  }
  function gBox(id) {
    var g = TR.gInfo(id); if (!g.n) return '';
    return '<div class="gbx">' + (g.on ? '<div id="tgAl"></div>' + (g.left && !g.busy ? gh('sync', T('Còn ' + g.left + ' mục', g.left + ' left', '残り' + g.left + '件'), 'tgr') : '') : '') + '<span>Google Calendar</span><button class="tgl' + (g.on ? '' : ' off') + '" role="switch" aria-checked="' + g.on + '" aria-label="Google Calendar" data-a="tgc"' + (g.busy ? ' disabled' : '') + '></button></div>';
  }
  P.trip = function () {
    var all = D.trips(), up = all.filter(function (t) { return t.end >= today(); }), old = all.filter(function (t) { return t.end < today(); }).reverse(), cur = all.filter(function (t) { return t.id === st.trip; })[0] || up[0] || old[0], nd = all.reduce(function (n, t) { return n + D.gap(t.start, t.end) + 1; }, 0);
    st.trip = cur ? cur.id : ''; var mk = b3('plus', T('Tạo công tác', 'New trip', '出張を作成'), 'tripnew');
    var h = '<div class="main h">' + head(T('Công tác', 'Trips', '出張'), mk);
    if (!cur) return h + '<section class="p">' + empty('plane', T('Tạo chuyến công tác đầu tiên', 'Create your first trip', '最初の出張を作成'), '', mk) + '</section></div>';
    h += '<div class="main c3"><section class="p y"><div class="stt"><div><b>' + all.length + '</b>' + T('Chuyến', 'Trips', '件') + '</div><div><b>' + nd + '</b>' + T('Ngày', 'Days', '日') + '</div></div>' + (up.length ? '<h3 style="margin:15px 0 7px">' + T('Sắp tới', 'Upcoming', '今後') + '</h3>' : '') + up.map(function (t, i) { return '<button class="tk ' + (cur === t ? 'on' : i ? 'b' : '') + '" data-a="tsel:' + t.id + '"><small>' + (t.start <= today() ? T('Đang đi', 'Now', '出張中') : D.left(t.start)) + '</small><b>' + esc(t.name) + '</b><span>' + D.range(t.start, t.end) + '</span></button>'; }).join('') +
      (old.length ? '<h3 style="margin:15px 0 5px">' + T('Đã đi', 'Past', '過去') + '</h3>' + old.map(function (t) { return '<button class="ro2' + (cur === t ? ' on' : '') + '" data-a="tsel:' + t.id + '"><i>' + ic('plane') + '</i><div><b>' + esc(t.name) + '</b>' + D.range(t.start, t.end) + '</div><em>' + D.nday(D.gap(t.start, t.end) + 1) + '</em></button>'; }).join('') : '') + '</section>';
    var n = Math.min(31, D.gap(cur.start, cur.end) + 1), ds = [], its = TR.all(cur.id), i, ex = TR.exps(cur.id).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }); for (i = 0; i < n; i++) ds.push(D.add(cur.start, i));
    if (ds.indexOf(st.tday) < 0) st.tday = ds.indexOf(today()) >= 0 ? today() : ds[0];
    var isX = st.tlm === 'ex', dw = Math.max(isX ? 210 : 250, Math.floor((window.innerWidth - (window.innerWidth > 1280 ? 660 : 450)) / n)), tl = isX ? tlExp(ds, dw, ex.slice().reverse()) : tlEvents(ds, dw, its), hgt = isX ? 32 + 34 + (tl.n + 1) * 36 + 12 : tl.hgt;
    var di = its.filter(function (x) { return x.date === st.tday; });

    // Khối lịch trình ngày đang chọn (ô nhỏ khi xem Chi phí, ô trái khi xem Sự kiện)
    function schedS() {
      return '<section class="p y ' + (isX ? 'xs' : '') + '"><div class="ch"><h3>' + D.longDay(st.tday) + '</h3><div style="margin-left:auto">' + gh('plus', T('Thêm mục', 'Add item', '項目を追加'), 'titem') + '</div></div>' + (di.map(function (x) { var k = TR.kind(x.kind); return '<button class="ir" data-a="ev:' + x.id + '"><time>' + (x.start || '') + '</time><i>' + esc(k.e) + '</i><div><b>' + esc(x.title) + '</b>' + esc(x.loc || TR.kindName(k)) + '</div></button>'; }).join('') || none(T('Chưa có mục nào trong ngày này', 'Nothing planned for this day', 'この日の予定はありません'))) + '</section>';
    }
    // Quản lý chứng từ: lọc Tổng / Công ty / Cá nhân, mỗi khoản có ghim kẹp giấy mở ra ô chứng từ
    function sumTxt(o) { return Object.keys(o).map(function (c) { return TR.fmt(o[c], c); }).join(' + '); }
    function addRc(eid, files) { if (!files || !files.length) return; st.tpin = st.tpin || {}; st.tpin[eid] = true; TR.addReceipts(st.trip, eid, files).then(function () { D.draw(); }); }
    function pickRc(eid) { var inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/*,application/pdf'; inp.onchange = function () { addRc(eid, inp.files); }; inp.click(); }
    function viewRc(attId) { TR.blob(attId).then(function (b) { if (!b) return; var url = URL.createObjectURL(b), img = /image/.test(b.type || ''), o = document.createElement('div'); o.className = 'rv-ov'; o.innerHTML = (img ? '<img alt="" src="' + url + '">' : '<iframe src="' + url + '"></iframe>') + '<button class="rv-x" aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button>'; o.onclick = function (ev) { if (ev.target === o || ev.target.classList.contains('rv-x')) { o.remove(); URL.revokeObjectURL(url); } }; document.body.appendChild(o); }); }
    D.rc = { add: addRc, pick: pickRc, view: viewRc };
    function expS() {
      var f = st.tfl || 't', pins = st.tpin = st.tpin || {};
      var list = ex.filter(function (e) { return f === 't' || (f === 'c' ? e.payer !== 'me' : e.payer === 'me'); });
      var lab = f === 't' ? T('Tổng chi phí', 'Total', '合計') : f === 'c' ? T('Chi phí Công ty', 'Company expenses', '会社経費') : T('Chi phí Cá nhân', 'Personal expenses', '個人経費');
      var seg = [['t', T('Tổng', 'All', '合計')], ['c', T('Công ty', 'Company', '会社')], ['p', T('Cá nhân', 'Personal', '個人')]].map(function (x) { return '<button class="xq-sg' + (x[0] === f ? ' on ' + x[0] : '') + '" data-a="tfl:' + x[0] + '">' + (x[0] === 'c' ? '<i style="background:#2369A5"></i>' : x[0] === 'p' ? '<i style="background:#E0701A"></i>' : '') + x[1] + '</button>'; }).join('');
      var days = {}; list.forEach(function (e) { (days[e.date] = days[e.date] || []).push(e); });
      var row = function (e) {
        var c = TR.cat(e.cat), n = (e.att || []).length, open = !!pins[e.id];
        var h = '<div class="xq-r"><i>' + esc(c.e) + '</i><div><b>' + esc(e.note || TR.catName(c)) + '</b>' + dm(e.date) + ', ' + (e.payer === 'me' ? T('cá nhân', 'personal', '個人') : T('công ty', 'company', '会社')) + '</div><em>' + TR.fmt(e.amount, e.cur) + '</em>' +
          '<button class="xq-pin' + (n ? ' lit' : '') + (open ? ' open' : '') + '" data-a="tpin:' + e.id + '" aria-label="' + T('Chứng từ', 'Receipts', '領収書') + '">' + QCLIP + (n ? '<b>' + n + '</b>' : '') + '</button></div>';
        if (open) {
          var tiles = (e.att || []).map(function (a) { var pd = /pdf/.test(a.type || ''); return '<span class="xq-fw"><button class="xq-f ' + (pd ? 'pd' : 'ph') + '" data-a="rview:' + e.id + ':' + a.id + '" title="' + esc(a.name || '') + '">' + (pd ? 'PDF' : '') + '</button><button class="xq-x" data-a="rdel:' + e.id + ':' + a.id + '" aria-label="' + T('Xóa file', 'Delete file', 'ファイルを削除') + '">✕</button></span>'; }).join('');
          var slots = ''; for (var k = n; k < Math.max(4, n); k++) slots += '<button class="xq-s" data-a="rfile:' + e.id + '" aria-label="' + T('Thêm chứng từ', 'Add receipt', '領収書を追加') + '">' + QPLUS + '</button>';
          h += '<div class="xq-t" data-ex="' + e.id + '">' + tiles + slots + '<button class="xq-bp" data-a="rfile:' + e.id + '" aria-label="' + T('Thêm chứng từ', 'Add receipt', '領収書を追加') + '">' + QBIG + '</button></div>';
        }
        return h;
      };
      var body = Object.keys(days).sort().map(function (d) { var l = days[d]; return '<div class="xq-d"><span>' + dm(d) + '</span><em>' + sumTxt(sums(l)) + '</em></div>' + l.map(row).join(''); }).join('') || none(T('Chưa có chi phí', 'No expenses yet', '経費なし'));
      return '<section class="p y xq"><div class="ch"><h3>' + T('Quản lý chứng từ', 'Receipts', '領収書管理') + '</h3><div style="margin-left:auto">' + nv('img', 'trcp', T('Xuất file chứng từ', 'Export receipts', '領収書を書き出す')) + '</div></div>' +
        '<div class="xq-sgw">' + seg + '</div><div class="xq-am"><span>' + lab + '</span><b>' + (sumTxt(sums(list)) || '0') + '</b></div>' + body + '</section>';
    }
    return h + '<div class="main trp"><section class="p"><div class="ch"><h1 class="el">' + esc(cur.name) + '</h1>' + nv('edit', 'tripedit', T('Sửa chuyến', 'Edit trip', '出張を編集')) + '<div style="margin-left:auto;display:flex;gap:9px;align-items:center">' + gh('share', T('Chia sẻ', 'Share', '共有'), 'tripshare') + '<button class="nv tnv' + (cur.sh ? ' on' : '') + '" data-a="tshare" aria-label="' + T('Công tác chung', 'Shared trip', '共同出張') + '" title="' + T('Công tác chung', 'Shared trip', '共同出張') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.1"/><path d="M3.4 19.2c.5-3.2 2.6-4.9 5.6-4.9s5.1 1.7 5.6 4.9"/><circle cx="17.2" cy="9.2" r="2.4"/><path d="M16.8 14.2c2.4.1 3.8 1.4 4.2 3.8"/></svg></button>' + '<button class="nv tnv' + (cur.note ? ' on' : '') + '" data-a="tnote" aria-label="' + T('Ghi chú chuyến', 'Trip note', '出張メモ') + '" title="' + T('Ghi chú chuyến', 'Trip note', '出張メモ') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4h11a1.5 1.5 0 0 1 1.5 1.5V13l-6 6H6.5A1.5 1.5 0 0 1 5 17.5v-12A1.5 1.5 0 0 1 6.5 4z"/><path d="M13 19v-4.2a1.2 1.2 0 0 1 1.2-1.2H19"/><path d="M8.5 8.5h7M8.5 11.5h4"/></svg></button>' + nv('trash', 'tripdel', T('Xóa chuyến', 'Delete trip', '削除')) + '</div></div>' +
      '<div class="ch tlh">' + seg('tlm', [['ev', T('Sự kiện', 'Events', '予定')], ['ex', T('Chi phí', 'Expenses', '経費')]], st.tlm) + (isX ? '<span class="lgd"><i style="background:#2369A5"></i>' + T('Công ty', 'Company', '会社') + '<i style="background:#E0701A"></i>' + T('Cá nhân', 'Personal', '個人') + '</span>' : '') + '<span style="flex:1"></span>' + (isX ? '' : gBox(cur.id)) + '</div>' +
      '<div class="tlb gan" id="tlb"><div class="in0" style="width:' + dw * n + 'px;height:' + hgt + 'px">' + dayHeads(ds, dw) + ds.map(function (s, i) { return '<s class="bd1' + (s === st.tday ? ' on' : '') + '" style="left:' + i * dw + 'px;width:' + dw + 'px"></s>'; }).join('') + tl.h + '</div></div>' + (SH.share ? SH.share.clock(cur, 'thist') : '') + '</section>' +
      '<div class="trb">' + (isX ? expS() + schedS() : schedS() + expS()) + '</div></div></div></div>';
  };
  var tlAt = {}; // vẽ lại thì timeline đứng nguyên chỗ đang cuộn
  P.trip.after = function () {
    var b = $('#tlb'), a = $('#tgAl'), id = st.trip; if (!b) return;
    b.scrollLeft = tlAt.id === id ? tlAt.x : 0; b.onscroll = function () { tlAt = { id: id, x: b.scrollLeft }; };
    if (a) SH.meet.alarmRow(a, TR.gInfo(id).alarm, function (v) { TR.gAlarm(id, v); });
    document.querySelectorAll('.xq-t[data-ex]').forEach(function (z) { var eid = z.dataset.ex; z.ondragover = function (ev) { ev.preventDefault(); z.classList.add('drop'); }; z.ondragleave = function () { z.classList.remove('drop'); }; z.ondrop = function (ev) { ev.preventDefault(); z.classList.remove('drop'); D.rc.add(eid, ev.dataTransfer.files); }; });
  };

  /* ---------- danh bạ ---------- */
  D.conList = function () {
    var nm = function (c) { return SH.contactName(c); }, co = function (c) { return D.comp(c) || T('Chưa có công ty', 'No company', '会社名なし'); }, last = function (c) { var n = nm(c).trim(); return /[\u3040-\u9fff]/.test(n) ? c.kana || n : n.split(/\s+/).pop(); }, g = null;
    var a = (st.conQ ? CK.search(st.conQ) : SH.contactStore.all()).slice().sort(st.conM === 'new' ? function (x, y) { return (CK.added(y) || 0) - (CK.added(x) || 0); } : st.conM === 'co' ? function (x, y) { return co(x).localeCompare(co(y), 'vi') || nm(x).localeCompare(nm(y), 'vi'); } : function (x, y) { return last(x).localeCompare(last(y), 'vi'); });
    if (!a.some(function (c) { return c.id === st.con; })) st.con = a[0] ? a[0].id : '';
    return a.map(function (c) { var h = ''; if (st.conM === 'co' && co(c) !== g) { g = co(c); h = '<div class="grp">' + esc(g) + '</div>'; } var pk = st.conS && st.conS[c.id]; return h + '<button class="cr' + (st.conS ? (pk ? ' pk' : '') : c.id === st.con ? ' on' : '') + '" data-a="csel:' + esc(c.id) + '"' + (st.conS ? ' aria-pressed="' + !!pk + '"' : '') + '><i style="background:' + (pk ? 'var(--red)' : D.color(c.id)) + '">' + (pk ? ic('check') : D.ini(nm(c))) + '</i><div><b>' + esc(nm(c)) + '</b><p>' + esc(CK.role(c)) + '</p>' + (st.conM === 'co' ? '' : '<span>' + esc(D.comp(c)) + '</span>') + '</div></button>'; }).join('') || none(st.conQ ? T('Không tìm thấy', 'No matches', '見つかりません') : T('Chưa có liên hệ', 'No contacts yet', '連絡先はありません'));
  };
  function conDetail() {
    var c = st.con && SH.contactStore.byId(st.con); if (!c) return '<section class="p" style="grid-column:2/-1">' + empty('card', T('Thêm danh thiếp đầu tiên', 'Add your first card', '最初の名刺を追加'), T('Kéo ảnh danh thiếp vào đây hoặc dán bằng Ctrl V', 'Drop a card photo here or paste with Ctrl V', '名刺の写真をドロップ、またはCtrl+Vで貼り付け'), b3('img', T('Thêm danh thiếp', 'Add card', '名刺を追加'), 'addcard')) + '</section>';
    var ph = c.phones || [], em = c.emails || [], ad = (CK.addr(c) || {}).a, ms = SH.meet.forContact(c.id), mom = ms.filter(function (e) { return e.mom; })[0];
    function act(i, x, a, off) { return '<button data-a="' + a + '"' + (off ? ' disabled style="opacity:.4"' : '') + '><i>' + ic(i) + '</i>' + x + '</button>'; }
    function line(i) { return function (p) { return '<span>' + ic(i) + esc(p) + '</span>'; }; }
    return '<section class="p y"><div class="metal"><h2>' + esc(SH.contactName(c)) + '</h2>' + (c.kana ? '<p lang="ja">' + esc(c.kana) + '</p>' : '') + '<p>' + esc(CK.role(c)) + '</p><b>' + esc(D.comp(c)) + '</b><div class="ln">' + ph.map(line('phone')).join('') + em.map(line('mail')).join('') + (ad ? line('pin')(CK.pick(ad)) : '') + '</div></div><div class="acts">' +
      act('phone', T('Gọi', 'Call', '電話'), 'link:tel:' + (ph[0] || '').replace(/[^\d+]/g, ''), !ph[0]) + act('mail', 'Email', 'link:mailto:' + esc(em[0] || ''), !em[0]) + act('pin', T('Bản đồ', 'Map', '地図'), 'cmap', !ad) + act('qr', T('Mã QR', 'QR code', 'QR'), 'cqr') + act('chat', T('Gửi chat', 'Chat', '送信'), 'cchat') + act('edit', T('Sửa', 'Edit', '編集'), 'cedit') + act('share', T('Chia sẻ', 'Share', '共有'), 'cshare') + act('trash', T('Xóa', 'Delete', '削除'), 'cdel') + '</div>' +
      ((c.images || []).length ? '<div class="ch" style="margin-top:17px"><h3>' + T('Ảnh danh thiếp', 'Card photos', '名刺画像') + '</h3><div style="margin-left:auto;display:flex;gap:8px">' + nv('down', 'cimgdown', T('Tải ảnh về máy', 'Download photos', '画像をダウンロード')) + nv('chat', 'cimgchat', T('Gửi ảnh qua chat', 'Send photos in chat', '画像をチャットで送る')) + '</div></div><div class="thumbs">' + c.images.map(function (k) { return '<button data-a="cimg:' + esc(k) + '"><img alt="" data-card="' + esc(k) + '"></button>'; }).join('') + '</div>' : '') + '<h3 style="margin:17px 0 9px">' + T('Ghi chú chung', 'General note', 'メモ') + '</h3><div class="nt" role="button" tabindex="0" data-a="cedit">' + esc(c.note || T('Chưa có ghi chú', 'No note yet', 'メモはありません')) + '</div></section>' +
      '<section class="p y"><div class="ch"><h3>' + T('Buổi gặp', 'Meetings', '面談') + '</h3><div style="margin-left:auto">' + b3('plus', T('Hẹn gặp', 'New meeting', '面談を追加'), 'cmeet') + '</div></div>' + (ms.map(function (e) { return '<button class="mt' + (e.date >= today() ? ' n' : '') + '" data-a="ev:' + e.id + '"><time>' + dm(e.date) + '</time><div><b>' + esc(e.title) + '</b>' + esc([e.start, e.loc].filter(Boolean).join(', ') || (e.mom ? T('MOM đã lưu', 'MOM saved', '議事録あり') : '')) + '</div></button>'; }).join('') || none(T('Chưa có buổi gặp nào', 'No meetings yet', '面談の記録はありません'))) +
      (mom ? '<div class="dv"></div><h3 style="margin-bottom:9px">' + T('MOM ngày ', 'MOM, ', '議事録 ') + dm(mom.date) + '</h3><div class="mom">' + esc(mom.mom) + '</div><div style="display:flex;gap:9px;margin-top:12px">' + gh('cp', T('Sao chép', 'Copy', 'コピー'), 'copymom:' + mom.id, 'style="flex:1"') + gh('edit', T('Sửa', 'Edit', '編集'), 'ev:' + mom.id, 'style="flex:1"') + '</div>' : '') + '</section>';
  }
  P.con = function () {
    var l = D.conList();
    return '<div class="main h">' + head(T('Danh bạ', 'Contacts', '連絡先'), gh('down', T('Nhập file', 'Import file', 'ファイル取込'), 'conin') + b3('img', T('Thêm danh thiếp', 'Add card', '名刺を追加'), 'addcard')) + '<div class="main con"><section class="p">' + '<div class="cq">' + find('conQ', st.conQ, T('Tìm tên, công ty, số điện thoại', 'Search name, company, phone', '氏名・会社・電話で検索')) + gh('', st.conS ? T('Xong', 'Done', '完了') : T('Chọn', 'Select', '選択'), 'cpick') + '</div>' + '<div style="margin:12px 0 8px">' + seg('conm', [['az', T('Tên', 'Name', '氏名')], ['co', T('Theo công ty', 'Company', '会社別')], ['new', T('Mới nhất', 'Newest', '新着')]], st.conM, 'w') + '</div><div class="scr" id="conL">' + l + '</div>' + (st.conS ? '<div class="cpb"><b>' + Object.keys(st.conS).length + '</b>' + gh('', T('Chọn hết', 'All', 'すべて'), 'cpall') + gh('share', T('Chia sẻ', 'Share', '共有'), 'cpshare') + gh('trash', T('Xóa', 'Delete', '削除'), 'cpdel') + '</div>' : '') + '</section>' + conDetail() + '</div></div>';
  };
  P.con.after = function () {
    $('#conQ').oninput = function (e) { st.conQ = e.target.value; $('#conL').innerHTML = D.conList(); }; $('#conQ').onchange = function () { D.draw(); };
    document.querySelectorAll('#dk img[data-card]').forEach(function (i) { SH.cardFiles.get(i.dataset.card).then(function (b) { if (!b) return; var u = URL.createObjectURL(b); i.onload = function () { URL.revokeObjectURL(u); }; i.src = u; }); });
  };

  /* ---------- ghi chú ---------- */
  function free() { return st.noteF === 'all' && !st.noteQ; } // chỉ kéo thả khi đang xem tất cả
  D.noteList = function () {
    var a = D.notes().filter(function (n) { return st.noteF === 'pin' ? n.pin : st.noteF === 'do' ? (n.k || []).some(function (k) { return !k.d; }) : true; }).filter(function (n) { return !st.noteQ || SH.match(st.noteQ, [n.t, n.b].concat((n.k || []).map(function (k) { return k.x; }))); }), done = a.filter(D.noteDone), live = a.filter(function (n) { return !D.noteDone(n); });
    function box(l, k) { return '<div class="nbd" data-b="' + k + '">' + l.map(function (n) { return D.noteHTML(n, n.id === st.note, 0, k === 'done' && !st.noteFull); }).join('') + '</div>'; }
    if (!a.length) return none(T('Không có ghi chú nào', 'No notes here', 'メモはありません'));
    return (live.length ? box(live, 'live') : '') + (done.length ? '<div class="ch ndh"><h3>' + T('Đã xong', 'Done', '完了') + ' (' + done.length + ')</h3><span style="flex:1"></span>' + gh('', st.noteFull ? T('Thu gọn', 'Collapse', '折りたたむ') : T('Hiện đủ nội dung', 'Show everything', 'すべて表示'), 'nfull', 'style="height:32px"') + '</div>' + box(done, 'done') : '');
  };
  // Bảng ghi chú: chia cột, mỗi ghi chú nhớ cột và độ cao (n.p), chỗ trùng thì đẩy ghi chú bên dưới xuống
  var GAP = 14, SNAP = 14, hold = null; // hold = chỗ của mọi ghi chú lúc bắt đầu kéo, để các ghi chú khác không tự đổi cột
  // Không có hiệu ứng trượt khi vẽ lại: trước đây mỗi lần gõ một chữ, mọi tờ đều trượt từ góc trái trên về chỗ cũ nên cả bảng bị giật
  function place(box, keep) { // keep = {id, c, y} đang thả
    var W = box.clientWidth, n = Math.max(1, Math.floor((W + GAP) / (224 + GAP))), cw = (W - GAP * (n - 1)) / n, col = [], pos = box.dataset.b === 'live' && free(), l = [];
    [].forEach.call(box.children, function (el) { el.style.width = cw + 'px'; });
    [].forEach.call(box.children, function (el) { var x = D.noteOf(el.dataset.nid), p = keep && keep.id === x.id ? keep : hold ? hold[x.id] : pos && x.p && x.p.c < n ? x.p : null; l.push({ el: el, id: x.id, h: el.offsetHeight, c: p ? p.c : -1, y: p ? p.y : 0, me: p === keep ? 1 : 0 }); });
    for (var c = 0; c < n; c++) { var y = 0; l.filter(function (o) { return o.c === c; }).sort(function (a, b) { return a.y - b.y || b.me - a.me; }).forEach(function (o) { o.y = Math.max(y, o.y); y = o.y + o.h + GAP; }); col.push(y); }
    l.filter(function (o) { return o.c < 0; }).forEach(function (o) { var c = col.indexOf(Math.min.apply(null, col)); o.c = c; o.y = col[c]; col[c] += o.h + GAP; });
    l.forEach(function (o) { if (!keep || !keep.live || o.id !== keep.id) o.el.style.transform = 'translate(' + o.c * (cw + GAP) + 'px,' + o.y + 'px)'; });
    box.style.height = Math.max.apply(null, col) + 'px'; return { l: l, n: n, cw: cw };
  }
  // Chỉ thay những tờ có nội dung mới, các tờ khác giữ nguyên trên màn hình
  var cards = {}, tops = {};
  D.fillNotes = function (all) {
    var e = $('#noteL'), h = D.noteList(), t, fresh = []; if (!e || hold) return; if (all) cards = {}; if (e.__h === h && e.__w === e.clientWidth && !all) return;
    t = document.createElement('div'); t.innerHTML = h;
    t.querySelectorAll('.nt').forEach(function (n) { var id = n.dataset.nid, k = n.outerHTML, o = cards[id]; if (o && o.k === k) n.replaceWith(o.e); else { cards[id] = { k: k, e: n }; fresh.push(n); } });
    t.querySelectorAll('.nbd').forEach(function (b) { b.style.height = tops[b.dataset.b] || ''; }); e.replaceChildren.apply(e, t.childNodes); e.__h = h; e.__w = e.clientWidth;
    e.querySelectorAll('.nbd').forEach(function (b) { place(b); tops[b.dataset.b] = b.style.height; if (b.dataset.b === 'live' && free()) b.onpointerdown = grab; }); fresh.forEach(SH.notes.fill);
  };
  function grab(e) {
    var el = e.target.closest('.nt'), box = e.currentTarget, x0 = e.clientX, y0 = e.clientY, r, br, mv = false, sc = box.closest('.y'), last; if (!el || e.button || e.target.closest('[role=checkbox],.t i,.nf')) return;
    r = el.getBoundingClientRect(); br = box.getBoundingClientRect(); var g = place(box), H = {}; g.l.forEach(function (o) { H[o.id] = { c: o.c, y: o.y }; });
    function at(v) { var b = box.getBoundingClientRect(), x = Math.max(-20, Math.min(br.width - r.width + 20, v.clientX - x0 + r.left - br.left)), y = v.clientY - b.top - (y0 - r.top); return { id: el.dataset.nid, x: x, yy: y, c: Math.max(0, Math.min(g.n - 1, Math.round(x / (g.cw + GAP)))), y: Math.max(0, Math.round(y / SNAP) * SNAP), live: true }; }
    function move(v) {
      if (!mv && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; if (!mv) { mv = true; hold = H; el.classList.add('drg'); box.classList.add('drgb'); }
      v.preventDefault(); var s = sc.getBoundingClientRect(); if (v.clientY > s.bottom - 50) sc.scrollTop += 14; else if (v.clientY < s.top + 50) sc.scrollTop -= 14;
      last = at(v); place(box, last); el.style.transform = 'translate(' + last.x + 'px,' + last.yy + 'px)'; box.style.height = Math.max(parseFloat(box.style.height), last.yy + r.height + 60) + 'px';
    }
    function up(v) {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); if (!mv) return;
      function k(c) { c.stopPropagation(); c.preventDefault(); } document.addEventListener('click', k, true); setTimeout(function () { document.removeEventListener('click', k, true); }, 0);
      last.live = false; el.classList.remove('drg'); box.classList.remove('drgb'); var m = {}; place(box, last).l.forEach(function (o) { m[o.id] = { c: o.c, y: o.y }; }); hold = null; D.quietly(function () { D.moveNotes(m); });
    }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  D.noteBody = function (n, area) { return (n.k || []).map(function (k, i) { return '<div class="t' + (k.d ? ' done' : '') + '"><i class="' + (k.d ? 'c' : '') + '" data-a="tick:' + n.id + ':' + i + '" role="checkbox" tabindex="0" aria-checked="' + !!k.d + '">' + (k.d ? ic('check') : '') + '</i><input data-k="' + i + '" value="' + esc(k.x) + '" aria-label="' + T('Việc cần làm', 'To-do', 'ToDo') + '"><button class="x" data-a="nkdel:' + i + '" aria-label="' + T('Bỏ', 'Remove', '削除') + '">' + ic('x') + '</button></div>'; }).join('') + '<button class="addk" data-a="nkadd">' + ic('plus') + T('Thêm việc cần làm', 'Add a to-do', 'ToDoを追加') + '</button><textarea data-n="b" style="' + (area || '') + '" placeholder="' + T('Nội dung', 'Write here', '内容') + '" aria-label="' + T('Nội dung', 'Content', '内容') + '">' + esc(n.b) + '</textarea>' + SH.notes.strip(n, { edit: true }) + '<button class="addk addf" data-a="nfadd">' + ic('clip') + T('Thêm ảnh hoặc file', 'Add photos or files', '写真・ファイルを追加') + '</button>'; };
  D.noteCls = function (n) { return { p: 'p1', y: '' }[n.c] === undefined ? n.c : { p: 'p1', y: '' }[n.c]; };
  D.title = function (n) { return '<input class="ti" data-n="t" maxlength="120" value="' + esc(n.t) + '" placeholder="' + T('Tiêu đề', 'Title', 'タイトル') + '" aria-label="' + T('Tiêu đề', 'Title', 'タイトル') + '">'; };
  // Gõ tới đâu lưu tới đó, không vẽ lại ô đang gõ
  D.noteEdit = function (el, after) {
    SH.notes.fill(el); el.querySelectorAll('input[data-n=t],input[data-k],textarea').forEach(function (i) { i.spellcheck = false; }); // gạch đỏ dưới tên riêng tiếng Việt chỉ gây rối
    var ta = el.querySelector('textarea[data-n=b]'); function grow() { var s = el.closest('.scr') || el, y = s.scrollTop; ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; s.scrollTop = y; } if (ta) { ta.addEventListener('input', grow); grow(); }
    el.addEventListener('input', function (e) { var n = D.noteOf(st.note), d = e.target.dataset; if (!n) return; if (d.n) n[d.n] = e.target.value; else if (d.k !== undefined) n.k[+d.k].x = e.target.value; else return; D.quietly(function () { D.putNote(n); }); edSig = sig(n); if (after) after(); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset.k !== undefined && !e.isComposing) { e.preventDefault(); D.A.nkadd(); } });
  };
  // Có dữ liệu mới từ máy khác: tờ đang mở không đổi thì chỉ làm mới bảng bên trái
  var edSig = ''; function sig(n) { return JSON.stringify([n.id, n.t, n.b, n.k, n.c, n.pin, n.f, n.ev, n.ct, n.at]); }
  P.note = function () {
    var a = D.notes(), n = D.noteOf(st.note) || a[0], mk = b3('plus', T('Ghi chú mới', 'New note', '新規メモ'), 'newnote'), no = '<option value="">' + T('Không gắn', 'None', 'なし') + '</option>'; st.note = n ? n.id : '';
    var hd = '<div class="main h">' + head(T('Ghi chú', 'Notes', 'メモ'), (n ? seg('notef', [['all', T('Tất cả', 'All', 'すべて')], ['pin', T('Đã ghim', 'Pinned', '固定')], ['do', T('Có việc cần làm', 'With to-dos', 'ToDoあり')]], st.noteF) : '') + mk);
    if (!n) return hd + '<section class="p">' + empty('note', T('Viết ghi chú đầu tiên', 'Write your first note', '最初のメモを書く'), '', mk) + '</section></div>';
    var ups = D.upcoming().slice(0, 30), ev = n.ev && SH.meet.find(n.ev); if (ev && ups.indexOf(ev) < 0) ups.unshift(ev);
    edSig = sig(n); return hd + '<div class="main note"><section class="p y" data-drop="newmemo">' + find('noteQ', st.noteQ, T('Tìm trong ghi chú', 'Search notes', 'メモを検索')) + '<div id="noteL" style="margin-top:15px"></div></section><section class="p y" id="noteE" data-drop="memo:' + n.id + '">' + D.title(n) + '<div class="cols" style="margin-top:9px">' +
      [['y', '#FFE39A', T('Vàng', 'Yellow', '黄')], ['b', '#BFDCF6', T('Xanh dương', 'Blue', '青')], ['g', '#BFE8CF', T('Xanh lá', 'Green', '緑')], ['p', '#FBCFCB', T('Hồng', 'Pink', 'ピンク')], ['w', '#EEF2F8', T('Trắng', 'White', '白')]].map(function (c) { return '<button class="' + (n.c === c[0] ? 'on' : '') + '" style="background:' + c[1] + '" data-a="ncol:' + c[0] + '" aria-label="' + c[2] + '"></button>'; }).join('') + '<span></span>' + nv('pinb', 'npin', T('Ghim', 'Pin', '固定'), n.pin ? 'act' : '') + nv('share', 'nchat', T('Gửi cho người khác', 'Send to someone', '送る')) + nv('trash', 'ndel', T('Xóa', 'Delete', '削除')) + '</div><div class="ed ' + D.noteCls(n) + '">' + D.noteBody(n) + '</div>' +
      '<div class="f"><label for="nEv">' + T('Gắn với sự kiện', 'Linked event', '関連する予定') + '</label><div class="in">' + ic('cal') + '<select id="nEv" data-n="ev">' + no + ups.map(function (e) { return '<option value="' + e.id + '"' + (e.id === n.ev ? ' selected' : '') + '>' + esc(dm(e.date) + (e.start ? ' ' + e.start : '') + ' ' + e.title) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="f"><label for="nCt">' + T('Gắn với khách hàng', 'Linked contact', '関連する連絡先') + '</label><div class="in">' + ic('card') + '<select id="nCt" data-n="ct">' + no + SH.contactStore.all().map(function (c) { return [SH.contactName(c), c.id, D.comp(c)]; }).sort(function (x, y) { return x[0].localeCompare(y[0], 'vi'); }).map(function (c) { return '<option value="' + esc(c[1]) + '"' + (c[1] === n.ct ? ' selected' : '') + '>' + esc(c[0] + (c[2] ? ', ' + c[2] : '')) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="f"><label for="nAt">' + T('Nhắc lúc', 'Remind me at', 'リマインダー') + '</label><div class="in">' + ic('bell') + '<input id="nAt" type="datetime-local" data-n="at" value="' + esc(n.at || '') + '"></div></div></section></div></div>';
  };
  P.note.soft = function () { var n = D.noteOf(st.note); if (!$('#noteE') || !n || sig(n) !== edSig) return false; D.fillNotes(); return true; };
  P.note.after = function () { if (!$('#noteE')) return; D.fillNotes(); $('#noteQ').oninput = function (e) { st.noteQ = e.target.value; D.fillNotes(); }; D.noteEdit($('#noteE'), D.fillNotes); };

  /* ---------- tài liệu, ảnh chân dung ---------- */
  function docRows() { return st.docs.filter(function (d) { return !st.docQ || SH.match(st.docQ, [d.name]); }).map(function (d) { return '<button class="dr' + (d.id === st.doc ? ' on' : '') + '" data-a="doc:' + d.id + '"><img alt="" data-th="' + d.id + '"><div><b>' + esc(d.name) + '</b>' + T(d.pages + ' trang', d.pages + (d.pages === 1 ? ' page' : ' pages'), d.pages + 'ページ') + ', ' + C.day(d.created) + '</div>' + (d.pin ? ic('pinb') : '') + '</button>'; }).join('') || none(T('Không tìm thấy', 'No matches', '見つかりません')); }
  function docPage() {
    var d = st.docs.filter(function (x) { return x.id === st.doc; })[0] || st.docs[0], open = gh('down', T('Mở file PDF', 'Open a PDF', 'PDFを開く'), 'docin'); st.doc = d ? d.id : '';
    var hd = '<div class="main h">' + head(T('Tài liệu PDF', 'PDF documents', 'PDF書類'), open + b3('img', T('Tạo PDF từ ảnh', 'PDF from photos', '写真からPDF作成'), 'docimg'));
    function big(i, t, a, c) { return '<button class="' + c + '" data-a="' + a + '"><i>' + ic(i) + '</i>' + t + '</button>'; }
    if (!d) return hd + '<section class="p de" data-drop="doc"><div class="d3">' + big('edit', T('Chỉnh sửa PDF', 'Edit a PDF', 'PDFを編集'), 'docin:edit', 'dk2') + big('sign', T('Gắn chữ ký vào PDF', 'Sign a PDF', 'PDFに署名'), 'docin:sign', 'dk1') + big('img', T('Tạo PDF từ ảnh', 'PDF from photos', '写真からPDF作成'), 'docimg', 'dk3') + '</div><button class="drop xl" style="height:auto;flex:1" data-a="docin">' + ic('up') + '<b>' + T('Thả file PDF hoặc ảnh vào đây', 'Drop a PDF or photos here', 'PDFまたは写真をドロップ') + '</b>' + T('Ảnh sẽ được ghép thành một file PDF', 'Photos are combined into one PDF', '写真は1つのPDFにまとめます') + '</button></section></div>';
    function b(i, t, a, c) { return '<button class="' + (c || '') + '" data-a="' + a + '">' + ic(i) + t + '</button>'; }
    return hd + '<div class="main docs" data-drop="doc"><section class="p fcol">' + find('docQ', st.docQ, T('Tìm tài liệu', 'Search documents', '書類を検索')) + '<div class="scr" id="docL" style="margin-top:10px">' + docRows() + '</div></section><section class="p y"><div class="ch"><h1 class="el" style="font-size:19px">' + esc(d.name) + '</h1></div><div class="dact"><button class="ed0" data-a="docedit">' + ic('edit') + T('Chỉnh sửa', 'Edit', '編集') + '</button><button class="sg0" data-a="docsign">' + ic('sign') + T('Gắn chữ ký', 'Add signature', '署名を追加') + '</button></div><div class="pgs" id="docP">' + none(T('Đang mở', 'Opening', '読み込み中')) + '</div></section>' +
      '<section class="p"><div class="tls" style="margin:0">' + b('chat', T('Gửi qua chat', 'Send in chat', 'チャットで送る'), 'docchat') + b('down', T('Tải về máy', 'Download', 'ダウンロード'), 'docsave') + b('pinb', d.pin ? T('Bỏ ghim', 'Unpin', '固定解除') : T('Ghim', 'Pin', '固定'), 'docpin') + b('trash', T('Xóa', 'Delete', '削除'), 'docdel', 'del') + '</div></section></div></div>';
  }
  P.doc = docPage;
  var pages = D.pages = {}; // ảnh các trang đã vẽ, theo mã tài liệu
  function thumbs() { document.querySelectorAll('#dk img[data-th]').forEach(function (i) { var id = i.dataset.th; if (pages[id]) { i.src = pages[id][0]; return; } SH.docs.get(id).then(function (r) { return SH.pdfEditor.thumbs(new Uint8Array(r.bytes), 1); }).then(function (l) { i.src = l[0]; }).catch(function () { }); }); }
  P.doc.after = function () {
    var q = $('#docQ'), id = st.doc; if (!q) return; q.oninput = function () { st.docQ = q.value; $('#docL').innerHTML = docRows(); thumbs(); }; thumbs();
    function put(l) { if (st.doc === id && $('#docP')) $('#docP').innerHTML = l.map(function (u, i) { return '<button data-a="docedit" aria-label="' + T('Trang ', 'Page ', 'ページ') + (i + 1) + '"><img alt="" src="' + u + '"><s>' + (i + 1) + '</s></button>'; }).join(''); }
    if (pages[id]) return put(pages[id]);
    SH.docs.get(id).then(function (r) { return SH.pdfEditor.thumbs(new Uint8Array(r.bytes), 40); }).then(function (l) { pages[id] = l; put(l); }, function () { if (st.doc === id && $('#docP')) $('#docP').innerHTML = none(T('Không mở được file này', 'Couldn’t open this file', 'ファイルを開けません')); });
  };
  /* ---------- kho file ---------- */
  var F = SH.files;
  // Chỉnh ảnh: thư mục Ảnh chân dung đứng đầu, thư mục tự tạo, rồi các ảnh đã chỉnh. Thả ảnh vào hoặc bấm nút để chỉnh; bấm chuột phải để đổi tên, chuyển, xóa
  var PE = SH.photoEdit, pd = null;
  function cell(a, pic, t, s, x) { return '<button data-a="' + a + '"' + (x || '') + '><i>' + pic + '</i><b>' + esc(t) + '</b><small>' + s + '</small></button>'; }
  function pfold(id, cls, in1, t, s) { return '<button class="pfd" data-a="' + (id === 'new' ? 'pfn' : 'pfo:' + id) + '"' + (/^(por|new)$/.test(id) ? '' : ' data-pm="g:' + esc(id) + '"') + '><span class="kd' + cls + '" style="--w:92px"><i></i>' + in1 + '</span><b>' + esc(t) + '</b><small>' + (s || '&nbsp;') + '</small></button>'; }
  P.photo = function () {
    var at = st.pfo || '', por = at === 'por', d = pd && pd.at === (por ? '' : at) ? pd : { folders: [], photos: [], por: 0, name: '' }, list = por ? st.files.filter(function (r) { return r.por; }) : d.photos;
    var t = T('Chỉnh ảnh', 'Edit photos', '写真編集'), bt = gh('img', T('Chọn ảnh để chỉnh', 'Choose photos', '写真を選ぶ'), 'phin') + b3('por', T('Ảnh chân dung', 'ID photo', '証明写真'), 'porin');
    var hd = '<header class="hd">' + (at ? '<button class="pst-b" data-a="pfo:' + esc(por ? '' : d.up || '') + '" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button>' : '') + '<h1>' + (at ? esc(por ? PE.porName() : d.name) : t) + '</h1><div class="r">' + (por ? b3('por', T('Tạo ảnh chân dung', 'Create ID photo', '証明写真を作成'), 'porin') : bt) + '</div></header>';
    var fo = por ? '' : (at ? '' : pfold('por', ' d-por', '<b class="kgl">' + ic('por') + '</b>', PE.porName(), PE.pics(d.por))) + d.folders.map(function (f) { return pfold(f.id, '', '', f.name, PE.pics(f.n)); }).join('') + pfold('new', ' new', '<b>+</b>', T('Thư mục mới', 'New folder', '新しいフォルダ'));
    return '<div class="main h">' + hd + '<section class="p pst" data-drop="' + (por ? 'por' : 'photo') + '"><div class="pst-in">' + (fo ? '<div class="pst-f">' + fo + '</div>' : '') +
      (list.length ? '<div class="pst-g">' + list.map(function (r) { return por ? cell('pov:' + r.k.slice(2), F.pic(r), F.title(r), F.sub(r)) : cell('phv:' + r.k, F.pic(r), F.title(r), F.sub(r), ' data-pm="f:' + esc(r.k) + '"'); }).join('') + '</div>' : '<button class="pst-0" data-a="' + (por ? 'porin' : 'phin') + '">' + ic('img') + '<b>' + T('Chọn ảnh hoặc kéo ảnh vào đây', 'Choose a photo or drop one here', '写真を選ぶか、ここにドロップ') + '</b></button>') + '</div></section></div>';
  };
  P.photo.after = function () {
    filePaint(); var at = st.pfo === 'por' ? '' : st.pfo || '';
    PE.data(at).then(function (d) { var k = function (x) { return JSON.stringify([x.at, x.name, x.por, x.folders, x.photos.map(function (r) { return r.k; })]); }; if (pd && k(pd) === k(d)) return; pd = d; if (at && !d.at) st.pfo = ''; D.draw(); });
  };
  document.addEventListener('contextmenu', function (e) { var b = e.target.closest('#dk [data-pm]'); if (!b) return; e.preventDefault(); var m = b.dataset.pm; PE.menu(m[0], m.slice(2), st.pfo || ''); });
  function fileHit(r) { return (!st.fk || r.kind === st.fk) && (st.fpor !== 'por' || st.fk !== 'img' || r.por) && (!st.fileQ || SH.match(st.fileQ, [F.title(r), r.name])); }
  D.fileOf = function (k) { return st.files.filter(function (r) { return r.k === k; })[0]; };
  function fileGrid() {
    var l = st.files.filter(fileHit), n = l.length; l = l.slice(0, st.fmax || 60);
    return l.map(function (r) { return '<button class="fl1' + (r.k === st.file ? ' on' : '') + '" data-a="fsel:' + r.k + '">' + F.pic(r) + '<b>' + esc(F.title(r)) + '</b><small>' + F.sub(r) + '</small></button>'; }).join('') + (n > l.length ? '<button class="fl1 mo" data-a="fmore">' + T('Xem thêm ' + (n - l.length), (n - l.length) + ' more', 'ほか' + (n - l.length) + '件') + '</button>' : '') || none(st.fileQ ? T('Không tìm thấy', 'No matches', '見つかりません') : T('Chưa có file', 'No files yet', 'ファイルはありません'));
  }
  function filePaint(e) { var m = {}; st.files.forEach(function (r) { m[r.k] = r; }); F.fill(e || $('#dk'), m); }
  function fileSide(r) {
    return '<div class="fpv ' + r.kind + '">' + F.pic(r) + '</div><h3 class="el2">' + esc(F.title(r)) + '</h3><p class="fin">' + F.sub(r) + (r.from ? '<br>' + T('Nhận từ ', 'From ', '送信元：') + esc(r.from) : '') + '</p><div class="tls">' + F.acts(r).map(function (a) { return '<button class="' + (a[0] === 'del' ? 'del' : '') + '" data-a="fact:' + a[0] + '">' + SH.chat.ic(a[1]) + a[2] + '</button>'; }).join('') + '</div>';
  }
  P.files = function () {
    var a = st.files, r = D.fileOf(st.file), pn = a.filter(function (x) { return x.por; }).length;
    var hd = '<div class="main h">' + head(T('Kho file', 'Files', 'ファイル'), gh('down', T('Thêm file', 'Add files', 'ファイルを追加'), 'fadd') + (st.fk === 'img' ? gh('photo', T('Tạo ảnh chân dung', 'Create ID photo', '証明写真を作成'), 'porin') : '') + b3('img', T('Tạo PDF từ ảnh', 'PDF from photos', '写真からPDF作成'), 'docimg'));
    return hd + '<div class="main files' + (r ? '' : ' one') + '" data-drop="files"><section class="p fcol">' + F.folders(a, function (k) { return 'data-a="fk:' + k + '"'; }, st.fk) + (SH.receipts && SH.trips ? '<button class="kf-sub kf-rc" data-a="rc"><span><i class="rc-fd"><i></i></i></span><b>' + T('Chứng từ công tác', 'Trip receipts', '出張の領収書') + '</b><small>' + SH.receipts.count() + '</small></button>' : '') + '<div class="ch fbar"><h1>' + (st.fk ? F.kname(st.fk) : T('Mới nhất', 'Recent', '最近')) + '</h1>' + (st.fk === 'img' && pn ? seg('fpor', [['', T('Tất cả', 'All', 'すべて')], ['por', T('Ảnh chân dung (' + pn + ')', 'ID photos (' + pn + ')', '証明写真（' + pn + '）')]], st.fpor || '') : '') + '<span style="flex:1"></span>' + find('fileQ', st.fileQ, T('Tìm trong kho file', 'Search files', 'ファイルを検索')) + '</div><div class="scr"><div class="fgr" id="fileG">' + fileGrid() + '</div></div></section>' + (r ? '<section class="p y">' + fileSide(r) + '</section>' : '') + '</div></div>';
  };
  P.files.after = function () { var q = $('#fileQ'); q.oninput = function () { st.fileQ = q.value; $('#fileG').innerHTML = fileGrid(); filePaint($('#fileG')); }; filePaint(); };

  /* ---------- chat ---------- */
  P.chat = function () {
    var cs = C.convs(), c = cs.filter(function (x) { return x.id === st.conv; })[0] || cs[0]; st.conv = c ? c.id : '';
    var hd = '<div class="main h">' + head(T('Chat và file', 'Chat and files', 'チャットとファイル'), gh('qr', T('Mã của tôi', 'My code', 'マイコード'), 'myqr') + b3('phn', T('Ghép thiết bị', 'Pair a device', '端末をペアリング'), 'pair'));
    if (!c) return hd + '<section class="p">' + empty('phn', T('Ghép điện thoại với máy tính này', 'Pair your phone with this computer', 'スマホとこのパソコンをペアリング'), T('Trên điện thoại: mở MeishiDesk, vào Cài đặt, Chat và file, rồi chọn Quét mã.', 'On your phone open MeishiDesk, go to Settings, Chat and files, then tap Scan code.', 'スマホでMeishiDeskの「設定」→「チャットとファイル」→「読み取る」を選んでください。'), '<div style="display:flex;gap:10px">' + b3('qr', T('Hiện mã để ghép', 'Show pairing code', 'コードを表示'), 'pair') + gh('scan', T('Quét mã đồng nghiệp', 'Scan a colleague’s code', '同僚のコードを読み取る'), 'scan') + '</div>') + '</section></div>';
    return hd + '<div class="main cht"><section class="p y"><div class="lk-list" id="cvL">' + C.listHTML(c.id) + '</div><div class="dv"></div><div class="tls"><button data-a="scan">' + ic('scan') + T('Quét mã đồng nghiệp', 'Scan a code', 'コードを読み取る') + '</button><button data-a="devs">' + ic('phn') + T('Thiết bị của tôi', 'My devices', '自分の端末') + '</button><button data-a="cname">' + ic('edit') + '<span class="el">' + T('Tên: ', 'Name: ', '名前：') + esc(SH.link.state().name || SH.link.name()) + '</span></button></div></section><section class="p chp"><div class="chh">' + C.avatar(c) + '<div><b>' + esc(c.name) + '</b><span id="cvS">' + C.status(c) + '</span></div>' + nv('dots', 'cvmenu', T('Tùy chọn', 'Options', 'オプション')) + '</div><div id="cvT" style="flex:1;min-height:0;display:flex"></div></section>' +
      '<div class="col" style="grid-template-rows:200px minmax(0,1fr)"><section class="p" style="padding:14px" data-drop="conv"><button class="drop" style="height:100%" data-a="clip">' + ic('up') + '<b>' + T('Thả file để gửi', 'Drop files to send', 'ドロップして送信') + '</b>' + T('Hoặc dán bằng Ctrl V', 'Or paste with Ctrl V', 'またはCtrl+Vで貼り付け') + '</button></section><section class="p y"><h3 style="margin-bottom:6px">' + T('File đã nhận', 'Received files', '受信ファイル') + '</h3><div id="cvF">' + D.gotFiles() + '</div></section></div></div></div>';
  };
  D.gotFiles = function () { return SH.link.msgs(st.conv).filter(function (m) { return m.f && !SH.link.mine(m); }).reverse().slice(0, 20).map(function (m) { return '<button class="fr" data-a="file:' + m.id + '"><i>' + ic({ card: 'card', plane: 'plane', img: 'img' }[C.kind(m.f)] || 'doc') + '</i><div><b>' + esc(C.fname(m.f)) + '</b>' + C.what(m.f) + ', ' + C.day(m.t) + '</div>' + ic('down') + '</button>'; }).join('') || none(T('Chưa có file nào', 'No files yet', 'ファイルはありません')); };
  P.chat.after = function () { if ($('#cvT') && st.conv) D.thread = C.thread($('#cvT'), st.conv); };

  /* ---------- cài đặt ---------- */
  var GR = ['linear-gradient(180deg,#FF7A6B,#D3271C)', 'linear-gradient(180deg,#56B0EC,#1D62A6)', 'linear-gradient(180deg,#A78BE0,#6A45B5)', 'linear-gradient(180deg,#55C48A,#238552)', 'linear-gradient(180deg,#FFB56B,#DE7220)'];
  function keys() { return [['popup', 'ck', 0, T('Popup đủ', 'Full popup', 'ポップアップ'), T('Mở hoặc ẩn', 'Show or hide', '表示・非表示')], ['tuck', 'r', 4, T('Popup thu gọn', 'Tucked popup', '端に収納'), T('Nép vào cạnh màn hình', 'Tuck into the screen edge', '画面の端に収納')], ['full', 'home', 1, 'Full app', T('Mở cửa sổ lớn', 'Open the main window', 'メイン画面を開く')], ['chat', 'chat', 3, T('Chat và file', 'Chat and files', 'チャットとファイル'), T('Mở cửa sổ chat', 'Open chat', 'チャットを開く')], ['note', 'note', 4, T('Ghi nhanh', 'Quick note', 'クイックメモ'), T('Mở ô ghi chú mới', 'Start a new note', '新規メモを開く')], ['find', 'search', 3, T('Tìm danh bạ', 'Find a contact', '連絡先を検索'), T('Mở ô tìm kiếm', 'Open search', '検索を開く')], ['top', 'pinb', 2, T('Luôn nổi', 'Always on top', '常に前面'), T('Bật hoặc tắt', 'Turn on or off', 'オン・オフ')]]; }
  function tg(i, g, t, s, k) { var on = S.get()[k]; return '<div class="sr2"><i style="background:' + GR[g] + '">' + ic(i) + '</i><div><b>' + t + '</b>' + s + '</div><button class="tgl' + (on ? '' : ' off') + '" role="switch" aria-checked="' + !!on + '" aria-label="' + t + '" data-a="cfg:' + k + '"></button></div>'; }
  P.set = function () {
    var g = S.get(), tb = D.TBS(), win = S.native;
    return '<div class="main h">' + head(T('Cài đặt', 'Settings', '設定'), seg('lang', [['vi', 'Tiếng Việt'], ['en', 'English'], ['ja', '日本語']], SH.lang())) + '<div class="main set"><section class="p y" id="setL"></section><div class="p y"><h3>' + T('Popup và máy tính này', 'Popup and this computer', 'ポップアップとこのパソコン') + '</h3>' +
      (win ? tg('home', 0, T('Mở cùng Windows', 'Start with Windows', 'Windowsと同時に起動'), T('Chạy nền ở khay hệ thống', 'Runs in the system tray', '通知領域で常駐'), 'autostart') : '') + tg('bell', 2, T('Thông báo', 'Notifications', '通知'), T('Báo trước sự kiện, tin nhắn mới', 'Event reminders and new messages', '予定のリマインドと新着メッセージ'), 'notify') + tg('clock', 1, T('Đồng hồ trên Popup', 'Popup clock', 'ポップアップの時計'), T('Hiện giây và giờ Nhật Bản', 'With seconds and Japan time', '秒と日本時間を表示'), 'clock') + tg('sync', 3, T('Nhớ tab cuối cùng', 'Remember the last tab', '最後のタブを記憶'), T('Mở lại đúng tab trước khi đóng', 'Reopen where you left off', '前回のタブで開く'), 'keep') +
      (win ? tg('pinb', 2, T('Luôn nổi', 'Always on top', '常に前面'), T('Nằm trên các cửa sổ khác', 'Stays above other windows', '他のウィンドウより前面に表示'), 'top') : '') +
      '<h3 style="margin-top:16px">' + T('Menu bên trái', 'Side menu', 'サイドメニュー') + '</h3><div class="navs" id="navs">' + g.nav.map(function (k) { var n = D.NAV()[k], on = g.off.indexOf(k) < 0; return '<div draggable="true" data-t="' + k + '"' + (on ? '' : ' class="no"') + '>' + ic('drag') + '<span>' + ic(n[0]) + '</span><b>' + n[1] + '</b><button class="tgl' + (on ? '' : ' off') + '" role="switch" aria-checked="' + on + '" aria-label="' + n[1] + '" data-a="navt:' + k + '"></button></div>'; }).join('') + '</div>' +
      '<h3 style="margin-top:16px">' + T('Thứ tự tab trên Popup', 'Popup tab order', 'タブの並び順') + '</h3><div class="ord" id="ord">' + g.tabs.map(function (t) { return '<div draggable="true" data-t="' + t + '">' + ic('drag') + '<span>' + ic(tb[t][0]) + '</span>' + tb[t][1] + '</div>'; }).join('') + '</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">' + (win ? '<div class="f"><label>' + T('Vị trí Popup', 'Popup position', '表示位置') + '</label>' + seg('side', [['right', T('Góc phải', 'Right', '右')], ['left', T('Góc trái', 'Left', '左')]], g.side, 'w') + '</div>' : '') + '<div class="f"><label>' + T('Kiểu giờ', 'Clock format', '時刻表示') + '</label>' + seg('h24', [['1', T('24 giờ', '24 h', '24時間')], ['', T('12 giờ', '12 h', '12時間')]], g.h24 ? '1' : '', 'w') + '</div></div>' +
      (win ? '<div class="ch" style="margin:20px 0 0"><h3>' + T('Phím tắt', 'Shortcuts', 'ショートカット') + '</h3><span style="flex:1"></span>' + gh('rot', T('Về mặc định', 'Reset', '初期設定に戻す'), 'keydef') + '</div>' + keys().map(function (k) { var me = st.rec === k[0]; return '<div class="sr2' + (me ? ' act' : '') + '" data-a="key:' + k[0] + '" role="button" tabindex="0"><i style="background:' + GR[k[2]] + '">' + ic(k[1]) + '</i><div><b>' + k[3] + '</b>' + ((st.busy || []).indexOf(k[0]) >= 0 ? '<u class="bz">' + T('App khác đang giữ phím này', 'Another app is using these keys', '他のアプリが使用中') + '</u>' : k[4]) + '</div><em>' + (me ? '<span class="rec">' + T('Nhấn tổ hợp phím mới', 'Press the new keys', '新しいキーを押す') + '<u></u></span>' : '<span class="kk">' + g.keys[k[0]].split('+').map(function (x) { return '<kbd>' + esc(x) + '</kbd>'; }).join('') + '</span>') + '</em></div>'; }).join('') +
      '<div class="ver"><img alt="" src="icons/icon-192.png"><div><b>' + T('MeishiDesk cho máy tính', 'MeishiDesk for desktop', 'MeishiDesk PC版') + '</b><span>' + esc(st.up) + ' · ' + T('Giao diện ', 'Interface ', '画面 ') + esc(window.APP_VERSION || '') + '</span></div>' + gh('sync', T('Kiểm tra cập nhật', 'Check for updates', '更新を確認'), 'update') + '</div>' : '') + '</div></div></div>';
  };
  // Phần cài đặt dùng chung nằm ngoài #dk để giữ nguyên kiểu chữ của app điện thoại, chỉ đặt chồng lên đúng ô
  D.placeSet = function () { var b = $('#setL'), s = $('#dkSet'); if (!b) return; var r = b.getBoundingClientRect(); s.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; };
  P.set.after = function () {
    var s = $('#dkSet'); s.hidden = false; D.placeSet(); if (SH.currentView() !== 'more') SH.show('more');
    // Cài đặt máy tính: cột giữa có 3 mục, cột phải chỉ hiện mục đang chọn; khung cập nhật nằm dưới cùng cột giữa
    (function () {
      var R = document.querySelector('#dk .main.set'), p = R && R.children[1], sub = st.pset || 'pop';
      if (!p || !S.native) return;
      var kids = [].slice.call(p.children), ver = p.querySelector('.ver');
      kids.forEach(function (k, i) { if (k === ver) return; var on = sub === 'pop' ? (i <= 6 || (i >= 9 && i <= 11)) : sub === 'menu' ? (i === 7 || i === 8) : (i >= 12); k.style.display = on ? '' : 'none'; });
      if (ver) { ver.style.cssText = 'position:absolute;left:14px;right:14px;bottom:14px;margin:0;display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:18px;background:#fff;box-shadow:0 0 0 1px #E3E8F0,0 6px 18px rgba(20,30,60,.08)'; [].forEach.call(s.querySelectorAll(':scope > .ver'), function (o) { o.remove(); }); s.appendChild(ver); }
    })();
    order($('#ord'), false, function (l) { S.set({ tabs: l }); }); order($('#navs'), true, function (l) { S.set({ nav: l }); D.draw(); });
    if (S.native) S.call('prefs').then(function (r) { var b = (r && r[1] || []).sort(), old = String(st.busy || ''); st.busy = b; if (String(b) !== old && !st.rec) D.draw(); }, function () { });
  };
  // Kéo để đổi thứ tự, ngang hoặc dọc
  function order(o, tall, done) {
    var d = null;
    o.ondragstart = function (e) { d = e.target.closest('[data-t]'); e.dataTransfer.effectAllowed = 'move'; d.classList.add('dg'); };
    o.ondragover = function (e) { e.preventDefault(); var t = e.target.closest('[data-t]'); if (!d || !t || t === d) return; var r = t.getBoundingClientRect(); o.insertBefore(d, (tall ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2) ? t.nextSibling : t); };
    o.ondragend = function () { d.classList.remove('dg'); d = null; done([].map.call(o.children, function (x) { return x.dataset.t; })); };
  }
})();
