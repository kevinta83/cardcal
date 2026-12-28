/* MeishiDesk bản máy tính — Popup ở góc màn hình: 5 tab xem nhanh, đồng hồ, luôn nổi, nép cạnh. */
(function () {
  'use strict';
  var S = window.DKS, D = window.DK, SH = window.SalesHub, K = SH.calendar.kit, CK = SH.contacts.kit, C = SH.chat, A = D.A, st = D.st, V = D.V, T = D.T, ic = D.ic, esc = SH.esc, $ = D.$, none = D.none, b3 = D.ui.b3, gh = D.ui.gh, nv = D.ui.nv;
  if (!S.popup) return D.start();
  document.body.classList.add('dkp');
  var tab = S.get().keep ? S.get().tab : 'today', sel = D.today(), q = '', edit = false, conv = '', tuck = S.native ? innerWidth < 130 : S.tuck, timer, real = function () { return S.native ? innerWidth < 130 : tuck; }; // vẽ theo cỡ cửa sổ thật, để không bao giờ có Popup đủ nằm trong khung của cái lưỡi
  function ag(e) { return '<button class="ag ' + (D.over(e) ? 'old' : D.isMeet(e) ? 'ev' : '') + '" data-a="' + (e.goog ? 'day:' + e.date : 'ev:' + e.id) + '"><b>' + (e.start || T('Cả ngày', 'All day', '終日')) + '</b><div><strong>' + esc(e.title) + '</strong>' + esc(e.loc || SH.meet.names(e) || '') + '</div></button>'; }
  // Popup luôn hiện âm lịch, lục diệu và ngày nghỉ Nhật, không phụ thuộc nút bật tắt lớp của tab Lịch
  var LUNAR = { lu: 1, jp: 1 };
  function soon(e) {
    if (e.date !== D.today() || !e.start) return D.left(e.date).toLowerCase(); var m = Math.ceil((new Date(e.date + 'T' + e.start) - Date.now()) / 60000), h = Math.floor(m / 60), r = m % 60;
    return m <= 0 ? T('đang diễn ra', 'now', '進行中') : T('còn ' + (h ? h + ' giờ ' : '') + (r ? r + ' phút' : ''), 'in ' + (h ? h + ' h ' : '') + (r ? r + ' min' : ''), 'あと' + (h ? h + '時間' : '') + (r ? r + '分' : '')).trim();
  }
  function quick(k, ph) { return '<form class="ad1" data-q="' + k + '"><input placeholder="' + ph + '" aria-label="' + ph + '"><button class="b3" aria-label="' + T('Thêm', 'Add', '追加') + '">' + ic('plus') + '</button></form>'; }
  // Tháng đang xem: tên tháng + nút trước/sau, hàng bật tắt loại lịch, lưới ngày. Dùng cho tab Lịch và mục Hôm nay
  function month() {
    var d = D.dt(V.d), y = d.getFullYear(), m = d.getMonth(), s0 = D.weekStart(y + '-' + D.p2(m + 1) + '-01'), h = '', i, dot = function (c) { return '<i style="background:' + c + '"></i>'; };
    for (i = 0; i < 7; i++) { var w = D.dt(D.add(s0, i)); h += '<b class="' + (w.getDay() % 6 ? '' : 'r') + '">' + D.dow(w) + '</b>'; }
    for (i = 0; i < D.weeksIn(y, m) * 7; i++) { var s = D.add(s0, i), n = D.info(s, LUNAR); h += '<button data-a="sel:' + s + '" class="' + [n.red ? 'we' : '', n.hol ? 'ho' : '', n.jph ? 'jh' : '', n.sp ? 'sp' : '', n.lv ? 'le' : '', n.d.getMonth() !== m ? 'ou' : '', s === D.today() ? 'td' : '', s === sel ? 'sel' : ''].join(' ') + '">' + n.d.getDate() + '<small>' + (n.rk ? '<span lang="ja">' + n.rk + '</span>' : '') + (n.lu ? ' ' + n.lu : '') + '</small><u>' + (n.trip.length ? dot('#1D62A6') : '') + (n.ev.some(D.isMeet) ? dot('#EE8431') : '') + (n.ev.some(function (e) { return !D.isMeet(e); }) ? dot('#8794AC') : '') + (n.bd ? dot('#B8336F') : '') + '</u></button>'; }
    return {
      head: '<div class="ch"><h1 style="font-size:19px;flex:1">' + D.monthName(y, m) + '</h1>' + nv('l', 'mprev', T('Trước', 'Previous', '前へ')) + nv('r', 'mnext', T('Sau', 'Next', '次へ')) + '</div>',
      ly: '<div class="ly">' + D.layers().map(function (l) { return '<button class="' + (l[1] ? '' : 'off') + '" data-a="layer:' + l[0] + '" title="' + l[3] + '" aria-label="' + l[3] + '" aria-pressed="' + !!l[1] + '">' + l[2] + '</button>'; }).join('') + '</div>',
      grid: '<div class="mi">' + h + '</div>'
    };
  }
  var B = {
    today: function () {
      var t = D.today(), n = D.upcoming()[0], tr = D.nextTrip(), c = n && SH.meet.people(n)[0], m = month(), o = D.info(sel, LUNAR), l = D.onDay(sel).filter(function (e) { return sel !== t || !n || e.id !== n.id; }), tx = o.tx.map(function (x) { return '<div class="tx ' + x[0] + '">' + esc(x[1]) + '</div>'; }).join('');
      // Lịch tháng ngay dưới đồng hồ, rồi sự kiện (nếu có) và việc cần theo dõi; nhiều thì cuộn
      return '<div class="tdm">' + m.head + m.ly + m.grid + '</div>' +
        (n ? '<div class="nx"><p>' + [n.start, soon(n)].filter(Boolean).join(', ') + '</p><h2 data-a="ev:' + n.id + '">' + esc(n.title) + '</h2>' + esc([c && SH.contactName(c), n.loc].filter(Boolean).join(', ')) + (c ? '<div class="ac">' + D.contactBtns(c) + '</div>' : '') + '</div>' : '') +
        (l.length || tx || sel !== t ? '<h3>' + (sel === t ? T('Sự kiện hôm nay', "Today's events", '今日の予定') : D.longDay(sel)) + '</h3>' + tx + (l.map(ag).join('') || (tx ? '' : none(T('Chưa có lịch', 'Nothing scheduled', '予定なし')))) : '') +
        '<h3>' + T('Cần theo dõi', 'Follow up', 'フォロー') + '</h3>' + D.followHTML(8) +
        (tr ? '<button class="tr" data-a="trip:' + tr.id + '">' + ic('plane') + '<div><b>' + esc(tr.name) + '</b>' + D.range(tr.start, tr.end) + '</div><span>' + (tr.start <= t ? T('Đang đi', 'Now', '出張中') : D.left(tr.start)) + '</span></button>' : '');
    },
    cal: function () {
      var m = month(), o = D.info(sel, LUNAR), l = D.onDay(sel);
      return '<div class="scr">' + m.head + m.ly + m.grid + '<h3>' + D.longDay(sel) + '</h3>' + o.tx.map(function (x) { return '<div class="tx ' + x[0] + '">' + esc(x[1]) + '</div>'; }).join('') + (l.map(ag).join('') || (o.tx.length ? '' : none(T('Chưa có lịch', 'Nothing scheduled', '予定なし')))) + '</div>' + quick('event', T('Thêm sự kiện, ví dụ 14:00 Gặp khách', 'Add an event, e.g. 14:00 Meeting', '予定を追加（例：14:00 打合せ）'));
    },
    note: function () {
      var n = edit && D.noteOf(st.note);
      if (n) return '<div class="scr" id="pn" data-drop="memo:' + n.id + '">' + gh('l', T('Tất cả ghi chú', 'All notes', 'メモ一覧'), 'noteback', 'style="height:34px;margin-bottom:10px"') + '<div class="ed ' + D.noteCls(n) + '">' + D.title(n) + D.noteBody(n, 'min-height:220px') + '</div></div>';
      return '<div class="scr">' + (D.notes().map(function (n) { return D.noteHTML(n, false, 6); }).join('') || none(T('Chưa có ghi chú', 'No notes yet', 'メモはありません'))) + '</div>' + quick('note', T('Ghi nhanh', 'Quick note', 'クイックメモ'));
    },
    con: function () { var p = T('Tìm tên, công ty, số điện thoại', 'Name, company, phone', '氏名・会社・電話'); return '<div class="in1">' + ic('search') + '<input id="pq" type="search" value="' + esc(q) + '" placeholder="' + p + '" aria-label="' + p + '"></div><div class="scr" id="pcl">' + rows() + '</div>'; },
    chat: function () {
      var c = C.convs(); if (!c.length) return D.ui.empty('phn', T('Ghép điện thoại với máy tính này', 'Pair your phone', 'スマホをペアリング'), '', b3('qr', T('Hiện mã để ghép', 'Show pairing code', 'コードを表示'), 'pair'));
      if (c.length === 1) conv = c[0].id; var x = c.filter(function (k) { return k.id === conv; })[0]; if (!x) return '<div class="lk-list">' + C.listHTML() + '</div>';
      return '<div class="cs">' + (c.length > 1 ? nv('l', 'convs', T('Danh sách', 'All chats', '一覧')) : '') + '<i id="ptd"></i>' + esc(x.name) + '<em id="pts"></em></div><div id="pt" style="flex:1;min-height:0;display:flex"></div>';
    }
  };
  function chatState() { var x = C.convs().filter(function (k) { return k.id === conv; })[0]; if (!x || !$('#pts')) return; $('#pts').textContent = C.status(x); $('#pts').style.color = x.on ? '' : 'var(--mut)'; $('#ptd').style.background = x.on ? '' : '#A9B4C6'; }
  function rows() {
    var a = (q ? CK.search(q) : SH.contactStore.all().slice().sort(function (x, y) { return (CK.added(y) || 0) - (CK.added(x) || 0); })).slice(0, 40); if (q && a.length && !a.some(function (c) { return c.id === st.con; })) st.con = a[0].id;
    function ln(i, t, act, l) { return '<p data-a="' + esc(act) + '">' + ic(i) + '<span>' + esc(t) + '</span><em>' + l + '</em></p>'; }
    return a.map(function (c) {
      var on = c.id === st.con, ph = (c.phones || [])[0], em = (c.emails || [])[0], ad = (CK.addr(c) || {}).a, cp = T('Sao chép', 'Copy', 'コピー');
      return '<button class="cr' + (on ? ' on' : '') + '" data-a="pcon:' + esc(c.id) + '"><i style="background:' + D.color(c.id) + '">' + D.ini(SH.contactName(c)) + '</i><div><b>' + esc(SH.contactName(c)) + '</b><p>' + esc(D.comp(c)) + '</p></div></button>' + (on ? '<div class="cd">' + (ph ? ln('phone', ph, 'copy:' + ph, cp) : '') + (em ? ln('mail', em, 'copy:' + em, cp) : '') + (ad ? ln('pin', CK.pick(ad), 'cmap', T('Bản đồ', 'Map', '地図')) : '') + '<div>' + b3('plus', T('Hẹn gặp', 'New meeting', '面談を追加'), 'cmeet') + gh('qr', T('Mã QR', 'QR code', 'QR'), 'cqr') + '</div></div>' : '');
    }).join('') || none(q ? T('Không tìm thấy', 'No matches', '見つかりません') : T('Chưa có liên hệ', 'No contacts yet', '連絡先はありません'));
  }
  function tick() {
    var d = new Date(), h = d.getHours(), h24 = S.get().h24, x = D.p2(h24 ? h : h % 12 || 12) + ':' + D.p2(d.getMinutes()); if ($('#tck')) $('#tck').textContent = x; if (!$('#ckh')) return;
    var j = D.clockAt('Asia/Tokyo'); $('#ckh').textContent = x; $('#cks').textContent = D.p2(d.getSeconds()); $('#ckj').textContent = h24 ? j : D.p2(+j.slice(0, 2) % 12 || 12) + j.slice(2);
  }
  // Phần Windows báo mỗi lần nó kéo cái lưỡi: kéo xong thì lần nhả chuột đó không tính là bấm mở Popup
  var dragT = 0; S.on('dragging', function () { dragT = Date.now(); });
  function tongue() {
    var g = S.get(), un = 0; try { un = SH.link.unread(); } catch (e) { console.warn(e); }
    $('#dk').innerHTML = '<button class="tong ' + g.side + '" data-a="untuck" aria-label="' + T('Mở Popup', 'Open popup', 'ポップアップを開く') + '"><img alt="" src="icons/icon-192.png"><b id="tck"></b>' + (un ? '<s>' + un + '</s>' : '') + ic(g.side === 'left' ? 'r' : 'l') + '</button>'; tick();
  }
  // Cửa sổ và hình vẽ phải khớp nhau. Windows có lúc đổi cỡ mà không báo cho trang, nên mỗi giây tự xem lại
  function fit() { if (S.native) tuck = real(); if (S.native && !!$('#dk .tong') !== real()) draw(); if (wish && !real()) { var f = wish; wish = null; f(); } }
  function draw() {
    if (D.thread) { var th = D.thread; D.thread = null; try { th.close(); } catch (e) { console.warn(e); } }
    if (real()) return tongue();
    K.refresh(); var g = S.get(), tb = D.TBS(), t = D.today(), d = D.dt(t), l = K.lunar(d), e = $('#dk .scr') || $('#dk .bd'), y = e && $('#dk').dataset.t === tab ? e.scrollTop : 0, on = tab === 'chat' && conv, un = SH.link.unread();
    var body = B[tab](); on = tab === 'chat' && !!conv;
    function hb(a, i, t, x, c) { return '<i role="button" tabindex="0" class="' + (c || '') + '" data-a="' + a + '" title="' + t + '" aria-label="' + t + '">' + ic(i) + (x || '') + '</i>'; }
    $('#dk').innerHTML = '<section class="pop p2' + (S.native ? '' : ' web') + (g.clock ? '' : ' noc') + '"><header data-tauri-drag-region><div data-tauri-drag-region><b>' + D.longDay(t) + '</b>' + T('Âm lịch ', 'Lunar ', '旧暦') + l.d + '/' + l.m + ', <span lang="ja">' + K.rokuyo(d) + '</span>' + (K.jp(t) ? ' · <span lang="ja" class="hj">' + K.jp(t) + '</span>' : '') + '</div>' + hb('ptop', 'pinb', T('Luôn nổi', 'Always on top', '常に前面'), g.top ? T('Luôn nổi', 'On top', '前面') : '', g.top ? 'tp' : '') + hb('pfull', 'exp', T('Mở cửa sổ lớn', 'Open the main window', 'メイン画面')) + hb('ptuck', g.side === 'left' ? 'l' : 'r', T('Thu gọn vào cạnh màn hình', 'Tuck into the edge', '端に収納')) +
      (g.clock ? '<div class="ck" data-tauri-drag-region><b><span id="ckh" style="all:unset"></span><small id="cks"></small></b><span>' + T('Nhật Bản', 'Japan', '日本') + '<em id="ckj"></em></span></div>' : '') + '</header><div class="bd' + (tab !== 'today' && (tab !== 'chat' || on) ? ' fx' : '') + (on ? ' c0' : '') + '">' + body + '</div><footer id="ptb">' + g.tabs.map(function (k) { return '<button class="' + (k === tab ? 'on' : '') + '" data-t="' + k + '">' + ic(tb[k][0]) + tb[k][1] + (k === 'chat' ? '<span data-unread></span>' : '') + '</button>'; }).join('') + '</footer></section>';
    $('#dk').dataset.t = tab; e = $('#dk .scr') || $('#dk .bd'); e.scrollTop = y; tick(); C.badge(); if (on) { D.thread = C.thread($('#pt'), conv); chatState(); } wire();
  }
  function open(k, c) { tab = B[k] ? k : 'today'; if (c) conv = c; if (S.get().tab !== tab) D.quietly(function () { S.set({ tab: tab }); }); draw(); }
  // "14:00 Gặp khách" hoặc "9h30 Họp" thành sự kiện có giờ
  function quickEvent(v) {
    var m = /^(\d{1,2})[:h](\d{2})?\s+(.+)$/.exec(v), ok = m && +m[1] < 24 && +(m[2] || 0) < 60, s = ok ? D.p2(+m[1]) + ':' + (m[2] || '00') : '', e = !ok ? '' : +m[1] < 23 ? D.p2(+m[1] + 1) + ':' + (m[2] || '00') : '23:59';
    D.events().push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), date: sel, title: ok ? m[3] : v, start: s, end: e, loc: '', alarm: s ? 30 : -1 }); SH.calendar.save();
  }
  function wire() {
    var f = $('#dk form.ad1'), p = $('#pq'), b = $('#ptb'); if ($('#pn')) D.noteEdit($('#pn'));
    if (f) f.onsubmit = function (e) { e.preventDefault(); var v = f.firstChild.value.trim(); if (!v) return; if (f.dataset.q === 'note') D.putNote(D.newNote({ t: v })); else quickEvent(v); draw(); $('#dk form.ad1 input').focus(); };
    if (p) p.oninput = function () { q = p.value.trim(); $('#pcl').innerHTML = rows(); };
    // Chạm để đổi tab, kéo ngang để đổi vị trí
    b.onpointerdown = function (e) {
      var t = e.target.closest('[data-t]'), x0 = e.clientX, mv = false; if (!t) return; t.setPointerCapture(e.pointerId);
      t.onpointermove = function (v) { if (!mv && Math.abs(v.clientX - x0) < 8) return; mv = true; t.classList.add('dg'); [].slice.call(b.children).forEach(function (o) { var r = o.getBoundingClientRect(); if (o !== t && v.clientX > r.left && v.clientX < r.right) { var bef = v.clientX > r.left + r.width / 2 ? o.nextSibling : o; if (bef !== t) b.insertBefore(t, bef); } }); };
      t.onpointerup = t.onpointercancel = function () { t.onpointermove = t.onpointerup = t.onpointercancel = null; t.classList.remove('dg'); if (mv) S.set({ tabs: [].map.call(b.children, function (o) { return o.dataset.t; }) }); else { edit = false; open(t.dataset.t); } };
    };
    b.onkeydown = function (e) { var t = e.target.closest('[data-t]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t.dataset.t); } };
  }
  function shift(n) { var d = D.dt(V.d); V.d = D.ymd(new Date(d.getFullYear(), d.getMonth() + n, 1)); sel = V.d.slice(0, 7) === D.today().slice(0, 7) ? D.today() : V.d; draw(); }
  // Việc đặt cỡ cửa sổ do phần Windows lo và tự kiểm tra lại; trang chỉ vẽ theo cỡ thật, không giành quyền với nó
  function ensure() { }
  function setTuck(on) { tuck = on; S.quiet('tuck', { on: on }); draw(); ensure(); }
  // Việc cần làm ngay khi Popup đã mở đủ (con trỏ vào ô tìm): lệnh tới trước, cửa sổ đổi cỡ sau một nhịp
  var wish = null; function want(f) { if (real()) wish = f; else f(); }
  addEventListener('resize', fit);
  S.renew = function (go) { var a = document.activeElement; if (!real() && a && /INPUT|TEXTAREA/.test(a.tagName)) return setTimeout(function () { S.renew(go); }, 60000); go(); };
  function full(p) { if (S.native) S.quiet('show_full', { page: p || '' }); else window.open('desktop/index.html' + (p ? '#' + p.split(':')[0] : ''), 'saleshub-full'); }
  Object.assign(A, {
    sel: function (s) { sel = s; draw(); }, mprev: function () { shift(-1); }, mnext: function () { shift(1); }, trip: function (id) { full('trip:' + id); }, pfull: function () { full(); }, ptop: function () { S.set({ top: !S.get().top }); draw(); }, ptuck: function () { setTuck(true); }, untuck: function () { if (Date.now() - dragT < 400) return; setTuck(false); }, noteback: function () { edit = false; draw(); }, pcon: function (id) { st.con = st.con === id ? '' : id; $('#pcl').innerHTML = rows(); }, convs: function () { conv = ''; draw(); }
  });
  window.DKP = { open: open, draw: draw, note: function (id) { st.note = id; edit = true; open('note'); } };
  $('#dk').addEventListener('click', function (e) { var c = e.target.closest('.lk-list [data-conv]'); if (c) conv = c.dataset.conv; });
  // Lệnh từ phím tắt và khay hệ thống
  S.on('popup', function (x) {
    if (x === 'tuck') { tuck = true; ensure(); return draw(); } if (x === 'top') { S.set({ top: !S.get().top }); return draw(); } tuck = false; ensure(); if (x === 'open') { if (!S.get().keep) tab = 'today'; return draw(); }
    if (x === 'newnote') return want(A.newnote); open(x); if (x === 'con') want(function () { if ($('#pq')) $('#pq').focus(); });
  });
  // Nút Popup và Thu gọn ở cửa sổ lớn
  if (window.BroadcastChannel) new BroadcastChannel('sh-desk').onmessage = function (e) { tuck = e.data === 'tuck'; draw(); if (S.native) ensure(); };
  document.addEventListener('dk:data', function () { clearTimeout(timer); timer = setTimeout(function () { var a = document.activeElement; if (tab === 'chat' && D.thread) { chatState(); return C.badge(); } if (a && a.closest('#dk') && /INPUT|TEXTAREA/.test(a.tagName) && a.value) return C.badge(); draw(); }, 150); });
  setInterval(function () { fit(); tick(); }, 1000); D.start(); draw();
})();
