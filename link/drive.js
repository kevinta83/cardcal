/* SalesHub — đồng bộ giữa các máy của mình qua Google Drive, dùng khi hai máy không cùng mở app.
 * - SalesHub-sync.json: toàn bộ mục đã mã hoá bằng khoá của nhóm máy. Đọc, ghép, rồi mới ghi lại.
 * - SalesHub-file-…: file gửi trong Chat khi máy kia đang tắt, tự xoá sau 7 ngày.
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
        .then(function (x) { return X.key().then(function (k) { return X.open(k, x); }); }).then(function (o) { return o.l; }, function () { return []; }); // khoá cũ sau khi ghép lại: ghi đè bằng bản mới
    }).then(function (l) {
      X.scan(); if (l) X.take(l);
      if (l) last = ver(l); var mine = ver(X.pack()); if (file && mine === last) { seen = file.id + file.version; return; }
      var all = X.pack();
      return X.key().then(function (k) { return X.seal(k, { v: 1, l: all }); }).then(function (c) { return put(t, file && file.id, NAME, new Blob([c])); }).then(function (j) { last = ver(all); seen = j.id + j.version; X.saved(all); });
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
  function lock(a) { var iv = crypto.getRandomValues(new Uint8Array(12)); return X.key().then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, a); }).then(function (c) { var u = new Uint8Array(12 + c.byteLength); u.set(iv); u.set(new Uint8Array(c), 12); return u; }); }
  function unlock(a) { return X.key().then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(a, 0, 12) }, k, new Uint8Array(a, 12)); }); }
  function clean(t) {
    if (Date.now() - cleaned < 6 * 3600000) return; cleaned = Date.now();
    return query(t, "name contains '" + PRE + "' and modifiedTime < '" + new Date(Date.now() - KEEP).toISOString() + "'", 50).then(function (l) { return Promise.all(l.filter(function (f) { return f.name.indexOf(PRE) === 0; }).map(function (f) { return req(t, API + '/' + encodeURIComponent(f.id), { method: 'DELETE' }).catch(function () { }); })); });
  }
  // Chữ ký (IDB sh-sign) đồng bộ giữa các máy của mình: một file SalesHub-sign.json, mã hoá bằng khoá nhóm máy.
  // Gộp theo mã mục; mục đã xoá ở máy nào thì ghi vào danh sách xoá (sh.sign.del) và lan sang các máy khác.
  var SF = 'SalesHub-sign.json', sigAt = 0, sigKey = '';
  function sdb() { return new Promise(function (res, rej) { var r = indexedDB.open('sh-sign', 1); r.onupgradeneeded = function () { r.result.createObjectStore('f', { keyPath: 'id' }); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function sall() { return sdb().then(function (db) { return new Promise(function (res, rej) { var q = db.transaction('f').objectStore('f').getAll(); q.onsuccess = function () { db.close(); res(q.result || []); }; q.onerror = function () { rej(q.error); }; }); }); }
  function sapply(items, dels) { return sdb().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('f', 'readwrite'), s = t.objectStore('f'); dels.forEach(function (id) { s.delete(id); }); items.forEach(function (it) { s.put(it); }); t.oncomplete = function () { db.close(); res(); }; t.onerror = function () { rej(t.error); }; }); }); }
  function tombs() { try { return JSON.parse(localStorage.getItem('sh.sign.del') || '[]'); } catch (e) { return []; } }
  function skey(s, d) { return s.map(function (x) { return x.id + '@' + (x.at || 0); }).sort().join(',') + '|' + d.slice().sort().join(','); }
  function signs(t) {
    if (Date.now() - sigAt < 60000) return Promise.resolve(); sigAt = Date.now();
    var file, remote = { s: [], d: [] };
    return query(t, "name='" + SF + "'", 1).then(function (l) {
      file = l[0]; if (!file) return null;
      return req(t, API + '/' + encodeURIComponent(file.id) + '?alt=media').then(function (r) { return r.text(); }).then(function (x) { return X.key().then(function (k) { return X.open(k, x); }); });
    }).then(function (o) {
      if (o) remote = o;
      return sall();
    }).then(function (local) {
      var dels = {}; tombs().concat(remote.d || []).forEach(function (id) { dels[id] = 1; });
      var map = {}; (remote.s || []).concat(local).forEach(function (it) { if (dels[it.id]) return; if (!map[it.id] || (it.at || 0) > (map[it.id].at || 0)) map[it.id] = it; });
      var items = Object.keys(map).map(function (k) { return map[k]; }), dl = Object.keys(dels);
      return sapply(items, dl).then(function () {
        localStorage.setItem('sh.sign.del', JSON.stringify(dl));
        var mk = skey(items, dl), rk = skey(remote.s || [], remote.d || []);
        if (mk === rk && file) { sigKey = mk; return; }
        if (mk === sigKey && file) return;
        if (!file && !items.length && !dl.length) return;
        return X.key().then(function (k) { return X.seal(k, { v: 1, s: items, d: dl }); }).then(function (c) { return put(t, file && file.id, SF, new Blob([c])); }).then(function () { sigKey = mk; });
      });
    });
  }
  function run() {
    var t = tok(); if (busy || !t || !X.active() || !navigator.onLine) return Promise.resolve(); busy = true;
    return records(t).then(function () { return files(t); }).then(function () { return signs(t); }).then(function () { return clean(t); }).catch(function (e) { console.warn('link: Drive', e.message); }).then(function () { busy = false; });
  }
  // Đang nối thẳng thì ghi Drive thưa hơn, chỉ để giữ bản mới nhất
  var n = 0; setInterval(function () { n++; if (!document.hidden && (!X.up() || n % 8 === 0) || n % 20 === 0) run(); }, 15000);
  document.addEventListener('visibilitychange', function () { run(); });
  SH.link.ready.then(function () { setTimeout(run, 4000); });
  SH.link.drive = run;
})();
