/* MeishiDesk — Kho file > Chứng từ công tác: thư mục Chuyến → Ngày → Khoản chi → file, giống trình quản lý file.
 * Không chép file: cây thư mục dựng từ chi phí của Công tác (SH.trips.data()), file nằm ở IndexedDB "sh-trips".
 * Tên thư mục tự đặt lưu ở t.folder / e.folder nên không đổi tên chuyến hay ghi chú khoản chi.
 * Xoá thư mục chỉ xoá file đính kèm, khoản chi vẫn còn. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var ov = null, path = [], clip = null;

  /* ---------- file ---------- */
  function idb(mode, fn) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('sh-trips', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f'); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        var d = r.result, t = d.transaction('f', mode), q = fn(t.objectStore('f'));
        t.oncomplete = function () { d.close(); res(q && q.result); };
        t.onerror = t.onabort = function () { d.close(); rej(t.error); };
      };
    });
  }
  function blob(f) { return idb('readonly', function (s) { return s.get(f.id); }); }
  function fileOf(f) { return blob(f).then(function (b) { if (!b) throw new Error('gone'); return new File([b], f.name, { type: f.type || b.type || 'application/octet-stream' }); }); }
  function uid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------- cây thư mục ---------- */
  function data() { return SH.trips.data(); }
  function clean(s) { return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80) || T('Không tên', 'Untitled', '名称なし'); }
  function dm(d) { var p = d.split('-'), x = new Date(+p[0], p[1] - 1, +p[2]); return SH.dm(x, false); }
  function dow(d) { var p = d.split('-'); return [T('CN', 'Sun', '日'), T('T2', 'Mon', '月'), T('T3', 'Tue', '火'), T('T4', 'Wed', '水'), T('T5', 'Thu', '木'), T('T6', 'Fri', '金'), T('T7', 'Sat', '土')][new Date(+p[0], p[1] - 1, +p[2]).getDay()]; }
  function unique(used, name) { var n = name, i = 2; while (used[n.toLowerCase()]) n = name + ' ' + i++; used[n.toLowerCase()] = 1; return n; }
  function catName(k) {
    var c = data().icons.cats, x = c.filter(function (y) { return y.k === k; })[0] || c[c.length - 1];
    return (SH.lang() === 'en' ? x.en : SH.lang() === 'ja' ? x.ja : x.n) || x.n;
  }
  // Mỗi nút: {key, kind: 'trip'|'day'|'exp'|'file', name, sub, kids, obj}
  function tree() {
    var S = data(), used = {};
    return S.trips.slice().sort(function (a, b) { return a.start < b.start ? 1 : -1; }).map(function (t) {
      var ex = S.exps.filter(function (e) { return e.tripId === t.id; }).sort(function (a, b) { return a.date === b.date ? (a.ts || 0) - (b.ts || 0) : a.date < b.date ? -1 : 1; });
      if (!ex.length) return null;
      var days = [], by = {};
      ex.forEach(function (e) {
        var d = by[e.date]; if (!d) { d = by[e.date] = { key: e.date, kind: 'day', name: dm(e.date) + ' (' + dow(e.date) + ')', kids: [], used: {} }; days.push(d); }
        var names = {}; var files = (e.att || []).map(function (f) { return { key: f.id, kind: 'file', name: unique(names, f.name), obj: f, exp: e }; });
        d.kids.push({ key: e.id, kind: 'exp', name: unique(d.used, e.folder || catName(e.cat)), sub: e.note || '', kids: files, obj: e });
      });
      return { key: t.id, kind: 'trip', name: unique(used, t.folder || t.name), sub: dm(t.start) + ' - ' + dm(t.end), kids: days, obj: t };
    }).filter(Boolean);
  }
  function filesIn(n) { return n.kind === 'file' ? [n] : n.kids.reduce(function (a, k) { return a.concat(filesIn(k)); }, []); }
  function here() { // đi theo path; nút đã mất thì lùi lại
    var node = { kind: 'root', name: T('Chứng từ công tác', 'Trip receipts', '出張の領収書'), kids: tree() };
    for (var i = 0; i < path.length; i++) {
      var k = node.kids.filter(function (x) { return x.key === path[i]; })[0];
      if (!k) { path.length = i; break; } node = k;
    }
    return node;
  }
  function count() { return data().exps.reduce(function (n, e) { return n + (e.att || []).length; }, 0); }

  /* ---------- zip (không nén: ảnh và PDF vốn đã nén) ---------- */
  var CRC;
  function crc(b) {
    if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var r = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) r = CRC[(r ^ b[i]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0;
  }
  function le(a) { var o = []; a.forEach(function (x) { for (var i = 0; i < x[1]; i++) o.push((x[0] >>> (8 * i)) & 255); }); return new Uint8Array(o); }
  function zip(entries) { // [{path, bytes}]
    var te = new TextEncoder(), parts = [], dir = [], at = 0, d = new Date();
    var time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    entries.forEach(function (f) {
      var nm = te.encode(f.path), c = crc(f.bytes);
      var meta = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [date, 2], [c, 4], [f.bytes.length, 4], [f.bytes.length, 4], [nm.length, 2], [0, 2]];
      var h = le([[0x04034b50, 4]].concat(meta));
      parts.push(h, nm, f.bytes);
      dir.push(le([[0x02014b50, 4], [20, 2]].concat(meta, [[0, 2], [0, 2], [0, 2], [0, 4], [at, 4]])), nm);
      at += h.length + nm.length + f.bytes.length;
    });
    var ds = dir.reduce(function (a, x) { return a + x.length; }, 0);
    return new Blob(parts.concat(dir, [le([[0x06054b50, 4], [0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [ds, 4], [at, 4], [0, 2]])]), { type: 'application/zip' });
  }
  function zipOf(node) {
    var list = [], lost = 0;
    (function walk(n, dir) {
      if (n.kind === 'file') return list.push({ path: dir + clean(n.name), f: n.obj });
      n.kids.forEach(function (k) { walk(k, dir + (k.kind === 'file' ? '' : clean(k.name.replace(/\//g, '-')) + '/')); });
    })(node, node.kind === 'file' ? '' : clean(node.name.replace(/\//g, '-')) + '/');
    return Promise.all(list.map(function (x) {
      return blob(x.f).then(function (b) { if (!b) { lost++; return null; } return b.arrayBuffer().then(function (a) { return { path: x.path, bytes: new Uint8Array(a) }; }); });
    })).then(function (a) {
      a = a.filter(Boolean); if (!a.length) throw new Error('gone');
      return { file: new File([zip(a)], clean((node.kind === 'file' ? node.name.replace(/\.[^.]+$/, '') : node.name).replace(/\//g, '-')) + '.zip', { type: 'application/zip' }), lost: lost };
    });
  }
  // iPhone chỉ mở bảng chia sẻ ngay sau cú chạm; nén lâu quá thì hiện nút để chạm thêm lần nữa
  function hand(file) {
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file] }).catch(function (e) {
        if (!e || e.name !== 'NotAllowedError') return;
        var s = SH.sheet('<h2>' + esc(file.name) + '</h2><div class="dc-two"><button class="btnp btn3d" data-a="go">' + T('Chia sẻ', 'Share', '共有') + '</button></div>');
        s.querySelector('[data-a=go]').onclick = function () { s.close(); SH.chat.save(file, file.name); };
      });
    }
    SH.chat.save(file, file.name);
  }
  function gone() { SH.toast(T('File này chưa có trên máy', 'This file is not on this device yet', 'このファイルはまだ端末にありません')); }
  function shareZip(n) {
    zipOf(n).then(function (r) {
      if (r.lost) SH.toast(T(r.lost + ' file chưa có trên máy nên không nằm trong zip', r.lost + ' files not on this device were left out', r.lost + '件は端末にないため含まれません'), 4000, true);
      return hand(r.file);
    }).catch(gone);
  }

  /* ---------- việc làm với file, thư mục ---------- */
  function commit() { SH.trips.touch(); document.dispatchEvent(new CustomEvent('sh:files')); draw(); }
  function copy(n) {
    var l = filesIn(n).map(function (x) { return { id: x.obj.id, name: x.name, type: x.obj.type }; });
    if (!l.length) return SH.toast(T('Thư mục này chưa có file', 'This folder has no files', 'このフォルダは空です'));
    clip = l; draw();
    SH.toast(T('Đã copy ' + l.length + ' file', 'Copied ' + l.length + (l.length > 1 ? ' files' : ' file'), l.length + '件をコピーしました'));
  }
  function paste(expNode) {
    var e = expNode.obj, src = clip;
    Promise.all(src.map(function (f) {
      return blob(f).then(function (b) {
        if (!b) return null; var id = uid();
        return idb('readwrite', function (s) { s.put(b, id); }).then(function () { return { id: id, name: f.name, type: f.type }; });
      });
    })).then(function (a) {
      a = a.filter(Boolean); if (!a.length) return gone();
      var used = {}; (e.att = e.att || []).forEach(function (f) { used[f.name.toLowerCase()] = 1; });
      a.forEach(function (f) { var m = /^(.*?)(\.[^.]*)?$/.exec(f.name), n = f.name, i = 2; while (used[n.toLowerCase()]) n = m[1] + ' (' + i++ + ')' + (m[2] || ''); used[n.toLowerCase()] = 1; f.name = n; e.att.push(f); });
      commit(); SH.toast(T('Đã dán ' + a.length + ' file', 'Pasted ' + a.length + (a.length > 1 ? ' files' : ' file'), a.length + '件を貼り付けました'));
    }).catch(function () { SH.toast(T('Không dán được, máy có thể đã hết chỗ', 'Couldn’t paste, storage may be full', '貼り付けできません。空き容量をご確認ください')); });
  }
  function rename(n) {
    var m = n.kind === 'file' ? /^(.*?)(\.[^.]*)?$/.exec(n.obj.name) : null;
    var s = SH.sheet('<h2>' + T('Đổi tên', 'Rename', '名前を変更') + '</h2><input class="sh-in" maxlength="80" value="' + esc(m ? m[1] : n.name) + '"><div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Huỷ', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + T('Lưu', 'Save', '保存') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () {
      var v = s.querySelector('input').value.trim(); if (!v) return; v = clean(v); s.close();
      if (m) n.obj.name = v + (m[2] || ''); else n.obj.folder = v;
      commit();
    };
  }
  function drop(n) {
    var fs = filesIn(n);
    if (!fs.length) return SH.toast(T('Thư mục này chưa có file', 'This folder has no files', 'このフォルダは空です'));
    var s = SH.sheet('<h2>' + (n.kind === 'file' ? T('Xoá file này?', 'Delete this file?', 'このファイルを削除しますか？') : T('Xoá ' + fs.length + ' file trong thư mục?', 'Delete ' + fs.length + ' files in this folder?', 'フォルダ内の' + fs.length + '件を削除しますか？')) + '</h2><p class="kf-q">' + esc(n.name) + '<br>' + T('Khoản chi và số tiền vẫn giữ nguyên.', 'The expense and its amount are kept.', '経費と金額はそのまま残ります。') + '</p><div class="dc-two"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', '残す') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xoá', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () {
      s.close(); var ids = {}; fs.forEach(function (x) { ids[x.obj.id] = 1; });
      data().exps.forEach(function (e) { if (e.att) e.att = e.att.filter(function (f) { return !ids[f.id]; }); });
      idb('readwrite', function (st) { Object.keys(ids).forEach(function (i) { st.delete(i); }); }).catch(function () { });
      commit();
    };
  }
  function add(expNode) {
    var i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'image/*,application/pdf'; i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () {
      var fs = [].slice.call(i.files); i.remove(); if (!fs.length) return;
      Promise.all(fs.map(function (f) { var id = uid(); return idb('readwrite', function (s) { s.put(f, id); }).then(function () { return { id: id, name: f.name, type: f.type }; }); })).then(function (a) {
        var e = expNode.obj; e.att = (e.att || []).concat(a); commit();
      }).catch(function () { SH.toast(T('Máy hết chỗ, chưa thêm được file', 'Not enough storage to add the file', '空き容量が不足しています')); });
    };
    i.click();
  }
  function view(n) {
    fileOf(n.obj).then(function (f) {
      if (!/^image\//.test(f.type)) return SH.view.open(f);
      var u = URL.createObjectURL(f);
      var s = SH.sheet('<img class="lk-big" alt="" src="' + u + '"><h2>' + esc(n.name) + '</h2><div class="dc-two"><button class="sc-ghost" data-close>' + T('Đóng', 'Close', '閉じる') + '</button><button class="btnp btn3d" data-a="go">' + T('Chia sẻ', 'Share', '共有') + '</button></div>', { onClose: function () { setTimeout(function () { URL.revokeObjectURL(u); }, 1000); } });
      s.querySelector('[data-a=go]').onclick = function () { hand(f); };
    }).catch(gone);
  }

  /* ---------- giao diện ---------- */
  var IC = {
    open: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
    paste: '<path d="M9 4h6v3H9zM9 5H6v15h12V5h-3"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.500 6.500 4 4"/>',
    share: '<path d="M12 15V4M7.500 8.500 12 4l4.500 4.500M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', zip: '<path d="M6 3h9l4 4v14H6z"/><path d="M10 3v2m0 2v2m0 2v2"/><rect x="8.500" y="14" width="3" height="4"/>',
    bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  function menu(n) {
    var a = [], file = n.kind === 'file';
    a.push(['open', T('Mở', 'Open', '開く'), function () { go(n); }]);
    a.push(['copy', 'Copy', function () { copy(n); }]);
    if (n.kind === 'exp' && clip) a.push(['paste', T('Dán vào đây', 'Paste here', 'ここに貼り付け') + ' (' + clip.length + ')', function () { paste(n); }]);
    if (n.kind !== 'day') a.push(['pen', T('Đổi tên', 'Rename', '名前を変更'), function () { rename(n); }]);
    if (file) a.push(['share', T('Chia sẻ', 'Share', '共有'), function () { fileOf(n.obj).then(hand).catch(gone); }]);
    a.push(['zip', T('Chia sẻ bằng file zip', 'Share as zip', 'zipで共有'), function () { shareZip(n); }]);
    a.push(['bin', file ? T('Xoá', 'Delete', '削除') : T('Xoá các file bên trong', 'Delete the files inside', '中のファイルを削除'), function () { drop(n); }]);
    var s = SH.sheet('<h2>' + esc(n.name) + '</h2><div class="lk-menu">' + a.map(function (x, i) { return '<button data-i="' + i + '"' + (x[0] === 'bin' ? ' class="del"' : '') + '><span class="rc-mi">' + svg(x[0]) + '</span><span>' + x[1] + '</span></button>'; }).join('') + '</div>');
    s.querySelector('.lk-menu').onclick = function (e) { var b = e.target.closest('button'); if (b) { s.close(); a[+b.dataset.i][2](); } };
  }
  function go(n) { if (n.kind === 'file') return view(n); path.push(n.key); draw(); ov.querySelector('.sc-bd').scrollTop = 0; }
  function nfiles(n) { return T(n + ' file', n + (n === 1 ? ' file' : ' files'), n + '件'); }
  function icon(n) {
    if (n.kind !== 'file') { var has = filesIn(n).length; return '<span class="rc-fd ' + n.kind + (has ? '' : ' rc-nil') + '"><i></i></span>'; }
    var x = (/\.([a-z0-9]{1,4})$/i.exec(n.name) || [0, 'file'])[1].toLowerCase(), img = /^image\//.test(n.obj.type || '');
    return '<span class="rc-fi' + (img ? ' img' : x === 'pdf' ? ' pdf' : '') + '"' + (img ? ' data-img="' + esc(n.key) + '"' : '') + '><b>' + esc(x.toUpperCase()) + '</b></span>';
  }
  var urls = [];
  function draw() {
    if (!ov) return;
    var node = here(), bd = ov.querySelector('.sc-bd'), ft = ov.querySelector('.sc-ft'), trail = [], n = { kids: tree() };
    ov.querySelector('.sc-hd b').textContent = node.name;
    path.forEach(function (k) { n = n.kids.filter(function (x) { return x.key === k; })[0]; trail.push(n.name); });
    urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = [];
    bd.innerHTML = (trail.length ? '<p class="rc-path">' + [T('Chứng từ', 'Receipts', '領収書')].concat(trail).map(esc).join(' › ') + '</p>' : '') +
      (node.kids.map(function (k, i) {
        var sub = k.kind === 'file' ? '' : [k.sub, nfiles(filesIn(k).length)].filter(Boolean).join(' · ');
        return '<div class="rc-row" data-i="' + i + '"><button data-a="open">' + icon(k) + '<span><b>' + esc(k.name) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button><button class="rc-more" data-a="more" aria-label="' + T('Thêm lựa chọn', 'More options', 'その他の操作') + '">' + svg('more') + '</button></div>';
      }).join('') || '<div class="empty"><b>' + (node.kind === 'exp' ? T('Chưa có file', 'No files yet', 'ファイルはありません') : T('Chưa có khoản chi nào', 'No expenses yet', '経費はまだありません')) + '</b></div>');
    var pasteBt = node.kind === 'exp' && clip ? '<button class="sc-ghost" data-a="paste">' + T('Dán', 'Paste', '貼り付け') + ' (' + clip.length + ')</button>' : '';
    ft.innerHTML = node.kind === 'exp' ? '<div class="rc-ft">' + pasteBt + '<button class="btnp btn3d" data-a="add">' + T('Thêm file', 'Add files', 'ファイルを追加') + '</button></div>' :
      node.kind !== 'root' && filesIn(node).length ? '<button class="btnp btn3d" data-a="zip">' + T('Chia sẻ cả thư mục (zip)', 'Share whole folder (zip)', 'フォルダを共有（zip）') + '</button>' : '';
    ft.hidden = !ft.innerHTML;
    node.kids.forEach(function (k) {
      if (k.kind !== 'file' || !/^image\//.test(k.obj.type || '')) return;
      blob(k.obj).then(function (b) { var el = b && bd.querySelector('[data-img="' + CSS.escape(k.key) + '"]'); if (!el) return; var u = URL.createObjectURL(b); urls.push(u); el.innerHTML = '<img alt="" src="' + u + '">'; });
    });
    ov.now = node;
  }
  function close() { if (!ov) return; ov.remove(); ov = null; urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }
  function open() {
    close(); path = [];
    ov = document.createElement('div'); ov.className = 'sc-ov dc-list kf-ov rc-ov';
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" data-a="back" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b></b><span></span></div><div class="sc-bd"></div><div class="sc-ft"></div>';
    document.body.appendChild(ov);
    // Nhấn giữ (hoặc chuột phải) một dòng = mở bảng việc làm
    var hold = null, held = false, at = null;
    function stop() { clearTimeout(hold); hold = null; }
    function row(e) { var r = e.target.closest('.rc-row'); return r && ov.now.kids[+r.dataset.i]; }
    ov.addEventListener('pointerdown', function (e) { held = false; var n = row(e); if (!n || e.button) return; at = { x: e.clientX, y: e.clientY }; hold = setTimeout(function () { held = true; menu(n); }, 500); });
    ov.addEventListener('pointermove', function (e) { if (hold && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 8) stop(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { ov.addEventListener(t, stop); });
    ov.addEventListener('contextmenu', function (e) { var n = row(e); if (!n) return; e.preventDefault(); stop(); if (!held) menu(n); held = true; });
    ov.addEventListener('click', function (e) {
      if (held) { held = false; return; }
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'back') { if (!path.length) return close(); path.pop(); return draw(); }
      if (a === 'add') return add(ov.now);
      if (a === 'paste') return paste(ov.now);
      if (a === 'zip') return shareZip(ov.now);
      var n = row(e); if (!n) return; if (a === 'more') return menu(n); go(n);
    });
    draw();
  }

  SH.receipts = { open: open, count: count, zipOf: zipOf, tree: tree };
})();
