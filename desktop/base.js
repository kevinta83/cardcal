/* MeishiDesk bản máy tính — phần dùng chung cho cửa sổ lớn và Popup: ngày giờ, dữ liệu, ghi chú, lưới lịch. */
(function () {
  'use strict';
  var SH = window.SalesHub, K = SH.calendar.kit, CK = SH.contacts.kit, esc = SH.esc, NOTE = 'saleshub.notes', hush = false;
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function ic(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (window.DKI[n] || '') + '</svg>'; }
  function $(q, r) { return (r || document).querySelector(q); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dt(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function add(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return ymd(d); }
  function gap(a, b) { return Math.round((dt(b) - dt(a)) / 864e5); }
  function today() { return ymd(new Date()); }
  function now() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dm(s) { return SH.dm(dt(s)); }
  var DOW = { vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ja: ['日', '月', '火', '水', '木', '金', '土'] };
  var LONG = { vi: ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], ja: ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'] };
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dow(d) { return (DOW[SH.lang()] || DOW.vi)[d.getDay()]; }
  function longDay(s) { var d = dt(s); return (LONG[SH.lang()] || LONG.vi)[d.getDay()] + (SH.lang() === 'ja' ? ' ' : ', ') + dm(s); }
  function monthOnly(m) { return T('Tháng ' + (m + 1), MON[m], (m + 1) + '月'); }
  function monthName(y, m) { return T('Tháng ' + (m + 1) + ', ' + y, MON[m] + ' ' + y, y + '年' + (m + 1) + '月'); }
  function range(a, b) { return dm(a) + T(' đến ', ' to ', '～') + dm(b); }
  function nday(n) { return T(n + ' ngày', n + (n === 1 ? ' day' : ' days'), n + '日'); }
  function left(s) { var n = gap(today(), s); return n <= 0 ? T('Hôm nay', 'Today', '今日') : n === 1 ? T('Ngày mai', 'Tomorrow', '明日') : T('Còn ' + n + ' ngày', 'In ' + n + ' days', 'あと' + n + '日'); }
  function none(t) { return '<div class="none">' + t + '</div>'; }
  var COLS = ['#D3271D', '#1D62A6', '#7A4FC0', '#2A8B57', '#DE7220', '#B8336F'];
  function color(id) { var n = 0; String(id).split('').forEach(function (c) { n = (n * 31 + c.charCodeAt(0)) >>> 0; }); return COLS[n % COLS.length]; }
  function ini(n) { n = String(n).trim(); if (/[\u3040-\u9fff]/.test(n)) return esc(n.charAt(0)); var w = n.split(/\s+/); return esc(((w.length > 1 ? w[w.length - 2].charAt(0) : '') + w[w.length - 1].charAt(0)).toUpperCase()); }
  function comp(c) { return CK.pick(c.company); }
  function clockAt(z) { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: z }).format(new Date()); }

  /* ---------- dữ liệu ---------- */
  function events() { return SH.calendar.state.data.events; }
  function byTime(a, b) { return (a.date + (a.start || '99')) < (b.date + (b.start || '99')) ? -1 : 1; }
  function onDay(s) { return events().filter(function (e) { return e.date === s; }).concat(K.items(s), K.google(s).map(function (e) { return Object.assign({}, e, { goog: 1, date: s }); })).sort(byTime); }
  function isMeet(e) { return (e.contactIds || []).length > 0 || e.kind === 'meet'; }
  function over(e) { var t = today(); return e.date < t || e.date === t && !!e.start && (e.end || e.start) < now(); }
  function upcoming() { return events().concat(K.items()).filter(function (e) { return e.date >= today() && !over(e); }).sort(byTime); }
  function trips() { return K.trips().slice().sort(function (a, b) { return a.start < b.start ? -1 : 1; }); }
  function nextTrip() { return trips().filter(function (t) { return t.end >= today(); })[0]; }
  // Xong hết việc thì xuống cuối danh sách
  function noteDone(n) { return !!(n.k || []).length && n.k.every(function (k) { return k.d; }); }
  function notes() { return SH.jget(NOTE, []).slice().sort(function (a, b) { return noteDone(a) - noteDone(b) || (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.u || 0) - (a.u || 0); }); }
  function noteOf(id) { return notes().filter(function (n) { return n.id === id; })[0]; }
  function putNote(n) { var a = SH.jget(NOTE, []), i = a.findIndex(function (x) { return x.id === n.id; }); n.u = Date.now(); if (i < 0) a.push(n); else a[i] = n; localStorage.setItem(NOTE, JSON.stringify(a)); return n; }
  function delNote(id) { localStorage.setItem(NOTE, JSON.stringify(SH.jget(NOTE, []).filter(function (n) { return n.id !== id; }))); }
  function newNote(o) { return Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t: '', b: '', k: [], c: 'y', pin: false }, o); }
  // Cần theo dõi: việc chưa xong trong ghi chú, và buổi gặp khách 14 ngày qua chưa có MOM
  function follow() {
    var out = [], t = today();
    notes().forEach(function (n) { (n.k || []).forEach(function (k, i) { if (!k.d && k.x) out.push({ x: k.x, at: n.at ? n.at.slice(0, 10) : '', note: n.id, i: i }); }); });
    events().concat(K.items()).forEach(function (e) { if ((e.contactIds || []).length && !e.mom && e.date < t && gap(e.date, t) <= 14) out.push({ x: T('Ghi MOM: ', 'Write MOM: ', '議事録：') + e.title, at: e.date, ev: e.id }); });
    return out.sort(function (a, b) { return (a.at || '9') < (b.at || '9') ? -1 : 1; });
  }
  function followHTML(max) {
    var l = follow(); if (!l.length) return none(T('Không có việc nào', 'Nothing to follow up', 'フォロー事項はありません'));
    return l.slice(0, max).map(function (f) {
      return '<div class="t">' + (f.note ? '<i data-a="tick:' + f.note + ':' + f.i + '" role="checkbox" tabindex="0" aria-checked="false" aria-label="' + T('Xong', 'Done', '完了') + '"></i>' : '<i style="border-style:dashed" data-a="ev:' + f.ev + '"></i>') +
        '<span' + (f.ev ? ' data-a="ev:' + f.ev + '"' : ' data-a="note:' + f.note + '"') + '>' + esc(f.x) + '</span>' + (f.at ? '<em class="' + (f.at <= today() ? 'r' : '') + '">' + (f.at === today() ? T('Hôm nay', 'Today', '今日') : dm(f.at)) + '</em>' : '') + '</div>';
    }).join('');
  }
  // Ghi vị trí trên bảng, không đổi giờ sửa để thứ tự chỗ khác giữ nguyên
  function moveNotes(m) { var a = SH.jget(NOTE, []); a.forEach(function (n) { if (m[n.id]) n.p = m[n.id]; }); localStorage.setItem(NOTE, JSON.stringify(a)); }
  // brief = ghi chú đã xong đang thu gọn: chỉ còn tiêu đề và các dòng đã tick
  function noteHTML(n, sel, max, brief) {
    if (noteDone(n) && max) brief = true;
    var ks = (n.k || []).slice(0, max || 99), ev = n.ev && SH.meet.find(n.ev), ct = n.ct && SH.contactStore.byId(n.ct), body = brief ? '' : n.t ? n.b : (n.b || '').split('\n').slice(1).join('\n');
    return '<div class="nt ' + ({ b: 'bl', g: 'gn', p: 'pk', w: 'wh' }[n.c] || '') + (sel ? ' sel' : '') + (noteDone(n) ? ' dne' : '') + '" role="button" tabindex="0" data-a="note:' + n.id + '" data-nid="' + n.id + '"><b>' + esc(n.t || (n.b || '').split('\n')[0].slice(0, 60) || (brief ? '' : T('Ghi chú mới', 'New note', '新規メモ'))) + (n.pin ? '<s>' + ic('pinb') + '</s>' : '') + '</b>' +
      ks.map(function (k, i) { return '<div class="t' + (k.d ? ' done' : '') + '"><i class="' + (k.d ? 'c' : '') + '" data-a="tick:' + n.id + ':' + i + '" role="checkbox" tabindex="0" aria-checked="' + !!k.d + '">' + (k.d ? ic('check') : '') + '</i><span>' + esc(k.x) + '</span></div>'; }).join('') + (body ? esc(max && body.length > 90 ? body.slice(0, 90) + '…' : body) : '') +
      (n.day && !brief ? '<u>' + ic('cal') + dm(n.day) + '</u>' : '') + (max || brief ? '' : (ev ? '<u>' + ic('cal') + dm(ev.date) + (ev.start ? ', ' + ev.start : '') + '</u>' : '') + (ct ? '<u>' + ic('card') + esc(SH.contactName(ct)) + '</u>' : '')) + '</div>';
  }
  function contactBtns(c) {
    if (!c) return ''; var ph = (c.phones || [])[0], em = (c.emails || [])[0], ad = (CK.addr(c) || {}).a;
    return (ph ? '<a href="tel:' + esc(ph.replace(/[^\d+]/g, '')) + '" aria-label="' + T('Gọi', 'Call', '電話') + '">' + ic('phone') + '</a>' : '') + (em ? '<a href="mailto:' + esc(em) + '" aria-label="Email">' + ic('mail') + '</a>' : '') + (ad ? '<a href="' + esc(CK.map(CK.pick(ad))) + '" target="_blank" rel="noopener" aria-label="' + T('Bản đồ', 'Map', '地図') + '">' + ic('pin') + '</a>' : '');
  }
  function TBS() { return { today: ['ck', T('Hôm nay', 'Today', '今日')], cal: ['cal', T('Lịch', 'Calendar', 'カレンダー')], note: ['note', T('Ghi chú', 'Notes', 'メモ')], con: ['card', T('Danh bạ', 'Contacts', '連絡先')], chat: ['chat', 'Chat'] }; }

  /* ---------- lịch ---------- */
  var V = { view: 'month', d: today() }, ON = function () { return SH.calendar.state.layers; };
  function layers() {
    var I = { all: 'grid', co: 'bld', lu: 'moon', bd: 'cake', tr: 'plane', ev: 'ck' }, L = ON();
    var N = { all: T('Tất cả', 'All', 'すべて'), co: T('Công ty', 'Company', '会社'), lu: T('Âm lịch', 'Lunar', '旧暦'), jp: T('Lịch Nhật', 'Japan', '和暦'), bd: T('Sinh nhật', 'Birthdays', '誕生日'), tr: T('Công tác', 'Trips', '出張'), ev: T('Sự kiện', 'Events', '予定') };
    return K.chips.map(function (id) { return [id, id === 'all' ? K.chips.slice(1).every(function (x) { return L[x]; }) : L[id], I[id] ? ic(I[id]) : '<b lang="ja">和</b>', N[id]]; });
  }
  function layerBar() { return '<div class="lay">' + layers().map(function (l) { return '<button class="' + (l[1] ? '' : 'off') + '" data-a="layer:' + l[0] + '" aria-pressed="' + !!l[1] + '">' + l[2] + l[3] + '</button>'; }).join('') + googleChip() + '</div>'; }
  // Bật tắt lịch Google, dùng chung trạng thái với điện thoại; bật mà hết phiên thì bấm để đăng nhập lại
  function googleChip() {
    var on = K.gcal.on(), out = on && !K.gcal.ready();
    return '<button class="gg ' + (on ? out ? 'warn' : '' : 'off') + '" data-a="gcal" aria-pressed="' + on + '" title="' + T('Hiện lịch Google trong app', 'Show Google Calendar in the app', 'Googleカレンダーをアプリに表示') + '">' + ic('ck') + (out ? T('Đăng nhập Google', 'Sign in to Google', 'Googleにログイン') : 'Google') + '</button>';
  }
  // Màu nền, chữ và nhãn của một ngày, theo đúng lớp lịch đang bật
  function info(s) {
    var d = dt(s), L = ON(), o = { d: d, bg: [], tx: [], red: d.getDay() % 6 === 0, lu: '', rk: '' }, co = K.company(s), sp = K.special(s), lv = K.leave(s), jp = K.jp(s);
    if (L.co && co) { o.bg.push(K.COLOR.co); o.tx.push(['h', co]); o.red = true; o.hol = 1; }
    if (lv.length) { o.bg.push(lv.length > 1 ? K.COLOR.lv : K.leaveBg(lv[0])); o.tx.push(['l', lv[0].type === 'unpaid' ? T('Nghỉ không phép', 'Unpaid leave', '無給休暇') : T('Nghỉ phép', 'Leave', '休暇')]); o.lv = 1; }
    if (L.jp && jp) { o.bg.push(K.COLOR.jp); o.tx.push(['j', jp]); }
    if (L.co && sp) { o.bg.push(sp.c); o.tx.push(['s', sp.t]); o.sp = 1; }
    if (L.bd) K.birthdays(s).forEach(function (b) { o.bd = 1; o.tx.push(['b', T('Sinh nhật ' + b.name, b.name + ' (birthday)', b.name + 'の誕生日')]); });
    if (L.jp) { o.rk = K.rokuyo(d); var sk = K.sekki(d); if (sk) o.tx.push(['j', sk]); }
    K.dayNotes(s).forEach(function (n) { var x = K.noteLine(n); if (x) { o.tx.push(['n', x]); o.nt = 1; } });
    if (L.lu) { var l = K.lunar(d); o.lu = SH.lang() === 'vi' && l.d === 15 ? 'Rằm' : l.d === 1 || d.getDate() === 1 ? l.d + '/' + l.m : String(l.d); o.ram = l.d === 1 || l.d === 15; }
    o.trip = L.tr ? K.trips().filter(function (t) { return s >= t.start && s <= t.end; }) : [];
    // Bật lớp Công tác thì mục trong chuyến gộp vào đường xanh, giống điện thoại
    var ids = o.trip.map(function (t) { return t.id; }), items = K.items(s).filter(function (i) { return ids.indexOf(i.tripId) >= 0; }).map(function (i) { return i.id; });
    o.ev = L.ev ? onDay(s).filter(function (e) { return items.indexOf(e.id) < 0; }) : [];
    return o;
  }
  function evBtn(e) { return '<button class="e ' + (e.goog ? 'g' : isMeet(e) ? 'm' : 'i') + '" data-a="' + (e.goog ? 'day:' + e.date : 'ev:' + e.id) + '" title="' + esc((e.start ? e.start + ' ' : '') + e.title) + '">' + esc(e.title) + '</button>'; }
  function weekStart(s) { return add(s, -K.colOf(dt(s))); }
  function weeksIn(y, m) { return Math.ceil((gap(weekStart(y + '-' + p2(m + 1) + '-01'), ymd(new Date(y, m + 1, 0))) + 1) / 7); }
  function tripBtn(t, st) { return '<button class="trip" data-a="trip:' + t.id + '"' + (st ? ' style="' + st + '"' : '') + '>' + ic('plane') + '<span>' + esc(t.name) + '</span></button>'; }
  function monthGrid(y, m, h) {
    var s0 = weekStart(y + '-' + p2(m + 1) + '-01'), N = weeksIn(y, m), lines = Math.max(1, Math.floor(((h ? (h - 32) / N : 128) - 30) / 23)), o = '<div class="grid" style="grid-template-rows:30px repeat(' + N + ',minmax(0,1fr))">', i, d;
    for (i = 0; i < 7; i++) { d = dt(add(s0, i)); o += '<div class="wd ' + (d.getDay() % 6 ? '' : 'd6') + '">' + dow(d) + (SH.lang() === 'ja' ? '' : '<i lang="ja">' + DOW.ja[d.getDay()] + '</i>') + '</div>'; }
    for (var w = 0; w < N; w++) {
      var a = add(s0, w * 7), z = add(a, 6), bars = ON().tr ? trips().filter(function (t) { return t.start <= z && t.end >= a; }).slice(0, 2) : [];
      o += '<div class="week">';
      for (i = 0; i < 7; i++) {
        var s = add(a, i), n = info(s), used = n.trip.reduce(function (k, t) { return Math.max(k, bars.indexOf(t) + 1); }, 0), room = used ? lines - used : Math.max(1, lines), more = '', body = new Array(used + 1).join('<div class="gap"></div>');
        var it = n.tx.map(function (x) { return '<div class="tx ' + x[0] + '" title="' + esc(x[1]) + '">' + esc(x[1]) + '</div>'; }).concat(n.ev.map(evBtn));
        if (room < 1 && it.length) more = '<em class="mo">+' + it.length + '</em>'; // hàng quá thấp: số việc đứng cạnh ngày
        else body += it.length > room ? it.slice(0, room - 1).join('') + '<div class="mo">+' + (it.length - room + 1) + '</div>' : it.join('');
        o += '<div class="day' + (i ? '' : ' d0') + (n.d.getMonth() === m ? '' : ' out') + (n.red ? ' d6' : '') + (s === today() ? ' today' : '') + '" data-a="day:' + s + '">' + (n.bg.length ? '<div class="bgs">' + n.bg.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</div>' : '') +
          '<div class="dn"><b>' + n.d.getDate() + '</b><small>' + (n.rk ? '<span lang="ja">' + n.rk + '</span> ' : '') + (n.lu ? '<u class="' + (n.ram ? 'ram' : '') + '">' + n.lu + '</u>' : '') + '</small>' + (n.bd ? '<em>' + ic('cake') + '</em>' : '') + more + '</div>' + body + '</div>';
      }
      o += bars.map(function (t, k) { var c0 = Math.max(0, gap(a, t.start)), c1 = Math.min(6, gap(a, t.end)); return tripBtn(t, 'top:' + (30 + k * 23) + 'px;left:calc(100%/7*' + c0 + ' + 5px);width:calc(100%/7*' + (c1 - c0 + 1) + ' - 10px)'); }).join('') + '</div>';
    }
    return o + '</div>';
  }
  var H = 52; // cao mỗi giờ, px
  function hourGrid(s0, n) {
    var o = '', all = '', hd = '', w = 100 / n, i, y = function (t) { var p = t.split(':'); return (+p[0] + p[1] / 60) * H; };
    for (i = 1; i < 24; i++) o += '<div class="hh" style="top:' + i * H + 'px"><u>' + p2(i) + ':00</u></div>';
    for (i = 0; i < n; i++) {
      var s = add(s0, i), f = info(s), evs = ON().ev ? onDay(s) : [], last = [], me = s === today();
      hd += '<div class="' + (f.red ? 's' : '') + (me ? ' tdy' : '') + '">' + dow(f.d) + (SH.lang() === 'ja' ? '' : ' <span lang="ja">' + DOW.ja[f.d.getDay()] + '</span>') + '<b>' + f.d.getDate() + '</b><small>' + [f.rk, f.lu].filter(Boolean).join(' ') + '</small></div>';
      all += '<div data-a="day:' + s + '">' + f.trip.map(function (t) { return tripBtn(t); }).join('') + f.tx.map(function (x) { return '<div class="tx ' + x[0] + '">' + esc(x[1]) + '</div>'; }).join('') + evs.filter(function (e) { return !e.start; }).map(evBtn).join('') + '</div>';
      o += '<div class="hc ' + (f.red ? 'red' : '') + (me ? ' td' : '') + '" data-new="' + s + '" style="left:' + i * w + '%;width:' + w + '%"></div>';
      // Việc trùng giờ đứng cạnh nhau
      var te = evs.filter(function (e) { return e.start; }).map(function (e) { var t = y(e.start), b = Math.max(t + 26, e.end && e.end > e.start ? y(e.end) : t + H * .8), c = 0; while (last[c] > t) c++; last[c] = b; return { e: e, t: t, h: b - t - 2, c: c }; }), nc = te.reduce(function (m, x) { return Math.max(m, x.c + 1); }, 1);
      o += te.map(function (x) { return '<button class="wv ' + (isMeet(x.e) ? 'm' : 'i') + (x.h < 66 ? ' sm' : '') + '" data-a="' + (x.e.goog ? 'day:' + s : 'ev:' + x.e.id) + '" style="left:calc(' + (i * w + w / nc * x.c) + '% + 3px);width:calc(' + w / nc + '% - 6px);top:' + x.t + 'px;height:' + x.h + 'px"><small>' + x.e.start + '</small>' + esc(x.e.title) + '</button>'; }).join('');
      if (me) o += '<div class="now" style="top:' + y(now()) + 'px;left:' + i * w + '%;width:' + w + '%"></div>';
    }
    var c = 'grid-template-columns:repeat(' + n + ',minmax(0,1fr))';
    return '<div class="wk"><div class="wdh" style="' + c + '">' + hd + '</div><div class="wall" style="' + c + '">' + all + '</div><div class="wsc"><div class="wg" style="height:' + 24 * H + 'px">' + o + '</div></div></div>';
  }
  // Lịch năm: nền ngày theo đúng lớp đang bật, chuyến công tác là dải xanh liền dưới số ngày, chấm cam là có sự kiện
  function yearGrid(y) {
    var o = '<div class="yr">', L = ON(), ev = {}, tr = L.tr ? K.trips() : [];
    if (L.ev) events().forEach(function (e) { ev[e.date] = 1; });
    function inTrip(s) { return tr.some(function (t) { return s >= t.start && s <= t.end; }); }
    for (var m = 0; m < 12; m++) {
      var s0 = weekStart(y + '-' + p2(m + 1) + '-01'), g = '', wd = '';
      for (var w = 0; w < 7; w++) { var h = dt(add(s0, w)); wd += '<b class="' + (h.getDay() % 6 ? '' : 'r') + '">' + dow(h) + '</b>'; }
      for (var i = 0, n = weeksIn(y, m) * 7; i < n; i++) {
        var s = add(s0, i), d = dt(s), sp = L.co && K.special(s), lv = K.leave(s), hol = L.co && K.company(s), c = i % 7, bg = hol ? K.COLOR.co : lv.length ? K.COLOR.lv : L.jp && K.jp(s) ? K.COLOR.jp : sp ? sp.c : '';
        if (d.getMonth() !== m) { g += '<i></i>'; continue; }
        var on = inTrip(s), l = on && c && inTrip(add(s, -1)) && d.getDate() > 1, r = on && c < 6 && inTrip(add(s, 1)) && dt(add(s, 1)).getMonth() === m;
        g += '<i class="' + (s === today() ? 'td ' : '') + (hol || !(d.getDay() % 6) ? 'r' : '') + '"><q' + (bg ? ' style="background:' + bg + '"' : '') + '>' + d.getDate() + '</q>' + (on ? '<s class="ytr' + (l ? ' ytl' : '') + (r ? ' ytg' : '') + '"></s>' : '') + (ev[s] ? '<u></u>' : '') + '</i>';
      }
      o += '<div class="ym" role="button" tabindex="0" data-a="month:' + y + '-' + p2(m + 1) + '"><h4>' + monthOnly(m) + '</h4><div class="ywd">' + wd + '</div><div>' + g + '</div></div>';
    }
    return o + '</div>';
  }

  window.DK = {
    T: T, ic: ic, $: $, V: V, H: H, A: {}, p2: p2, ymd: ymd, dt: dt, add: add, gap: gap, today: today, now: now, dm: dm, dow: dow, longDay: longDay, monthOnly: monthOnly, monthName: monthName, range: range, nday: nday, left: left, none: none, color: color, ini: ini, comp: comp, clockAt: clockAt,
    events: events, onDay: onDay, isMeet: isMeet, over: over, upcoming: upcoming, trips: trips, nextTrip: nextTrip, notes: notes, noteDone: noteDone, moveNotes: moveNotes, noteOf: noteOf, putNote: putNote, newNote: newNote, delNote: delNote, noteHTML: noteHTML, followHTML: followHTML, contactBtns: contactBtns, TBS: TBS,
    layers: layers, layerBar: layerBar, info: info, weekStart: weekStart, weeksIn: weeksIn, monthGrid: monthGrid, hourGrid: hourGrid, yearGrid: yearGrid,
    quietly: function (f) { hush = true; try { f(); } finally { hush = false; } }, hushed: function () { return hush; }
  };
})();
