/* MeishiDesk — Công tác chung: hai người cùng sửa một lịch trình, thay đổi tự sang máy kia.
 * - Chỉ lịch trình (ngày, giờ, nơi) và chi phí khi bật. MOM, ghi chú riêng, khách hàng, file không bao giờ gửi (xem sharecore.js).
 * - Gửi qua hộp thư tạm của trạm Cloudflare: gói đã mã hoá bằng khoá chung của hai người, trạm không đọc được,
 *   người kia mở app là nhận dù mình đã đóng app. Nhận xong trạm xoá ngay; quá 14 ngày cũng xoá.
 * - Mỗi mục có giờ sửa cuối; sửa sau cùng thắng (link/merge.js). Lịch sử chỉnh sửa lưu trong máy.
 * Trạng thái mỗi chuyến chung nằm trong localStorage 'sh.share.v1': {sổ, bản chụp, lịch sử, đã gửi}. Chuyến có trường sh: {id, with, name, ex, inv}. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, M = window.SHMerge, C = window.SHShareCore;
  var KEY = 'sh.share.v1', INV = 'sh.share.inv';
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function esc(s) { return SH.esc(s); }
  function emit(n, d) { document.dispatchEvent(new CustomEvent(n, { detail: d })); }
  function all() { return SH.jget(KEY, {}); }
  function withL(sid, fn) { var a = all(), l = a[sid] || (a[sid] = { led: {}, snap: {}, sent: {}, hist: [], seen: 0 }), r = fn(l); try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { } return r; }
  function S() { return SH.trips && SH.trips.data ? SH.trips.data() : { trips: [], items: [], exps: [] }; }
  function trip(sid) { return S().trips.filter(function (t) { return t.sh && t.sh.id === sid; })[0]; }
  function tripById(id) { return S().trips.filter(function (t) { return t.id === id; })[0]; }
  function rid() { var u = crypto.getRandomValues(new Uint8Array(12)), s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function lead() { return !!(SH.link && SH.link._ && SH.link._.leader()); }
  function link(n, a, b) { return SH.link.act(n, a, b); }
  function peerOf(pub) { return (SH.link ? SH.link.peers() : []).filter(function (p) { return p.pub === pub; })[0]; }
  function pname(t) { var p = t.sh && peerOf(t.sh.with); return (p && (p.nick || p.name)) || (t.sh && t.sh.name) || '?'; }
  function curOf(t) { var s = S(); return C.cur(t, s.items.filter(function (i) { return i.tripId === t.id; }), s.exps.filter(function (e) { return e.tripId === t.id; }), t.sh.ex); }
  function touch() { SH.trips.touch(); emit('sh:share'); }

  /* ---------- dò thay đổi của mình và gửi ---------- */
  var busy = {}, scanT;
  function scanAll() { if (!lead() || !SH.trips) return; S().trips.filter(function (t) { return t.sh && t.sh.id; }).forEach(scanTrip); }
  function later() { clearTimeout(scanT); scanT = setTimeout(scanAll, 500); }
  // Gắn giờ sửa cho thay đổi của mình trước khi ghép bản của người kia, kẻo bản cũ hơn của họ đè mất chỗ vừa sửa
  function scanLocal(t) {
    var c = curOf(t), sid = t.sh.id, changed = false;
    withL(sid, function (l) {
      var first = !l.init, gone = {}; l.init = 1; if (!t.sh.ex) gone.x = 1; // tắt chi phí: quên đi, không gửi lệnh xoá sang máy kia
      var r = M.scan(l.led, c, Date.now(), { first: first, gone: gone, allowMass: true });
      r.changed.forEach(function (k) {
        var nw = l.led[k].d ? null : c[k], e = first ? null : C.describe(k, l.snap[k], nw);
        if (e) { e.t = l.led[k].u; e.w = 'me'; l.hist.push(e); }
        if (nw) l.snap[k] = nw; else delete l.snap[k];
      });
      if (!t.sh.ex) Object.keys(l.snap).forEach(function (k) { if (k.slice(0, 2) === 'x:') delete l.snap[k]; });
      l.hist = l.hist.slice(-100); changed = r.changed.length > 0;
    });
    if (changed) emit('sh:share');
  }
  function scanTrip(t) { scanLocal(t); send(t); }
  function me() { return SH.link ? SH.link.name() : ''; }
  // Gửi các mục chưa gửi. Chưa kết nối được thì thôi, lần dò sau gửi lại; gửi trùng không sao vì bên nhận ghép theo giờ sửa
  function send(t) {
    var sid = t.sh.id; if (busy[sid] || !SH.link) return;
    var c = curOf(t), keys = [], recs;
    withL(sid, function (l) { keys = Object.keys(l.led).filter(function (k) { return l.led[k].u > (l.sent[k] || 0) && (t.sh.ex || k.slice(0, 2) !== 'x:'); }); recs = M.pack(l.led, c, keys); });
    if (!recs || !recs.length) return;
    var inv = !!t.sh.inv, meta = inv ? { name: t.name, start: t.start, end: t.end, ex: t.sh.ex ? 1 : 0, from: me() } : {};
    var msgs = C.chunk(recs, 9000).map(function (r) { return Object.assign({ k: inv ? 'shinv' : 'sh', sid: sid, recs: r }, meta); });
    busy[sid] = 1;
    msgs.reduce(function (p, m) { return p.then(function () { return link('shareSend', t.sh.with, m); }); }, Promise.resolve()).then(function () {
      withL(sid, function (l) { recs.forEach(function (r) { l.sent[r.k] = Math.max(l.sent[r.k] || 0, r.u); }); });
    }).catch(function () { }).then(function () { delete busy[sid]; });
  }
  document.addEventListener('sh:tripsave', later);
  window.addEventListener('storage', function (e) { if (e.key === 'sh.trips.v1') later(); });
  setInterval(scanAll, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) later(); });
  setTimeout(scanAll, 4000);

  /* ---------- nhận từ người kia ---------- */
  function keyOk(k) { return typeof k === 'string'; }
  function applyKeys(t, put, del) {
    var s = S();
    Object.keys(put).forEach(function (k) {
      var v = put[k];
      if (k === 't') { t.name = v.name; t.start = v.start; t.end = v.end; return; }
      var id = k.slice(2), isX = k.slice(0, 2) === 'x:', list = isX ? s.exps : s.items, at = list.filter(function (x) { return x.id === id; })[0];
      if (at) { if (at.tripId === t.id) Object.assign(at, v); return; }
      list.push(Object.assign(isX ? { id: id, tripId: t.id, att: [], ts: Date.now() } : { id: id, tripId: t.id, gcal: false }, v));
    });
    del.forEach(function (k) {
      var id = k.slice(2), isX = k.slice(0, 2) === 'x:', list = isX ? s.exps : s.items;
      for (var i = list.length - 1; i >= 0; i--) if (list[i].id === id && list[i].tripId === t.id) list.splice(i, 1);
    });
  }
  function mergeIn(t, from, recs) {
    var ex = !!t.sh.ex, rs = (Array.isArray(recs) ? recs : []).slice(0, 500).map(function (r) { return C.cleanRec(r, ex); }).filter(Boolean);
    if (!rs.length) return;
    scanLocal(t); var c = curOf(t), r;
    withL(t.sh.id, function (l) {
      if (!l.init) { l.init = 1; M.scan(l.led, c, Date.now(), { first: true, allowMass: true }); Object.keys(c).forEach(function (k) { l.snap[k] = c[k]; }); }
      r = M.merge(l.led, c, rs);
      var who = pname(t);
      Object.keys(r.put).concat(r.del).forEach(function (k) {
        var nw = r.del.indexOf(k) >= 0 ? null : r.put[k], e = C.describe(k, l.snap[k], nw);
        if (e) { e.t = l.led[k].u; e.w = who; l.hist.push(e); }
        if (nw) l.snap[k] = nw; else delete l.snap[k];
        l.sent[k] = l.led[k].u; // vừa nhận từ người kia thì không gửi ngược lại
      });
      l.hist = l.hist.slice(-100);
    });
    if (t.sh.inv) delete t.sh.inv;
    if (Object.keys(r.put).length || r.del.length) { applyKeys(t, r.put, r.del); touch(); }
  }
  function invs() { return SH.jget(INV, []); }
  function saveInv(a) { localStorage.setItem(INV, JSON.stringify(a)); emit('sh:share'); }
  function addInv(from, x) {
    var a = invs(), iv = a.filter(function (i) { return i.sid === x.sid; })[0];
    if (!iv) { iv = { sid: String(x.sid), pub: from, at: Date.now(), name: String(x.name || '').slice(0, 200), start: x.start, end: x.end, ex: x.ex ? 1 : 0, from: String(x.from || '').slice(0, 80), recs: {} }; a.push(iv); }
    if (iv.pub !== from) return;
    if (x.name) { iv.name = String(x.name).slice(0, 200); iv.start = x.start; iv.end = x.end; iv.ex = x.ex ? 1 : 0; }
    (Array.isArray(x.recs) ? x.recs : []).forEach(function (r) { var q = C.cleanRec(r, iv.ex); if (q && (!iv.recs[q.k] || iv.recs[q.k].u < q.u)) iv.recs[q.k] = q; });
    saveInv(a.slice(-10)); setTimeout(showInvites, 300);
  }
  SH.share = {
    recv: function (from, x) {
      return new Promise(function (res) {
        if (!x || typeof x !== 'object' || !/^[\w-]{8,40}$/.test(String(x.sid || ''))) return res();
        if (x.k === 'shinv') { if (!trip(x.sid)) addInv(from, x); else mergeIn(trip(x.sid), from, x.recs); return res(); }
        var t = trip(x.sid), mine = t && t.sh.with === from;
        if (x.k === 'shno' || x.k === 'shend') { if (mine) { delete t.sh; withL(x.sid, function () { }); var a = all(); delete a[x.sid]; localStorage.setItem(KEY, JSON.stringify(a)); touch(); SH.toast(T('Công tác chung đã dừng', 'Shared trip ended', '共同出張が終了しました')); } return res(); }
        if (x.k === 'shok') { if (mine && t.sh.inv) { delete t.sh.inv; touch(); } return res(); }
        if (x.k === 'sh') {
          if (mine) mergeIn(t, from, x.recs);
          else { var a2 = invs(), iv = a2.filter(function (i) { return i.sid === x.sid && i.pub === from; })[0]; if (iv) addInv(from, { sid: x.sid, recs: x.recs }); }
        }
        res();
      });
    },
    pending: function () { return invs(); }, scan: scanAll, hist: function (id) { var t = tripById(id); return t && t.sh ? (all()[t.sh.id] || {}).hist || [] : []; }
  };
  function dmy(d) { d = String(d || ''); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(8) + '/' + d.slice(5, 7) : esc(d); }
  function ago(ts) {
    var m = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (m < 1) return T('Vừa xong', 'Just now', 'たった今'); if (m < 60) return T(m + ' phút trước', m + ' min ago', m + '分前');
    var h = Math.round(m / 60); if (h < 24) return T(h + ' giờ trước', h + ' h ago', h + '時間前');
    var d = Math.round(h / 24); return T(d + ' ngày trước', d + ' d ago', d + '日前');
  }

  /* ---------- lời mời đến ---------- */
  var asking = {};
  function showInvites() {
    invs().forEach(function (iv) {
      if (asking[iv.sid] || trip(iv.sid)) return; asking[iv.sid] = 1; var done = false;
      var n = Object.keys(iv.recs).filter(function (k) { return k.slice(0, 2) === 'i:' && !iv.recs[k].d; }).length, who = iv.from || (peerOf(iv.pub) || {}).name || '?';
      var s = SH.sheet('<div class="shi-who">' + av(who, '#DA251D', 'l') + '<span><b>' + T(esc(who) + ' mời bạn', esc(who) + ' invited you', esc(who) + 'さんからの招待') + '</b><small>' + T('cùng chỉnh một lịch trình', 'to edit one itinerary together', '一つの行程を共同編集') + '</small></span></div>' +
        '<div class="shi-card"><b>' + esc(iv.name) + '</b><small>' + dmy(iv.start) + ' – ' + dmy(iv.end) + ' · ' + T(n + ' mục', n + (n === 1 ? ' item' : ' items'), n + '件') + '</small><div class="shi-ch"><span class="on">✓ ' + T('Lịch trình', 'Itinerary', '行程') + '</span><span' + (iv.ex ? ' class="on">✓ ' : '>') + T('Chi phí', 'Expenses', '経費') + '</span></div></div>' +
        '<div class="shi-two"><button class="shi-no" data-a="no">' + T('Từ chối', 'Decline', '辞退') + '</button><button class="btnp btn3d" data-a="yes">' + T('Tham gia', 'Join', '参加') + '</button></div>', { onClose: function () { delete asking[iv.sid]; } });
      s.querySelector('[data-a=yes]').onclick = function () { done = true; s.close(); accept(iv); };
      s.querySelector('[data-a=no]').onclick = function () { done = true; s.close(); saveInv(invs().filter(function (i) { return i.sid !== iv.sid; })); link('shareSend', iv.pub, { k: 'shno', sid: iv.sid }).catch(function () { }); };
    });
  }
  function accept(iv) {
    var t = SH.trips.add({ name: iv.name || '—', start: iv.start, end: iv.end }); if (!t) return SH.toast(T('Lời mời bị lỗi', 'Invalid invitation', '招待が無効です'));
    t.sh = { id: iv.sid, with: iv.pub, name: iv.from, ex: iv.ex ? 1 : 0 };
    var recs = Object.keys(iv.recs).map(function (k) { return iv.recs[k]; }), r;
    withL(iv.sid, function (l) {
      l.init = 1; r = M.merge(l.led, {}, recs);
      Object.keys(r.put).forEach(function (k) { l.snap[k] = r.put[k]; l.sent[k] = l.led[k].u; }); r.del.forEach(function (k) { l.sent[k] = l.led[k].u; });
      l.hist.push({ t: Date.now(), w: iv.from || '?', a: 'join', k: 'trip', n: iv.name });
    });
    applyKeys(t, r.put, r.del); touch(); saveInv(invs().filter(function (i) { return i.sid !== iv.sid; }));
    link('shareSend', iv.pub, { k: 'shok', sid: iv.sid }).catch(function () { });
    SH.trips.open(t.id);
  }
  document.addEventListener('sh:chat', function () { setTimeout(showInvites, 800); });
  setTimeout(showInvites, 2500);

  /* ---------- hình: người, đồng hồ, danh sách lịch sử ---------- */
  function ini(n) { n = String(n || '?').trim().split(/\s+/); return (n.length > 1 ? n[0][0] + n[n.length - 1][0] : n[0].slice(0, 2)).toUpperCase(); }
  function av(n, c, size) { return '<span class="shav' + (size ? ' ' + size : '') + '" style="background:' + c + '">' + esc(ini(n)) + '</span>'; }
  var CLK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/></svg>';
  var PPL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.2 19.5c.6-3.2 2.8-4.9 5.8-4.9s5.3 1.7 5.8 4.9"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16.5 14.6c2.6 0 4.1 1.4 4.5 3.8"/></svg>';
  SH.share.pill = function (t, a) {
    a = a || 'tshare';
    // Icon trần hai hình người: xanh lá khi là chuyến chung, xám nhạt khi không
    return '<button class="shp' + (t.sh ? ' on' : '') + '" data-a="' + a + '" aria-label="' + T('Công tác chung', 'Shared trip', '共同出張') + '" title="' + T('Công tác chung', 'Shared trip', '共同出張') + '">' + PPL + '</button>';
  };
  SH.share.clock = function (t, a) {
    if (!t.sh) return ''; var l = all()[t.sh.id] || {}, n = C.unseen(l.hist, l.seen);
    return '<button class="shc' + (n ? ' new' : '') + '" data-a="' + (a || 'thist') + '" aria-label="' + T('Lịch sử chỉnh sửa', 'Edit history', '編集履歴') + '">' + CLK + '</button>';
  };
  var FN = { title: ['tên', 'title', '名称'], start: ['giờ bắt đầu', 'start time', '開始'], end: ['giờ kết thúc', 'end time', '終了'], date: ['ngày', 'date', '日付'], loc: ['địa điểm', 'place', '場所'], kind: ['loại', 'type', '種類'], amount: ['số tiền', 'amount', '金額'], note: ['ghi chú', 'note', 'メモ'], cat: ['nhóm', 'category', '分類'], cur: ['tiền tệ', 'currency', '通貨'], payer: ['người chi', 'payer', '支払'] };
  function fn(f) { var a = FN[f] || [f, f, f]; return T(a[0], a[1], a[2]); }
  function line(e, who) {
    var n = '<b>' + esc(e.n || (e.k === 'trip' ? T('chuyến', 'trip', '出張') : '')) + '</b>';
    if (e.a === 'join') return T('Tham gia công tác chung', 'Joined the shared trip', '共同出張に参加');
    if (e.a === 'add') return T('Thêm ', 'Added ', '追加：') + n;
    if (e.a === 'del') return T('Xóa ', 'Removed ', '削除：') + n;
    return T('Đổi ', 'Changed ', '変更：') + n + ' ' + (e.f || []).slice(0, 3).map(function (f) { return esc(fn(f[0])) + ' <s>' + esc(f[1] || '—') + '</s> → <em>' + esc(f[2] || '—') + '</em>'; }).join(', ');
  }
  function histSheet(t) {
    var l = all()[t.sh.id] || {}, h = (l.hist || []).slice().reverse(), me0 = me() || T('Bạn', 'You', 'あなた');
    withL(t.sh.id, function (x) { x.seen = Date.now(); }); emit('sh:share');
    SH.sheet('<h2 class="shh-t">' + T('Lịch sử chỉnh sửa', 'Edit history', '編集履歴') + '</h2><div class="shh">' + (h.length ? h.map(function (e) {
      var mine = e.w === 'me', who = mine ? me0 : e.w;
      return '<div class="shh-r">' + av(who, mine ? '#DA251D' : '#3F7FD6', 'l') + '<div><b>' + esc(who) + '</b><span>' + line(e) + '</span><small>' + ago(e.t) + '</small></div></div>';
    }).join('') : '<div class="shh-e">' + T('Chưa có thay đổi nào', 'No changes yet', 'まだ変更はありません') + '</div>') + '</div>');
  }
  var PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>';
  function pen(pub) { return '<button class="shpen" data-n="' + esc(pub) + '" aria-label="' + T('Đổi tên hiển thị', 'Rename', '表示名を変更') + '">' + PEN + '</button>'; }
  function shareSheet(t) {
    var peers = SH.link ? SH.link.peers().filter(function (p) { return p.st === 'ok'; }) : [], sel = '', ex = false;
    function draw(s) {
      var h;
      if (t.sh) {
        h = '<h2 class="shh-t">' + T('Công tác chung', 'Shared trip', '共同出張') + '</h2><div class="shrw"><div class="shr">' + av(pname(t), '#3F7FD6', 'l') + '<span class="nm"><b>' + esc(pname(t)) + '</b><small>' + (t.sh.inv ? T('Đang chờ tham gia', 'Waiting to join', '参加待ち') : T('Đang cùng chỉnh sửa', 'Editing together', '共同編集中')) + '</small></span></div>' + pen(t.sh.with) + '</div>' +
          '<div class="shr"><span class="nm"><b>' + T('Chi phí', 'Expenses', '経費') + '</b></span><button class="shsw' + (t.sh.ex ? ' on' : '') + '" data-a="ex" role="switch" aria-checked="' + !!t.sh.ex + '"></button></div>' +
          '<button class="shleave" data-a="leave">' + T('Rời công tác chung', 'Leave shared trip', '共同出張を終了') + '</button>';
      } else {
        h = '<h2 class="shh-t">' + T('Công tác chung', 'Shared trip', '共同出張') + '</h2><div class="shh-s">' + T('Người cùng đi', 'Who is joining', '参加者') + '</div>' +
          (peers.length ? '<div class="shlist">' + peers.map(function (p) { return '<div class="shrw"><button class="shr pick" data-p="' + esc(p.pub) + '">' + av(p.nick || p.name, '#3F7FD6', 'l') + '<span class="nm"><b>' + esc(p.nick || p.name) + '</b></span><i class="shck' + (sel === p.pub ? ' on' : '') + '"></i></button>' + pen(p.pub) + '</div>'; }).join('') + '</div>'
            : '<div class="shh-e">' + T('Chưa kết nối với ai. Mở Chat, quét mã QR của người đó trước.', 'Not connected with anyone yet. Open Chat and scan their QR code first.', 'まだ誰とも接続していません。チャットで相手のQRを読み取ってください。') + '</div><button class="shopen" data-a="chat">' + T('Mở Chat', 'Open Chat', 'チャットを開く') + '</button>') +
          '<div class="shh-s">' + T('Cùng chia sẻ', 'Share', '共有する内容') + '</div><div class="shr"><span class="nm"><b>' + T('Lịch trình', 'Itinerary', '行程') + '</b><small>' + T('Ngày, giờ, địa điểm', 'Dates, times, places', '日付・時刻・場所') + '</small></span><span class="shlock">' + T('Luôn có', 'Always', '常に') + '</span></div>' +
          '<div class="shr"><span class="nm"><b>' + T('Chi phí', 'Expenses', '経費') + '</b></span><button class="shsw' + (ex ? ' on' : '') + '" data-a="ex" role="switch" aria-checked="' + ex + '"></button></div>' +
          '<button class="btnp btn3d shgo" data-a="go"' + (sel ? '' : ' disabled') + '>' + T('Gửi lời mời', 'Send invitation', '招待を送る') + '</button>';
      }
      s.innerHTML = '<div class="sh-grab"></div>' + h;
    }
    var s = SH.sheet(''); draw(s);
    // Sau khi đổi tên hiển thị, vẽ lại danh sách người cùng đi
    document.addEventListener('sh:chat', function again() {
      if (!s.isConnected) return document.removeEventListener('sh:chat', again);
      peers = SH.link ? SH.link.peers().filter(function (q) { return q.st === 'ok'; }) : []; draw(s);
    });
    s.addEventListener('click', function (e) {
      var p = e.target.closest('[data-p]'), b = e.target.closest('[data-a]'), nb = e.target.closest('[data-n]');
      if (nb) { if (SH.chat && SH.chat.nick) SH.chat.nick(nb.dataset.n); return; }
      if (p) { sel = p.dataset.p; return draw(s); }
      if (!b) return; var a = b.dataset.a;
      if (a === 'ex') { if (t.sh) { t.sh.ex = t.sh.ex ? 0 : 1; touch(); later(); } else ex = !ex; draw(s); }
      else if (a === 'chat') { s.parentNode.remove(); if (SH.chat && SH.chat.open) SH.chat.open(); }
      else if (a === 'go' && sel) {
        var pr = peerOf(sel); t.sh = { id: rid(), with: sel, name: pr && pr.name, ex: ex ? 1 : 0, inv: 1 }; touch(); s.parentNode.remove(); scanAll();
        SH.toast(T('Đã gửi lời mời. Người kia mở MeishiDesk là thấy.', 'Invitation sent. They will see it when they open MeishiDesk.', '招待を送りました。相手がアプリを開くと表示されます。'), 3500);
      } else if (a === 'leave') {
        var sid = t.sh.id, pub = t.sh.with; link('shareSend', pub, { k: 'shend', sid: sid }).catch(function () { });
        delete t.sh; var all0 = all(); delete all0[sid]; localStorage.setItem(KEY, JSON.stringify(all0)); touch(); s.parentNode.remove();
      }
    });
  }
  SH.share.open = function (id) { var t = tripById(id); if (t) shareSheet(t); };
  SH.share.history = function (id) { var t = tripById(id); if (t && t.sh) histSheet(t); };
})();
