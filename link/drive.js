/* SalesHub — đồng bộ giữa các máy của mình qua Google Drive, dùng khi hai máy không cùng mở app.
 * - SalesHub-sync.json: toàn bộ mục đã mã hoá bằng khoá của nhóm máy. Đọc, ghép, rồi mới ghi lại.
 * - SalesHub-file-…: file gửi trong Chat khi máy kia đang tắt, tự xoá sau 7 ngày.
 * - SalesHub-note-…: file đính kèm trong Ghi chú, giữ tới khi ghi chú bị xoá.
 * Tách khỏi bản sao lưu (settings/drive.js) và Google Sheet. Chỉ chạy khi phiên Google còn hạn, không tự mở cửa sổ đăng nhập. */
(function () {
  'use strict';
  var SH = window.SalesHub, X = SH.link._, API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  var NAME = 'SalesHub-sync.json', PRE = 'SalesHub-file-', KEEP = 7 * 864e5, MAX = 25 * 1048576, seen = '', busy = false, cleaned = 0, gaveUp = {};
  function tok() { return SH.peekToken(); }
  function req(t, url, opt) { opt = opt || {}; opt.headers = Object.assign({ Authorization: 'Bearer ' + t }, opt.headers); return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; }); }
  function query(t, q, n) { return req(t, API + '?q=' + encodeURIComponent(q + ' and trashed=false') + '&orderBy=modifiedTime%20desc&pageSize=' + n + '&fields=files(id,name,modifiedTime,version)').then(function (r) { return r.json(); }).then(function (j) { return j.files || []; }); }
  function put(t, id, name, blob) {
    return req(t, UP + (id ? '/' + encodeURIComponent(id) : '') + '?uploadType=resumable&fields=id,version', { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(id ? {} : { name: name }) })
      .then(function (r) { return req(t, r.headers.get('Location'), { method: 'PUT', body: blob }); }).then(function (r) { return r.json(); });
  }
  function records(t) {
    var file;
    return query(t, "name='" + NAME + "'", 1).then(function (l) {
      file = l[0]; if (!file || seen === file.id + file.version) return null;
      return req(t, API + '/' + encodeURIComponent(file.id) + '?alt=media').then(function (r) { return r.text(); })
        .then(function (x) { return X.key().then(function (k) { return X.open(k, x); }); }).then(function (o) { return o.l.concat(o.g || [], o.f || []); }, function () { return []; }); // khoá cũ sau khi ghép lại: ghi đè bằng bản mới
    }).then(function (l) {
      X.scan(); if (l) X.take(l);
      if (l) last = ver(l); var mine = ver(X.pack()); if (file && mine === last) { seen = file.id + file.version; return; }
      var all = X.pack(); // chữ ký để riêng ở g: máy còn bản cũ chỉ đọc l nên không hiểu nhầm là đã xoá
      // Kho file (k:, o:) để riêng ở f, cùng lý do
      function grp(x) { var g = x.k.slice(0, 2); return g === 'g:' ? 'g' : /^[koqr]:/.test(g) ? 'f' : 'l'; }
      return X.key().then(function (k) { return X.seal(k, { v: 1, l: all.filter(function (x) { return grp(x) === 'l'; }), g: all.filter(function (x) { return grp(x) === 'g'; }), f: all.filter(function (x) { return grp(x) === 'f'; }) }); })
        .then(function (c) { return put(t, file && file.id, NAME, new Blob([c])); }).then(function (j) { last = ver(all); seen = j.id + j.version; X.saved(all); });
    });
  }
  var last = '';
  function ver(l) { return l.map(function (x) { return x.k + x.u; }).sort().join('|'); }
  // File trong hội thoại giữa các máy của mình: gửi lên nếu máy kia chưa nhận, lấy về nếu máy này chưa có
  function files(t) {
    if (X.up()) return; var ms = X.msgs(), l = Object.keys(ms).map(function (i) { return ms[i]; }).filter(function (m) { return m.f && m.p === 'me' && !gaveUp[m.f.id] && Date.now() - m.t < KEEP; });
    return l.reduce(function (p, m) {
      return p.then(function () { return X.blobGet('msg:' + m.f.id); }).then(function (b) {
        var mine = m.did === SH.link.did, name = PRE + m.f.id;
        if (mine ? (m.ok || m.dr || !b || b.size > MAX) : !!b) return;
        if (mine) return b.arrayBuffer().then(function (a) { return lock(a); }).then(function (c) { return put(t, '', name, new Blob([c])); }).then(function () { gaveUp[m.f.id] = 1; });
        return query(t, "name='" + name + "'", 1).then(function (r) { if (!r[0]) return; return req(t, API + '/' + encodeURIComponent(r[0].id) + '?alt=media').then(function (x) { return x.arrayBuffer(); }).then(unlock).then(function (a) { return X.blobPut('msg:' + m.f.id, new Blob([a], { type: m.f.type })); }); });
      });
    }, Promise.resolve());
  }
  /* File cần có đủ ở mọi máy: nằm trên Drive chừng nào mục còn, xoá mục thì xoá luôn. sent = {mã file: 1} do máy này gửi lên.
   * - Ghi chú: file đính kèm.  - Ví giấy tờ: ảnh và file của từng khung (Kevin 30/12: Ví phải tự tải đủ 100%, cả khi máy kia đang tắt). */
  var KEPT = [
    { pre: 'SalesHub-note-', sent: 'saleshub.notes.sent', id: 'note:', used: function () { return localStorage.getItem('saleshub.notes') === null ? null : SH.notes.used(); }, keys: function () { return SH.notes.keys(); }, blob: function (i) { return SH.notes.blob(i); } },
    // Chứng từ trong Công tác (Kevin 30/12): vẫn tải đủ, thêm đường qua Drive khi máy kia đang tắt
    { pre: 'SalesHub-trip-', sent: 'saleshub.trips.sent', id: 'trip:', used: function () { if (!SH.trips || !SH.trips.data || localStorage.getItem('sh.trips.v1') === null) return null; var u = {}; (SH.trips.data().exps || []).forEach(function (e) { (e.att || []).forEach(function (f) { if (f && f.id) u[f.id] = { type: f.type || '' }; }); }); return u; }, keys: function () { return idbKeys('sh-trips', 'f'); }, blob: function (i) { return X.blobGet('trip:' + i); } },
    { pre: 'SalesHub-wal-', sent: 'saleshub.wallet.sent', id: 'wal:', used: function () { return SH.wallet && SH.wallet.sync ? X.walUsed() : null; }, keys: function () { return SH.wallet.sync.keys(); }, blob: function (i) { return SH.wallet.sync.blob(i); } }
  ];
  function idbKeys(name, st) { return new Promise(function (res) { var q = indexedDB.open(name); q.onerror = function () { res([]); }; q.onsuccess = function () { var d = q.result; if (!d.objectStoreNames.contains(st)) { d.close(); return res([]); } var r = d.transaction(st).objectStore(st).getAllKeys(); r.onsuccess = function () { d.close(); res(r.result || []); }; r.onerror = function () { d.close(); res([]); }; }; }); }
  // first = chạy trước khi ghi danh sách: chỉ gửi file lên, để máy kia thấy mục mới là lấy được file ngay
  function kept(t, first) { return KEPT.reduce(function (p, c) { return p.then(function () { return keptOne(t, first, c); }).catch(function (e) { console.warn('link: Drive', c.pre, e.message); }); }, Promise.resolve()); }
  function keptOne(t, first, c) {
    var u = c.used(); if (X.up() || !u) return; var sent = SH.jget(c.sent, {}); function mark() { localStorage.setItem(c.sent, JSON.stringify(sent)); }
    function find(id) { return query(t, "name='" + c.pre + id + "'", 1).then(function (r) { return r[0]; }); }
    return Object.keys(sent).filter(function (id) { return !u[id] && !first; }).reduce(function (p, id) {
      return p.then(function () { return find(id); }).then(function (f) { return f && req(t, API + '/' + encodeURIComponent(f.id), { method: 'DELETE' }); }).then(function () { delete sent[id]; mark(); });
    }, Promise.resolve()).then(function () { return c.keys(); }).then(function (h) {
      return Object.keys(u).filter(function (id) { return !sent[id] || h.indexOf(id) < 0; }).reduce(function (p, id) {
        return p.then(function () {
          var mk = c.pre + id;
          if (h.indexOf(id) < 0) return first || Date.now() - (miss[mk] || 0) < 120000 ? null : find(id).then(function (f) { if (!f) { miss[mk] = Date.now(); return; } return req(t, API + '/' + encodeURIComponent(f.id) + '?alt=media').then(function (x) { return x.arrayBuffer(); }).then(unlock).then(function (a) { return X.blobPut(c.id + id, new Blob([a], { type: u[id].type || '' })); }); });
          return c.blob(id).then(function (b) { if (!b || b.size > MAX) return; return find(id).then(function (f) { return f || b.arrayBuffer().then(lock).then(function (x) { return put(t, '', mk, new Blob([x])); }); }).then(function () { sent[id] = 1; mark(); }); });
        });
      }, Promise.resolve());
    });
  }
  /* Kho file: file mới (dưới 7 ngày) của máy này để một bản tạm trên Drive, máy kia chạm mở là lấy được dù máy này đang tắt.
   * Quá 7 ngày thì bản tạm bị xoá; lúc đó phải mở MeishiDesk ở máy giữ file (mẫu đã duyệt 27/12). */
  // Ba nơi theo kiểu ảnh nhỏ (Kevin 30/12): Kho file (kf:), Tài liệu PDF (doc:), Ảnh chân dung (por:)
  var KPRE = 'SalesHub-kf-', TMP = { kf: KPRE, doc: 'SalesHub-doc-', por: 'SalesHub-por-' }, KSENT = 'saleshub.files.sent';
  function idbAll(name, st) { return new Promise(function (res) { var q = indexedDB.open(name); q.onerror = function () { res([]); }; q.onsuccess = function () { var d = q.result; if (!d.objectStoreNames.contains(st)) { d.close(); return res([]); } var r = d.transaction(st).objectStore(st).getAll(); r.onsuccess = function () { d.close(); res(r.result || []); }; r.onerror = function () { d.close(); res([]); }; }; }); }
  // [{key, created, holder}] của máy này, kèm cách lấy file
  function fresh() {
    var me = SH.link.did, now = Date.now(), out = [];
    return Promise.all([idbAll('sh-files', 'f'), idbAll('sh-docs', 'f'), idbAll('sh-portraits', 'p')]).then(function (a) {
      a[0].forEach(function (f) { if (f.blob instanceof Blob && f.h === me && now - f.created < KEEP) out.push({ key: 'kf:' + f.id, c: f.created }); });
      a[1].forEach(function (d) { if ((d.blob || d.bytes) && d.h === me && now - d.created < KEEP) out.push({ key: 'doc:' + d.id, c: d.created }); });
      a[2].forEach(function (p) { if (p.hd === me && now - p.created < KEEP) out.push({ key: 'por:' + p.id, c: p.created }); });
      return out;
    });
  }
  function kfUp(t) {
    var sent = SH.jget(KSENT, {}), now = Date.now();
    Object.keys(sent).forEach(function (id) { if (now - sent[id] > KEEP) delete sent[id]; });
    return fresh().then(function (l) {
      return l.filter(function (x) { return !sent[x.key]; }).reduce(function (p, x) {
        var g = x.key.slice(0, x.key.indexOf(':')), name = TMP[g] + x.key.slice(g.length + 1);
        return p.then(function () { return X.blobGet(x.key); }).then(function (b) {
          if (!(b instanceof Blob) || !b.size || b.size > MAX) return;
          return query(t, "name='" + name + "'", 1).then(function (r) { return r[0] || b.arrayBuffer().then(lock).then(function (c) { return put(t, '', name, new Blob([c])); }); })
            .then(function () { sent[x.key] = x.c; localStorage.setItem(KSENT, JSON.stringify(sent)); });
        });
      }, Promise.resolve());
    });
  }
  // Máy này chạm mở file chỉ có ở máy kia: lấy bản tạm trên Drive. Trả về Blob, hoặc null nếu không có
  function driveGet(key, type) {
    var g = key.slice(0, key.indexOf(':')), t = tok(); if (!t || !navigator.onLine || !TMP[g]) return Promise.resolve(null);
    return query(t, "name='" + TMP[g] + key.slice(g.length + 1) + "'", 1).then(function (r) {
      if (!r[0]) return null;
      return req(t, API + '/' + encodeURIComponent(r[0].id) + '?alt=media').then(function (x) { return x.arrayBuffer(); }).then(unlock).then(function (a) { var b = new Blob([a], { type: type || '' }); return X.blobPut(key, b).then(function () { return b; }); });
    });
  }
  var miss = {};
  function lock(a) { var iv = crypto.getRandomValues(new Uint8Array(12)); return X.key().then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, a); }).then(function (c) { var u = new Uint8Array(12 + c.byteLength); u.set(iv); u.set(new Uint8Array(c), 12); return u; }); }
  function unlock(a) { return X.key().then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(a, 0, 12) }, k, new Uint8Array(a, 12)); }); }
  function clean(t) {
    if (Date.now() - cleaned < 6 * 3600000) return; cleaned = Date.now();
    var pres = [PRE].concat(Object.keys(TMP).map(function (g) { return TMP[g]; }));
    return query(t, '(' + pres.map(function (p) { return "name contains '" + p + "'"; }).join(' or ') + ") and modifiedTime < '" + new Date(Date.now() - KEEP).toISOString() + "'", 50).then(function (l) { return Promise.all(l.filter(function (f) { return pres.some(function (p) { return f.name.indexOf(p) === 0; }); }).map(function (f) { return req(t, API + '/' + encodeURIComponent(f.id), { method: 'DELETE' }).catch(function () { }); })); });
  }
  var cur = null;
  function run() {
    if (busy) return cur; var t = tok(); if (!t || !X.active() || !navigator.onLine) return Promise.resolve(); busy = true;
    return cur = Promise.resolve(kept(t, true)).then(function () { return kfUp(t); }).then(function () { return records(t); }).then(function () { return files(t); }).then(function () { return kept(t); }).then(function () { return clean(t); }).catch(function (e) { console.warn('link: Drive', e.message); }).then(function () { busy = false; });
  }
  // Đang nối thẳng thì ghi Drive thưa hơn, chỉ để giữ bản mới nhất
  var n = 0; setInterval(function () { n++; if (!document.hidden && (!X.up() || n % 8 === 0) || n % 20 === 0) run(); }, 15000);
  document.addEventListener('visibilitychange', function () { run(); });
  SH.link.ready.then(function () { setTimeout(run, 4000); });
  SH.link.drive = run; SH.link.driveGet = driveGet;
})();
