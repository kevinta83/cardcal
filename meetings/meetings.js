/* MeishiDesk — sự kiện có gắn khách ("buổi gặp"): ghi chú, MOM, gắn vào chuyến công tác.
 * Dữ liệu nằm ở 2 nơi có sẵn: sự kiện của Lịch (calData.events) và mục lịch trình của Công tác (sh.trips.v1 items).
 * Trường dùng chung cho cả hai: contactIds[], firstIds[] (khách gặp lần đầu), note, mom, fuGcalId (nhắc cũ).
 * Sự kiện của Lịch có thêm tripId. MOM và ghi chú KHÔNG được gửi cho Gemini hay Google Calendar. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var esc = SH.esc;
  var WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayOf(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function addD(s, n) { var d = dayOf(s); d.setDate(d.getDate() + n); return ymd(d); }
  var WDS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ja: ['日', '月', '火', '水', '木', '金', '土'] }, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function wd(s) { return (WDS[SH.lang()] || WD)[dayOf(s).getDay()]; }
  function dm(s) { var l = SH.lang(); return l === 'en' ? +s.slice(8) + ' ' + MON[s.slice(5, 7) - 1] : l === 'ja' ? +s.slice(5, 7) + '/' + +s.slice(8) : s.slice(8) + '/' + s.slice(5, 7); }
  function full(s) { var l = SH.lang(); return l === 'ja' ? s.slice(0, 4) + '/' + dm(s) + '(' + wd(s) + ')' : l === 'en' ? wd(s) + ' ' + dm(s) + ' ' + s.slice(0, 4) : wd(s) + ' ' + dm(s) + '/' + s.slice(0, 4); }
  function times(e) { return e.start ? e.start + (e.end ? '–' + e.end : '') : ''; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function join(a) { return a.filter(Boolean).join(' · '); }

  /* ---------- đọc / ghi ---------- */
  function cal() { return SH.calendar.state.data; }
  function evs() { return SH.calendar ? cal().events : []; }
  function tripItems() { return SH.trips && SH.trips.allItems ? SH.trips.allItems() : []; }
  function trips() { return SH.trips && SH.trips.list ? SH.trips.list() : []; }
  function trip(id) { return id ? trips().filter(function (t) { return t.id === id; })[0] : null; }
  function isItem(e) { return tripItems().indexOf(e) >= 0; }
  function find(id) { return evs().concat(tripItems()).filter(function (e) { return e.id === id; })[0]; }
  function people(e) { return (e.contactIds || []).map(function (i) { return SH.contactStore.byId(i); }).filter(Boolean); }
  function names(e) { return people(e).map(SH.contactName).join(', '); }
  function company(c) { var o = c.company || {}; return o.en || o.vi || o.ja || ''; }
  function icon(e) { return people(e).length || e.kind === 'meet' ? '🤝' : '📌'; }
  function byTime(a, b) { return (a.date + (a.start || '')) < (b.date + (b.start || '')) ? -1 : 1; }
  function changed() {
    if (SH.calendar) { SH.calendar.save(); if (SH.currentView && SH.currentView() === 'calendar') SH.calendar.render(); }
    if (SH.trips && SH.trips.touch) SH.trips.touch();
    document.dispatchEvent(new CustomEvent('sh:meet'));
  }
  function forContact(id) {
    return evs().concat(tripItems()).filter(function (e) { return (e.contactIds || []).indexOf(id) >= 0; }).sort(byTime).reverse();
  }
  function ofTrip(id) { return evs().filter(function (e) { return e.tripId === id; }).sort(byTime); }
  // Sự kiện trùng ngày của chuyến mà chưa thuộc chuyến nào
  function loose(t) { return evs().filter(function (e) { return !trip(e.tripId) && e.date >= t.start && e.date <= t.end; }); }
  // Sự kiện gần thời điểm hiện tại nhất đứng đầu
  function nearest() {
    var now = Date.now();
    function gap(e) {
      var a = new Date(e.date + 'T' + (e.start || '12:00')).getTime(), b = e.end ? new Date(e.date + 'T' + e.end).getTime() : a;
      return now < a ? a - now : now > b ? now - b : 0;
    }
    return evs().concat(tripItems().filter(function (i) { return i.kind === 'meet'; })).map(function (e) { return { e: e, g: gap(e) }; })
      .sort(function (x, y) { return x.g - y.g; }).slice(0, 20).map(function (x) { return x.e; });
  }
  function attach(id, cid, first) {
    var e = find(id); if (!e) return;
    e.contactIds = e.contactIds || []; if (e.contactIds.indexOf(cid) < 0) e.contactIds.push(cid);
    e.firstIds = (e.firstIds || []).filter(function (x) { return x !== cid; }); if (first) e.firstIds.push(cid);
    changed();
  }

  /* ---------- mảnh giao diện dùng lại ---------- */
  function badges(e, o) {
    o = o || {}; var h = '', t = trip(e.tripId), f = e.firstIds || [];
    if (e.mom) h += '<span class="mt-b mom">' + T('MOM', 'Meeting notes', '議事録') + '</span>';
    if (o.cid ? f.indexOf(o.cid) >= 0 : f.length) h += '<span class="mt-b first">' + T('Lần đầu', 'First', '初回') + '</span>';
    if (t && !o.noTrip) h += '<span class="mt-b trip">✈ ' + esc(t.name) + '</span>';
    return h;
  }
  function dateBox(s, cls) { return '<span class="mt-dt ' + (cls || '') + '"><b>' + s.slice(8) + '</b><small>T' + (+s.slice(5, 7)) + '</small></span>'; }
  function rowHTML(e, o) {
    var b = badges(e, o);
    return '<button type="button" class="mt-row" data-ev="' + esc(e.id) + '">' + dateBox(e.date) + '<span class="mt-tx"><b>' + esc(e.title) + '</b><small>' + esc(join([e.start, e.loc])) + '</small>' + (b ? '<span class="mt-bs">' + b + '</span>' : '') + '</span><span class="mt-ch">›</span></button>';
  }
  function chip(c, x) {
    var n = SH.contactName(c);
    return '<span class="mt-chip" data-c="' + esc(c.id) + '"><i>' + esc(n.charAt(0)) + '</i><span>' + esc(n) + (x && company(c) && company(c) !== n ? ' · ' + esc(company(c)) : '') + '</span>' + (x ? '<button type="button" data-rmc="' + esc(c.id) + '" aria-label="' + T('Bỏ', 'Remove', '外す') + '">✕</button>' : '') + '</span>';
  }

  /* ---------- chọn khách ---------- */
  function pickContacts(sel, cb) {
    var on = sel.slice();
    var s = SH.sheet('<h2>' + T('Chọn khách', 'Choose contacts', '連絡先を選択') + '</h2><input class="mt-in" type="search" autocomplete="off" aria-label="' + SH.t('search') + '"><div class="mt-list"></div><div class="mt-foot"><button type="button" class="btnp" data-ok>' + T('Xong', 'Done', '完了') + '</button></div>', { full: true });
    var q = s.querySelector('input'), box = s.querySelector('.mt-list');
    function draw() {
      var l = SH.contactStore.all().filter(function (c) { return !q.value.trim() || SH.match(q.value.trim(), [c.name, c.company].reduce(function (a, o) { return a.concat(o ? [o.en, o.ja, o.vi] : []); }, [])); })
        .sort(function (a, b) { return SH.contactName(a).localeCompare(SH.contactName(b), 'vi'); });
      box.innerHTML = l.map(function (c) {
        return '<button type="button" class="mt-row" data-c="' + esc(c.id) + '"><span class="mt-ck' + (on.indexOf(c.id) >= 0 ? ' on' : '') + '"></span><span class="mt-tx"><b>' + esc(SH.contactName(c)) + '</b><small>' + esc(company(c)) + '</small></span></button>';
      }).join('') || '<div class="mt-none">' + T('Chưa có khách nào', 'No contacts', '連絡先がありません') + '</div>';
    }
    q.addEventListener('input', draw);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return;
      var i = on.indexOf(b.dataset.c); if (i >= 0) on.splice(i, 1); else on.push(b.dataset.c);
      b.querySelector('.mt-ck').classList.toggle('on', i < 0);
    });
    s.querySelector('[data-ok]').onclick = function () { s.close(); cb(on); };
    draw();
  }

  function svg(p) { return '<svg viewBox="0 0 24 24">' + p + '</svg>'; }
  var IC = {
    ct: svg('<circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 12-4.9M18 14v6M15 17h6"/>'),
    mom: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
    fu: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>'),
    g: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>'),
    paste: svg('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4a3 3 0 0 1 6 0v2H9zM12 10v7M9 14l3 3 3-3"/>')
  };
  // Cửa sổ nhập MOM: chữ gõ tới đâu giữ tới đó, đóng cửa sổ không mất
  function momSheet(v, cb) {
    var s = SH.sheet('<div class="mt-mh"><h2>' + T('MOM', 'Meeting notes', '議事録') + '</h2><button type="button" class="mt-pst" data-paste aria-label="' + T('Dán', 'Paste', '貼り付け') + '">' + IC.paste + '</button></div><textarea class="mt-in" rows="9" aria-label="' + T('MOM', 'Meeting notes', '議事録') + '">' + esc(v) + '</textarea><button type="button" class="btnp mt-save" data-ok>' + T('Xong', 'Done', '完了') + '</button>');
    var m = s.querySelector('textarea');
    m.oninput = function () { cb(m.value); };
    s.querySelector('[data-ok]').onclick = function () { s.close(); };
    s.querySelector('[data-paste]').onclick = function () {
      (navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject()).then(function (t) { if (t) { m.value = m.value.trim() ? m.value + '\n\n' + t : t; cb(m.value); } })
        .catch(function () { m.focus(); SH.toast(T('Chưa dán được, giữ vào ô MOM rồi chọn Dán', 'Couldn’t paste. Hold the box and choose Paste', '貼り付けできません。入力欄を長押しして貼り付けてください')); });
    };
  }

  /* Khối khách + ghi chú + MOM, dùng cho cả sự kiện của Lịch và mục lịch trình của chuyến */
  function extra(el, e, opt) {
    opt = opt || {};
    var ids = (e.contactIds || []).slice();
    var mom = e.mom || '', g = !!opt.gcal;
    el.innerHTML = '<div class="mt-chips"></div><div class="mt-slot"></div>' +
      '<label class="mt-lb">' + T('Ghi chú riêng', 'Private note', '自分用メモ') + '<textarea class="mt-in mt-grow mt-note" data-f="note" rows="1">' + esc(e.note || '') + '</textarea></label>' +
      '<div class="mt-acts"><button type="button" data-x="ct">' + IC.ct + '<span>' + T('Gắn liên hệ', 'Contacts', '連絡先') + '</span></button><button type="button" data-x="mom">' + IC.mom + '<span></span></button>' +
      '<button type="button" data-x="g" role="switch"' + (opt.gcalLock ? ' disabled' : '') + '><b class="gi">' + IC.g + '</b><span class="two">Google <br>Calendar</span><i class="mt-ms"></i></button></div>';
    var chips = el.querySelector('.mt-chips');
    function act(k) { return el.querySelector('[data-x=' + k + ']'); }
    function drawActs() {
      act('mom').classList.toggle('on', !!mom.trim()); act('mom').querySelector('span').textContent = mom.trim() ? T('MOM ✓', 'Notes ✓', '議事録 ✓') : T('Chèn MOM', 'Notes', '議事録');
      act('g').classList.toggle('on', g); act('g').setAttribute('aria-checked', g);
    }
    function drawChips() {
      chips.innerHTML = ids.map(function (i) { var c = SH.contactStore.byId(i); return c ? chip(c, true) : ''; }).join(''); chips.hidden = !chips.innerHTML;
    }
    chips.onclick = function (ev) {
      ev.preventDefault();
      var r = ev.target.closest('[data-rmc]');
      if (r) { ids = ids.filter(function (i) { return i !== r.dataset.rmc; }); drawChips(); }
    };
    act('ct').onclick = function () { pickContacts(ids, function (l) { ids = l; drawChips(); }); };
    act('mom').onclick = function () { momSheet(mom, function (v) { mom = v; drawActs(); }); };
    act('g').onclick = function () { g = !g; drawActs(); if (opt.onGcal) opt.onGcal(g); };
    drawActs();
    drawChips();
    function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
    function fit() { el.querySelectorAll('textarea.mt-grow').forEach(grow); }
    el.querySelectorAll('textarea.mt-grow').forEach(function (t) { t.addEventListener('input', function () { grow(t); }); });
    requestAnimationFrame(fit); setTimeout(fit, 300);
    return {
      slot: el.querySelector('.mt-slot'),
      gcal: function () { return g; },
      setGcal: function (v) { g = v; drawActs(); },
      write: function (o) {
        var val = function (k) { return el.querySelector('[data-f=' + k + ']').value; };
        o.contactIds = ids.slice(); o.firstIds = (o.firstIds || []).filter(function (i) { return ids.indexOf(i) >= 0; });
        o.note = val('note').trim(); o.mom = mom.trim();
      }
    };
  }

  /* ---------- Báo trước: e.alarm = số phút trước giờ bắt đầu; -1 = không báo ---------- */
  var BELL = '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/></svg>';
  var UNITS0 = [{ m: 1, max: 59, vi: 'phút', en: 'min', ja: '分' }, { m: 60, max: 23, vi: 'giờ', en: 'hr', ja: '時間' }, { m: 1440, max: 28, vi: 'ngày', en: 'day', ja: '日' }];
  function splitAlarm(v) { var u = v % 1440 === 0 ? 2 : v % 60 === 0 ? 1 : 0; return { u: u, n: v / UNITS0[u].m }; }
  function alarmText(v, long) {
    if (v === undefined) return T('Mặc định Google', 'Google default', 'Googleの既定');
    if (v < 0) return T('Không báo', 'None', '通知なし');
    if (v === 0) return T('Đúng giờ', 'At start time', '開始時');
    var a = splitAlarm(v), U = UNITS0[a.u], t = T(a.n + ' ' + U.vi, a.n + ' ' + U.en + (U.en === 'day' && a.n > 1 ? 's' : ''), a.n + U.ja);
    return long ? T(t + ' trước', t + ' before', t + '前') : t;
  }
  // Báo trước cho sinh nhật: tính theo ngày và tuần, báo lúc 9:00 sáng
  var DUNITS = [{ m: 1440, max: 28, vi: 'ngày', en: 'day', ja: '日' }, { m: 10080, max: 4, vi: 'tuần', en: 'week', ja: '週間' }];
  function dayText(v, long) {
    if (v < 0) return T('Không báo', 'None', '通知なし');
    if (v === 0) return T('Đúng ngày', 'On the day', '当日');
    var U = DUNITS[v % 10080 === 0 ? 1 : 0], n = v / U.m, t = T(n + ' ' + U.vi, n + ' ' + U.en + (n > 1 ? 's' : ''), n + U.ja);
    return long ? T(t + ' trước', t + ' before', t + '前') : t;
  }
  function alarmWheel(v, cb, day) {
    var UNITS = day ? DUNITS : UNITS0;
    var a = day ? (v > 0 ? { u: v % 10080 === 0 ? 1 : 0, n: v / (v % 10080 === 0 ? 10080 : 1440) } : { u: 0, n: 3 }) : v > 0 ? splitAlarm(v) : { u: 1, n: 1 };
    var w = document.createElement('div'); w.className = 'mt-wh';
    w.innerHTML = '<div class="mt-whbg"></div><div class="mt-whbox"><b>' + T('Báo trước bao lâu', 'Remind me', '通知のタイミング') + '</b><div class="mt-whcols"><i class="mt-band"></i><div class="mt-col" data-c="n"></div><div class="mt-col" data-c="u"></div></div><div class="mt-whacts"><button type="button" data-no>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button type="button" class="ok" data-yes>' + T('Xong', 'Done', '完了') + '</button></div></div>';
    document.body.appendChild(w);
    var cn = w.querySelector('[data-c=n]'), cu = w.querySelector('[data-c=u]');
    function idx(c) { return Math.max(0, Math.min(c.children.length - 1, Math.round(c.scrollTop / 36))); }
    function mark(c) { var k = idx(c); Array.prototype.forEach.call(c.children, function (x, i) { x.classList.toggle('c', i === k); }); return k; }
    function fill(c, list, sel) { c.innerHTML = list.map(function (x) { return '<div>' + x + '</div>'; }).join(''); c.scrollTop = sel * 36; mark(c); }
    function nums(u, n) { fill(cn, Array.apply(null, Array(UNITS[u].max)).map(function (_, i) { return i + 1; }), Math.min(n, UNITS[u].max) - 1); }
    var unit = a.u, tm;
    fill(cu, UNITS.map(function (U) { return T(U.vi, U.en, U.ja); }), unit); nums(unit, a.n);
    cn.addEventListener('scroll', function () { mark(cn); });
    cu.addEventListener('scroll', function () {
      var k = mark(cu); clearTimeout(tm);
      tm = setTimeout(function () { if (k !== unit) { var n = idx(cn) + 1; unit = k; nums(unit, n); } }, 120);
    });
    w.querySelector('.mt-whbg').onclick = w.querySelector('[data-no]').onclick = function () { w.remove(); };
    w.querySelector('[data-yes]').onclick = function () { var u = idx(cu), n = Math.min(idx(cn) + 1, UNITS[u].max); w.remove(); cb(n * UNITS[u].m); };
  }
  function alarmRow(el, init, cb, day) {
    var v = init, text = day ? dayText : alarmText, opts = day ? [-1, 0, 1440, 10080] : [-1, 0, 30, 1440];
    el.classList.add('mt-alw');
    el.innerHTML = '<button type="button" class="mt-in mt-al"><span>' + BELL + T('Báo trước', 'Reminder', '通知') + '</span><em></em></button>';
    var btn = el.firstChild, em = btn.querySelector('em');
    function draw() { em.textContent = text(v) + ' ▾'; }
    function set(x) { v = x; draw(); cb(v); }
    btn.onclick = function () {
      var old = el.querySelector('.mt-dd'); if (old) { old.remove(); return; }
      var custom = v > 0 && opts.indexOf(v) < 0;
      var dd = document.createElement('div'); dd.className = 'mt-dd';
      dd.innerHTML = opts.concat('x').map(function (o) {
        var on = o === 'x' ? custom : o === v;
        return '<button type="button" data-v="' + o + '" class="' + (on ? 'on' : '') + '"><span>' + (o === 'x' ? T('Tuỳ chọn…', 'Custom…', 'カスタム…') : text(o, true)) + '</span>' + (on ? '<span>✓</span>' : '') + '</button>';
      }).join('');
      dd.onclick = function (ev) {
        var b = ev.target.closest('[data-v]'); if (!b) return; ev.stopPropagation(); dd.remove();
        if (b.dataset.v === 'x') alarmWheel(v, set, day); else set(+b.dataset.v);
      };
      el.appendChild(dd);
    };
    draw();
    return { get: function () { return v; }, set: function (x) { v = x; draw(); } };
  }

  /* ---------- form sự kiện của Lịch ---------- */
  function form(el, e) {
    var tripId = trip(e.tripId) ? e.tripId : '';
    el.innerHTML = '<input class="mt-in" data-e="title" placeholder="' + T('Tên sự kiện', 'Event name', '予定名') + '" value="' + esc(e.title || '') + '">' +
      '<div class="mt-when"><input class="mt-in" type="date" data-e="date" aria-label="' + T('Ngày', 'Date', '日付') + '" value="' + esc(e.date) + '"><input class="mt-in" type="time" data-e="start" aria-label="' + T('Bắt đầu', 'Start', '開始') + '" value="' + esc(e.start == null ? '09:00' : e.start) + '"><input class="mt-in" type="time" data-e="end" aria-label="' + T('Kết thúc', 'End', '終了') + '" value="' + esc(e.end == null ? '10:00' : e.end) + '"></div>' +
      '<input class="mt-in" data-e="loc" placeholder="' + T('Địa điểm', 'Location', '場所') + '" value="' + esc(e.loc || '') + '"><div class="mt-alw"></div><div class="mt-ex"></div>';
    var q = function (k) { return el.querySelector('[data-e=' + k + ']'); };
    var al;
    var x = extra(el.querySelector('.mt-ex'), e, { gcal: !!e.gcalId, gcalLock: !!e.gcalId, onGcal: function (on) { if (!on && al && al.get() >= 0) al.set(-1); } });
    // Sự kiện đã đẩy lên Google từ trước, chưa chọn mức nào: giữ nguyên lời nhắc của Google
    al = alarmRow(el.querySelector('.mt-alw'), typeof e.alarm === 'number' ? e.alarm : (e.gcalId ? undefined : -1), function (v) { if (v >= 0) x.setGcal(true); });
    function drawTrip() {
      var d = q('date').value, l = tripId ? [trip(tripId)] : trips().filter(function (t) { return d && d >= t.start && d <= t.end; });
      x.slot.innerHTML = l.map(function (t) {
        return '<div class="mt-sug' + (tripId ? ' on' : '') + '"><i>✈</i><span><b>' + esc(t.name) + '</b><small>' + dm(t.start) + ' – ' + dm(t.end) + '</small></span><button type="button" class="' + (tripId ? 'mt-sm' : 'btn3d sm') + '" data-t="' + esc(t.id) + '">' + (tripId ? T('Bỏ gắn', 'Unlink', '解除') : T('Gắn vào chuyến này', 'Add to this trip', 'この出張に追加')) + '</button></div>';
      }).join('');
    }
    x.slot.onclick = function (ev) { var b = ev.target.closest('[data-t]'); if (b) { tripId = tripId ? '' : b.dataset.t; drawTrip(); } };
    q('date').addEventListener('change', drawTrip); drawTrip();
    return {
      save: function () {
        var title = q('title').value.trim(), d = q('date').value;
        if (!title) { SH.toast(T('Nhập tên sự kiện', 'Enter an event name', '予定名を入力してください')); return false; }
        if (!d) { SH.toast(T('Chọn ngày', 'Choose a date', '日付を選んでください')); return false; }
        if (q('start').value && q('end').value && q('end').value < q('start').value) { SH.toast(T('Giờ kết thúc phải sau giờ bắt đầu', 'End time must be after start time', '終了時刻は開始時刻より後にしてください')); return false; }
        e.title = title; e.date = d; e.start = q('start').value; e.end = q('end').value; e.loc = q('loc').value.trim(); e.tripId = tripId;
        if (al.get() !== undefined) e.alarm = al.get();
        x.write(e);
        if (!e.id) { e.id = uid(); cal().events.push(e); }
        changed();
        var toG = x.gcal();
        (toG ? SH.gcal.upsertEvent(e).then(function (id) { e.gcalId = id; changed(); SH.toast(T('Đã lưu vào Google Calendar', 'Saved to Google Calendar', 'Googleカレンダーに保存しました')); })
          .catch(function (er) { SH.toast(T('Chưa thêm được vào Google Calendar: ', 'Couldn’t add to Google Calendar: ', 'Googleカレンダーに追加できませんでした：') + er.message); }) : Promise.resolve());
        return true;
      }
    };
  }
  function edit(e, after) {
    if (e.id && isItem(e)) return SH.trips.editItem(e.id);
    var s = SH.sheet('<h2>' + (e.id ? T('Sửa sự kiện', 'Edit event', '予定を編集') : T('Thêm sự kiện', 'Add event', '予定を追加')) + '</h2><div class="mt-form"></div><button type="button" class="btnp mt-save" data-ok>' + T('Lưu', 'Save', '保存') + '</button>' + (e.id ? '<button type="button" class="mt-del" data-del>' + T('Xóa sự kiện', 'Delete event', '予定を削除') + '</button>' : ''));
    var f = form(s.querySelector('.mt-form'), e);
    s.querySelector('[data-ok]').onclick = function () { if (f.save()) { s.close(); if (after) after(e); } };
    var d = s.querySelector('[data-del]');
    if (d) d.onclick = function () { if (!askDel(e)) return; remove(e); s.close(); if (after) after(null); };
  }
  function remove(e) {
    dropGoogle(e);
    cal().events = cal().events.filter(function (x) { return x.id !== e.id; }); changed();
  }

  /* ---------- chi tiết một buổi gặp ---------- */
  function open(id) {
    var e = find(id); if (!e) return;
    var it = isItem(e), t = trip(e.tripId);
    var s = SH.sheet('<button type="button" class="mt-x" data-xc aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button><h2 class="mt-h">' + esc(e.title) + '</h2><div class="mt-sub">' + esc(join([full(e.date), times(e), e.loc])) + '</div>' +
      '<div class="mt-chips">' + people(e).map(function (c) { return chip(c); }).join('') + (t ? '<span class="mt-chip trip" data-trip>✈ ' + esc(t.name) + '</span>' : '') + '</div>' +
      (e.note ? '<div class="mt-card"><div class="mt-lb">' + T('Ghi chú riêng', 'Private note', '自分用メモ') + '</div><div class="mt-txt">' + esc(e.note) + '</div></div>' : '') +
      (e.mom ? '<div class="mt-card"><div class="mt-hd"><span class="mt-lb">' + T('MOM', 'Meeting notes', '議事録') + '</span><button type="button" class="mt-sm" data-copy>' + T('⧉ Chép', '⧉ Copy', '⧉ コピー') + '</button></div><div class="mt-txt">' + esc(e.mom) + '</div></div>' : '') +
      '<div class="mt-two"><button type="button" class="ct-ghost" data-edit>' + T('Sửa', 'Edit', '編集') + '</button><button type="button" class="ct-ghost mt-danger" data-del>' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.addEventListener('click', function (ev) {
      var x = ev.target, c = x.closest('[data-c]');
      if (c) { closeAll(); SH.show('contacts'); SH.contacts.open(c.dataset.c); }
      else if (x.closest('[data-copy]')) (navigator.clipboard ? navigator.clipboard.writeText(e.mom) : Promise.reject()).then(function () { SH.toast(T('Đã chép MOM', 'Notes copied', '議事録をコピーしました')); }).catch(function () { SH.toast(T('Không chép được', 'Couldn’t copy', 'コピーできませんでした')); });
      else if (x.closest('[data-edit]')) { if (it) { closeAll(); SH.trips.editItem(e.id); } else { s.close(); edit(e, function (n) { if (n) open(n.id); }); } }
      else if (x.closest('[data-xc]')) s.close();
      else if (x.closest('[data-del]')) {
        // Mục của chuyến xoá ở cửa sổ sửa của Công tác; sự kiện Lịch xoá ngay tại đây
        if (it) { closeAll(); SH.trips.editItem(e.id); return; }
        if (!askDel(e)) return;
        remove(e); s.close();
      }
      else if (x.closest('[data-trip]')) { closeAll(); SH.trips.open(e.tripId); }
    });
  }
  function closeAll() { document.querySelectorAll('.sh-sheet').forEach(function (s) { if (s.close) s.close(); }); }

  /* ---------- gắn nhiều sự kiện vào chuyến ---------- */
  function linkSheet(t) {
    var a = addD(t.start, -14), b = addD(t.end, 14);
    var l = evs().filter(function (e) { return e.tripId === t.id || (!trip(e.tripId) && e.date >= a && e.date <= b); }).sort(byTime);
    var inR = l.filter(function (e) { return e.date >= t.start && e.date <= t.end; }), out = l.filter(function (e) { return inR.indexOf(e) < 0; });
    var on = {}; l.forEach(function (e) { on[e.id] = e.tripId === t.id || (inR.indexOf(e) >= 0 && people(e).length > 0); });
    function rows(x) {
      return '<div class="mt-list">' + x.map(function (e) {
        return '<button type="button" class="mt-row" data-ev="' + esc(e.id) + '"><span class="mt-ck' + (on[e.id] ? ' on' : '') + '"></span><span class="mt-tx"><b>' + esc(e.title) + '</b><small>' + esc(join([SH.lang() === 'ja' ? dm(e.date) + '(' + wd(e.date) + ')' : wd(e.date) + ' ' + dm(e.date), e.start, names(e)])) + '</small></span><span class="mt-ic">' + icon(e) + '</span></button>';
      }).join('') + '</div>';
    }
    var s = SH.sheet('<h2>' + T('Gắn sự kiện', 'Add events', '予定を追加') + '</h2><div class="mt-sub c">' + dm(t.start) + ' – ' + dm(t.end) + '</div>' + (inR.length ? rows(inR) : '') +
      (out.length ? '<div class="mt-lb">' + T('Ngoài khoảng ngày', 'Outside trip dates', '期間外') + '</div>' + rows(out) : '') + (l.length ? '<div class="mt-foot"><button type="button" class="btnp" data-ok></button></div>' : '<div class="mt-none">' + T('Chưa có sự kiện nào quanh chuyến này', 'No events around this trip', 'この出張の前後に予定はありません') + '</div>'));
    var ok = s.querySelector('[data-ok]'); if (!ok) return;
    function label() { var n = l.filter(function (e) { return on[e.id]; }).length; ok.textContent = n ? T('Gắn ' + n + ' sự kiện', 'Add ' + n + (n === 1 ? ' event' : ' events'), n + '件を追加') : T('Lưu', 'Save', '保存'); }
    s.addEventListener('click', function (ev) {
      var r = ev.target.closest('[data-ev]'); if (!r) return;
      on[r.dataset.ev] = !on[r.dataset.ev]; r.querySelector('.mt-ck').classList.toggle('on', on[r.dataset.ev]); label();
    });
    ok.onclick = function () { l.forEach(function (e) { if (on[e.id]) e.tripId = t.id; else if (e.tripId === t.id) e.tripId = ''; }); s.close(); changed(); };
    label();
  }

  /* Nhắc follow-up đã bỏ (23/12/2026): chỉ còn dọn nhắc cũ trên Google Calendar khi xoá mục */
  // Xóa mục trong app thì xóa luôn bản trên Google Calendar (và nhắc follow-up cũ nếu có)
  function askDel(e) { return confirm(T('Xóa sự kiện này?', 'Delete this event?', 'この予定を削除しますか？') + (e.gcalId ? '\n' + T('Bản trên Google Calendar cũng bị xóa.', 'It is also deleted from Google Calendar.', 'Googleカレンダーからも削除されます。') : '')); }
  function dropGoogle(e) {
    var ids = [e.gcalId, e.fuGcalId].filter(Boolean); if (!ids.length) return;
    SH.gcal.drop(ids);
  }

  SH.meet = { alarmRow: alarmRow, find: find, forContact: forContact, ofTrip: ofTrip, loose: loose, nearest: nearest, attach: attach, people: people, names: names, icon: icon, badges: badges, rowHTML: rowHTML, dateBox: dateBox, extra: extra, form: form, edit: edit, remove: remove, open: open, linkSheet: linkSheet, dropGoogle: dropGoogle, askDel: askDel, today: function () { return ymd(new Date()); } };
})();
