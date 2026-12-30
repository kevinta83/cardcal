/* MeishiDesk — nối các máy với nhau: ghép bằng QR, đồng bộ hai chiều giữa máy của mình, nhắn tin và gửi file.
 * - Dữ liệu và file đi thẳng giữa hai máy (WebRTC, đã mã hoá). Trạm kết nối chỉ chuyển gói bắt tay, cũng đã mã hoá.
 * - Mỗi NGƯỜI có một cặp khoá dùng chung cho mọi máy của người đó, nên người khác chỉ cần quét một mã QR.
 * - Nhiều cửa sổ cùng mở (Popup và Full): chỉ một cửa sổ giữ kết nối, các cửa sổ khác nhờ qua BroadcastChannel.
 * Khoá riêng chỉ nằm trong máy (IndexedDB sh-link) và chỉ được trao cho máy ghép bằng mã dùng một lần. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, M = window.SHMerge;
  var LED = 'saleshub.link.led', DEV = 'saleshub.link.devs', PEER = 'saleshub.link.peers', DID = 'saleshub.link.did', READ = 'saleshub.link.read',
    LOST = 'saleshub.link.lost', OUT = 'saleshub.link.out', SKIP = 'saleshub.link.docskip', NOTE = 'saleshub.notes', BASE = 'https://kevinta83.github.io/cardcal/#link=';
  var NAME = 'saleshub.link.name'; // tên trong Chat: một người một tên, đổi ở máy nào thì các máy kia đổi theo
  var SINGLES = { birthdays: 'saleshub.cal.birthdays', companyDays: 'saleshub.cal.companyDays', bdGroups: 'saleshub.cal.bdGroups', holidays: 'saleshub.cal.holidays', bdRemind: 'saleshub.cal.bdRemind', geminiKey: 'saleshub.geminiKey', groqKey: 'saleshub.groqKey', gcalShow: 'saleshub.cal.gcalShow', myName: NAME, read: READ };
  // Khoá AI lưu dạng chuỗi thường (không phải JSON); chỉ đi giữa các máy của chính mình, đã mã hoá. '' = đã xoá khoá
  var RAW = { geminiKey: 1, groqKey: 1, gcalShow: 1, myName: 1 };
  function single(k) {
    if (k === 'read') { var r = get(READ, null); if (r) delete r.me; return r; } // tin giữa các máy của mình: máy nào đọc thì tính máy đó
    return RAW[k] ? localStorage.getItem(SINGLES[k]) : get(SINGLES[k], null);
  }
  var CHUNK = 16 * 1024, HIGH = 1024 * 1024, ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function get(k, d) { return SH.jget(k, d); }
  function set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function rid(n) { return b64u(crypto.getRandomValues(new Uint8Array(n || 12))); }
  function b64u(u) { var s = ''; u = new Uint8Array(u); for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb(s) { s = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')); var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  var enc = new TextEncoder(), dec = new TextDecoder();
  function emit(n, d) { document.dispatchEvent(new CustomEvent(n, { detail: d })); }

  /* ---------- kho riêng: danh tính, tin nhắn, file trong chat ---------- */
  function db() {
    return new Promise(function (res, rej) {
      var q = indexedDB.open('sh-link', 1);
      q.onupgradeneeded = function () { var d = q.result; d.createObjectStore('kv'); d.createObjectStore('m', { keyPath: 'id' }); d.createObjectStore('f'); };
      q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); };
    });
  }
  function run(st, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(st, mode), r = fn(tx.objectStore(st));
        tx.oncomplete = function () { d.close(); res(r && 'result' in r ? r.result : undefined); };
        tx.onerror = tx.onabort = function () { d.close(); rej(tx.error); };
      });
    });
  }
  function other(name, ver, st, mode, fn, key) { // kho của phần khác: sh-trips, sh-docs
    return new Promise(function (res, rej) {
      var q = indexedDB.open(name, ver);
      q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains(st)) q.result.createObjectStore(st, key ? { keyPath: key } : undefined); };
      q.onerror = function () { rej(q.error); };
      q.onsuccess = function () { var d = q.result, tx = d.transaction(st, mode), r = fn(tx.objectStore(st)); tx.oncomplete = function () { d.close(); res(r && r.result); }; tx.onerror = tx.onabort = function () { d.close(); rej(tx.error); }; };
    });
  }
  function docs(mode, fn) { return other('sh-docs', 1, 'f', mode, fn, 'id'); }
  function trips(mode, fn) { return other('sh-trips', 1, 'f', mode, fn); }

  /* ---------- danh tính và mã hoá ---------- */
  var me = null, did = localStorage.getItem(DID), keys = {};
  if (!did) { did = rid(9); localStorage.setItem(DID, did); }
  var isPC = !/iPhone|iPad|Android|Mobile/.test(navigator.userAgent);
  function dname() {
    var d = get(DEV, []).filter(function (x) { return x.did === did; })[0]; if (d) return d.name;
    var u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : T('Máy tính', 'Computer', 'パソコン');
  }
  function myName() { var a = SH.account && SH.account(); return localStorage.getItem(NAME) || (me && me.name) || (a && a.name) || T('Người dùng MeishiDesk', 'MeishiDesk user', 'MeishiDeskユーザー'); }
  var EC = { name: 'ECDH', namedCurve: 'P-256' };
  function sha(s) { return crypto.subtle.digest('SHA-256', enc.encode(s)); }
  function aes(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function newMe() {
    return crypto.subtle.generateKey(EC, true, ['deriveBits']).then(function (k) {
      return Promise.all([crypto.subtle.exportKey('jwk', k.privateKey), crypto.subtle.exportKey('raw', k.publicKey)]);
    }).then(function (a) { return { jwk: a[0], pub: b64u(a[1]), name: '' }; });
  }
  function saveMe(x) { me = x; keys = {}; return run('kv', 'readwrite', function (s) { s.put(x, 'me'); }); }
  function keyFor(pub) { // khoá chung giữa mình và một người (với chính mình: khoá của nhóm máy)
    if (!keys[pub]) keys[pub] = crypto.subtle.importKey('jwk', me.jwk, EC, false, ['deriveBits']).then(function (priv) {
      return crypto.subtle.importKey('raw', unb(pub), EC, false, []).then(function (p) { return crypto.subtle.deriveBits({ name: 'ECDH', public: p }, priv, 256); });
    }).then(function (bits) { return crypto.subtle.digest('SHA-256', new Uint8Array([].concat(Array.from(enc.encode('saleshub-link-1')), Array.from(new Uint8Array(bits))))); }).then(aes);
    return keys[pub];
  }
  function seal(key, o) { var iv = crypto.getRandomValues(new Uint8Array(12)); return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(o))).then(function (c) { return b64u(iv) + '.' + b64u(c); }); }
  function open(key, s) { var p = String(s).split('.'); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb(p[0]) }, key, unb(p[1])).then(function (b) { return JSON.parse(dec.decode(b)); }); }
  function roomOf(pub) { return sha('saleshub-room:' + pub).then(b64u); }

  /* ---------- trạm kết nối ---------- */
  function relay() { return localStorage.getItem('saleshub.relay') || window.SH_RELAY || ''; }
  function Room(id, h) {
    var ws, dead = false, wait = 1000, ping, slow, again, heard = 0, self = { id: id, on: {}, up: false };
    function connect() {
      clearTimeout(again); if (dead || !relay()) return; var w;
      try { w = ws = new WebSocket(relay().replace(/\/$/, '') + '/r/' + id + '?d=' + did + (h.owner ? '&o=1' : '')); } catch (e) { return; }
      clearTimeout(slow); slow = setTimeout(function () { if (w === ws && w.readyState === 0) lost(w); }, 8000);
      w.onopen = function () { if (w !== ws) return; wait = 1000; self.up = true; clearInterval(ping); ping = setInterval(function () { check(); }, 25000); if (h.up) h.up(); state(); };
      w.onmessage = function (e) {
        if (w !== ws) return; heard = Date.now(); if (e.data === 'pong') return; var o; try { o = JSON.parse(e.data); } catch (x) { return; }
        if (o.t === 'peers') { self.on = {}; o.l.forEach(function (d) { self.on[d] = 1; }); if (h.peers) h.peers(o.l); state(); }
        else if (o.t === 'join') { self.on[o.d] = 1; if (h.join) h.join(o.d); }
        else if (o.t === 'leave') { delete self.on[o.d]; if (ses[o.d]) probe(ses[o.d]); state(); }
        else if (o.t === 'msg') h.msg(o.d, o.m);
        else if (o.t === 'box') { if (h.box) h.box(o.l); } else if (o.t === 'ok') { if (h.ok) h.ok(o.i); }
      };
      w.onclose = function (e) { if (w !== ws) return; off(); if (dead || e.code === 4001) return; again = setTimeout(connect, wait); wait = Math.min(wait * 2, document.hidden ? 60000 : 8000); };
    }
    function off() { clearInterval(ping); clearTimeout(slow); self.up = false; self.on = {}; state(); }
    function lost(w) { ws = null; off(); try { w.close(); } catch (e) { } wait = 1000; connect(); }
    // iPhone khoá màn hình làm kết nối chết mà không báo: hỏi thử, không trả lời thì nối lại
    function check(ms) { var w = ws, at = Date.now(); if (!w || w.readyState !== 1) return; w.send('ping'); setTimeout(function () { if (!dead && w === ws && heard < at) lost(w); }, ms || 4000); }
    // Hộp thư tạm của trạm: gói đã mã hoá nằm lại đến khi chủ phòng mở app và báo đã nhận
    self.box = function (i, m) { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify({ q: 1, i: i, m: m })); return true; };
    self.ack = function (a) { if (ws && ws.readyState === 1 && a.length) ws.send(JSON.stringify({ a: a })); };
    self.send = function (m, to) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ m: m, to: to || '' })); };
    self.close = function () { dead = true; clearTimeout(again); off(); if (ws) ws.close(); };
    self.wake = function (hard) { if (dead) return; if (!ws || ws.readyState > 1) { wait = 1000; connect(); } else if (hard && ws.readyState === 1) lost(ws); else check(1500); };
    connect(); return self;
  }

  /* ---------- dữ liệu của app dưới dạng {khoá: giá trị} ---------- */
  var msgs = {}, docMeta = {}, sigs = {}, sigReady = false, pend = {}, led = get(LED, null), rawSeen = '';
  function cal() { return SH.calendar ? SH.calendar.state.data : { leaves: [], events: [] }; }
  function trp() { return SH.trips && SH.trips.data ? SH.trips.data() : { trips: [], items: [], exps: [] }; }
  function lid(l) { return l.id || l.date + '_' + (l.part || ''); }
  var LISTS = {
    c: { a: function () { return get('saleshub.contacts', []); }, raw: 'saleshub.contacts', id: function (x) { return x.id; }, w: function (a) { set('saleshub.contacts', a); } },
    l: { a: function () { return cal().leaves; }, raw: 'calData', id: lid, w: calSave }, e: { a: function () { return cal().events; }, raw: 'calData', id: function (x) { return x.id; }, w: calSave },
    t: { a: function () { return trp().trips; }, raw: 'sh.trips.v1', id: function (x) { return x.id; }, w: trpSave }, i: { a: function () { return trp().items; }, raw: 'sh.trips.v1', id: function (x) { return x.id; }, w: trpSave },
    x: { a: function () { return trp().exps; }, raw: 'sh.trips.v1', id: function (x) { return x.id; }, w: trpSave },
    n: { a: function () { return get(NOTE, []); }, raw: NOTE, id: function (x) { return x.id; }, w: function (a) { set(NOTE, a); } },
    p: { a: function () { return get(PEER, []); }, raw: PEER, id: function (x) { return x.pub; }, w: function (a) { set(PEER, a); } },
    v: { a: function () { return get(DEV, []); }, raw: DEV, id: function (x) { return x.did; }, w: function (a) { set(DEV, a); } }
  };
  function calSave() { if (SH.calendar) SH.calendar.save(); }
  function trpSave() { if (SH.trips) SH.trips.touch(); }
  function current() {
    var o = {};
    Object.keys(LISTS).forEach(function (g) { (LISTS[g].a() || []).forEach(function (x) { var i = x && LISTS[g].id(x); if (i) o[g + ':' + i] = x; }); });
    Object.keys(SINGLES).forEach(function (k) { var v = single(k); if (v !== null) o['s:' + k] = v; });
    var ic = trp().icons; if (ic) o['s:tripIcons'] = ic;
    Object.keys(msgs).forEach(function (i) { o['m:' + i] = msgs[i]; });
    Object.keys(pend).forEach(function (i) { o['d:' + i] = pend[i]; });
    Object.keys(docMeta).forEach(function (i) { o['d:' + i] = docMeta[i]; });
    Object.keys(sigs).forEach(function (i) { o['g:' + i] = sigs[i]; });
    Object.keys(walMeta).forEach(function (i) { o['w:' + i] = walMeta[i]; });
    Object.keys(kfMeta).forEach(function (i) { o['k:' + i] = kfMeta[i]; });
    Object.keys(foMeta).forEach(function (i) { o['o:' + i] = foMeta[i]; });
    Object.keys(qMeta).forEach(function (i) { o['q:' + i] = qMeta[i]; });
    Object.keys(poMeta).forEach(function (i) { o['r:' + i] = poMeta[i]; });
    return o;
  }
  // Dò thay đổi: so chuỗi thô trước cho nhẹ máy, khác mới so từng mục
  function rawNow() { return ['saleshub.contacts', 'calData', 'sh.trips.v1', NOTE, PEER, DEV].concat(Object.keys(SINGLES).map(function (k) { return SINGLES[k]; })).map(function (k) { return localStorage.getItem(k) || ''; }).join('\u0001') + msgRev; }
  var msgRev = 0, massAsk = false;
  function scan(force, allowMass) {
    if (!me || !leader || !paired()) return [];
    var raw = rawNow(); if (!force && raw === rawSeen) return []; rawSeen = raw;
    var first = !led; led = led || {};
    var gone = { m: 1, d: 1 }; if (!sigReady) gone.g = 1; if (!walReady) gone.w = 1; if (!kfReady) { gone.k = 1; gone.o = 1; } if (!docsReady) gone.q = 1; if (!poReady) gone.r = 1; Object.keys(LISTS).forEach(function (g) { if (localStorage.getItem(LISTS[g].raw) === null) gone[g] = 1; });
    Object.keys(led).forEach(function (k) { if (k.slice(0, 2) === 's:' && !led[k].d && k !== 's:tripIcons' && localStorage.getItem(SINGLES[k.slice(2)]) === null) gone.s = 1; });
    var cur = current();
    // Tài liệu PDF xoá ở máy này không xoá ở máy kia, chỉ không tải lại nữa
    var skip = get(SKIP, []); Object.keys(led).forEach(function (k) { if (k.slice(0, 2) === 'd:' && !(k in cur) && docsReady) skip.push(k.slice(2)); }); set(SKIP, skip.slice(-500));
    var r = M.scan(led, cur, Date.now(), { first: first, gone: gone, allowMass: allowMass });
    M.prune(led, Date.now()); set(LED, led);
    var n = Object.keys(r.mass).reduce(function (s, g) { return s + r.mass[g]; }, 0);
    if (n && !massAsk) askMass(n);
    return r.changed;
  }
  function askMass(n) {
    massAsk = true; var ok = false;
    var s = SH.sheet('<h2>' + T('Xóa ' + n + ' mục ở cả máy kia?', 'Delete ' + n + ' items on your other devices too?', '他の端末でも' + n + '件を削除しますか？') + '</h2>' +
      '<div style="display:grid;gap:10px;margin-top:12px"><button class="btnp btn3d" data-a="del">' + T('Xóa ở mọi máy', 'Delete everywhere', 'すべての端末で削除') + '</button><button class="sc-ghost" data-a="back">' + T('Lấy lại từ máy kia', 'Restore from the other device', '他の端末から復元') + '</button></div>',
      { onClose: function () { if (!ok) setTimeout(function () { massAsk = false; }, 3600000); } });
    s.querySelector('[data-a=del]').onclick = function () { ok = true; massAsk = false; s.close(); push(scan(true, true)); };
    s.querySelector('[data-a=back]').onclick = function () {
      ok = true; massAsk = false; s.close(); var cur = current();
      Object.keys(led).forEach(function (k) { if (!led[k].d && !(k in cur)) delete led[k]; }); set(LED, led); each(function (x) { if (x.own) sendDig(x); });
    };
  }
  function apply(r) {
    var touched = {}, dm = false, kfSaid = false; function sigSaid() { emit('sh:signs', 'sync'); tell({ t: 'ev', n: 'sh:signs' }); }
    function grp(k) { return k.slice(0, k.indexOf(':')); }
    function edit(k, v) {
      var g = grp(k), id = k.slice(g.length + 1);
      if (g === 'm') { dm = true; if (v) { msgs[id] = v; run('m', 'readwrite', function (s) { s.put(v); }); if (!v.o && v.p !== 'me' || v.p === 'me' && v.did !== did) emit('sh:msg', v); } else { delete msgs[id]; run('m', 'readwrite', function (s) { s.delete(id); }); } return; }
      if (g === 'd') { if (!v) return; if (docMeta[id]) docs('readonly', function (s) { return s.get(id); }).then(function (d) { if (!d) return; d.name = v.name; d.pin = !!v.pin; return docs('readwrite', function (s) { s.put(d); }); }).then(function () { emit('sh:docs'); }); else if (SH.docs && SH.docs.sync) { docMeta[id] = v; stubP[id] = SH.docs.sync.stub(v, qMeta[id]); var tk = heldD[id] = { v: v }; stubP[id].catch(function () { }).then(function () { setTimeout(function () { if (heldD[id] === tk) delete heldD[id]; }, 4000); }); } else { pend[id] = v; savePend(); } return; }
      if (g === 'q') { if (!v) { delete qMeta[id]; return; } qMeta[id] = v; if (SH.docs && SH.docs.sync) (stubP[id] || Promise.resolve()).then(function () { return SH.docs.sync.extra(id, qMeta[id]); }); return; }
      if (g === 'r') { if (!poSync()) return; kfSaid = true; hold('r', id, v, v ? poSync().put(v) : poSync().drop(id)); return; }
      if (g === 'k') { if (!kfSync()) return; kfSaid = true; hold('k', id, v, v ? kfSync().put(v) : kfSync().drop(id)); return; }
      if (g === 'o') { if (!foSync()) return; kfSaid = true; hold('o', id, v, v ? foSync().put(v) : foSync().drop(id)); return; }
      if (g === 'w') { if (!walSync()) return; if (v) { walMeta[id] = v; walSync().put(v); } else { delete walMeta[id]; walSync().drop(id); } return; }
      if (g === 'g') { if (v) { sigs[id] = v; SH.signatures.put(v).then(sigSaid); } else { delete sigs[id]; SH.signatures.drop(id).then(sigSaid); } return; }
      if (g === 's') { if (v === null || v === undefined || v === '' && !RAW[id]) return; if (id === 'read') { var rd = get(READ, {}); Object.keys(v).forEach(function (c) { rd[c] = Math.max(rd[c] || 0, v[c]); }); set(READ, rd); dm = true; return; } if (id === 'tripIcons') { trp().icons = v; touched.t = 1; } else if (RAW[id]) { localStorage.setItem(SINGLES[id], v); if (id === 'myName') setTimeout(hello, 0); if (id === 'geminiKey') localStorage.removeItem('saleshub.geminiModel'); } else if (SINGLES[id]) set(SINGLES[id], v); touched.s = 1; return; }
      var L = LISTS[g]; if (!L) return;
      var a = touched[g] || (touched[g] = L.a()), at = -1;
      a.forEach(function (x, i) { if (L.id(x) === id) at = i; });
      if (!v) { if (at >= 0) a.splice(at, 1); return; }
      if (at < 0) return a.push(v);
      // Giữ nguyên đối tượng cũ: cửa sổ đang mở có thể còn tham chiếu tới nó
      Object.keys(a[at]).forEach(function (p) { if (!(p in v)) delete a[at][p]; }); Object.assign(a[at], v);
    }
    Object.keys(r.put).forEach(function (k) { edit(k, r.put[k]); }); r.del.forEach(function (k) { edit(k, null); });
    Object.keys(touched).forEach(function (g) { if (LISTS[g]) LISTS[g].w(touched[g]); });
    if (r.lost.length) set(LOST, r.lost.map(function (x) { return { k: x.k, v: x.v, at: Date.now() }; }).concat(get(LOST, [])).slice(0, 50));
    if (r.del.indexOf('v:' + did) >= 0) { reset(); return; }
    if (dm) msgRev++;
    if (kfSaid) setTimeout(function () { tell({ t: 'ev', n: 'sh:files' }); }, 300);
    set(LED, led); rawSeen = rawNow();
    if (dm) { emit('sh:chat'); tell({ t: 'chat' }); }
    if (Object.keys(touched).length) refresh();
    // Máy khác của mình đã đồng ý rồi thì thôi hỏi ở máy này
    Object.keys(asking).forEach(function (k) { var q = peer(k); if (q && q.st === 'ok' && asking[k].close) { asking[k].close(); delete asking[k]; } });
    if (touched.p) joinAll();
    missing();
  }
  // Vẽ lại màn đang xem, trừ khi người dùng đang nhập liệu
  function refresh() {
    emit('sh:data'); if (document.body.classList.contains('dk')) return;
    var a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if (document.querySelector('.sh-ov,.tr-ov,.sc-ov,.sx-ov,.ct-qrov,.dlg:not([hidden])')) return;
    var v = SH.currentView && SH.currentView();
    if (v === 'calendar' && SH.calendar) SH.calendar.render(); else if (v === 'contacts') SH.show('contacts', { keepScroll: true });
  }

  /* ---------- file kèm theo: ảnh thẻ, chứng từ, PDF, file trong chat ---------- */
  function savePend() { return run('kv', 'readwrite', function (s) { s.put(pend, 'pend'); }); }
  function blobGet(id) {
    var g = id.slice(0, id.indexOf(':')), k = id.slice(g.length + 1);
    if (g === 'wal') return walSync() ? walSync().blob(k) : Promise.resolve(null);
    if (g === 'kf') return kfSync() ? kfSync().blob(k) : Promise.resolve(null);
    if (g === 'por') return poSync() ? poSync().blob(k) : Promise.resolve(null);
    if (g === 'note') return SH.notes.blob(k); if (g === 'card') return SH.cardFiles.get(k); if (g === 'trip') return trips('readonly', function (s) { return s.get(k); });
    if (g === 'doc') return docs('readonly', function (s) { return s.get(k); }).then(function (d) { return d && (d.blob || (d.bytes ? new Blob([d.bytes], { type: 'application/pdf' }) : null)); });
    return run('f', 'readonly', function (s) { return s.get(k); });
  }
  function blobPut(id, b) {
    var g = id.slice(0, id.indexOf(':')), k = id.slice(g.length + 1), m = {};
    if (g === 'wal') return walSync() ? walSync().putBlob(k, b) : Promise.resolve();
    if (g === 'kf') return kfSync() ? kfSync().putBlob(k, b) : Promise.resolve();
    if (g === 'por') return poSync() ? poSync().putBlob(k, b) : Promise.resolve();
    if (g === 'note') return SH.notes.putBlob(k, b); if (g === 'card') { m[k] = b; return SH.cardFiles.put(m); } if (g === 'trip') return trips('readwrite', function (s) { s.put(b, k); });
    if (g === 'doc') return Promise.resolve().then(function () {
      var p = pend[k]; if (!p) return SH.docs && SH.docs.sync ? SH.docs.sync.blob(k, b) : null; var d = { id: k, name: p.name, created: p.created, pages: p.pages, size: b.size, blob: b, thumbs: null, pin: !!p.pin };
      return docs('readwrite', function (s) { s.put(d); }).then(function () { docMeta[k] = p; delete pend[k]; savePend(); emit('sh:docs'); });
    });
    return run('f', 'readwrite', function (s) { s.put(b, k); });
  }
  // Ví giấy tờ: khung ở nhóm 'w', ảnh và file gốc lấy theo mã 'wal:' như file đính kèm khác
  var walMeta = {}, walReady = false;
  function walSync() { return SH.wallet && SH.wallet.sync; }
  function loadWal() { var w = walSync(); return w ? w.frames().then(function (a) { walMeta = {}; a.forEach(function (f) { walMeta[f.id] = f; }); walReady = true; }).catch(function () { }) : Promise.resolve(); }
  document.addEventListener('sh:wallet', function (e) { if (e.detail !== 'sync' && me && leader) loadWal().then(function () { push(scan(true)); }); });
  // Kho file kiểu OneDrive: danh sách, ảnh nhỏ và thư mục đi theo nhóm 'k' và 'o'; file gốc ('kf:') chỉ tải khi chạm mở
  var kfMeta = {}, foMeta = {}, kfReady = false, kfT;
  function kfSync() { return SH.files && SH.files.sync; }
  function poSync() { return SH.portraits && SH.portraits.sync; }
  var poMeta = {}, poReady = false, held = {};
  function metaOf(g) { return g === 'k' ? kfMeta : g === 'o' ? foMeta : poMeta; }
  // Mục vừa nhận từ máy kia đang được ghi vào kho: lần nạp lại từ kho lúc này có thể chưa thấy nó, mà tưởng là đã xoá rồi báo xoá ngược về máy kia.
  // Nên giữ giá trị vừa nhận đè lên kết quả nạp, tới vài giây sau khi ghi xong.
  function hold(g, id, v, p) {
    var k = g + ':' + id, m = metaOf(g), tok = {}; held[k] = { v: v, t: tok }; if (v) m[id] = v; else delete m[id];
    Promise.resolve(p).catch(function () { }).then(function () { setTimeout(function () { if (held[k] && held[k].t === tok) delete held[k]; }, 4000); });
  }
  function overlay() { Object.keys(held).forEach(function (k) { var g = k[0], id = k.slice(2), m = metaOf(g), v = held[k].v; if (v) m[id] = v; else delete m[id]; }); }
  function foSync() { return SH.folders && SH.folders.sync; }
  function loadKf() {
    if (!kfSync() || !foSync()) return Promise.resolve();
    return Promise.all([kfSync().recs(did), foSync().recs(), poSync() ? poSync().recs(did) : null]).then(function (a) { kfMeta = {}; foMeta = {}; a[0].forEach(function (f) { kfMeta[f.id] = f; }); a[1].forEach(function (r) { foMeta[r.id] = r; }); kfReady = true; if (a[2]) { poMeta = {}; a[2].forEach(function (r) { poMeta[r.id] = r; }); poReady = true; } overlay(); }).catch(function () { });
  }
  ['sh:files', 'sh:portraits'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.detail === 'sync' || !me || !leader) return; clearTimeout(kfT); kfT = setTimeout(function () { loadKf().then(function () { push(scan(true)); }); }, 300); }); });
  var docsReady = false;
  // q: phần thêm của PDF (ảnh nhỏ th, cỡ, máy giữ file h). Để riêng khỏi d: vì máy bản cũ không biết các trường này
  var qMeta = {}, stubP = {}, heldD = {};
  function small(u) { return new Promise(function (res) { var i = new Image(); i.onload = function () { var k = Math.min(1, 160 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k) || 1; c.height = Math.round(i.naturalHeight * k) || 1; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .6)); }; i.onerror = function () { res(''); }; i.src = u; }); }
  function loadDocs() {
    return docs('readonly', function (s) { return s.getAll(); }).then(function (a) {
      a = a || []; var fix = a.filter(function (d) { return (d.blob || d.bytes) && (!d.h || !d.th && d.thumbs && d.thumbs[0]); });
      return fix.reduce(function (p, d) { return p.then(function () { return !d.th && d.thumbs && d.thumbs[0] ? small(d.thumbs[0]) : ''; }).then(function (th) { if (!d.h) d.h = did; if (th) d.th = th; return SH.docs && SH.docs.sync ? SH.docs.sync.mark(d.id, d.h, th) : null; }).catch(function () { }); }, Promise.resolve()).then(function () { return a; });
    }).then(function (a) {
      docMeta = {}; var q = {};
      a.forEach(function (d) { docMeta[d.id] = { id: d.id, name: d.name, created: d.created, pages: d.pages, pin: !!d.pin }; delete pend[d.id]; var x = {}; if (d.th) x.th = d.th; if (d.h) x.h = d.h; if (d.size) x.size = d.size; if (Object.keys(x).length) q[d.id] = x; });
      Object.keys(heldD).forEach(function (i) { if (!docMeta[i]) docMeta[i] = heldD[i].v; }); // PDF vừa nhận, đang ghi vào kho
      Object.keys(qMeta).forEach(function (i) { if (!q[i] && !docMeta[i]) q[i] = qMeta[i]; }); qMeta = q; docsReady = true;
    }).catch(function () { });
  }
  document.addEventListener('sh:docs', function () { if (me && leader) loadDocs().then(function () { push(scan(true)); }); });
  // Chữ ký đã lưu: dùng chung giữa các máy của mình
  function loadSigs() { return SH.signatures ? SH.signatures.list().then(function (a) { sigs = {}; a.forEach(function (x) { sigs[x.id] = x; }); sigReady = true; }).catch(function () { }) : Promise.resolve(); }
  document.addEventListener('sh:signs', function (e) { if (e.detail !== 'sync' && me && leader) loadSigs().then(function () { push(scan(true)); }); });
  // Popup và cửa sổ lớn chung một kho file: cửa sổ này đổi thì cửa sổ kia vẽ lại, và cửa sổ đang giữ kết nối mới biết để đồng bộ
  ['sh:docs', 'sh:signs', 'sh:portraits', 'sh:files', 'sh:wallet'].forEach(function (n) { document.addEventListener(n, function (e) { if (!e.detail) tell({ t: 'ev', n: n }); }); });
  var queue = [], busyX = {}, xid = 1, tried = {}, missT;
  function missing() { clearTimeout(missT); missT = setTimeout(missingNow, 400); }
  function missingNow() {
    if (!me || !leader) return;
    Promise.all([other('sh-cards', 2, 'f', 'readonly', function (s) { return s.getAllKeys(); }), trips('readonly', function (s) { return s.getAllKeys(); }), run('f', 'readonly', function (s) { return s.getAllKeys(); }), SH.notes.keys(), walSync() ? walSync().keys() : []]).then(function (h) {
      var have = {}; h[0].forEach(function (k) { have['card:' + k] = 1; }); h[1].forEach(function (k) { have['trip:' + k] = 1; }); h[2].forEach(function (k) { have['msg:' + k] = 1; }); h[3].forEach(function (k) { have['note:' + k] = 1; }); (h[4] || []).forEach(function (k) { have['wal:' + k] = 1; });
      var need = [];
      function add(id, p) { if (!have[id]) { have[id] = 1; need.push([id, p]); } }
      Object.keys(msgs).sort(function (a, b) { return msgs[b].t - msgs[a].t; }).forEach(function (i) { var m = msgs[i]; if (m.f) add('msg:' + m.f.id, m.p === 'me' || m.o ? '' : m.p); });
      if (own().length) {
        get('saleshub.contacts', []).forEach(function (c) { (c.images || []).forEach(function (k) { if (typeof k === 'string') add('card:' + k, ''); }); });
        trp().exps.forEach(function (e) { (e.att || []).forEach(function (f) { add('trip:' + f.id, ''); }); });
        Object.keys(SH.notes.used()).forEach(function (k) { add('note:' + k, ''); });
        Object.keys(pend).forEach(function (k) { add('doc:' + k, ''); });
        Object.keys(walMeta).forEach(function (i) { (walMeta[i].photos || []).forEach(function (q) { add('wal:' + q.id, ''); }); });
      }
      queue = need.filter(function (x) { return !busyX[x[0]]; }); pump();
    }).catch(function () { });
  }
  // Mỗi lần xin tối đa 2 file; hỏi lần lượt các máy đang nối
  function pump() {
    if (Object.keys(busyX).length >= 2) return;
    for (var i = 0; i < queue.length; i++) {
      var id = queue[i][0], p = queue[i][1], s = Object.keys(ses).map(function (d) { return ses[d]; }).filter(function (x) { return x.up && (x.own || p && x.pub === p) && !(tried[id] || {})[x.did]; }).sort(function (a, b) { return (b.pub === p) - (a.pub === p); })[0];
      if (!s) continue;
      queue.splice(i, 1); (tried[id] = tried[id] || {})[s.did] = Date.now(); busyX[id] = { s: s.did, at: Date.now() }; tx(s, { t: 'want', id: id }); return pump();
    }
  }
  setInterval(function () { // file đứng quá 40 giây thì bỏ lượt, thử lại sau
    var now = Date.now(); Object.keys(busyX).forEach(function (id) { if (now - busyX[id].at > 40000) { delete busyX[id]; pump(); } });
  }, 10000);

  /* ---------- phiên nối thẳng giữa hai máy ---------- */
  var ses = {}, rooms = {}, own$ = null, prog = {};
  function each(f) { Object.keys(ses).forEach(function (d) { if (ses[d].up) f(ses[d]); }); }
  function own() { return get(DEV, []).filter(function (d) { return d.did !== did; }); }
  function peers() { return get(PEER, []); }
  function peer(pub) { return peers().filter(function (p) { return p.pub === pub; })[0]; }
  function paired() { return !!(own().length || peers().length); }
  function sig(s, o) { return keyFor(s.pub).then(function (k) { return seal(k, o); }).then(function (c) { s.room.send(JSON.stringify({ f: me.pub, c: c }), s.did); }); }
  function hang(s) {
    if (!s || s.dead) return; s.dead = true; clearTimeout(s.tm); try { s.pc.close(); } catch (e) { }
    if (ses[s.did] === s) delete ses[s.did];
    Object.keys(busyX).forEach(function (id) { if (busyX[id].s === s.did) { delete busyX[id]; if (tried[id]) delete tried[id][s.did]; } });
    Object.keys(prog).forEach(function (k) { if (prog[k].s === s.did) delete prog[k]; });
    state();
    // Hai máy vẫn đang ở trong phòng: máy có mã nhỏ hơn gọi lại
    if (did < s.did) setTimeout(function () { if (!ses[s.did] && s.room.on[s.did] && s.tries < 4) call(s.room, s.did, s.pub, s.tries + 1); }, 3000);
  }
  function make(room, d, pub, tries) {
    if (ses[d]) hang(ses[d]);
    var pc = new RTCPeerConnection({ iceServers: ICE }), s = { did: d, pub: pub, own: pub === me.pub, room: room, pc: pc, ice: [], tries: tries || 0, at: Date.now(), parts: {}, inx: {}, up: false, sent: 0 };
    ses[d] = s; s.c = pc.createDataChannel('c', { negotiated: true, id: 0 }); s.f = pc.createDataChannel('f', { negotiated: true, id: 1 }); s.f.binaryType = 'arraybuffer'; s.f.bufferedAmountLowThreshold = HIGH / 4;
    pc.onicecandidate = function (e) { if (e.candidate) sig(s, { k: 'ice', c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = function () { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') hang(s); else if (pc.connectionState === 'disconnected') setTimeout(function () { if (pc.connectionState === 'disconnected') hang(s); }, 6000); };
    s.c.onopen = function () { if (s.f.readyState === 'open') ready(s); }; s.f.onopen = function () { if (s.c.readyState === 'open') ready(s); };
    s.c.onclose = function () { hang(s); }; s.c.onmessage = function (e) { recv(s, e.data); }; s.f.onmessage = function (e) { chunk(s, e.data); };
    s.tm = setTimeout(function () { if (!s.up) { blocked = Date.now(); hang(s); } }, 20000);
    return s;
  }
  var blocked = 0;
  // Máy kia vừa vào phòng: cuộc gọi dở trước đó gửi cho lần mở cũ của nó, bỏ đi để gọi lại ngay thay vì chờ 20 giây
  function fresh(r, d) { var s = ses[d]; if (s && !s.up && s.room === r && Date.now() - s.at > 1500) { s.tries = 9; hang(s); } }
  function call(room, d, pub, tries) {
    if (d === did || ses[d] && !ses[d].dead) return;
    var s = make(room, d, pub, tries); s.off = true;
    s.pc.createOffer().then(function (o) { return s.pc.setLocalDescription(o); }).then(function () { return sig(s, { k: 'off', sdp: s.pc.localDescription.sdp, n: myName() }); }).catch(function () { hang(s); });
  }
  function gotSig(room, d, pub, o) {
    var s = ses[d];
    if (o.k === 'off') {
      if (s && s.off && !s.up && did < d && Date.now() - s.at < 2500) return; // hai bên cùng gọi: giữ cuộc gọi của máy mã nhỏ hơn, trừ khi cuộc gọi đó đã cũ (máy kia vừa mở lại nên không nhận được)
      s = make(room, d, pub);
      s.pc.setRemoteDescription({ type: 'offer', sdp: o.sdp }).then(function () { return flushIce(s); }).then(function () { return s.pc.createAnswer(); }).then(function (a) { return s.pc.setLocalDescription(a); })
        .then(function () { return sig(s, { k: 'ans', sdp: s.pc.localDescription.sdp }); }).catch(function () { hang(s); });
    } else if (!s) return;
    else if (o.k === 'ans') { if (s.pc.signalingState === 'have-local-offer') s.pc.setRemoteDescription({ type: 'answer', sdp: o.sdp }).then(function () { return flushIce(s); }).catch(function () { hang(s); }); }
    else if (o.k === 'ice') { if (s.pc.remoteDescription) s.pc.addIceCandidate(o.c).catch(function () { }); else s.ice.push(o.c); }
  }
  function flushIce(s) { return Promise.all(s.ice.splice(0).map(function (c) { return s.pc.addIceCandidate(c).catch(function () { }); })); }
  function ready(s) {
    if (s.up) return; s.up = true; s.tries = 0; clearTimeout(s.tm); blocked = 0; Object.keys(tried).forEach(function (id) { delete tried[id][s.did]; });
    tx(s, { t: 'hello', n: myName(), dn: dname(), v: 4 });
    if (s.own) { push(scan(true)); sendDig(s); } else { flushTo(s); ctlSend(s); }
    missing(); state();
  }
  function hello() { each(function (s) { tx(s, { t: 'hello', n: myName(), dn: dname(), v: 4 }); }); state(); }
  function tx(s, o) {
    if (!s.c || s.c.readyState !== 'open') return; var str = JSON.stringify(o);
    if (str.length < 50000) return s.c.send(str);
    var id = rid(6), n = Math.ceil(str.length / 50000); for (var i = 0; i < n; i++) s.c.send(JSON.stringify({ t: 'part', id: id, i: i, n: n, s: str.slice(i * 50000, (i + 1) * 50000) }));
  }
  // Phiên nối thẳng có thể đã chết sau khi khoá màn hình: hỏi thử, không trả lời thì bỏ để nối lại
  function probe(s) { if (!s.up || !(s.v >= 3)) return; var at = Date.now(); tx(s, { t: 'pi' }); setTimeout(function () { if (!s.dead && !(s.heard >= at)) hang(s); }, 3000); }
  function recv(s, str) {
    s.heard = Date.now();
    var o; try { o = JSON.parse(str); } catch (e) { return; }
    if (o.t === 'part') {
      if (!(o.n > 0 && o.n < 4000)) return; var p = s.parts[o.id] = s.parts[o.id] || []; p[o.i] = o.s;
      if (p.filter(function (x) { return x !== undefined; }).length === o.n) { delete s.parts[o.id]; recv(s, p.join('')); } return;
    }
    if (o.t === 'pi') return tx(s, { t: 'po' }); if (o.t === 'po') return;
    if (o.t === 'hello') { s.v = +o.v || 0; s.name = String(o.n || '').slice(0, 80); s.dname = String(o.dn || '').slice(0, 60); if (!s.own) nameIt(s.pub, s.name); else if (o.v >= 2 && (!s.sigs || o.v >= 4 && !s.kf)) { s.sigs = true; s.kf = o.v >= 4; sendDig(s, 1); } state(); }
    else if (o.t === 'want') return sendBlob(s, String(o.id));
    else if (o.t === 'blob') { if (busyX[o.id]) { s.inx[o.x] = { id: o.id, size: o.size, type: String(o.type || ''), got: 0, a: [] }; busyX[o.id].at = Date.now(); prog[o.id] = { p: 0, s: s.did, d: 'in' }; state(); } }
    else if (o.t === 'noblob') { delete busyX[o.id]; missing(); }
    else if (['msg', 'ctl', 'ctla', 'got'].indexOf(o.t) >= 0) { if (!s.own) chatIn(s, o); }
    else if (o.t === 'gotf') { fileDone(String(o.id)); }
    else if (!s.own) return; // từ đây chỉ dành cho máy của chính mình
    else if (o.t === 'have') { if (tried[o.id]) delete tried[o.id][s.did]; missing(); }
    else if (o.t === 'dig') { push(scan()); var c = M.compare(led, clean(o.d)); if (c.send.length) sendRecs(s, c.send); if (!o.re) sendDig(s, 1); }
    else if (o.t === 'recs') {
      var skip = get(SKIP, []), l = (Array.isArray(o.l) ? o.l : []).filter(function (x) { return x && !(String(x.k).slice(0, 2) === 'd:' && skip.indexOf(String(x.k).slice(2)) >= 0); });
      var ch = scan(); if (ch.length) push(ch);
      var r = M.merge(led, current(), l); apply(r); if (!me) return;
      tx(s, { t: 'ack', l: l.map(function (x) { return [x.k, x.u]; }) });
      tried = {}; var ks = Object.keys(r.put).concat(r.del); if (ks.length) each(function (x) { if (x.own && x !== s) sendRecs(x, ks); });
      lastSync = Date.now(); state();
    } else if (o.t === 'ack') {
      var dl = []; (o.l || []).forEach(function (x) { var q = led[x[0]]; if (q && q.u === x[1]) q.s = q.u; if (String(x[0]).slice(0, 2) === 'm:') dl.push(x[0].slice(2)); }); set(LED, led);
      delivered(dl.filter(function (i) { return msgs[i] && msgs[i].p === 'me' && msgs[i].did === did; })); lastSync = Date.now(); state();
    }
  }
  var lastSync = +localStorage.getItem('saleshub.link.at') || 0;
  function clean(d) { var o = {}; if (d && typeof d === 'object') Object.keys(d).forEach(function (k) { if (Array.isArray(d[k])) o[k] = d[k]; }); return o; }
  // Máy còn chạy bản cũ không biết mục chữ ký (g:) và sẽ hiểu nhầm là đã xoá: chỉ gửi cho máy báo v >= 2
  // Tương tự, nhóm Kho file (k:, o:) chỉ gửi cho máy báo v >= 4
  function okFor(s) { return function (k) { var g = k.slice(0, 2); return g === 'g:' ? !!s.sigs : /^[koqr]:/.test(g) ? !!s.kf : true; }; }
  function sendDig(s, re) { if (!led) return; var d = M.digest(led), ok = okFor(s); Object.keys(d).forEach(function (k) { if (!ok(k)) delete d[k]; }); tx(s, { t: 'dig', d: d, re: re ? 1 : 0 }); }
  function sendRecs(s, ks) { ks = ks.filter(okFor(s)); var cur = current(); for (var i = 0; i < ks.length; i += 200) tx(s, { t: 'recs', l: M.pack(led, cur, ks.slice(i, i + 200)) }); }
  function push(ks) { if (ks && ks.length) each(function (s) { if (s.own) sendRecs(s, ks); }); return ks; }

  /* ---------- gửi file theo khối nhỏ ---------- */
  function mayRead(s, id) { // người khác chỉ lấy được file mình đã gửi cho đúng người đó
    if (s.own) return /^(card|trip|doc|msg|note|wal|kf|por):/.test(id);
    return id.slice(0, 4) === 'msg:' && Object.keys(msgs).some(function (i) { var m = msgs[i]; return m.o && m.p === s.pub && m.f && 'msg:' + m.f.id === id; });
  }
  function sendBlob(s, id) {
    if (!mayRead(s, id)) return tx(s, { t: 'noblob', id: id });
    s.q = (s.q || Promise.resolve()).then(function () { return blobGet(id); }).then(function (b) {
      if (!(b instanceof Blob)) return tx(s, { t: 'noblob', id: id });
      var x = xid++; tx(s, { t: 'blob', id: id, x: x, size: b.size, type: b.type }); prog[id] = { p: 0, s: s.did, d: 'out' };
      function slot() { return s.f.bufferedAmount < HIGH ? Promise.resolve() : new Promise(function (r) { var t = setTimeout(r, 2000); s.f.onbufferedamountlow = function () { clearTimeout(t); r(); }; }); }
      function part(off) {
        if (s.dead) return; if (off >= b.size && b.size) return;
        // Đọc từng khúc 512 KB để không nạp cả file lớn vào bộ nhớ
        return b.slice(off, off + 512 * 1024).arrayBuffer().then(function (buf) {
          var i = 0; function next() {
            if (s.dead) return; if (i >= buf.byteLength && (i || buf.byteLength)) return;
            return slot().then(function () {
              while (!s.dead && (i < buf.byteLength || !buf.byteLength) && s.f.bufferedAmount < HIGH) {
                var n = Math.min(CHUNK, buf.byteLength - i), u = new Uint8Array(n + 4); new DataView(u.buffer).setUint32(0, x); u.set(new Uint8Array(buf, i, n), 4); s.f.send(u); i += n; if (!buf.byteLength) return;
              }
              return next();
            });
          }
          return next();
        }).then(function () { if (!b.size) return; if (prog[id]) { prog[id].p = Math.min(1, (off + 512 * 1024) / b.size); state(); } return part(off + 512 * 1024); });
      }
      return part(0);
    }).catch(function (e) { console.warn('link: gửi file lỗi', e); }).then(function () { delete prog[id]; state(); });
  }
  function chunk(s, buf) {
    if (!(buf instanceof ArrayBuffer) || buf.byteLength < 4) return;
    var t = s.inx[new DataView(buf).getUint32(0)]; if (!t) return;
    t.a.push(new Uint8Array(buf, 4)); t.got += buf.byteLength - 4; t.n = (t.n || 0) + 1; if (busyX[t.id]) busyX[t.id].at = Date.now();
    if (t.n % 64 === 0) { t.a = [new Blob(t.a)]; if (prog[t.id]) prog[t.id].p = t.got / t.size; state(); }
    if (t.got < t.size) return;
    delete s.inx[new DataView(buf).getUint32(0)]; delete prog[t.id];
    blobPut(t.id, new Blob(t.a, { type: t.type })).then(function () { tx(s, { t: 'gotf', id: t.id }); each(function (x) { if (x.own && x !== s) tx(x, { t: 'have', id: t.id }); }); emit('sh:blob', t.id); tell({ t: 'blob', id: t.id }); emit('sh:chat'); }, function () { SH.toast(T('Không lưu được file: bộ nhớ đã đầy', 'Couldn’t save the file: storage is full', 'ファイルを保存できません：容量不足です')); })
      .then(function () { delete busyX[t.id]; state(); pump(); });
  }
  function fileDone(id) { delete prog[id]; state(); }

  /* ---------- tin nhắn ---------- */
  // Thích / thu hồi tin: gửi như một lệnh nhỏ, nhớ lại cho tới khi máy kia báo đã nhận (máy kia chưa mở app thì gửi tiếp lần sau)
  var CTL = 'saleshub.chatctl', GONE = 'saleshub.chatgone';
  function cleanQ(q) { if (!q || typeof q !== 'object' || !/^[\w-]{8,40}$/.test(String(q.id))) return null; return { id: q.id, n: String(q.n || '').slice(0, 80), x: String(q.x || '').slice(0, 160) }; }
  function ctlSend(s) { var old = Date.now() - 14 * 864e5, a = get(CTL, []).filter(function (c) { return c.t > old; }); set(CTL, a); a.filter(function (c) { return c.p === s.pub; }).forEach(function (c) { tx(s, { t: 'ctl', i: c.i, k: c.k, id: c.id, v: c.v }); }); }
  function ctl(p, k, id, v) {
    var a = get(CTL, []).filter(function (c) { return !(c.p === p && c.k === k && c.id === id); }); a.push({ i: rid(8), p: p, k: k, id: id, v: v ? 1 : 0, t: Date.now() }); set(CTL, a.slice(-200));
    join(p); each(function (s) { if (s.pub === p && !s.own) ctlSend(s); });
    setTimeout(function () { get(CTL, []).forEach(function (c) { if (c.p === p && c.id === id && c.k === k) post(p, { t: 'ctl', i: c.i, k: k, id: id, v: c.v }).catch(function () { }); }); }, direct(p) ? 1200 : 0);
  }
  function fromCtl(s, o) {
    var p = peer(s.pub); if (!p || p.st !== 'ok' || !/^[\w-]{8,40}$/.test(String(o.id)) || !/^[\w-]{4,40}$/.test(String(o.i))) return;
    var m = msgs[o.id];
    if (o.k === 'like') { if (m && m.p === s.pub) { var lk = (m.lk & 1) | (o.v ? 2 : 0); if (lk !== (m.lk || 0)) { m.lk = lk; putMsg(m); push(scan()); } } }
    else if (o.k === 'recall') { if (m) { if (m.p === s.pub && !m.o) ACT.removeMsg(o.id); } else { var g = get(GONE, []); g.push(o.id); set(GONE, g.slice(-300)); } }
    back(s, { t: 'ctla', i: o.i });
  }
  function putMsg(m) { msgs[m.id] = m; msgRev++; return run('m', 'readwrite', function (s) { s.put(m); }).then(function () { emit('sh:chat'); tell({ t: 'chat' }); }); }
  function delivered(ids) { ids.forEach(function (i) { var m = msgs[i]; if (m && !m.ok) { m.ok = Date.now(); putMsg(m); } }); if (ids.length) push(scan()); }
  // Tin, thích, thu hồi đi theo hai đường: nối thẳng khi được, còn không thì qua hộp thư của trạm (đã mã hoá, trạm không đọc được)
  var BX = 'saleshub.chatbox', SMALL = 15000; // BX: {mã tin: {t: lúc gửi vào hộp thư, ok: trạm đã giữ}}
  function direct(pub) { return Object.keys(ses).some(function (d) { return ses[d].up && ses[d].pub === pub; }); }
  function post(pub, o, mid) { return shareSend(pub, { k: 'c', o: o }, mid); }
  function back(s, o) { if (s.box) post(s.pub, o).catch(function () { }); else tx(s, o); }
  function chatIn(s, o) {
    if (o.t === 'msg') return fromPeer(s, o.m);
    if (o.t === 'ctl') return fromCtl(s, o);
    if (o.t === 'ctla') return set(CTL, get(CTL, []).filter(function (c) { return !(c.i === o.i && c.p === s.pub); }));
    if (o.t === 'got' && msgs[o.id] && msgs[o.id].p === s.pub) delivered([o.id]);
  }
  function b64(b) { return b.arrayBuffer().then(function (a) { return b64u(new Uint8Array(a)); }); }
  function boxMsg(m) {
    var f = m.f && m.f.size <= SMALL ? blobGet('msg:' + m.f.id).then(function (b) { return b ? b64(b) : ''; }) : Promise.resolve('');
    var bx = get(BX, {}); Object.keys(bx).forEach(function (i) { if (!msgs[i] || msgs[i].ok) delete bx[i]; }); bx[m.id] = { t: Date.now() }; set(BX, bx);
    return f.then(function (b) { if (!msgs[m.id] || m.ok) return; var o = { id: m.id, x: m.x, f: m.f, q: m.q }; if (b) o.b = b; return post(m.p, { t: 'msg', m: o }, m.id); })
      .catch(function (e) { var l = get(BX, {}); delete l[m.id]; set(BX, l); console.warn('link: tin chỉ gửi được khi nối thẳng', e); });
  }
  // Gửi vào hộp thư các tin của máy này còn chờ; old: tin đã nằm trong hộp thư lâu mà chưa có hồi âm cũng gửi lại (máy kia vừa lên bản mới)
  function boxAll(pub, old) {
    var bx = get(BX, {}), now = Date.now();
    Object.keys(msgs).map(function (i) { return msgs[i]; }).filter(function (m) { return m.o && !m.ok && m.did === did && m.p !== 'me' && (!pub || m.p === pub) && (peer(m.p) || {}).st === 'ok' && (!bx[m.id] || old && now - bx[m.id].t > 60000); })
      .sort(function (a, b) { return a.t - b.t; }).reduce(function (p, m) { return p.then(function () { return boxMsg(m); }); }, Promise.resolve());
  }
  function fromPeer(s, m) {
    var p = peer(s.pub); if (!p || p.st !== 'ok' || !m || !/^[\w-]{8,40}$/.test(m.id)) return;
    if (msgs[m.id]) { if (msgs[m.id].p === s.pub) back(s, { t: 'got', id: m.id }); return; }
    if (get(GONE, []).indexOf(m.id) >= 0) { back(s, { t: 'got', id: m.id }); return; }
    var r = { id: m.id, p: s.pub, o: 0, t: Date.now(), x: String(m.x || '').slice(0, 20000) };
    var q = cleanQ(m.q); if (q) r.q = q;
    if (m.f && /^[\w-]{8,40}$/.test(m.f.id)) r.f = { id: m.f.id, name: String(m.f.name || 'file').slice(0, 200), size: +m.f.size || 0, type: String(m.f.type || '').slice(0, 100) }; if (r.f && m.f.n > 0) r.f.n = Math.min(999, Math.floor(m.f.n));
    var pre = r.f && typeof m.b === 'string' && m.b.length < SMALL * 1.4 ? Promise.resolve().then(function () { return blobPut('msg:' + r.f.id, new Blob([unb(m.b)], { type: r.f.type })); }) : null;
    if (pre) msgs[r.id] = r; // giữ chỗ để gói trùng không ghi hai lần
    return (pre || Promise.resolve()).catch(function () { }).then(function () { return putMsg(r); }).then(function () { back(s, { t: 'got', id: r.id }); emit('sh:msg', r); tell({ t: 'msg', m: r }); push(scan()); missing(); });
  }
  function flushTo(s) { Object.keys(msgs).map(function (i) { return msgs[i]; }).filter(function (m) { return m.o && m.p === s.pub && !m.ok; }).sort(function (a, b) { return a.t - b.t; }).forEach(function (m) { tx(s, { t: 'msg', m: { id: m.id, x: m.x, f: m.f, q: m.q } }); }); }
  function send(conv, o) { // o: {x: chữ, file: Blob}
    var m = { id: rid(12), p: conv, o: 1, did: did, t: Date.now(), x: o.x || '' }, w = Promise.resolve();
    var cq = cleanQ(o.q); if (cq) m.q = cq;
    if (o.file) { m.f = { id: rid(12), name: o.file.name || 'file', size: o.file.size, type: o.file.type || '' }; if (o.n) m.f.n = o.n; w = blobPut('msg:' + m.f.id, o.file); }
    return w.then(function () { return putMsg(m); }).then(function () { if (conv === 'me') push(scan()); else { join(conv); each(function (s) { if (s.pub === conv && !s.own) flushTo(s); }); push(scan());
      if ((peer(conv) || {}).st === 'ok') { if (direct(conv)) setTimeout(function () { if (msgs[m.id] && !m.ok) { boxAll(conv); each(function (s) { if (s.pub === conv) probe(s); }); } }, 1200); else boxAll(conv); } } return m; });
  }

  /* ---------- phòng của mình và phòng của người khác ---------- */
  function incoming(room, d, raw) {
    var o; try { o = JSON.parse(raw); } catch (e) { return; }
    if (typeof o.f !== 'string' || o.f.length > 100) return;
    keyFor(o.f).then(function (k) { return open(k, o.c); }).then(function (x) {
      if (o.f === me.pub) { if (knows(d)) gotSig(room, d, o.f, x); return; }
      var p = peer(o.f);
      if (x.k === 'hi') { if (p) { savePeer(o.f, { st: 'ok', name: p.name || x.n }); answer(room, d, o.f); } else askPeer(room, d, o.f, String(x.n || '').slice(0, 80)); return; }
      if (!p) return;
      if (x.k === 'ok') { savePeer(o.f, { st: 'ok', name: x.n || p.name }); emit('sh:paired', p); call(room, d, o.f); return; }
      if (p.st !== 'ok') return; saw(o.f, d, room);
      if (x.k === 'hey') return whisper(room, d, o.f, { k: 'yo' }); if (x.k === 'yo') return;
      gotSig(room, d, o.f, x);
    }).catch(function () { });
  }
  // Người kia có đang mở app không: hỏi qua trạm, không cần nối thẳng được
  var seen = {}; // {người: {máy: {r: phòng, at: lần cuối nghe thấy}}}
  function whisper(room, d, pub, o) { return keyFor(pub).then(function (k) { return seal(k, o); }).then(function (c) { room.send(JSON.stringify({ f: me.pub, c: c }), d); }); }
  function near(pub) { var l = seen[pub] || {}; return Object.keys(l).some(function (d) { return l[d].r.up && l[d].r.on[d] && Date.now() - l[d].at < 40000; }); }
  function saw(pub, d, room) { var was = near(pub); (seen[pub] = seen[pub] || {})[d] = { r: room, at: Date.now() }; if (!was) { state(); boxAll(pub, true); } }
  function answer(room, d, pub) { keyFor(pub).then(function (k) { return seal(k, { k: 'ok', n: myName() }); }).then(function (c) { room.send(JSON.stringify({ f: me.pub, c: c }), d); }); }
  var asking = {};
  function askPeer(room, d, pub, n) {
    if (asking[pub]) return; var ok = false;
    var s = SH.sheet('<h2>' + T('Kết nối với ' + SH.esc(n) + '?', 'Connect with ' + SH.esc(n) + '?', SH.esc(n) + 'さんと接続しますか？') + '</h2><p style="text-align:center;color:var(--ink2);margin:0 0 14px">' + T('Hai người sẽ nhắn tin và gửi file cho nhau.', 'You can message and send files to each other.', 'メッセージとファイルを送り合えます。') + '</p>' +
      '<div style="display:grid;gap:10px"><button class="btnp btn3d" data-a="y">' + T('Đồng ý', 'Accept', '承認') + '</button><button class="sc-ghost" data-close>' + T('Từ chối', 'Decline', '拒否') + '</button></div>', { onClose: function () { if (!ok) setTimeout(function () { delete asking[pub]; }, 60000); } }); asking[pub] = s;
    s.querySelector('[data-a=y]').onclick = function () { ok = true; delete asking[pub]; s.close(); savePeer(pub, { st: 'ok', name: n }); answer(room, d, pub); };
  }
  function savePeer(pub, o) {
    var a = peers(), p = a.filter(function (x) { return x.pub === pub; })[0], was = p && JSON.stringify(p);
    if (!p) { p = { pub: pub, at: Date.now() }; a.push(p); } Object.assign(p, o); if (JSON.stringify(p) === was) return p;
    set(PEER, a); push(scan()); emit('sh:chat'); tell({ t: 'chat' }); return p;
  }
  function nameIt(pub, n) { var p = peer(pub); if (p && n && p.name !== n) savePeer(pub, { name: n }); }
  function ownRoom() {
    if (own$ || !paired()) return;
    own$ = 'wait'; roomOf(me.pub).then(function (id) {
      var r = own$ = Room(id, { owner: true, box: function (l) { boxIn(r, l); }, up: function () { flushOut(); }, peers: function (l) { l.forEach(function (d) { if (knows(d)) call(r, d, me.pub); }); }, join: function (d) { fresh(r, d); }, msg: function (d, m) { incoming(r, d, m); } });
    });
  }
  function join(pub) { // vào phòng của người khác để tìm máy đang mở của họ
    var p = peer(pub); if (!p || rooms[pub]) return; rooms[pub] = 'wait';
    roomOf(pub).then(function (id) {
      function knock(d) { var q = peer(pub); if (!q || knows(d)) return; /* máy của chính mình cũng đang tìm người này: hai máy gặp nhau ở phòng riêng */ if (q.st === 'ok') { whisper(r, d, pub, { k: 'hey' }); return call(r, d, pub); } keyFor(pub).then(function (k) { return seal(k, { k: 'hi', n: myName() }); }).then(function (c) { r.send(JSON.stringify({ f: me.pub, c: c }), d); }); }
      var r = rooms[pub] = Room(id, { up: function () { flushOut(); }, ok: function (i) { outDone(i); }, peers: function (l) { l.forEach(knock); }, join: function (d) { fresh(r, d); knock(d); }, msg: function (d, m) { incoming(r, d, m); } });
    });
  }
  function knows(d) { return get(DEV, []).some(function (x) { return x.did === d; }); }
  setInterval(function () { if (!leader || !me) return; joinAll(); if (own$ && own$.on) Object.keys(own$.on).forEach(function (d) { if (did < d && !ses[d] && knows(d)) call(own$, d, me.pub, 1); });
    if (document.hidden) return; beat++;
    Object.keys(rooms).forEach(function (pub) { var r = rooms[pub], l = seen[pub] || {}; if (r === 'wait' || !r.up || direct(pub)) return; Object.keys(l).forEach(function (d) { if (!r.on[d]) return; whisper(r, d, pub, { k: 'hey' }); if (beat % 5 === 0 && did < d && !ses[d]) call(r, d, pub, 3); }); });
    state();
  }, 12000);
  var beat = 0;
  function joinAll() { peers().forEach(function (p) { join(p.pub); }); flushOut(); }

  /* ---------- hộp thư tạm cho Công tác chung và Chat ---------- */
  // Gói gửi người khác đã mã hoá bằng khoá chung của hai người; nằm trong outbox đến khi trạm báo đã lưu
  function outList() { return get(OUT, []).filter(function (x) { return x && Date.now() - x.t < 14 * 864e5; }); }
  function flushOut() {
    if (!leader || !me) return; var l = outList();
    l.forEach(function (x) { var r = rooms[x.pub]; if (!peer(x.pub)) return; if (!r) join(x.pub); else if (r !== 'wait' && r.up) r.box(x.i, x.m); });
  }
  function outDone(i) { var l = outList(), hit = l.filter(function (x) { return x.i === i; })[0]; if (hit && hit.mid) { var bx = get(BX, {}); if (bx[hit.mid]) { bx[hit.mid].ok = 1; set(BX, bx); emit('sh:chat'); tell({ t: 'chat' }); } } var n = l.filter(function (x) { return x.i !== i; }); if (n.length !== l.length) set(OUT, n); }
  function shareSend(pub, obj, mid) {
    if (!peer(pub)) return Promise.reject(new Error(T('Chưa kết nối với người này', 'Not connected with this person', 'この人とは未接続です')));
    return keyFor(pub).then(function (k) { return seal(k, obj); }).then(function (c) {
      var m = JSON.stringify({ f: me.pub, c: c }); if (m.length > 30000) throw new Error('too big');
      var x = { i: rid(12), pub: pub, m: m, t: Date.now() }; if (mid) x.mid = mid; set(OUT, outList().concat(x)); flushOut(); return true;
    });
  }
  // Gói từ hộp thư của mình: giải mã, chuyển cho Công tác chung, xong mới báo trạm xoá
  function boxIn(room, l) {
    if (!leader || !me || !Array.isArray(l)) return;
    // Lần lượt theo giờ gửi, để tin không bị đảo thứ tự
    l.slice().sort(function (a, b) { return (a && a.t || 0) - (b && b.t || 0); }).forEach(function (x) { boxQ = boxQ.then(function () { return boxOne(room, x); }); });
  }
  var boxQ = Promise.resolve();
  function boxOne(room, x) {
    if (!x || typeof x.i !== 'string' || typeof x.m !== 'string') return; var o; try { o = JSON.parse(x.m); } catch (e) { return room.ack([x.i]); }
    if (!o || typeof o.f !== 'string' || o.f.length > 100 || typeof o.c !== 'string') return room.ack([x.i]);
    var p = peer(o.f); if (!p || p.st !== 'ok') return; // chưa kết nối với người gửi: giữ lại trong hộp thư
    return keyFor(o.f).then(function (k) { return open(k, o.c); }).then(function (y) { return { y: y }; }, function () { return { bad: 1 }; }).then(function (r) {
      if (r.bad || !r.y) return room.ack([x.i]);
      if (r.y.k === 'c' && r.y.o) return Promise.resolve(chatIn({ pub: o.f, box: 1 }, r.y.o)).then(function () { room.ack([x.i]); });
      return Promise.resolve(SH.share && SH.share.recv ? SH.share.recv(o.f, r.y) : Promise.reject(new Error('no share'))).then(function () { room.ack([x.i]); });
    }).catch(function (e) { console.warn('link: chưa nhận được gói', e); });
  }

  /* ---------- ghép máy ---------- */
  var once = null;
  function selfDev() { var a = get(DEV, []); if (!a.some(function (x) { return x.did === did; })) { a.push({ did: did, name: dname(), k: isPC ? 'pc' : 'phone', at: Date.now() }); set(DEV, a); } }
  function addDev(o) { selfDev(); var a = get(DEV, []).filter(function (x) { return x.did !== o.did; }); a.push({ did: o.did, name: String(o.dn).slice(0, 60), k: o.kind === 'pc' ? 'pc' : 'phone', at: Date.now() }); set(DEV, a); }
  function busyMe() { return !!(own().length || peers().length); }
  function oneTime(secret, wait) {
    if (once) once.close(); var key, room, done = false;
    return Promise.all([sha('saleshub-pair-room:' + secret).then(b64u), sha('saleshub-pair-key:' + secret).then(aes)]).then(function (a) {
      key = a[1];
      function say(o, to) { return seal(key, o).then(function (c) { room.send(c, to); }); }
      function claim(d) { say({ k: 'claim', did: did, dn: dname(), kind: isPC ? 'pc' : 'phone', own: busyMe() }, d); }
      function idOf() { return { k: 'id', me: me, did: did, dn: dname(), kind: isPC ? 'pc' : 'phone' }; }
      function fin() { if (done) return; done = true; setTimeout(function () { room.close(); if (once === room) once = null; }, 1500); restart(); emit('sh:paired', null); tell({ t: 'paired' }); }
      room = once = Room(a[0], {
        peers: function (l) { if (!wait) l.forEach(claim); }, join: function (d) { if (!wait) claim(d); },
        msg: function (d, m) {
          open(key, m).then(function (o) {
            if (done) return;
            if (o.k === 'claim' && wait) { addDev(o); if (o.own && !busyMeBefore) return say({ k: 'take', did: did, dn: dname(), kind: isPC ? 'pc' : 'phone' }, d); return say(idOf(), d); }
            if (o.k === 'take' && !wait) { addDev(o); return say(idOf(), d).then(fin); }
            if (o.k === 'id') { addDev(o); return saveMe(o.me).then(function () { return say({ k: 'done' }, d); }).then(fin); }
            if (o.k === 'done') fin();
          }).catch(function () { });
        }
      });
      var busyMeBefore = busyMe();
      setTimeout(function () { if (once === room && !done) { room.close(); once = null; } }, 5 * 60000);
    });
  }
  function restart() { if (own$ && own$.close) own$.close(); own$ = null; Object.keys(rooms).forEach(function (k) { if (rooms[k].close) rooms[k].close(); }); rooms = {}; Object.keys(ses).forEach(function (d) { hang(ses[d]); }); led = get(LED, null); start2(); }
  function start2() { if (!me || !leader) return; scan(true); ownRoom(); joinAll(); boxAll(); state(); }
  function reset() { // máy này bị gỡ khỏi nhóm: dữ liệu trong máy giữ nguyên, chỉ thôi kết nối
    localStorage.removeItem(DEV); localStorage.removeItem(PEER); localStorage.removeItem(LED); led = null;
    return newMe().then(saveMe).then(function () { restart(); emit('sh:chat'); SH.toast(T('Máy này đã được gỡ khỏi nhóm đồng bộ', 'This device was removed from sync', 'この端末は同期から外されました')); });
  }

  /* ---------- một cửa sổ giữ kết nối, các cửa sổ khác nhờ qua kênh chung ---------- */
  var leader = false, bc = window.BroadcastChannel ? new BroadcastChannel('sh-link') : null, waiting = {}, st = {}, stT;
  function tell(o) { if (bc) bc.postMessage(o); }
  function snapshot() {
    var on = {}, how = {}; Object.keys(ses).forEach(function (d) { if (ses[d].up) { on[d] = 1; how[ses[d].pub] = 1; } }); peers().forEach(function (p) { if (near(p.pub)) how[p.pub] = how[p.pub] || 2; }); // 1: nối thẳng, 2: qua trạm
    return { ready: !!me, relay: !!relay(), up: !!(own$ && own$.up), on: on, how: how, prog: Object.assign({}, prog), at: lastSync, blocked: blocked, name: me ? localStorage.getItem(NAME) || me.name : '', pub: me ? me.pub : '' };
  }
  function state() { clearTimeout(stT); stT = setTimeout(function () { if (!leader) return; st = snapshot(); if (lastSync) localStorage.setItem('saleshub.link.at', lastSync); emit('sh:link', st); tell({ t: 'st', st: st }); }, 60); }
  var ACT = {
    send: function (c, o) { return send(c, o).then(function (m) { return m.id; }); },
    mine: function () { return BASE + 'p.' + me.pub + '.' + b64u(enc.encode(myName())); },
    invite: function () { var s = rid(16); return oneTime(s, true).then(function () { return BASE + 'o.' + s; }); },
    accept: function (txt) {
      var m = /link=([po])\.([\w-]+)(?:\.([\w-]+))?/.exec(String(txt)); if (!m) return Promise.reject(new Error(T('Mã này không phải của MeishiDesk', 'This isn’t a MeishiDesk code', 'MeishiDeskのコードではありません')));
      if (m[1] === 'o') return oneTime(m[2], false).then(function () { return 'device'; });
      if (m[2] === me.pub) return Promise.reject(new Error(T('Đây là mã của chính bạn', 'This is your own code', 'これはご自身のコードです')));
      var n = ''; try { n = dec.decode(unb(m[3] || '')).slice(0, 80); } catch (e) { }
      return keyFor(m[2]).then(function () { savePeer(m[2], { name: n || '?', st: (peer(m[2]) || {}).st || 'wait' }); ownRoom(); join(m[2]); return 'peer'; }, function () { delete keys[m[2]]; throw new Error(T('Mã QR bị lỗi', 'Damaged QR code', 'QRコードが壊れています')); });
    },
    rename: function (n) { me.name = String(n).trim().slice(0, 80); localStorage.setItem(NAME, me.name); return saveMe(me).then(function () { push(scan()); hello(); }); },
    renameDev: function (d, n) { var a = get(DEV, []); a.forEach(function (x) { if (x.did === d) x.name = String(n).trim().slice(0, 60) || x.name; }); set(DEV, a); push(scan()); emit('sh:chat'); },
    removeDev: function (d) { set(DEV, get(DEV, []).filter(function (x) { return x.did !== d; })); push(scan()); setTimeout(function () { if (ses[d]) hang(ses[d]); }, 1500); emit('sh:chat'); },
    nick: function (p, n) { if (!peer(p)) return; savePeer(p, { nick: String(n || '').trim().slice(0, 60) }); },
    removePeer: function (p) { set(PEER, peers().filter(function (x) { return x.pub !== p; })); push(scan()); if (rooms[p] && rooms[p].close) rooms[p].close(); delete rooms[p]; each(function (s) { if (s.pub === p) hang(s); }); emit('sh:chat'); },
    removeMsg: function (i) { var m = msgs[i]; if (!m) return; delete msgs[i]; set(OUT, outList().filter(function (x) { return x.mid !== i; })); msgRev++; if (led && led['m:' + i]) { led['m:' + i] = { h: '', u: Date.now(), s: 0, d: 1 }; set(LED, led); push(['m:' + i]); } if (m.f) run('f', 'readwrite', function (s) { s.delete(m.f.id); }); return run('m', 'readwrite', function (s) { s.delete(i); }).then(function () { emit('sh:chat'); tell({ t: 'chat' }); }); },
    like: function (i, v) { var m = msgs[i]; if (!m) return; var lk = (v ? 1 : 0) | (m.lk & 2); if (lk === (m.lk || 0)) return; m.lk = lk; return putMsg(m).then(function () { if (m.p !== 'me') ctl(m.p, 'like', i, v); push(scan()); }); },
    recall: function (i) { var m = msgs[i]; if (!m) return; if (m.p !== 'me' && m.o) ctl(m.p, 'recall', i, 1); return ACT.removeMsg(i); },
    shareSend: shareSend,
    // Kho file: máy này muốn file gốc ngay. true = đang nối thẳng với máy khác của mình nên đã xin
    want: function (id) { if (!/^(kf|doc|por):[\w-]{3,40}$/.test(id) || !Object.keys(ses).some(function (d) { return ses[d].up && ses[d].own; })) return false; delete tried[id]; queue = queue.filter(function (x) { return x[0] !== id; }); if (!busyX[id]) queue.unshift([id, '']); pump(); return true; },
    sync: function () { wake(); push(scan(true)); each(function (s) { if (s.own) sendDig(s); }); missing(); }
  };
  function act(n) {
    var a = [].slice.call(arguments, 1);
    if (leader || !bc) return boot.then(function () { return ACT[n].apply(null, a); });
    return new Promise(function (res, rej) { var id = rid(6); waiting[id] = [res, rej]; tell({ t: 'act', id: id, n: n, a: a }); setTimeout(function () { if (waiting[id]) { delete waiting[id]; rej(new Error(T('Chưa kết nối được', 'Not connected', '接続できません'))); } }, 15000); });
  }
  if (bc) bc.onmessage = function (e) {
    var o = e.data;
    if (o.t === 'act' && leader && ACT[o.n]) boot.then(function () { return ACT[o.n].apply(null, o.a); }).then(function (r) { tell({ t: 'res', id: o.id, r: r }); }, function (x) { tell({ t: 'res', id: o.id, e: x.message }); });
    else if (o.t === 'res' && waiting[o.id]) { var w = waiting[o.id]; delete waiting[o.id]; if (o.e) w[1](new Error(o.e)); else w[0](o.r); }
    else if (o.t === 'st' && !leader) { st = o.st; emit('sh:link', st); }
    else if (o.t === 'chat' && !leader) loadMsgs().then(function () { emit('sh:chat'); });
    else if (o.t === 'blob') { emit('sh:blob', o.id); emit('sh:chat'); }
    else if (o.t === 'msg' && !leader) emit('sh:msg', o.m);
    else if (o.t === 'paired') emit('sh:paired', null);
    else if (o.t === 'ev') emit(o.n, 'win');
    else if (o.t === 'ask' && leader) state();
  };
  // Cửa sổ khác vừa ghi dữ liệu: nạp lại phần đang giữ trong bộ nhớ của cửa sổ này
  window.addEventListener('storage', function (e) {
    if (e.key === 'calData' && SH.calendar && e.newValue) { try { SH.calendar.state.data = Object.assign({ leaves: [], events: [], trips: [] }, JSON.parse(e.newValue)); } catch (x) { return; } }
    else if (e.key === 'sh.trips.v1' && SH.trips && SH.trips.reload) SH.trips.reload();
    else if (e.key === LED && !leader) led = get(LED, null);
    else if ([PEER, DEV, READ].indexOf(e.key) >= 0) { emit('sh:chat'); return; }
    else if (['saleshub.contacts', NOTE].indexOf(e.key) < 0 && Object.keys(SINGLES).every(function (k) { return SINGLES[k] !== e.key; })) return;
    refresh();
  });
  function loadMsgs() { return run('m', 'readonly', function (s) { return s.getAll(); }).then(function (a) { msgs = {}; a.forEach(function (m) { msgs[m.id] = m; }); }); }
  var hidAt = 0; // điện thoại ẩn quá 4 giây: kết nối cũ gần như chắc đã chết, nối lại ngay
  function wake(hard) { hard = hard === true; if (own$ && own$.wake) own$.wake(hard); Object.keys(rooms).forEach(function (k) { if (rooms[k].wake) rooms[k].wake(hard); }); if (once) once.wake(); each(probe); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { hidAt = Date.now(); return; } wake(!isPC && hidAt && Date.now() - hidAt > 4000); hidAt = 0; push(scan()); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) wake(); });
  window.addEventListener('online', wake);

  var boot = run('kv', 'readonly', function (s) { return s.get('me'); }).then(function (x) { if (x) { me = x; return; } return newMe().then(saveMe); })
    .then(function () { return run('kv', 'readonly', function (s) { return s.get('pend'); }); }).then(function (p) { pend = p || {}; return Promise.all([loadMsgs(), loadDocs(), loadSigs(), loadWal(), loadKf()]); });
  function lead() { leader = true; boot.then(function () { if (!kfReady) return loadKf(); }).then(function () { if (me.name && !localStorage.getItem(NAME)) localStorage.setItem(NAME, me.name); led = get(LED, null); start2(); setInterval(function () { push(scan()); }, 1500); }); }
  // Chờ các phần khác nạp xong mới dò dữ liệu, tránh tưởng nhầm là dữ liệu bị xoá
  window.addEventListener('load', function () {
    if (navigator.locks) { navigator.locks.request('sh-link', function () { lead(); return new Promise(function () { }); }); tell({ t: 'ask' }); } else lead();
  });

  SH.link = {
    act: act, ready: boot, did: did, state: function () { return st; }, name: myName, devices: function () { return get(DEV, []); }, own: own, peers: peers, paired: paired,
    msgs: function (conv) { return Object.keys(msgs).map(function (i) { return msgs[i]; }).filter(function (m) { return !conv || m.p === conv; }).sort(function (a, b) { return a.t - b.t; }); },
    file: function (id) { return run('f', 'readonly', function (s) { return s.get(id); }); },
    mine: function (m) { return m.p === 'me' ? m.did === did : !!m.o; },
    unread: function (conv) { var r = get(READ, {}); return Object.keys(msgs).filter(function (i) { var m = msgs[i]; return (!conv || m.p === conv) && !SH.link.mine(m) && m.t > (r[m.p] || 0); }).length; },
    read: function (conv) { var r = get(READ, {}), n = SH.link.unread(conv); if (!n) return; r[conv] = Date.now(); set(READ, r); emit('sh:unread'); },
    lost: function () { return get(LOST, []); }, boxed: function (id) { return !!(get(BX, {})[id] || {}).ok; }, // trạm đã giữ tin, chờ máy kia nhận
    // Dành cho link/drive.js: đường đồng bộ qua Google Drive khi hai máy không cùng mở
    _: {
      active: function () { return leader && !!me && own().length > 0; }, scan: function () { return push(scan()); }, led: function () { return led || {}; },
      pack: function () { return M.pack(led, current(), Object.keys(led)); },
      take: function (l) { push(scan()); var r = M.merge(led, current(), l); apply(r); if (!me) return; var ks = Object.keys(r.put).concat(r.del); if (ks.length) push(ks); lastSync = Date.now(); state(); },
      saved: function (l) { l.forEach(function (x) { var q = led[x.k]; if (q && q.u === x.u) q.s = q.u; }); set(LED, led); lastSync = Date.now(); state(); },
      leader: function () { return leader && !!me; }, key: function () { return keyFor(me.pub); }, seal: seal, open: open, pub: function () { return me.pub; }, up: function () { return Object.keys(ses).some(function (d) { return ses[d].up && ses[d].own; }); },
      msgs: function () { return msgs; }, walUsed: function () { var u = {}; if (!walReady) return null; Object.keys(walMeta).forEach(function (i) { (walMeta[i].photos || []).forEach(function (q) { u[q.id] = { type: q.type || 'image/jpeg' }; }); }); return u; }, blobGet: blobGet, blobPut: function (id, b) { return blobPut(id, b).then(function () { emit('sh:blob', id); emit('sh:chat'); tell({ t: 'blob', id: id }); }); }
    }
  };
})();
