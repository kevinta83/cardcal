/* SalesHub — đồng bộ giữa các máy của mình qua Google Drive, dùng khi hai máy không cùng mở app.
 * - SalesHub-sync.json: toàn bộ mục đã mã hoá bằng khoá của nhóm máy. Đọc, ghép, rồi mới ghi lại.
 * - SalesHub-file-…: file gửi trong Chat khi máy kia đang tắt, tự xoá sau 7 ngày.
 * - SalesHub-note-…: file đính kèm trong Ghi chú, giữ tới khi ghi chú bị xoá.
 * Tách khỏi bản sao lưu (settings/drive.js) và Google Sheet. Chỉ chạy khi phiên Google còn hạn, không tự mở cửa sổ đăng nhập. */
(function () {
  'use strict';
  var SH = window.SalesHub, X = SH.link._, API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  var NAME = 'SalesHub-sync.json', PRE = 'SalesHub-file-', KEEP = 7 * 864e5, MAX = 25 * 1048576, seen = '', busy = false, cleaned = 0, gaveUp = {};
  function tok() { var t = SH.jget('saleshub.tok', null); return t && t.exp > Date.now() + 60000 ? t.v : null; }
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
        .then(function (x) { return X.key().then(function (k) { return X.open(k, x); }); }).then(function (o) { return o.l.concat(o.g || []); }, function () { return []; }); // khoá cũ sau khi ghép lại: ghi đè bằng bản mới
    }).then(function (l) {
      X.scan(); if (l) X.take(l);
      if (l) last = ver(l); var mine = ver(X.pack()); if (file && mine === last) { seen = file.id + file.version; return; }
      var all = X.pack(); // chữ ký để riêng ở g: máy còn bản cũ chỉ đọc l nên không hiểu nhầm là đã xoá
      return X.key().then(function (k) { return X.seal(k, { v: 1, l: all.filter(function (x) { return x.k.slice(0, 2) !== 'g:'; }), g: all.filter(function (x) { return x.k.slice(0, 2) === 'g:'; }) }); })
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
  // File đính kèm trong Ghi chú: nằm trên Drive chừng nào ghi chú còn, xoá ghi chú thì xoá luôn. sent = {mã file: 1} do máy này gửi lên
  var NPRE = 'SalesHub-note-', SENT = 'saleshub.notes.sent';
  // first = chạy trước khi ghi danh sách ghi chú: chỉ gửi file lên, để máy kia thấy ghi chú là lấy được file ngay
  function noteFiles(t, first) {
    if (X.up() || localStorage.getItem('saleshub.notes') === null) return; var u = SH.notes.used(), sent = SH.jget(SENT, {}); function mark() { localStorage.setItem(SENT, JSON.stringify(sent)); }
    function find(id) { return query(t, "name='" + NPRE + id + "'", 1).then(function (r) { return r[0]; }); }
    return Object.keys(sent).filter(function (id) { return !u[id] && !first; }).reduce(function (p, id) {
      return p.then(function () { return find(id); }).then(function (f) { return f && req(t, API + '/' + encodeURIComponent(f.id), { method: 'DELETE' }); }).then(function () { delete sent[id]; mark(); });
    }, Promise.resolve()).then(function () { return SH.notes.keys(); }).then(function (h) {
      return Object.keys(u).filter(function (id) { return !sent[id] || h.indexOf(id) < 0; }).reduce(function (p, id) {
        return p.then(function () {
          if (h.indexOf(id) < 0) return first || Date.now() - (miss[id] || 0) < 120000 ? null : find(id).then(function (f) { if (!f) { miss[id] = Date.now(); return; } return req(t, API + '/' + encodeURIComponent(f.id) + '?alt=media').then(function (x) { return x.arrayBuffer(); }).then(unlock).then(function (a) { return X.blobPut('note:' + id, new Blob([a], { type: u[id].type })); }); });
          return SH.notes.blob(id).then(function (b) { if (!b || b.size > MAX) return; return find(id).then(function (f) { return f || b.arrayBuffer().then(lock).then(function (c) { return put(t, '', NPRE + id, new Blob([c])); }); }).then(function () { sent[id] = 1; mark(); }); });
        });
      }, Promise.resolve());
    });
  }
  var miss = {};
  function lock(a) { var iv = crypto.getRandomValues(new Uint8Array(12)); return X.key().then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, a); }).then(function (c) { var u = new Uint8Array(12 + c.byteLength); u.set(iv); u.set(new Uint8Array(c), 12); return u; }); }
  function unlock(a) { return X.key().then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(a, 0, 12) }, k, new Uint8Array(a, 12)); }); }
  function clean(t) {
    if (Date.now() - cleaned < 6 * 3600000) return; cleaned = Date.now();
    return query(t, "name contains '" + PRE + "' and modifiedTime < '" + new Date(Date.now() - KEEP).toISOString() + "'", 50).then(function (l) { return Promise.all(l.filter(function (f) { return f.name.indexOf(PRE) === 0; }).map(function (f) { return req(t, API + '/' + encodeURIComponent(f.id), { method: 'DELETE' }).catch(function () { }); })); });
  }
  var cur = null;
  function run() {
    if (busy) return cur; var t = tok(); if (!t || !X.active() || !navigator.onLine) return Promise.resolve(); busy = true;
    return cur = Promise.resolve(noteFiles(t, true)).then(function () { return records(t); }).then(function () { return files(t); }).then(function () { return noteFiles(t); }).then(function () { return clean(t); }).catch(function (e) { console.warn('link: Drive', e.message); }).then(function () { busy = false; });
  }
  // Đang nối thẳng thì ghi Drive thưa hơn, chỉ để giữ bản mới nhất
  var n = 0; setInterval(function () { n++; if (!document.hidden && (!X.up() || n % 8 === 0) || n % 20 === 0) run(); }, 15000);
  document.addEventListener('visibilitychange', function () { run(); });
  SH.link.ready.then(function () { setTimeout(run, 4000); });
  SH.link.drive = run;
})();
