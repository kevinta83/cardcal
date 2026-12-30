/* MeishiDesk — kho tài liệu PDF trên máy, không giới hạn số file (Kevin 25/12), là thư mục PDF của Kho file.
 * IndexedDB "sh-docs" (v1), store "f", khoá "id". Mỗi bản ghi: {id, name, created, pages, size, blob}. Để dạng Blob thì đọc danh sách không phải nạp
 * cả nội dung mọi file; bản ghi cũ còn bytes được đổi dần. get() luôn trả thêm bytes (Uint8Array).
 * Dùng chung với phần Sửa / Ký PDF (SalesHub.pdfEditor): list, get, save, replace, remove, openList, importFile.
 * Mọi thay đổi phát sự kiện document 'sh:docs' để màn danh sách vẽ lại. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var DB = 'sh-docs', ST = 'f';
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
  // cloud: PDF chỉ có ở máy khác của mình (chỉ có tên và ảnh nhỏ th), chạm mở mới tải (link/link.js nhóm 'd' và 'q')
  function isCloud(r) { return !r.blob && !r.bytes; }
  function meta(r) { var c = isCloud(r); return { id: r.id, name: r.name, created: r.created, pages: r.pages, size: r.size, thumbs: r.thumbs || (c && r.th ? [r.th] : null), counted: r.counted || c, pin: !!r.pin, cloud: c, h: r.h || '' }; }
  function all() { return tx('readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.created - x.created; }); }); }
  function changed() { document.dispatchEvent(new CustomEvent('sh:docs')); }
  function raw(id) { return tx('readonly', function (s) { return s.get(id); }); }
  function put(r) { return tx('readwrite', function (s) { s.put(r); }); }
  function pack(u) { return new Blob([u], { type: 'application/pdf' }); }
  // Bản ghi từ bản cũ còn giữ bytes: đổi sang Blob từng file một
  var slim = false;
  function shrink(a) {
    var m = a.filter(function (r) { return r.bytes && !r.blob; })[0]; if (!m || slim) return; slim = true;
    raw(m.id).then(function (r) { if (!r || r.blob) return; r.blob = pack(r.bytes); delete r.bytes; return put(r); }).then(function () { slim = false; return all().then(shrink); }, function () { });
  }
  function setPinned(id, on) {
    return raw(id).then(function (r) { if (!r) return; r.pin = !!on; return put(r); }).then(changed);
  }
  function clean(name) { return String(name || '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || defName(); }
  function defName() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return T('Tai lieu', 'Document', '書類') + ' ' + T(p(d.getDate()) + '-' + p(d.getMonth() + 1) + '-' + d.getFullYear(), d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())) + ' ' + p(d.getHours()) + p(d.getMinutes()); }
  function countPages(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    var m = s.match(/\/Type\s*\/Page(?![s\w])/g); return m ? m.length : 1;
  }
  var D = SH.docs = {
    defName: defName, cleanName: clean,
    list: function () { return all().then(function (a) { shrink(a); return a.map(meta); }); },
    get: function (id) { return raw(id).then(function (r) {
      if (r && isCloud(r) && SH.files && SH.files.pull) return SH.files.pull('doc:' + id, { id: id, name: r.name + '.pdf', type: 'application/pdf', size: r.size || 0, created: r.created, h: r.h, th: r.th }).then(function () { return raw(id); });
      return r; }).then(function (r) { if (!r || !r.blob) return r; return r.blob.arrayBuffer().then(function (b) { r.bytes = new Uint8Array(b); return r; }); }); },
    save: function (o) {
      var r = { id: o.id || 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: clean(o.name), created: o.created || Date.now(), pages: o.pages || countPages(o.bytes), size: o.bytes.length, blob: pack(o.bytes), thumbs: o.thumbs || null };
      return put(r).then(function () { changed(); return r.id; });
    },
    replace: function (id, o) {
      return raw(id).then(function (r) {
        if (!r) return D.save(o);
        r.name = clean(o.name || r.name); r.thumbs = null; delete r.bytes; r.blob = pack(o.bytes); r.size = o.bytes.length; r.pages = o.pages || countPages(o.bytes); r.created = Date.now();
        return put(r).then(function () { changed(); return id; });
      });
    },
    rename: function (id, name) { return raw(id).then(function (r) { if (!r) return; r.name = clean(name || r.name); return put(r); }).then(changed); },
    pin: setPinned,
    // Cho link/link.js. stub: tạo mục chỉ có tên khi máy khác của mình có PDF mới; extra: ảnh nhỏ, cỡ, máy giữ file
    sync: {
      stub: function (m, q) { return raw(m.id).then(function (r) { if (r) return; r = { id: m.id, name: m.name, created: m.created, pages: m.pages, pin: !!m.pin, thumbs: null }; if (q) ['th', 'h', 'size'].forEach(function (k) { if (q[k] !== undefined) r[k] = q[k]; }); return put(r); }).then(changed); },
      extra: function (id, q) { return raw(id).then(function (r) { if (!r) return; var ch = false; ['th', 'h', 'size'].forEach(function (k) { if (q[k] !== undefined && r[k] !== q[k] && !(k === 'size' && !isCloud(r))) { r[k] = q[k]; ch = true; } }); if (ch) return put(r).then(function () { return true; }); }).then(function (ch) { if (ch) changed(); }); },
      blob: function (id, b) { return raw(id).then(function (r) { if (!r) return false; r.blob = b; r.size = b.size; r.thumbs = null; r.counted = false; delete r.bytes; return put(r).then(function () { changed(); return true; }); }); },
      // máy giữ file và ảnh nhỏ: ghi một lần vào bản ghi để hai máy có cùng giá trị
      mark: function (id, h, th) { return raw(id).then(function (r) { if (!r || isCloud(r)) return; var ch = false; if (!r.h) { r.h = h; ch = true; } if (th && !r.th) { r.th = th; ch = true; } if (ch) return put(r); }); },
      raw: function () { return all(); }
    },
    remove: function (id) { return tx('readwrite', function (s) { s.delete(id); }).then(changed); },
    share: share, openList: openList, importFile: importFile
  };

  /* Chia sẻ qua bảng chia sẻ của iPhone. Không đặt title (iOS lưu thêm một file chữ),
   * và trên iPhone không bao giờ tải file xuống trong app trên màn hình chính (có thể làm kẹt app). */
  function fileOf(r) { return new File([r.bytes], clean(r.name) + '.pdf', { type: 'application/pdf' }); }
  function share(r) {
    var f = fileOf(r);
    if (!(navigator.canShare && navigator.canShare({ files: [f] }))) {
      SH.chat.save(f, f.name); // máy tính không có bảng chia sẻ thì tải về
      return Promise.resolve(false);
    }
    return navigator.share({ files: [f] }).then(function () { return true; }, function (e) { if (e && e.name === 'NotAllowedError') throw e; return false; });
  }
  function importFile() {
    SH.add.device({ multi: false, accept: 'pdf', done: function (fs) {
      var f = fs[0];
      f.arrayBuffer().then(function (b) {
        var u = new Uint8Array(b);
        if (String.fromCharCode(u[0], u[1], u[2], u[3]) !== '%PDF') return SH.toast(T('File này không phải PDF', 'This is not a PDF file', 'PDFファイルではありません'));
        return D.save({ name: f.name, bytes: u }).then(function () { SH.toast(T('Đã thêm vào Tài liệu PDF', 'Added to PDF documents', 'PDF書類に追加しました')); });
      }).catch(function () { SH.toast(T('Không lưu được', 'Couldn’t save', '保存できません')); });
    } });
  }

  /* ---------- màn "Tài liệu PDF" ---------- */
  var IC = {
    pin: '<svg viewBox="0 0 24 24"><path d="M9 3h6l-1 6 4 4H6l4-4-1-6zM12 13v8"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    imp: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M12 18v-7m-3 4 3 3 3-3"/></svg>',
    img: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.500-3.500L6 21"/></svg>'
  };
  var ov = null;
  function when(t) {
    var d = new Date(t), n = new Date(), p = function (x) { return (x < 10 ? '0' : '') + x; }, hm = p(d.getHours()) + ':' + p(d.getMinutes());
    var day = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return day === 0 ? T('Hôm nay', 'Today', '今日') + ' ' + hm : day === 1 ? T('Hôm qua', 'Yesterday', '昨日') + ' ' + hm : SH.dm(d);
  }
  function mb(n) { n = n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', SH.lang() === 'vi' ? ',' : '.') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function closeList() { if (ov) { ov.remove(); ov = null; document.removeEventListener('sh:docs', draw); } }
  function openList() {
    closeList();
    ov = document.createElement('div'); ov.className = 'sc-ov dc-list';
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b>' + T('Tài liệu PDF', 'PDF documents', 'PDF書類') + '</b><span></span></div>' +
      '<div class="sc-bd"><div class="dc-rows"></div></div>' +
      '<div class="sc-ft"><div class="dc-duo"><button class="dc-wb" data-a="imp">' + IC.imp + '<span>' + T('Tải PDF lên', 'Upload PDF', 'PDFのアップロード') + '</span></button>' + '<button class="btnp btn3d dc-wb" data-a="new">' + IC.cam + '<span>' + T('Chụp tạo file', 'Scan to file', 'スキャンで作成') + '</span></button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('.sc-x').onclick = closeList;
    ov.querySelector('[data-a=imp]').onclick = importFile;
    ov.querySelector('[data-a=new]').onclick = function () { closeList(); SH.docscan.open(); };
    ov.querySelector('.dc-rows').addEventListener('click', tapAll);
    swipeOn(ov.querySelector('.dc-rows'));
    document.addEventListener('sh:docs', draw);
    draw();
  }
  function draw() {
    if (!ov) return;
    D.list().then(function (a) {
      if (!ov) return;
      var np = a.filter(function (r) { return r.pin; }).length, pinB = function (r, c) { return '<button class="' + c + ' dc-pin' + (r.pin ? ' on' : '') + '" data-a="pin" aria-pressed="' + r.pin + '" aria-label="' + T('Ghim', 'Pin', 'ピン留め') + '">' + IC.pin + '</button>'; };
      var one = a[0], sub = function (r) { return when(r.created) + ', ' + r.pages + ' ' + T('trang', r.pages > 1 ? 'pages' : 'page', 'ページ') + ', ' + mb(r.size); };
      var hero = one ? '<div class="dl-hero dc-it2" data-id="' + esc(one.id) + '"><button class="dl-tx" data-a="open"><b>' + esc(one.name) + '</b><small>' + sub(one) + '</small></button>' +
        '<button class="dl-fan" data-a="open" aria-label="PDF">' + fan(one) + (one.cloud && SH.files && SH.files.mark ? SH.files.mark({ k: 'd:' + one.id, cloud: true, h: one.h }) : '') + '</button><div class="dl-bt">' + pinB(one, 'dc-rb') + '<button class="dc-rb" data-a="edit" aria-label="' + T('Sửa', 'Edit', '編集') + '">' + IC.pen + '</button><button class="dc-rb" data-a="share" aria-label="' + T('Chia sẻ', 'Share', '共有') + '">' + IC.share + '</button><button class="dc-rb" data-a="del" aria-label="' + T('Xoá', 'Delete', '削除') + '">' + IC.del + '</button></div></div>' : '';
      ov.querySelector('.dc-rows').innerHTML = one ? hero + '<div class="dc-cnt">' + a.length + T(' file', a.length > 1 ? ' files' : ' file', '件') + (np ? ', ' + np + T(' đã ghim', ' pinned', '件ピン留め') : '') + '</div>' + a.slice(1).map(function (r) {
        return '<div class="dc-sw"><button class="dc-swdel" data-a="del" aria-label="' + T('Xoá', 'Delete', '削除') + '">' + IC.del + '<span>' + T('Xoá', 'Delete', '削除') + '</span></button><div class="dc-row dc-it2" data-id="' + esc(r.id) + '"><button class="dc-open" data-a="open"><span class="dc-pdf' + (r.cloud ? ' cloud' : '') + '">' + (r.thumbs && r.thumbs[0] ? '<img alt="" src="' + esc(r.thumbs[0]) + '">' : '') + (SH.files && SH.files.mark ? SH.files.mark({ k: 'd:' + r.id, cloud: r.cloud, h: r.h }) : '') + '</span><span class="dc-tx"><b>' + esc(r.name) + '</b><small>' + sub(r) + '</small></span></button>' +
          pinB(r, 'dc-mini') + '<button class="dc-mini" data-a="edit" aria-label="' + T('Sửa', 'Edit', '編集') + '">' + IC.pen + '</button><button class="dc-mini" data-a="share" aria-label="' + T('Chia sẻ', 'Share', '共有') + '">' + IC.share + '</button></div></div>';
      }).join('') : '<div class="empty"><b>' + T('Chưa có tài liệu', 'No documents yet', '書類はまだありません') + '</b></div>';
      shots(a);
    });
  }
  function fan(r) { var t = r.thumbs || [], n = Math.max(1, Math.min(3, r.pages)), h = ''; for (var i = n - 1; i >= 0; i--) { var st = ' style="transform:translateX(' + (i * 13 - 8) + 'px) rotate(' + (i * 7 - 5) + 'deg)"'; h += t[i] ? '<img alt="" src="' + esc(t[i]) + '"' + st + '>' : '<i' + st + '></i>'; } return h; }
  // File chưa có ảnh nhỏ (nhập vào, sửa xong, hoặc lưu từ bản cũ): vẽ dần từng file rồi nhớ lại
  var shooting = false;
  function shots(a) {
    var m = a.filter(function (r) { return !r.cloud && (!r.thumbs || !r.counted); })[0]; if (!m || shooting || !SH.pdfEditor || !SH.pdfEditor.thumbs) return;
    shooting = true; var got = [];
    D.get(m.id).then(function (r) { return r ? SH.pdfEditor.thumbs(r.bytes, 3) : []; }).then(function (t) { got = t; }, function () { }).then(function () { return raw(m.id); })
      .then(function (r) { if (!r) return; r.thumbs = got; r.counted = true; if (got && got.total) r.pages = got.total; /* đếm bằng pdf.js: đếm chữ /Type /Page trong file có thể thừa trang cũ đã xoá */ return put(r); }).then(function () { shooting = false; draw(); }, function () { shooting = false; });
  }
  // Vuốt trái một dòng để hiện nút Xoá; vuốt phải hoặc chạm chỗ khác thì đóng lại
  var swRow = null, swX = 0, swDx = 0, swMoved = false, swBase = 0;
  function swipeOn(box) {
    box.addEventListener('pointerdown', function (e) {
      swMoved = false;
      var row = e.target.closest('.dc-sw .dc-row'); if (!row) return;
      swRow = row; swX = e.clientX; swDx = 0; swBase = row.parentNode.classList.contains('open') ? -96 : 0;
      row.style.transition = 'none';
    });
    box.addEventListener('pointermove', function (e) {
      if (!swRow) return;
      var d = e.clientX - swX; if (Math.abs(d) > 6) swMoved = true; if (!swMoved) return;
      swDx = Math.max(-110, Math.min(0, swBase + d)); swRow.style.transform = 'translateX(' + swDx + 'px)'; swRow.parentNode.classList.add('sw');
    });
    function end() {
      if (!swRow) return;
      var row = swRow; swRow = null; row.style.transition = ''; row.style.transform = ''; row.parentNode.classList.remove('sw');
      if (swMoved) { row.parentNode.classList.toggle('open', swDx < -48); }
    }
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }
  function tapAll(e) {
    if (swMoved) { swMoved = false; return; }
    var open = e.target.closest('.dc-sw.open');
    if (e.target.closest('.dc-swdel')) { var id = e.target.closest('.dc-sw').querySelector('.dc-it2').dataset.id; return D.get(id).then(function (r) { if (r) confirmDel(r); }); }
    if (open) { open.classList.remove('open'); return; }
    tap(e);
  }
  function tap(e) {
    var b = e.target.closest('[data-a]'), row = e.target.closest('.dc-it2'); if (!b || !row) return;
    var id = row.dataset.id, a = b.dataset.a;
    if (a === 'pin') return setPinned(id, !b.classList.contains('on'));
    if (a === 'del') return D.get(id).then(function (r) { if (r) confirmDel(r); });
    D.get(id).then(function (r) {
      if (!r) return;
      if ((a === 'edit' || a === 'open') && SH.pdfEditor && SH.pdfEditor.open) return SH.pdfEditor.open({ id: r.id, name: r.name, bytes: r.bytes, tab: 'view' });
      if (a === 'edit') return actions(r);
      share(r).catch(function () { SH.toast(T('Bấm Chia sẻ lần nữa', 'Tap Share again', 'もう一度「共有」をタップしてください')); });
    });
  }
  // Chưa có phần Sửa PDF: bút mở các việc đơn giản (đổi tên, xoá)
  // Xoá hẳn file khỏi máy: hỏi lại một lần, không có cách hoàn tác
  function confirmDel(r) {
    var s = SH.sheet('<h2>' + T('Xoá file này?', 'Delete this file?', 'このファイルを削除しますか？') + '</h2><p class="sx-note">' + esc(r.name) + '.pdf</p>' +
      '<div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Huỷ', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xoá', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); D.remove(r.id); SH.toast(T('Đã xoá ' + r.name + '.pdf', 'Deleted ' + r.name + '.pdf', r.name + '.pdf を削除しました'), 2500); };
  }
  function actions(r) {
    var s = SH.sheet('<h2>' + esc(r.name) + '.pdf</h2><input class="sh-in" id="dcRen" value="' + esc(r.name) + '">' +
      '<div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-a="del">' + T('Xóa', 'Delete', '削除') + '</button><button class="btnp btn3d" data-a="ok">' + T('Lưu tên', 'Save name', '名前の保存') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { var n = s.querySelector('#dcRen').value; s.close(); D.rename(r.id, n); };
    s.querySelector('[data-a=del]').onclick = function () { s.close(); D.remove(r.id); };
  }
})();
