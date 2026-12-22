/* SalesHub — kho danh bạ: thông tin trong localStorage 'saleshub.contacts', ảnh thẻ trong IndexedDB 'sh-cards'.
 * Không chứa khóa hay dữ liệu cá nhân. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var KEY = 'saleshub.contacts';
  function db() {
    return new Promise(function (res, rej) {
      // phiên bản 2: chức năng sao lưu có thể đã tạo kho rỗng phiên bản 1 (chưa có bảng 'f')
      var q = indexedDB.open('sh-cards', 2);
      q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('f')) q.result.createObjectStore('f'); };
      q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); };
    });
  }
  function run(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('f', mode), out = fn(tx.objectStore('f'));
        tx.oncomplete = function () { d.close(); res(out && out.result); };
        tx.onerror = tx.onabort = function () { d.close(); rej(tx.error); };
      });
    });
  }
  SH.cardFiles = {
    put: function (map) { return run('readwrite', function (s) { Object.keys(map).forEach(function (k) { s.put(map[k], k); }); }); },
    get: function (k) { return run('readonly', function (s) { return s.get(k); }); },
    del: function (keys) { return run('readwrite', function (s) { keys.forEach(function (k) { s.delete(k); }); }); }
  };
  SH.contactStore = {
    all: function () { return SH.jget(KEY, []); },
    byId: function (id) { return this.all().filter(function (c) { return c.id === id; })[0]; },
    save: function (c) {
      var list = this.all(), i = list.findIndex(function (x) { return x.id === c.id; });
      if (i >= 0) list[i] = c; else list.push(c);
      SH.jset(KEY, list);
    },
    remove: function (id) {
      var c = this.byId(id);
      SH.jset(KEY, this.all().filter(function (x) { return x.id !== id; }));
      if (c && c.images && c.images.length) SH.cardFiles.del(c.images).catch(function () { });
    }
  };
})();
