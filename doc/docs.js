/* SalesHub — kho tài liệu PDF trên máy (Kevin 23/12: chỉ giữ 10 file mới nhất, file cũ hơn tự xoá).
 * IndexedDB "sh-docs" (v1), store "f", khoá "id". Mỗi bản ghi: {id, name, created, pages, size, bytes (Uint8Array)}.
 * Dùng chung với phần Sửa / Ký PDF (SalesHub.pdfEditor): list, get, save, replace, remove, openList, importFile.
 * Mọi thay đổi phát sự kiện document 'sh:docs' để màn danh sách vẽ lại. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var KEEP = 10, DB = 'sh-docs', ST = 'f';
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var esc = function (s) { return SH.esc(s); };

  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
        t.oncomplete = function () { d.close(); res(out && 'result' in out ? out.result : out); };
        t.onerror = t.onabort = function () { d.close(); rej(t.error); };
      });
    });
  }
  function meta(r) { return { id: r.id, name: r.name, created: r.created, pages: r.pages, size: r.size }; }
  function all() { return tx('readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.created - x.created; }); }); }
  function changed() { document.dispatchEvent(new CustomEvent('sh:docs')); }
  function trim() {
    return all().then(function (a) {
      var old = a.slice(KEEP); if (!old.length) return;
      return tx('readwrite', function (s) { old.forEach(function (r) { s.delete(r.id); }); });
    });
  }
  function clean(name) { return String(name || '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || defName(); }
  function defName() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return T('Tai lieu', 'Document', 'Document') + ' ' + p(d.getDate()) + '-' + p(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + p(d.getHours()) + p(d.getMinutes()); }
  function countPages(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    var m = s.match(/\/Type\s*\/Page(?![s\w])/g); return m ? m.length : 1;
  }
  var D = SH.docs = {
    KEEP: KEEP, defName: defName, cleanName: clean,
    list: function () { return all().then(function (a) { return a.map(meta); }); },
    get: function (id) { return tx('readonly', function (s) { return s.get(id); }); },
    save: function (o) {
      var r = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: clean(o.name), created: Date.now(), pages: o.pages || countPages(o.bytes), size: o.bytes.length, bytes: o.bytes };
      return tx('readwrite', function (s) { s.put(r); }).then(trim).then(function () { changed(); return r.id; });
    },
    replace: function (id, o) {
      return D.get(id).then(function (r) {
        if (!r) return D.save(o);
        r.name = clean(o.name || r.name); r.bytes = o.bytes; r.size = o.bytes.length; r.pages = o.pages || countPages(o.bytes); r.created = Date.now();
        return tx('readwrite', function (s) { s.put(r); }).then(function () { changed(); return id; });
      });
    },
    remove: function (id) { return tx('readwrite', function (s) { s.delete(id); }).then(changed); },
    share: share, openList: openList, importFile: importFile
  };

  /* Chia sẻ qua bảng chia sẻ của iPhone. Không đặt title (iOS lưu thêm một file chữ),
   * và không bao giờ tải file xuống trong app trên màn hình chính (có thể làm kẹt app). */
  function fileOf(r) { return new File([r.bytes], clean(r.name) + '.pdf', { type: 'application/pdf' }); }
  function share(r) {
    var f = fileOf(r);
    if (!(navigator.canShare && navigator.canShare({ files: [f] }))) {
      SH.toast(T('Máy này chưa hỗ trợ chia sẻ file từ app', 'This device cannot share files from the app', 'この端末はファイル共有に対応していません'));
      return Promise.resolve(false);
    }
    return navigator.share({ files: [f] }).then(function () { return true; }, function (e) { if (e && e.name === 'NotAllowedError') throw e; return false; });
  }
  function importFile() {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf'; i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () {
      var f = i.files && i.files[0]; i.remove(); if (!f) return;
      f.arrayBuffer().then(function (b) {
        var u = new Uint8Array(b);
        if (String.fromCharCode(u[0], u[1], u[2], u[3]) !== '%PDF') return SH.toast(T('File này không phải PDF', 'This is not a PDF file', 'PDFファイルではありません'));
        return D.save({ name: f.name, bytes: u }).then(function () { SH.toast(T('Đã thêm vào Tài liệu PDF', 'Added to PDF documents', 'PDF書類に追加しました')); });
      });
    };
    i.click();
  }

  /* ---------- màn "Tài liệu PDF": 10 file gần nhất ---------- */
  var IC = {
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
  };
  var ov = null;
  function when(t) {
    var d = new Date(t), n = new Date(), p = function (x) { return (x < 10 ? '0' : '') + x; }, hm = p(d.getHours()) + ':' + p(d.getMinutes());
    var day = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return day === 0 ? T('Hôm nay', 'Today', '今日') + ' ' + hm : day === 1 ? T('Hôm qua', 'Yesterday', '昨日') + ' ' + hm : p(d.getDate()) + '/' + p(d.getMonth() + 1);
  }
  function mb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', SH.lang() === 'vi' ? ',' : '.') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function closeList() { if (ov) { ov.remove(); ov = null; document.removeEventListener('sh:docs', draw); } }
  function openList() {
    closeList();
    ov = document.createElement('div'); ov.className = 'sc-ov dc-list';
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="Back">‹</button><b>' + T('Tài liệu PDF', 'PDF documents', 'PDF書類') + '</b><span></span></div>' +
      '<div class="sc-bd"><div class="dc-cnt"></div><div class="dc-rows"></div></div>' +
      '<div class="sc-ft"><div class="dc-two"><button class="sc-ghost" data-a="imp">' + T('Nhập PDF', 'Import PDF', 'PDFを読込') + '</button><button class="sc-ghost" data-a="album">' + T('Từ Album', 'From Album', 'アルバム') + '</button><button class="btnp btn3d" data-a="new">＋ ' + T('Quét mới', 'New scan', '新規スキャン') + '</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('.sc-x').onclick = closeList;
    ov.querySelector('[data-a=imp]').onclick = importFile;
    ov.querySelector('[data-a=album]').onclick = function () { SH.docscan.fromAlbum(closeList); };
    ov.querySelector('[data-a=new]').onclick = function () { closeList(); SH.docscan.open(); };
    ov.querySelector('.dc-rows').addEventListener('click', tap);
    document.addEventListener('sh:docs', draw);
    draw();
  }
  function draw() {
    if (!ov) return;
    D.list().then(function (a) {
      if (!ov) return;
      ov.querySelector('.dc-cnt').textContent = a.length ? a.length + ' / ' + KEEP : '';
      ov.querySelector('.dc-rows').innerHTML = a.length ? a.map(function (r) {
        return '<div class="dc-row" data-id="' + esc(r.id) + '"><button class="dc-open" data-a="open"><span class="dc-pdf"><b>PDF</b></span><span class="dc-tx"><b>' + esc(r.name) + '.pdf</b><small>' + when(r.created) + ' · ' + r.pages + ' ' + T('trang', r.pages > 1 ? 'pages' : 'page', 'ページ') + ' · ' + mb(r.size) + '</small></span></button>' +
          '<button class="dc-mini" data-a="edit" aria-label="' + T('Sửa', 'Edit', '編集') + '">' + IC.pen + '</button><button class="dc-mini" data-a="share" aria-label="' + T('Chia sẻ', 'Share', '共有') + '">' + IC.share + '</button></div>';
      }).join('') : '<div class="empty"><b>' + T('Chưa có tài liệu', 'No documents yet', '書類はまだありません') + '</b></div>';
    });
  }
  function tap(e) {
    var b = e.target.closest('[data-a]'), row = e.target.closest('.dc-row'); if (!b || !row) return;
    var id = row.dataset.id, a = b.dataset.a;
    D.get(id).then(function (r) {
      if (!r) return;
      if ((a === 'edit' || a === 'open') && SH.pdfEditor && SH.pdfEditor.open) return SH.pdfEditor.open({ id: r.id, name: r.name, bytes: r.bytes });
      if (a === 'edit') return actions(r);
      share(r).catch(function () { SH.toast(T('Bấm Chia sẻ lần nữa', 'Tap Share again', 'もう一度共有をタップ')); });
    });
  }
  // Chưa có phần Sửa PDF: bút mở các việc đơn giản (đổi tên, xoá)
  function actions(r) {
    var s = SH.sheet('<h2>' + esc(r.name) + '.pdf</h2><input class="sh-in" id="dcRen" value="' + esc(r.name) + '">' +
      '<div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-a="del">' + T('Xoá', 'Delete', '削除') + '</button><button class="btnp btn3d" data-a="ok">' + T('Lưu tên', 'Save name', '名前を保存') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { var n = s.querySelector('#dcRen').value; s.close(); D.replace(r.id, { name: n, bytes: r.bytes, pages: r.pages }); };
    s.querySelector('[data-a=del]').onclick = function () { s.close(); D.remove(r.id); };
  }
})();
