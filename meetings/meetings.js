/* SalesHub — sự kiện có gắn khách ("buổi gặp"): ghi chú, MOM, follow-up, gắn vào chuyến công tác.
 * Dữ liệu nằm ở 2 nơi có sẵn: sự kiện của Lịch (calData.events) và mục lịch trình của Công tác (sh.trips.v1 items).
 * Trường dùng chung cho cả hai: contactIds[], firstIds[] (khách gặp lần đầu), note, mom, followUp, followDone, fuGcalId.
 * Sự kiện của Lịch có thêm tripId. MOM và ghi chú KHÔNG được gửi cho Gemini hay Google Calendar. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var esc = SH.esc, FU = 'saleshub.fuGcal';
  var WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayOf(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function addD(s, n) { var d = dayOf(s); d.setDate(d.getDate() + n); return ymd(d); }
  function dm(s) { return s.slice(8) + '/' + s.slice(5, 7); }
  function full(s) { return WD[dayOf(s).getDay()] + ' ' + dm(s) + '/' + s.slice(0, 4); }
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
    if (e.mom) h += '<span class="mt-b mom">MOM</span>';
    if (e.followUp && !e.followDone) h += '<span class="mt-b fu">🔔 ' + dm(e.followUp) + '</span>';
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
    return '<span class="mt-chip" data-c="' + esc(c.id) + '"><i>' + esc(n.charAt(0)) + '</i><span>' + esc(n) + (x && company(c) && company(c) !== n ? ' · ' + esc(company(c)) : '') + '</span>' + (x ? '<button type="button" data-rmc="' + esc(c.id) + '" aria-label="Bỏ">✕</button>' : '') + '</span>';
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

  /* Khối khách + ghi chú + MOM + follow-up, dùng cho cả sự kiện của Lịch và mục lịch trình của chuyến */
  function extra(el, e, opt) {
    opt = opt || {};
    var ids = (e.contactIds || []).slice();
    el.innerHTML = '<div class="mt-chips"></div><div class="mt-slot"></div>' +
      '<label class="mt-lb">Ghi chú riêng<textarea class="mt-in mt-grow" data-f="note" rows="1">' + esc(e.note || '') + '</textarea></label>' +
      '<div class="mt-lb mt-hd2"><span>MOM</span><button type="button" class="mt-sm" data-paste>📋 Dán</button></div><textarea class="mt-in mt-grow" data-f="mom" rows="2" aria-label="MOM">' + esc(e.mom || '') + '</textarea>' +
      '<label class="mt-fu"><span>🔔 Follow-up</span><input class="mt-in" type="date" data-f="followUp" value="' + esc(e.followUp || '') + '"></label>';
    var chips = el.querySelector('.mt-chips');
    function drawChips() {
      chips.innerHTML = ids.map(function (i) { var c = SH.contactStore.byId(i); return c ? chip(c, true) : ''; }).join('') + '<button type="button" class="mt-chip add">＋ Khách</button>';
    }
    chips.onclick = function (ev) {
      ev.preventDefault();
      var r = ev.target.closest('[data-rmc]');
      if (r) { ids = ids.filter(function (i) { return i !== r.dataset.rmc; }); drawChips(); }
      else if (ev.target.closest('.add')) pickContacts(ids, function (l) { ids = l; drawChips(); });
    };
    el.querySelector('[data-paste]').onclick = function () {
      var m = el.querySelector('[data-f=mom]');
      (navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject()).then(function (t) { if (t) m.value = m.value.trim() ? m.value + '\n\n' + t : t; })
        .catch(function () { m.focus(); SH.toast('Chưa dán được, giữ vào ô MOM rồi chọn Dán'); });
    };
    drawChips();
    function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
    function fit() { el.querySelectorAll('textarea.mt-grow').forEach(grow); }
    el.querySelectorAll('textarea.mt-grow').forEach(function (t) { t.addEventListener('input', function () { grow(t); }); });
    requestAnimationFrame(fit); setTimeout(fit, 300);
    return {
      slot: el.querySelector('.mt-slot'),
      write: function (o) {
        var g = function (k) { return el.querySelector('[data-f=' + k + ']').value; };
        o.contactIds = ids.slice(); o.firstIds = (o.firstIds || []).filter(function (i) { return ids.indexOf(i) >= 0; });
        o.note = g('note').trim(); o.mom = g('mom').trim();
        var f = g('followUp'); if (f !== (o.followUp || '')) o.followDone = false;
        o.followUp = f;
      }
    };
  }

  /* ---------- form sự kiện của Lịch ---------- */
  function form(el, e) {
    var tripId = trip(e.tripId) ? e.tripId : '';
    el.innerHTML = '<input class="mt-in" data-e="title" placeholder="Tên sự kiện" value="' + esc(e.title || '') + '">' +
      '<div class="mt-when"><input class="mt-in" type="date" data-e="date" aria-label="Ngày" value="' + esc(e.date) + '"><input class="mt-in" type="time" data-e="start" aria-label="Bắt đầu" value="' + esc(e.start == null ? '09:00' : e.start) + '"><input class="mt-in" type="time" data-e="end" aria-label="Kết thúc" value="' + esc(e.end == null ? '10:00' : e.end) + '"></div>' +
      '<input class="mt-in" data-e="loc" placeholder="Địa điểm" value="' + esc(e.loc || '') + '"><div class="mt-ex"></div>' +
      '<label class="mt-g"><input type="checkbox" data-e="g"' + (e.gcalId ? ' checked disabled' : '') + '> Google Calendar</label>';
    var q = function (k) { return el.querySelector('[data-e=' + k + ']'); };
    var x = extra(el.querySelector('.mt-ex'), e);
    function drawTrip() {
      var d = q('date').value, l = tripId ? [trip(tripId)] : trips().filter(function (t) { return d && d >= t.start && d <= t.end; });
      x.slot.innerHTML = l.map(function (t) {
        return '<div class="mt-sug' + (tripId ? ' on' : '') + '"><i>✈</i><span><b>' + esc(t.name) + '</b><small>' + dm(t.start) + ' – ' + dm(t.end) + '</small></span><button type="button" class="' + (tripId ? 'mt-sm' : 'btn3d sm') + '" data-t="' + esc(t.id) + '">' + (tripId ? 'Bỏ gắn' : 'Gắn vào chuyến này') + '</button></div>';
      }).join('');
    }
    x.slot.onclick = function (ev) { var b = ev.target.closest('[data-t]'); if (b) { tripId = tripId ? '' : b.dataset.t; drawTrip(); } };
    q('date').addEventListener('change', drawTrip); drawTrip();
    return {
      save: function () {
        var title = q('title').value.trim(), d = q('date').value;
        if (!title) { SH.toast('Nhập tên sự kiện'); return false; }
        if (!d) { SH.toast('Chọn ngày'); return false; }
        if (q('start').value && q('end').value && q('end').value < q('start').value) { SH.toast('Giờ kết thúc phải sau giờ bắt đầu'); return false; }
        var old = { followUp: e.followUp || '' };
        e.title = title; e.date = d; e.start = q('start').value; e.end = q('end').value; e.loc = q('loc').value.trim(); e.tripId = tripId;
        x.write(e);
        if (!e.id) { e.id = uid(); cal().events.push(e); }
        changed();
        var toG = q('g').checked;
        (toG ? SH.gcal.upsertEvent(e).then(function (id) { e.gcalId = id; changed(); SH.toast('Đã lưu vào Google Calendar'); })
          .catch(function (er) { SH.toast('Chưa thêm được vào Google Calendar: ' + er.message); }) : Promise.resolve()).then(function () { followSync(e, old); });
        return true;
      }
    };
  }
  function edit(e, after) {
    if (e.id && isItem(e)) return SH.trips.editItem(e.id);
    var s = SH.sheet('<h2>' + (e.id ? 'Sửa sự kiện' : 'Thêm sự kiện') + '</h2><div class="mt-form"></div><button type="button" class="btnp mt-save" data-ok>Lưu</button>' + (e.id ? '<button type="button" class="mt-del" data-del>Xóa sự kiện</button>' : ''));
    var f = form(s.querySelector('.mt-form'), e);
    s.querySelector('[data-ok]').onclick = function () { if (f.save()) { s.close(); if (after) after(e); } };
    var d = s.querySelector('[data-del]');
    if (d) d.onclick = function () { if (!confirm('Xóa sự kiện này?')) return; remove(e); s.close(); if (after) after(null); };
  }
  function remove(e) {
    followClear(e);
    cal().events = cal().events.filter(function (x) { return x.id !== e.id; }); changed();
  }

  /* ---------- chi tiết một buổi gặp ---------- */
  function open(id) {
    var e = find(id); if (!e) return;
    var it = isItem(e), t = trip(e.tripId);
    var s = SH.sheet('<h2 class="mt-h">' + esc(e.title) + '</h2><div class="mt-sub">' + esc(join([full(e.date), times(e), e.loc])) + '</div>' +
      '<div class="mt-chips">' + people(e).map(function (c) { return chip(c); }).join('') + (t ? '<span class="mt-chip trip" data-trip>✈ ' + esc(t.name) + '</span>' : '') + '</div>' +
      (e.note ? '<div class="mt-card"><div class="mt-lb">Ghi chú riêng</div><div class="mt-txt">' + esc(e.note) + '</div></div>' : '') +
      (e.mom ? '<div class="mt-card"><div class="mt-hd"><span class="mt-lb">MOM</span><button type="button" class="mt-sm" data-copy>⧉ Chép</button></div><div class="mt-txt">' + esc(e.mom) + '</div></div>' : '') +
      (e.followUp ? '<div class="mt-card mt-hd"><b>🔔 Follow-up</b><b class="mt-due">' + (e.followDone ? '✓ ' : '') + full(e.followUp) + '</b></div>' : '') +
      '<div class="mt-two"><button type="button" class="ct-ghost" data-edit>Sửa</button><button type="button" class="ct-ghost" data-go>' + (it ? 'Mở chuyến' : 'Mở trong Lịch') + '</button></div>');
    s.addEventListener('click', function (ev) {
      var x = ev.target, c = x.closest('[data-c]');
      if (c) { closeAll(); SH.show('contacts'); SH.contacts.open(c.dataset.c); }
      else if (x.closest('[data-copy]')) (navigator.clipboard ? navigator.clipboard.writeText(e.mom) : Promise.reject()).then(function () { SH.toast('Đã chép MOM'); }).catch(function () { SH.toast('Không chép được'); });
      else if (x.closest('[data-edit]')) { if (it) { closeAll(); SH.trips.editItem(e.id); } else { s.close(); edit(e, function (n) { if (n) open(n.id); }); } }
      else if (x.closest('[data-trip]') || (it && x.closest('[data-go]'))) { closeAll(); SH.trips.open(e.tripId); }
      else if (x.closest('[data-go]')) { closeAll(); SH.show('calendar'); SH.calendar.goTo(e.date); }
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
        return '<button type="button" class="mt-row" data-ev="' + esc(e.id) + '"><span class="mt-ck' + (on[e.id] ? ' on' : '') + '"></span><span class="mt-tx"><b>' + esc(e.title) + '</b><small>' + esc(join([WD[dayOf(e.date).getDay()] + ' ' + dm(e.date), e.start, names(e)])) + '</small></span><span class="mt-ic">' + icon(e) + '</span></button>';
      }).join('') + '</div>';
    }
    var s = SH.sheet('<h2>Gắn sự kiện</h2><div class="mt-sub c">' + dm(t.start) + ' – ' + dm(t.end) + '</div>' + (inR.length ? rows(inR) : '') +
      (out.length ? '<div class="mt-lb">Ngoài khoảng ngày</div>' + rows(out) : '') + (l.length ? '<div class="mt-foot"><button type="button" class="btnp" data-ok></button></div>' : '<div class="mt-none">Chưa có sự kiện nào quanh chuyến này</div>'));
    var ok = s.querySelector('[data-ok]'); if (!ok) return;
    function label() { var n = l.filter(function (e) { return on[e.id]; }).length; ok.textContent = n ? 'Gắn ' + n + ' sự kiện' : 'Lưu'; }
    s.addEventListener('click', function (ev) {
      var r = ev.target.closest('[data-ev]'); if (!r) return;
      on[r.dataset.ev] = !on[r.dataset.ev]; r.querySelector('.mt-ck').classList.toggle('on', on[r.dataset.ev]); label();
    });
    ok.onclick = function () { l.forEach(function (e) { if (on[e.id]) e.tripId = t.id; else if (e.tripId === t.id) e.tripId = ''; }); s.close(); changed(); };
    label();
  }

  /* ---------- follow-up ---------- */
  function follows() { return evs().concat(tripItems()).filter(function (e) { return e.followUp && !e.followDone; }).sort(function (a, b) { return a.followUp < b.followUp ? -1 : 1; }); }
  function gOn() { return localStorage.getItem(FU) === '1'; }
  function pushFollow(e) {
    var p = people(e)[0];
    return SH.gcal.upsertEvent({ title: 'Follow-up: ' + join([p && SH.contactName(p), e.title]), date: e.followUp, start: '08:30', end: '09:00', gcalId: e.fuGcalId, remind: true })
      .then(function (id) { e.fuGcalId = id; });
  }
  function followClear(e) {
    if (!e.fuGcalId) return;
    var id = e.fuGcalId; e.fuGcalId = '';
    SH.gcal.remove(id).catch(function (er) { SH.toast('Chưa xóa được nhắc trên Google Calendar: ' + er.message); });
  }
  // Gọi sau khi lưu: ngày follow-up đổi thì cập nhật nhắc trên Google Calendar (nếu đang bật)
  function followSync(e, old) {
    if ((e.followUp || '') === ((old && old.followUp) || '')) return;
    if (!e.followUp) { followClear(e); changed(); }
    else if (gOn()) pushFollow(e).then(changed).catch(function (er) { SH.toast('Chưa tạo được nhắc trên Google Calendar: ' + er.message); });
  }
  function drawFollow(top, bottom) {
    var all = follows(), now = ymd(new Date()), lim = addD(now, 7), l = all.filter(function (e) { return e.followUp <= lim; });
    top.innerHTML = l.length ? '<div class="mt-fbox"><div class="mt-hd"><b>🔔 Follow-up</b><em>' + l.length + '</em></div>' + l.map(function (e) {
      var p = people(e)[0];
      return '<div class="mt-row" data-ev="' + esc(e.id) + '">' + dateBox(e.followUp, e.followUp < now ? 'late' : 'fu') + '<span class="mt-tx"><b>' + esc(p ? join([SH.contactName(p), company(p) !== SH.contactName(p) && company(p)]) : e.title) + '</b><small>' + esc(join([p && e.title, dm(e.date)])) + '</small></span><button type="button" class="mt-sm" data-done>Xong</button></div>';
    }).join('') + '</div>' : '';
    bottom.innerHTML = all.length ? '<div class="mt-gc"><span>📅</span><div><b>Google Calendar</b><small>Follow-up · 08:30</small></div><button type="button" class="mt-sw' + (gOn() ? ' on' : '') + '" role="switch" aria-checked="' + gOn() + '" aria-label="Google Calendar"></button></div>' : '';
    top.onclick = function (ev) {
      var r = ev.target.closest('[data-ev]'); if (!r) return;
      if (!ev.target.closest('[data-done]')) return open(r.dataset.ev);
      var e = find(r.dataset.ev); e.followDone = true; followClear(e); changed();
    };
    bottom.onclick = function (ev) {
      if (!ev.target.closest('.mt-sw')) return;
      if (gOn()) { localStorage.removeItem(FU); follows().forEach(followClear); return changed(); }
      SH.token().then(function () {
        localStorage.setItem(FU, '1');
        return follows().filter(function (e) { return e.followUp >= now; }).reduce(function (p, e) { return p.then(function () { return pushFollow(e); }); }, Promise.resolve());
      }).then(function () { changed(); SH.toast('Đã bật nhắc trên Google Calendar'); })
        .catch(function (er) { changed(); SH.toast('Google Calendar: ' + er.message); });
    };
  }

  SH.meet = { find: find, forContact: forContact, ofTrip: ofTrip, loose: loose, nearest: nearest, attach: attach, people: people, names: names, icon: icon, badges: badges, rowHTML: rowHTML, dateBox: dateBox, extra: extra, form: form, edit: edit, remove: remove, open: open, linkSheet: linkSheet, follows: follows, followSync: followSync, followClear: followClear, drawFollow: drawFollow, today: function () { return ymd(new Date()); } };
})();
