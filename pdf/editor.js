/* MeishiDesk — trình sửa PDF (mở từ danh sách "Tài liệu PDF" của phần quét tài liệu).
 *  Trang : chọn nhiều trang → Xoay / Xoá / Chèn sau; giữ rồi kéo để đổi chỗ; chèn trang từ file khác.
 *  Ký tên: thư viện chữ ký / con dấu nền trong suốt (vẽ, chụp tự xoá nền, ảnh có sẵn), đặt lên trang, kéo, kéo góc.
 *  Chữ   : sửa chữ có sẵn (PDF xuất từ Word/Excel) và gõ thêm chữ mới.
 *  Lưu   : lưu đè hoặc lưu thành file mới, rồi chia sẻ qua bảng chia sẻ iOS.
 * Thư viện chữ ký (IndexedDB "sh-sign") dùng chung giữa các máy của mình qua link/link.js; không vào gói sao lưu, không gửi cho người khác.
 * Thư viện ngoài (pdf.js, pdf-lib, fontkit, Roboto) nằm ở lib/pdf và chỉ tải khi mở trình sửa. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var LIB = 'lib/pdf/';
  var COLORS = ['#1A1A1A', '#1B3A8A', '#D5232B'];

  function T(vi, en, ja) { return SH.t ? SH.t('', vi, en, ja) : vi; }
  function esc(s) { return SH.esc ? SH.esc(s) : String(s); }
  function toast(m) { if (SH.toast) SH.toast(m); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function asset(h) { return window.__ASSET ? window.__ASSET(h) : h; }

  var IC = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3"/></svg>',
    g1: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/></svg>',
    g4: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7.5" height="8" rx="1.500"/><rect x="13.500" y="3" width="7.500" height="8" rx="1.500"/><rect x="3" y="13.500" width="7.500" height="8" rx="1.500"/><rect x="13.500" y="13.500" width="7.500" height="8" rx="1.500"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/></svg>',
    mv: '<svg viewBox="0 0 24 24"><path d="M12 20V5M6 11l6-6 6 6"/></svg>',
    pages: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="12" height="15" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h9"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>',
    text: '<svg viewBox="0 0 24 24"><path d="M5 6V4h14v2M12 4v16M9 20h6"/></svg>',
    rot: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
    ins: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="11" height="15" rx="2"/><path d="M18 12v8M14 16h8"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    img: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M4 18l6-5 4 3 3-2 4 4"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M6 3h8l5 5v13H6zM14 3v5h5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v16M6 14l6 6 6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  /* ---------- nạp thư viện khi cần ---------- */
  var loaded = {};
  function script(src) {
    if (loaded[src]) return loaded[src];
    return (loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = asset(src);
      s.onload = res; s.onerror = function () { delete loaded[src]; rej(new Error(T('Không tải được thư viện PDF, kiểm tra mạng', 'Couldn’t load the PDF tools. Check your connection.', 'PDF機能を読み込めません。通信環境を確認してください'))); };
      document.head.appendChild(s);
    }));
  }
  function loadView() {
    return script(LIB + 'pdf.min.js').then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = asset(LIB + 'pdf.worker.min.js');
      return window.pdfjsLib;
    });
  }
  function loadEdit() { return Promise.all([script(LIB + 'pdf-lib.min.js'), script(LIB + 'fontkit.umd.min.js')]).then(function () { return window.PDFLib; }); }
  var fontBytes = {};
  function font(name) {
    if (!fontBytes[name]) fontBytes[name] = fetch(asset(LIB + name)).then(function (r) { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); });
    return fontBytes[name];
  }
  function pdfjsOpen(bytes) { return loadView().then(function (lib) { return lib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise; }); }

  /* ---------- thư viện chữ ký ---------- */
  var DB = 'sh-sign';
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f', { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction('f', mode), st = t.objectStore('f'), out = fn(st);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); db.close(); };
        t.onerror = function () { rej(t.error); db.close(); };
      });
    });
  }
  function told() { document.dispatchEvent(new CustomEvent('sh:signs')); }
  // Máy khác vừa thêm hoặc xoá chữ ký: màn ký đang mở cập nhật ngay
  document.addEventListener('sh:signs', function () { if (S) signs.list().then(function (l) { if (!S) return; S.signs = l; if (S.tab === 'sign' && S.root.querySelector('.pe-lib')) toolbar(); }); });
  var signs = {
    list: function () { return tx('readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.at - x.at; }); }); },
    add: function (it) { it.id = it.id || uid(); it.at = Date.now(); return signs.put(it).then(function () { told(); return it; }); },
    put: function (it) { return tx('readwrite', function (s) { s.put(it); }); },
    remove: function (id) { return signs.drop(id).then(told); },
    drop: function (id) { return tx('readwrite', function (s) { s.delete(id); }); }
  };
  SH.signatures = signs;

  /* ---------- trạng thái ---------- */
  var S = null;   // { id, name, srcs:{k:{bytes,doc}}, pages:[{k,i,rot,ov:[],ed:{}}], sel:[], tab, hist:[], root, signs:[], dirty }
  var pageCache = {};  // k|i -> pdf.js page
  var textCache = {};  // k|i -> [{s,x,y,w,h,size,ang}]

  function snap() { return JSON.stringify(S.pages); }
  function push() { S.hist.push(snap()); if (S.hist.length > 60) S.hist.shift(); S.dirty = true; updUndo(); }
  function undo() { if (!S.hist.length) return; S.pages = JSON.parse(S.hist.pop()); S.sel = []; S.cur = null; updUndo(); draw(); }
  function updUndo() { var b = S.root.querySelector('[data-a="undo"]'); if (b) b.disabled = !S.hist.length; }

  function getPage(k, i) {
    var key = k + '|' + i;
    if (!pageCache[key]) pageCache[key] = S.srcs[k].doc.getPage(i + 1);
    return pageCache[key];
  }
  function rotOf(p, pg) { return ((pg.rotate || 0) + p.rot) % 360; }
  function getText(k, i) {
    var key = k + '|' + i;
    if (!textCache[key]) textCache[key] = getPage(k, i).then(function (pg) {
      return pg.getTextContent().then(function (tc) {
        var out = [];
        tc.items.forEach(function (it, n) {
          if (!it.str || !it.str.trim()) return;
          var t = it.transform, size = Math.hypot(t[2], t[3]) || it.height || 10;
          out.push({ n: n, s: it.str, x: t[4], y: t[5], w: it.width, h: it.height || size, size: size, ang: Math.atan2(t[1], t[0]) * 180 / Math.PI });
        });
        return out;
      });
    }).catch(function () { return []; });
    return textCache[key];
  }

  /* ---------- mở trình sửa ---------- */
  function open(o) {
    if (!o || !o.bytes) return Promise.reject(new Error('no pdf'));
    close(true);
    var bytes = o.bytes instanceof Uint8Array ? o.bytes : new Uint8Array(o.bytes);
    S = { id: o.id || null, name: (o.name || T('Tai lieu', 'Document', '書類')).replace(/\.pdf$/i, ''), srcs: {}, pages: [], sel: [], tab: o.tab || 'pages', viewable: o.tab === 'view', cols: Math.max(1, Math.min(4, +(localStorage.getItem('sh.pe.cols') || 3))), drag: false, hist: [], signs: [], cur: null, dirty: false };
    pageCache = {}; textCache = {};
    var root = S.root = el('<div class="pe" role="dialog">' +
      '<div class="pe-hd"><button class="pe-rb" data-a="close" aria-label="' + T('Đóng', 'Close', '閉じる') + '">‹' + '</button>' +
      '<div class="pe-t"></div><button class="pe-rb" data-a="undo" disabled aria-label="' + T('Hoàn tác', 'Undo', '元に戻す') + '">' + IC.undo + '</button>' +
      '<button class="pe-save" data-a="save">' + T('Lưu', 'Save', '保存') + '</button></div>' +
      '<div class="pe-body"><div class="pe-busy">' + T('Đang mở…', 'Opening…', '開いています…') + '</div></div><div class="pe-dock" hidden></div></div>');
    root.querySelector('.pe-t').textContent = S.name;
    document.body.appendChild(root); document.body.classList.add('pe-open');
    root.addEventListener('click', onClick);
    document.addEventListener('sh:rotate', onRotate);
    return pdfjsOpen(bytes).then(function (doc) {
      S.srcs.a = { bytes: bytes, doc: doc };
      for (var i = 0; i < doc.numPages; i++) S.pages.push({ k: 'a', i: i, rot: 0, ov: [], ed: {} });
      return signs.list().catch(function () { return []; });
    }).then(function (l) { S.signs = l; draw(); }).catch(function (e) {
      root.querySelector('.pe-body').innerHTML = '<div class="pe-busy">' + esc(T('Không mở được file PDF này', 'Couldn’t open this PDF', 'このPDFを開けません')) + '</div>';
      console.error(e);
    });
  }
  function close(force) {
    if (!S) return;
    if (!force && S.dirty && !confirmLeave()) return;
    document.removeEventListener('sh:rotate', onRotate);
    S.root.remove(); document.body.classList.remove('pe-open');
    Object.keys(S.srcs).forEach(function (k) { try { S.srcs[k].doc.destroy(); } catch (e) { } });
    S = null;
  }
  function confirmLeave() { return window.confirm(T('Bỏ các thay đổi chưa lưu?', 'Discard unsaved changes?', '保存していない変更を破棄しますか？')); }
  function onRotate() { if (S) draw(); }

  function onClick(e) {
    var a = e.target.closest('[data-a],[data-g],[data-k]'); if (!a || !S) return;
    if (a.dataset.g) { S.grp = +a.dataset.g; return dock(); }
    if (a.dataset.k) return tool(a.dataset.k);
    var act = a.dataset.a;
    if (act === 'close') { if (S.viewable && S.tab !== 'view') { S.tab = 'view'; S.cur = null; draw(); } else close(); }
    else if (act === 'ins') insertSheet();
    else if (act === 'share') shareNow();
    else if (act === 'undo') undo();
    else if (act === 'save') saveSheet();
  }

  function draw() {
    if (!S) return;
    S.root.classList.toggle('pe-mode-text', S.tab === 'text');
    S.root.classList.toggle('pe-mode-view', S.tab === 'view');
    var body = S.root.querySelector('.pe-body'); body.innerHTML = '';
    if (S.tab === 'pages') drawPages(body); else drawView(body);
    if (S.tab !== 'view') S.grp = S.tab === 'pages' ? 2 : 1;
    dock(); updUndo();
  }

  /* ---------- vẽ một trang ra canvas ---------- */
  function renderPage(p, cssW, canvas, maxH) {
    return getPage(p.k, p.i).then(function (pg) {
      var R = rotOf(p, pg), v1 = pg.getViewport({ scale: 1, rotation: R });
      var sc = cssW / v1.width; if (maxH && v1.height * sc > maxH) sc = maxH / v1.height;
      var dpr = Math.min(window.devicePixelRatio || 1, 2), vp = pg.getViewport({ scale: sc * dpr, rotation: R });
      canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
      canvas.style.width = Math.round(v1.width * sc) + 'px'; canvas.style.height = Math.round(v1.height * sc) + 'px';
      return pg.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise.then(function () { return { pg: pg, v1: v1, sc: sc }; });
    });
  }

  /* ---------- tab Trang ---------- */
  // số cột của lưới trang: người dùng chọn 1 đến 4; đang giữ kéo trang thì tạm sang 5 để thấy cả tài liệu. Điện thoại nằm ngang gấp đôi số cột.
  function colsNow() { var c = S.drag ? 5 : S.cols; return window.matchMedia('(orientation:landscape) and (max-height:520px)').matches ? c * 2 : c; }
  // vẽ (lại) ảnh nhỏ theo số cột đang chọn; vẽ sang canvas mới rồi mới thay, để kéo thanh trượt không bị trắng trang
  function layGrid(g) {
    var nc = colsNow(), tk = g._tk = (g._tk || 0) + 1; g.style.gridTemplateColumns = 'repeat(' + nc + ',1fr)';
    var w = (g.clientWidth - 32 - 14 * (nc - 1)) / nc, h = w * 1.414;
    g.querySelectorAll('.pe-tp[data-n]').forEach(function (c) {
      var nw = document.createElement('canvas');
      renderPage(S.pages[+c.dataset.n], w, nw, h).then(function () { var old = c.querySelector('canvas'); if (g._tk === tk && old) old.replaceWith(nw); }).catch(function () { });
    });
  }
  function thumbHTML(n, sel) {
    return '<div class="pe-tp' + (sel ? ' sel' : '') + '" data-n="' + n + '"><div class="pe-a"><canvas></canvas><div class="pe-cb">' + (sel ? '✓' : '') + '</div></div><div class="pe-no">' + (n + 1) + '</div></div>';
  }
  function drawPages(body) {
    var g = el('<div class="pe-grid"></div>');
    S.pages.forEach(function (p, n) { g.insertAdjacentHTML('beforeend', thumbHTML(n, S.sel.indexOf(n) >= 0)); });
    g.insertAdjacentHTML('beforeend', '<div class="pe-tp pe-add" data-a2="insert"><div class="pe-a">' + IC.ins + T('Chèn trang', 'Insert pages', 'ページ挿入') + '</div></div>');
    body.appendChild(g);
    layGrid(g);
    var n = S.sel.length;
    var act = el('<div class="pe-act"><div class="pe-hl"><span>' + (n ? n + ' ' + T('trang đã chọn', 'selected', 'ページ選択中') : S.pages.length + ' ' + T('trang', 'pages', 'ページ')) + '</span><label class="pe-gs">' + IC.g1 + '<span class="pe-gt"><i></i><i></i><i></i><i></i><input type="range" min="1" max="4" step="1" value="' + S.cols + '" aria-label="' + T('Số trang mỗi hàng', 'Pages per row', '1行のページ数') + '"></span>' + IC.g4 + '</label></div><div class="pe-acts">' +
      '<button class="pe-ac" data-p="rot"' + (n ? '' : ' disabled') + '>' + IC.rot + T('Xoay', 'Rotate', '回転') + '</button>' +
      '<button class="pe-ac" data-p="ins">' + IC.ins + (n ? T('Chèn sau', 'Insert after', 'この後に挿入') : T('Chèn trang', 'Insert', '挿入')) + '</button>' +
      '<button class="pe-ac dg" data-p="del"' + (n ? '' : ' disabled') + '>' + IC.trash + T('Xóa', 'Delete', '削除') + '</button></div></div>');
    body.appendChild(act);
    act.addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]'); if (!b || b.disabled) return;
      if (b.dataset.p === 'rot') { push(); S.sel.forEach(function (i) { var p = S.pages[i]; p.rot = (p.rot + 90) % 360; rotOv(p); }); draw(); }
      else if (b.dataset.p === 'del') {
        if (S.sel.length >= S.pages.length) { toast(T('Phải giữ lại ít nhất 1 trang', 'Keep at least one page', '1ページ以上残してください')); return; }
        push(); S.pages = S.pages.filter(function (p, i) { return S.sel.indexOf(i) < 0; }); S.sel = []; draw();
      } else insertSheet();
    });
    var rg = act.querySelector('.pe-gs input');
    function fillR() { rg.parentNode.style.setProperty('--v', (rg.value - 1) / 3); }
    fillR();
    // đổi số trang mỗi hàng; trang ở độ cao y (đầu màn hình, hoặc giữa hai ngón tay) vẫn nằm ở đó sau khi đổi lưới
    function setCols(n, x, y) {
      n = Math.max(1, Math.min(4, n)); if (n === S.cols) return;
      var gt = g.getBoundingClientRect().top, cs = [].slice.call(g.querySelectorAll('.pe-tp[data-n]')), hit = null, bd = 1e9;
      if (y == null) hit = cs.filter(function (c) { return c.getBoundingClientRect().bottom > gt + 30; })[0];
      else cs.forEach(function (c) { var q = c.getBoundingClientRect(), d = Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y); if (d < bd) { bd = d; hit = c; } });
      S.cols = n; try { localStorage.setItem('sh.pe.cols', n); } catch (e) { }
      rg.value = n; fillR(); layGrid(g);
      if (hit) { var h = hit.getBoundingClientRect(); g.scrollTop += y == null ? h.top - gt - 16 : h.top + h.height / 2 - y; }
      if (navigator.vibrate) navigator.vibrate(6);
    }
    rg.addEventListener('input', function () { setCols(+rg.value); });
    g.querySelector('.pe-add').addEventListener('click', function () { insertSheet(); });
    dragGrid(g, setCols);
  }
  // Khi xoay trang, các chữ ký/chữ đã đặt xoay theo trang (toạ độ chuẩn hoá theo trang đang hiển thị).
  function rotOv(p) {
    p.ov.forEach(function (o) {
      if (o.t === 'img') { var x = o.x, y = o.y, w = o.w, h = o.h; o.x = 1 - y - h; o.y = x; o.w = h; o.h = w; o.r = ((o.r || 0) + 90) % 360; }
      else { var tx0 = o.x; o.x = 1 - o.y; o.y = tx0; o.r = ((o.r || 0) + 90) % 360; }
    });
  }
  function dragGrid(g, setCols) {
    var timer = 0, drag = null, start = null, pin = null;
    // hai ngón tay: xoè ra để trang to hơn (ít cột), chụm lại để thấy nhiều trang hơn
    function span(e) { var a = e.touches[0], b = e.touches[1]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; }
    g.addEventListener('touchstart', function (e) { if (e.touches.length !== 2 || drag) return; clearTimeout(timer); start = null; pin = span(e); e.preventDefault(); }, { passive: false });
    g.addEventListener('touchmove', function (e) {
      if (!pin || e.touches.length < 2) return; e.preventDefault(); start = null;
      var q = span(e), k = q.d / pin.d; if (k > 1.28) { setCols(S.cols - 1, q.x, q.y); pin.d = q.d; } else if (k < 0.78) { setCols(S.cols + 1, q.x, q.y); pin.d = q.d; }
    }, { passive: false });
    ['touchend', 'touchcancel'].forEach(function (n) { g.addEventListener(n, function (e) { if (e.touches.length < 2) pin = null; }); });
    function cells() { return Array.prototype.slice.call(g.querySelectorAll('.pe-tp[data-n]')); }
    function clearIns() { cells().forEach(function (c) { c.classList.remove('ins', 'ins-r'); }); }
    function target(x, y) {
      var cs = cells(), best = null, bd = 1e9;
      cs.forEach(function (c) { var r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; best = { c: c, r: r, after: x > cx } }; });
      return best;
    }
    g.addEventListener('pointerdown', function (e) {
      var c = e.target.closest('.pe-tp[data-n]'); if (!c) return;
      start = { x: e.clientX, y: e.clientY, c: c, id: e.pointerId, moved: false };
      timer = setTimeout(function () {
        if (!start) return;
        // giữ để kéo: lưới chuyển sang 5 cột để thấy tổng thể tài liệu, giữ ô đang cầm ở dưới ngón tay
        S.drag = true; g.classList.add('pe-g5'); g.style.gridTemplateColumns = 'repeat(' + colsNow() + ',1fr)';
        var r0 = c.getBoundingClientRect(); g.scrollTop += (r0.top + r0.height / 2) - start.y;
        var cv = c.querySelector('canvas'), r = cv.getBoundingClientRect();
        var gh = document.createElement('canvas'); gh.width = cv.width; gh.height = cv.height; gh.getContext('2d').drawImage(cv, 0, 0);
        gh.className = 'pe-ghost'; gh.style.width = r.width + 'px'; gh.style.height = r.height + 'px';
        document.body.appendChild(gh);
        drag = { from: +c.dataset.n, gh: gh, w: r.width, h: r.height, to: null };
        c.classList.add('drag'); move(start.x, start.y);
        if (navigator.vibrate) navigator.vibrate(10);
      }, 350);
    });
    function move(x, y) {
      drag.gh.style.left = (x - drag.w / 2) + 'px'; drag.gh.style.top = (y - drag.h / 2) + 'px';
      var t = target(x, y); clearIns();
      if (t) { var n = +t.c.dataset.n; drag.to = t.after ? n + 1 : n; t.c.classList.add(t.after ? 'ins-r' : 'ins'); t.c.classList.add('ins'); if (t.after) t.c.classList.add('ins-r'); }
      var gr = g.getBoundingClientRect();
      if (y < gr.top + 40) g.scrollTop -= 12; else if (y > gr.bottom - 200) g.scrollTop += 12;
    }
    g.addEventListener('pointermove', function (e) {
      if (!start) return;
      if (drag) { move(e.clientX, e.clientY); return; }
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) { start.moved = true; clearTimeout(timer); }
    });
    g.addEventListener('touchmove', function (e) { if (drag) e.preventDefault(); }, { passive: false });
    function end(e, cancel) {
      clearTimeout(timer);
      if (drag) {
        drag.gh.remove(); clearIns();
        var from = drag.from, to = drag.to; drag = null; start = null; S.drag = false;
        if (!cancel && to != null && to !== from && to !== from + 1) {
          push(); var p = S.pages.splice(from, 1)[0]; if (to > from) to--; S.pages.splice(to, 0, p); S.sel = [];
        }
        draw(); return;
      }
      if (start && !start.moved && !cancel) {
        var n = +start.c.dataset.n, k = S.sel.indexOf(n);
        if (k >= 0) S.sel.splice(k, 1); else S.sel.push(n);
        S.sel.sort(function (a, b) { return a - b; });
        start = null; draw(); return;
      }
      start = null;
    }
    g.addEventListener('pointerup', function (e) { end(e); });
    g.addEventListener('pointercancel', function (e) { if (drag) return; end(e, true); });
    g.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---------- chèn trang từ file khác ---------- */
  function insertSheet() {
    var st = { src: 'docs' };
    var hasDocs = !!(SH.docs && SH.docs.list), hasCam = !SH.noCam && !!(SH.docscan && SH.docscan.capture);
    if (!hasDocs) st.src = 'device';
    var sh = SH.sheet('<h2>' + T('Chèn trang', 'Insert pages', 'ページを挿入') + '</h2>' +
      '<div class="pe-seg pe-src">' + (hasDocs ? '<button data-s="docs">' + IC.file + T('Tài liệu PDF', 'PDF documents', 'PDF書類') + '</button>' : '') +
      '<button data-s="device">' + IC.img + T('Tải file từ điện thoại', 'Upload from phone', 'スマホからアップロード') + '</button>' +
      (hasCam ? '<button data-s="cam">' + IC.cam + T('Chụp', 'Scan', '撮影') + '</button>' : '') + '</div>' +
      '<div class="pe-srcb"></div><input type="file" accept="application/pdf,.pdf,image/*" hidden class="pe-fi">', { full: false });
    sh.classList.add('pe-sheet');
    var fi = sh.querySelector('.pe-fi');
    function seg() {
      sh.querySelectorAll('.pe-src button').forEach(function (b) { b.classList.toggle('on', b.dataset.s === st.src); });
    }
    function srcBody() {
      var b = sh.querySelector('.pe-srcb'); b.innerHTML = '';
      if (st.src === 'docs') {
        b.innerHTML = '<div class="pe-lb">' + T('Chọn file', 'Choose a file', 'ファイルを選択') + '</div><div class="pe-files"></div>';
        SH.docs.list().then(function (l) {
          var box = b.querySelector('.pe-files'); if (!box) return;
          l = l.filter(function (d) { return d.id !== S.id; });
          if (!l.length) box.innerHTML = '<div class="pe-lb" style="text-align:center">' + T('Chưa có file nào', 'No files yet', 'ファイルがありません') + '</div>';
          l.forEach(function (d) {
            var r = el('<button class="pe-file' + '' + '"><div class="pe-pdfi"><b>PDF</b></div><div><span></span><small>' + (d.pages || '') + ' ' + T('trang', 'pages', 'ページ') + '</small></div></button>');
            r.querySelector('span').textContent = d.name; box.appendChild(r);
            r.addEventListener('click', function () {
              r.classList.add('on'); SH.docs.get(d.id).then(function (full) { loadSrc(full.bytes, d.name, d.id); });
            });
          });
        });
      } else if (st.src === 'device') {
        b.innerHTML = '<button class="pe-btn ghost pe-dev">' + IC.file + T('Chọn file PDF hoặc ảnh', 'Choose a PDF or image', 'PDFまたは画像を選択') + '</button>';
        b.querySelector('.pe-dev').addEventListener('click', function () { fi.click(); });
      } else if (st.src === 'cam') {
        b.innerHTML = '<button class="pe-btn ghost pe-cam">' + IC.cam + T('Mở máy ảnh', 'Open camera', 'カメラを開く') + '</button>';
        b.querySelector('.pe-cam').addEventListener('click', function () {
          SH.docscan.capture().then(function (cvs) { if (cvs && cvs.length) return imagesToPdf(cvs).then(function (b) { loadSrc(b); }); });
        });
      }
    }
    function loadSrc(bytes, name, id) {
      bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      return pdfjsOpen(bytes).then(function (doc) { sh.close(); splitView({ bytes: bytes, doc: doc, name: name || T('Trang mới', 'New pages', '新しいページ'), id: id || null }); })
        .catch(function (e) { console.error(e); toast(T('Không đọc được file này', 'Couldn’t read this file', 'このファイルを読めません')); });
    }
    fi.addEventListener('change', function () {
      var f = fi.files && fi.files[0]; fi.value = ''; if (!f) return;
      if (/^image\//.test(f.type)) {
        loadImg(f).then(function (im) { var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); return imagesToPdf([c]); }).then(function (b) { loadSrc(b); });
      } else f.arrayBuffer().then(function (b) { loadSrc(b, f.name.replace(/\.pdf$/i, '')); });
    });
    sh.querySelector('.pe-src').addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (!b) return; st.src = b.dataset.s; seg(); srcBody(); if (st.src === 'device') fi.click(); });
    seg(); srcBody();
  }
  /* Chèn trang trên màn chia đôi: nửa trên là file đang sửa, nửa dưới là file lấy trang.
   * Giữ một trang ở dưới rồi kéo lên trên; tích nhiều trang thì kéo một lần đi cả nhóm. Copy: file dưới giữ nguyên. Move: trang rời khỏi file dưới (p.mv = file nguồn). */
  function splitView(src) {
    var key = 's' + uid(), depth = S.hist.length, dirty = S.dirty, pick = [], mode = 'copy';
    S.srcs[key] = { bytes: src.bytes, doc: src.doc, name: src.name };
    var v = el('<div class="pe-split"><div class="pe-hd"><button class="pe-rb" data-q="no" aria-label="' + T('Hủy', 'Cancel', 'キャンセル') + '">‹' + '</button><div class="pe-t">' + T('Chèn trang', 'Insert pages', 'ページを挿入') + '</div>' +
      '<button class="pe-rb" data-q="undo" aria-label="' + T('Hoàn tác', 'Undo', '元に戻す') + '">' + IC.undo + '</button><button class="pe-save" data-q="ok">' + T('Xong', 'Done', '完了') + '</button></div><div class="pe-two">' +
      '<section class="pe-half up"><div class="pe-hh">' + IC.file + '<b></b><i></i></div><div class="pe-hg"></div></section>' +
      '<div class="pe-mid"><div class="pe-seg"><button data-m="copy">' + IC.copy + 'Copy</button><button data-m="move">' + IC.mv + 'Move</button></div></div>' +
      '<section class="pe-half dn"><div class="pe-hh">' + IC.file + '<b></b><i></i></div><div class="pe-hg"></div></section></div></div>');
    var up = v.querySelector('.up .pe-hg'), dn = v.querySelector('.dn .pe-hg');
    v.querySelector('.up b').textContent = S.name; v.querySelector('.dn b').textContent = src.name;
    S.root.appendChild(v);
    function gone(i) { return S.pages.some(function (p) { return p.i === i && p.mv && p.mv === src.id; }); }
    function used(i) { return S.pages.some(function (p) { return p.k === key && p.i === i; }); }
    function paint(box, list) {
      var old = {}; box.querySelectorAll('.pe-tp').forEach(function (c) { old[c.dataset.id] = c; });
      var top = box.scrollTop, w = Math.floor((box.clientWidth - 24 - 30) / 4); box.innerHTML = '';
      list.forEach(function (it) {
        var c = old[it.id];
        if (!c) { c = el(thumbHTML(0, false)); c.dataset.id = it.id; renderPage(it.p, w, c.querySelector('canvas'), w * 1.414).catch(function () { }); }
        c.dataset.n = it.n; c.className = 'pe-tp' + (it.cls || ''); c.querySelector('.pe-no').textContent = it.n + 1; c.querySelector('.pe-cb').textContent = it.sel ? '✓' : ''; box.appendChild(c);
      });
      box.scrollTop = top;
    }
    function refresh() {
      var cnt = {};
      paint(up, S.pages.map(function (p, n) { var b = p.k + '.' + p.i + '.' + p.rot; cnt[b] = (cnt[b] || 0) + 1; return { id: b + '.' + cnt[b], p: p, n: n, cls: p.k === key ? ' new' : '' }; }));
      var l = []; for (var i = 0; i < src.doc.numPages; i++) if (!gone(i)) l.push({ id: 'd' + i, p: { k: key, i: i, rot: 0, ov: [], ed: {} }, n: i, sel: pick.indexOf(i) >= 0, cls: (pick.indexOf(i) >= 0 ? ' sel' : '') + (used(i) ? ' used' : '') });
      paint(dn, l);
      v.querySelector('.up i').textContent = S.pages.length + ' ' + T('trang', 'pages', 'ページ');
      v.querySelector('.dn i').textContent = l.length + ' ' + T('trang', 'pages', 'ページ') + (pick.length ? ' · ' + T('chọn ', 'picked ', '選択 ') + pick.length : '');
      v.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('on', b.dataset.m === mode); if (b.dataset.m === 'move') b.disabled = !src.id; }); // file ngoài app: không xoá trang ở file gốc được
      v.querySelector('[data-q=undo]').disabled = S.hist.length <= depth;
    }
    function leave() { v.remove(); S.sel = []; draw(); }
    v.addEventListener('click', function (e) {
      var m = e.target.closest('[data-m]'), b = e.target.closest('[data-q]');
      if (m) { mode = m.dataset.m; return refresh(); } if (!b) return;
      if (b.dataset.q === 'ok') return leave();
      if (b.dataset.q === 'undo') { if (S.hist.length > depth) S.pages = JSON.parse(S.hist.pop()); return refresh(); }
      if (S.hist.length > depth) { S.pages = JSON.parse(S.hist[depth]); S.hist.length = depth; } S.dirty = dirty; leave();
    });
    /* kéo từ dưới lên */
    var st = null, slot = el('<div class="pe-tp pe-slot"><div class="pe-a"></div></div>');
    function hover() {
      var r = up.getBoundingClientRect(), x = st.x, y = st.y;
      if (x < r.left || x > r.right || y < r.top - 30 || y > r.bottom) { slot.remove(); v.classList.remove('over'); return; }
      v.classList.add('over');
      if (y < r.top + 36) up.scrollTop -= 7; else if (y > r.bottom - 36) up.scrollTop += 7;
      var best = null, bd = 1e9; [].forEach.call(up.children, function (c) { var q = c.getBoundingClientRect(), d = Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y); if (d < bd) { bd = d; best = c; } });
      if (!best) return up.appendChild(slot); if (best === slot) return;
      var q = best.getBoundingClientRect(); up.insertBefore(slot, x > q.left + q.width / 2 ? best.nextSibling : best);
    }
    function lift() {
      if (!st) return; var i = +st.c.dataset.n; st.list = pick.indexOf(i) >= 0 ? pick.slice() : [i]; st.on = true;
      var cv = st.c.querySelector('canvas'), r = cv.getBoundingClientRect(), g = st.g = el('<div class="pe-carry"><canvas></canvas>' + (st.list.length > 1 ? '<b>' + st.list.length + '</b>' : '') + '</div>'), k = g.firstChild;
      k.width = cv.width; k.height = cv.height; k.getContext('2d').drawImage(cv, 0, 0); k.style.width = r.width + 'px'; k.style.height = r.height + 'px'; if (st.list.length > 1) g.classList.add('many');
      v.appendChild(g); st.list.forEach(function (n) { var c = dn.querySelector('[data-n="' + n + '"]'); if (c) c.classList.add('drag'); });
      st.t2 = setInterval(hover, 30); pos(); if (navigator.vibrate) navigator.vibrate(10);
    }
    function pos() { st.g.style.left = st.x + 'px'; st.g.style.top = st.y + 'px'; }
    dn.addEventListener('pointerdown', function (e) { var c = e.target.closest('.pe-tp'); if (!c || st) return; st = { c: c, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId }; st.t = setTimeout(lift, 160); });
    function mv(e) { if (!st || e.pointerId !== st.id) return; st.x = e.clientX; st.y = e.clientY; if (st.on) pos(); else if (Math.hypot(st.x - st.x0, st.y - st.y0) > 9) { clearTimeout(st.t); st = null; } }
    function end(e, cancel) {
      if (!st || e.pointerId !== st.id) return; var q = st; clearTimeout(q.t); clearInterval(q.t2);
      if (!q.on) { st = null; if (cancel) return; var i = +q.c.dataset.n, k = pick.indexOf(i); if (k >= 0) pick.splice(k, 1); else pick.push(i); pick.sort(function (a, b) { return a - b; }); return refresh(); }
      if (!cancel) hover(); var at = slot.parentNode ? [].indexOf.call(up.children, slot) : -1; st = null; q.g.remove(); slot.remove(); v.classList.remove('over');
      if (!cancel && at >= 0) {
        push(); S.pages.splice.apply(S.pages, [at, 0].concat(q.list.map(function (n) { var p = { k: key, i: n, rot: 0, ov: [], ed: {} }; if (mode === 'move') p.mv = src.id; return p; })));
        pick = pick.filter(function (n) { return q.list.indexOf(n) < 0; });
      }
      refresh();
    }
    v.addEventListener('pointermove', mv); v.addEventListener('pointerup', function (e) { end(e); }); v.addEventListener('pointercancel', function (e) { end(e, true); });
    dn.addEventListener('touchmove', function (e) { if (st && st.on) e.preventDefault(); }, { passive: false });
    v.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    refresh();
  }
  function loadImg(f) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = typeof f === 'string' ? f : URL.createObjectURL(f); });
  }
  // Ảnh (canvas) → PDF, mỗi ảnh một trang khổ A4 dọc hoặc ngang theo ảnh.
  function imagesToPdf(cvs) {
    return loadEdit().then(function (L) {
      return L.PDFDocument.create().then(function (d) {
        return cvs.reduce(function (pr, c) {
          return pr.then(function () {
            return d.embedJpg(c.toDataURL('image/jpeg', 0.85)).then(function (img) {
              var land = c.width > c.height, W = land ? 842 : 595, H = land ? 595 : 842, sc = Math.min(W / c.width, H / c.height);
              var pg = d.addPage([W, H]); pg.drawImage(img, { x: (W - c.width * sc) / 2, y: (H - c.height * sc) / 2, width: c.width * sc, height: c.height * sc });
            });
          });
        }, Promise.resolve()).then(function () { return d.save(); });
      });
    });
  }

  /* ---------- tab Ký tên / Chữ: xem các trang ---------- */
  /* Thanh công cụ kiểu B (Kevin 26/12): cùng 3 nhóm với màn sửa trang scan, hiện ở mọi màn của trình sửa PDF.
   * Cắt góc, Màu sắc, Góc đen, Tẩy, So sánh chỉ dùng cho trang là ảnh quét (trang không có chữ số). */
  var IMG_ONLY = { crop: 1, col: 1, corner: 1, er: 1, cmp: 1 };
  function dock() {
    var el_ = S.root.querySelector('.pe-dock'), G = SH.docscan.toolGroups(), g = S.grp || 0;
    var onK = S.tab === 'text' ? 'txt' : S.tab === 'sign' ? 'sg' : S.tab === 'pages' ? 'grid' : '';
    el_.hidden = false;
    el_.innerHTML = '<div class="dv-tabs">' + G.map(function (x, i) { return '<button data-g="' + i + '"' + (i === g ? ' class="on"' : '') + '>' + x[0] + '</button>'; }).join('') + '</div><div class="dv-tools">' +
      G[g][1].map(function (t) {
        var k = t[0], name = k === 'pdf' ? T('Chia sẻ', 'Share', '共有') : t[1], icon = k === 'pdf' ? IC.share : SH.docscan.icon(k);
        return '<button data-k="' + k + '"' + (k === onK ? ' class="on"' : '') + '><i>' + icon + '</i><span>' + name + '</span></button>';
      }).join('') + '</div>';
    dim();
  }
  // trang đang làm việc: đang sắp trang thì là trang được chọn, còn lại là trang đang nhìn thấy
  function targets() {
    if (S.tab === 'pages') return S.sel.slice().sort(function (a, b) { return a - b; });
    var v = S.root.querySelector('.pe-view'); return v ? [curPage(v)] : [0];
  }
  function dim() {
    var list = targets(), btns = S.root.querySelectorAll('.pe-dock [data-k]');
    if (list.length !== 1) return;
    var p = S.pages[list[0]];
    getText(p.k, p.i).then(function (items) { btns.forEach(function (b) { if (IMG_ONLY[b.dataset.k]) b.classList.toggle('dim', items.length > 0); }); });
  }
  function tool(k) {
    if (k === 'grid' || k === 'txt' || k === 'sg') {
      var tab = k === 'grid' ? 'pages' : k === 'txt' ? 'text' : 'sign';
      if (S.tab !== tab) { S.tab = tab; S.cur = null; draw(); }
      return;
    }
    if (k === 'add') return insertSheet();
    if (k === 'pdf') return shareNow();
    var list = targets();
    if (!list.length || (list.length > 1 && k !== 'rot' && k !== 'del')) return toast(T('Chọn 1 trang trước', 'Select one page first', '先に1ページ選択してください'));
    if (k === 'rot') { push(); list.forEach(function (i) { var p = S.pages[i]; p.rot = (p.rot + 90) % 360; rotOv(p); }); return draw(); }
    if (k === 'del') {
      if (list.length >= S.pages.length) return toast(T('Phải giữ lại ít nhất 1 trang', 'Keep at least one page', '1ページ以上残してください'));
      if (!window.confirm(T('Xoá trang này?', 'Delete this page?', 'このページを削除しますか？'))) return;
      push(); S.pages = S.pages.filter(function (p, i) { return list.indexOf(i) < 0; }); S.sel = []; S.at = Math.max(0, list[0] - 1); return draw();
    }
    imageTool(k, S.pages[list[0]]);
  }
  // mượn công cụ của màn sửa trang scan: vẽ trang thành ảnh, sửa, rồi đưa kết quả trở lại
  function imageTool(k, p) {
    var doc = S;
    Promise.all([getPage(p.k, p.i), getText(p.k, p.i)]).then(function (r) {
      if (IMG_ONLY[k] && r[1].length) return toast(T('Công cụ này chỉ dùng cho trang ảnh quét', 'This tool is for scanned pages only', 'スキャンしたページ専用のツールです'));
      var pg = r[0], R = rotOf(p, pg), v1 = pg.getViewport({ scale: 1, rotation: R }), vp = pg.getViewport({ scale: 2200 / Math.max(v1.width, v1.height), rotation: R });
      var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      return pg.render({ canvasContext: g, viewport: vp }).promise.then(function () { return SH.docscan.editImage(c, k); }).then(function (out) {
        if (!out || S !== doc) return;
        if (out.overlay) { push(); p.ov.push({ t: 'img', data: out.overlay.toDataURL('image/png'), x: 0, y: 0, w: 1, h: 1, r: 0, lock: 1 }); return draw(); }
        return newImagePage(out.page, v1.width).then(function (src) {
          if (S !== doc) return;
          push(); var key = 'e' + (S.nedit = (S.nedit || 0) + 1); S.srcs[key] = src;
          var at = S.pages.indexOf(p); if (at < 0) return;
          S.pages[at] = { k: key, i: 0, rot: 0, ov: p.ov, ed: {}, was: p.k === 'a' ? p.i : p.was }; draw();
        });
      });
    }).catch(function (e) { console.error(e); toast(T('Không sửa được trang này', 'Couldn’t edit this page', 'このページは編集できません')); });
  }
  // ảnh đã sửa → PDF 1 trang, giữ bề rộng của trang cũ
  function newImagePage(c, W) {
    return loadEdit().then(function (L) {
      return L.PDFDocument.create().then(function (d) {
        return d.embedJpg(c.toDataURL('image/jpeg', 0.9)).then(function (img) {
          var H = W * c.height / c.width; d.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H }); return d.save();
        });
      });
    }).then(function (bytes) { return pdfjsOpen(bytes).then(function (doc) { return { bytes: bytes, doc: doc }; }); });
  }
  // Chia sẻ: có thay đổi chưa lưu thì mở bảng Lưu (có nút Lưu và chia sẻ), không thì chia sẻ bản đang lưu
  function shareNow() {
    if (S.dirty || !S.id || !SH.docs || !SH.docs.get) return saveSheet();
    SH.docs.get(S.id).then(function (r) { if (r) return SH.docs.share(r); }).catch(function () { SH.toast(T('Bấm Chia sẻ lần nữa', 'Tap Share again', 'もう一度共有をタップ')); });
  }
  function drawView(body) {
    var v = el('<div class="pe-view"></div>'); body.appendChild(v);
    var W = Math.min(v.clientWidth - 44, 600);
    var lbl = el('<div class="pe-pno">1 / ' + S.pages.length + '</div>'); v.appendChild(lbl);
    S.pages.forEach(function (p, n) {
      var w = el('<div class="pe-pg" data-n="' + n + '"><canvas></canvas><div class="pe-ly"></div></div>');
      v.appendChild(w);
      // chỗ giữ trước kích thước, để thanh cuộn không nhảy
      w.style.width = W + 'px'; w.style.height = Math.round(W * 1.414) + 'px';
      renderPage(p, W, w.querySelector('canvas'), S.tab === 'text' ? 0 : 0).then(function (r) {
        w.style.width = r.v1.width * r.sc + 'px'; w.style.height = r.v1.height * r.sc + 'px';
        w._r = r; layer(w, p, n);
      }).catch(function () { });
    });
    var at = Math.min(S.at || 0, S.pages.length - 1);
    if (at) requestAnimationFrame(function () { var w = v.querySelector('.pe-pg[data-n="' + at + '"]'); if (w) v.scrollTop = w.offsetTop - 40; });
    v.addEventListener('scroll', function () { var n = curPage(v); lbl.textContent = (n + 1) + ' / ' + S.pages.length; if (n !== S.at) { S.at = n; dim(); } }, { passive: true });
    v.addEventListener('pointerdown', function (e) { if (!e.target.closest('.pe-ov,.pe-ti,.pe-fmt,.pe-lib')) { if (S.cur) { S.cur = null; refreshLayers(); toolbar(); } } });
    toolbar();
  }
  function curPage(v) {
    var mid = v.getBoundingClientRect().top + v.clientHeight * 0.4, best = 0;
    v.querySelectorAll('.pe-pg').forEach(function (p) { if (p.getBoundingClientRect().top < mid) best = +p.dataset.n; });
    return best;
  }
  function refreshLayers() { S.root.querySelectorAll('.pe-pg').forEach(function (w) { if (w._r) layer(w, S.pages[+w.dataset.n], +w.dataset.n); }); }

  function layer(w, p, n) {
    var ly = w.querySelector('.pe-ly'), r = w._r, W = r.v1.width * r.sc, H = r.v1.height * r.sc;
    ly.innerHTML = '';
    // chữ có sẵn: chỉ hiện ở tab Chữ, hoặc khi đã sửa
    getText(p.k, p.i).then(function (items) {
      items.forEach(function (it) {
        var ed = p.ed[it.n]; if (!ed && S.tab !== 'text') return;
        if (Math.abs(it.ang) > 1) return; // chỉ sửa được dòng chữ nằm ngang
        var vp = r.pg.getViewport({ scale: r.sc, rotation: rotOf(p, r.pg) });
        var a = vp.convertToViewportPoint(it.x, it.y - it.size * 0.25), b = vp.convertToViewportPoint(it.x + it.w, it.y + it.size * 0.95);
        var x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), ww = Math.abs(a[0] - b[0]), hh = Math.abs(a[1] - b[1]);
        var d = el('<div class="pe-ti' + (ed ? ' ed' : '') + (S.cur && S.cur.ed === it.n && S.cur.n === n ? ' sel' : '') + '"></div>');
        d.style.cssText += ';left:' + x + 'px;top:' + y + 'px;width:' + Math.max(ww, 8) + 'px;height:' + hh + 'px';
        if (ed) {
          var sp = document.createElement('span'); sp.textContent = ed.s;
          var fs = (ed.size || it.size) * r.sc;
          sp.style.cssText = 'font-size:' + fs + 'px;color:' + (ed.c || '#1A1A1A') + ';font-weight:' + (ed.b ? 700 : 400) + ';bottom:' + (it.size * 0.25 * r.sc) + 'px';
          if (rotOf(p, r.pg)) { sp.style.transformOrigin = '0 100%'; }
          d.appendChild(sp);
        }
        if (S.tab === 'text') d.addEventListener('pointerdown', function (e) { e.stopPropagation(); S.cur = { n: n, ed: it.n, it: it }; refreshLayers(); toolbar(); });
        ly.appendChild(d);
      });
      p.ov.forEach(function (o, k) { ovEl(ly, o, p, n, k, W, H); });
    });
  }
  function ovEl(ly, o, p, n, k, W, H) {
    var sel = S.cur && S.cur.n === n && S.cur.ov === k;
    var d;
    if (o.t === 'img') {
      var sg = o.data ? o : sigById(o.sig); if (!sg) return;
      d = el('<div class="pe-ov' + (sel ? ' sel' : '') + '"><img alt=""><button class="pe-del">×</button><div class="pe-hdl"></div></div>');
      d.querySelector('img').src = sg.data;
      if (o.r) d.querySelector('img').style.transform = 'rotate(' + o.r + 'deg)';
      // ảnh xoay 90/270 thì khung là w×h đã đổi chỗ, ảnh bên trong cần cỡ ngược lại
      if (o.r === 90 || o.r === 270) { var im = d.querySelector('img'); im.style.width = (o.h * H) + 'px'; im.style.height = (o.w * W) + 'px'; im.style.position = 'absolute'; im.style.left = ((o.w * W - o.h * H) / 2) + 'px'; im.style.top = ((o.h * H - o.w * W) / 2) + 'px'; }
      d.style.cssText += ';left:' + o.x * W + 'px;top:' + o.y * H + 'px;width:' + o.w * W + 'px;height:' + o.h * H + 'px';
    } else {
      d = el('<div class="pe-ov pe-tx' + (sel ? ' sel' : '') + '"><span></span><button class="pe-del">×</button></div>');
      d.querySelector('span').textContent = o.s || ' ';
      var fs = o.size * (W / ptW(p));
      d.style.cssText += ';left:' + o.x * W + 'px;top:' + o.y * H + 'px;font-size:' + fs + 'px;color:' + o.c + ';font-weight:' + (o.b ? 700 : 400);
      if (o.r) { d.style.transformOrigin = '0 0'; d.style.transform = 'rotate(' + o.r + 'deg)'; }
    }
    if ((o.t === 'img' && S.tab !== 'sign') || (o.t === 'txt' && S.tab !== 'text')) d.style.pointerEvents = 'none';
    ly.appendChild(d);
    if (o.lock) { d.style.pointerEvents = 'none'; d.classList.add('pe-lock'); return; }
    d.querySelector('.pe-del').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    d.querySelector('.pe-del').addEventListener('click', function (e) {
      e.stopPropagation(); push(); p.ov.splice(k, 1); S.cur = null; refreshLayers(); toolbar();
    });
    d.addEventListener('pointerdown', function (e) {
      if (e.target.classList.contains('pe-del')) return;
      e.stopPropagation(); e.preventDefault();
      var resize = e.target.classList.contains('pe-hdl');
      var sx = e.clientX, sy = e.clientY, o0 = JSON.parse(JSON.stringify(o)), pushed = false;
      if (!(S.cur && S.cur.n === n && S.cur.ov === k)) { S.cur = { n: n, ov: k }; ly.querySelectorAll('.pe-ov').forEach(function (x) { x.classList.remove('sel'); }); d.classList.add('sel'); toolbar(); }
      d.setPointerCapture(e.pointerId);
      function mv(ev) {
        var dx = (ev.clientX - sx) / W, dy = (ev.clientY - sy) / H;
        if (!pushed && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) { S.hist.push(JSON.stringify(S.pages.map(function (pp, i) { return i === n ? Object.assign({}, pp, { ov: pp.ov.map(function (oo, j) { return j === k ? o0 : oo; }) }) : pp; }))); S.dirty = true; updUndo(); pushed = true; }
        if (resize && o.t === 'img') {
          var ratio = o0.h * H / (o0.w * W), nw = clamp(o0.w + dx, 0.05, 1);
          o.w = nw; o.h = nw * W * ratio / H;
          d.style.width = o.w * W + 'px'; d.style.height = o.h * H + 'px';
          if (o.r === 90 || o.r === 270) { var im = d.querySelector('img'); im.style.width = (o.h * H) + 'px'; im.style.height = (o.w * W) + 'px'; im.style.left = ((o.w * W - o.h * H) / 2) + 'px'; im.style.top = ((o.h * H - o.w * W) / 2) + 'px'; }
        } else {
          o.x = clamp(o0.x + dx, -0.05, 0.98); o.y = clamp(o0.y + dy, -0.05, 0.98);
          d.style.left = o.x * W + 'px'; d.style.top = o.y * H + 'px';
        }
      }
      function up() { d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up); }
      d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
    });
  }
  function sigById(id) { for (var i = 0; i < S.signs.length; i++) if (S.signs[i].id === id) return S.signs[i]; return null; }

  /* thanh dưới: thư viện chữ ký (Ký tên) hoặc định dạng chữ (Chữ) */
  function toolbar() {
    var body = S.root.querySelector('.pe-body'), old = body.querySelector('.pe-lib,.pe-fmt,.pe-fab');
    var keepFocus = old && old.contains(document.activeElement) && S.cur;
    if (S.tab === 'sign') { if (old) old.remove(); body.appendChild(libBar()); }
    else if (S.tab === 'text') {
      if (keepFocus && old.classList.contains('pe-fmt')) { syncFmt(old); return; }
      if (old) old.remove(); body.appendChild(S.cur ? fmtBar() : fab());
    }
  }
  function libBar() {
    var edit = S.libEdit;
    var b = el('<div class="pe-lib"><div class="pe-lt">' + T('Thư viện chữ ký', 'Saved signatures', '登録済みの署名') + '<button>' + (edit ? T('Xong', 'Done', '完了') : T('Sửa', 'Edit', '編集')) + '</button></div><div class="pe-strip"></div></div>');
    var strip = b.querySelector('.pe-strip');
    S.signs.forEach(function (sg) {
      var t = el('<div class="pe-sg" role="button"><img alt="">' + (edit ? '<button class="pe-x">×</button>' : '') + '</div>');
      t.querySelector('img').src = sg.data; strip.appendChild(t);
      t.addEventListener('click', function (e) {
        if (e.target.closest('.pe-x')) {
          if (!window.confirm(T('Xóa chữ ký này khỏi thư viện?', 'Remove this signature?', 'この署名を削除しますか？'))) return;
          signs.remove(sg.id).then(function () { S.signs = S.signs.filter(function (x) { return x.id !== sg.id; }); toolbar(); refreshLayers(); });
          return;
        }
        if (!edit) place(sg);
      });
    });
    var add = el('<div class="pe-sg add" role="button">' + IC.plus + '</div>'); strip.appendChild(add);
    add.addEventListener('click', function () { newSign(); });
    b.querySelector('.pe-lt button').addEventListener('click', function () { S.libEdit = !S.libEdit; toolbar(); });
    return b;
  }
  function place(sg) {
    var v = S.root.querySelector('.pe-view'), n = curPage(v), w = v.querySelector('.pe-pg[data-n="' + n + '"]');
    if (!w || !w._r) return;
    var W = w.clientWidth, H = w.clientHeight, p = S.pages[n];
    var ww = 0.38, hh = ww * W * (sg.h / sg.w) / H;
    if (hh > 0.25) { hh = 0.25; ww = hh * H * (sg.w / sg.h) / W; }
    // đặt giữa phần trang đang nhìn thấy
    var vr = v.getBoundingClientRect(), pr = w.getBoundingClientRect();
    var cy = clamp(((vr.top + vr.height * 0.4) - pr.top) / H, hh / 2, 1 - hh / 2);
    push(); p.ov.push({ t: 'img', sig: sg.id, x: 0.5 - ww / 2, y: cy - hh / 2, w: ww, h: hh, r: 0 });
    S.cur = { n: n, ov: p.ov.length - 1 }; layer(w, p, n);
  }
  function fab() {
    var b = el('<button class="pe-fab btn3d">' + IC.plus + T('Thêm chữ', 'Add text', '文字を追加') + '</button>');
    b.addEventListener('click', addText); return b;
  }
  function addText() {
    var v = S.root.querySelector('.pe-view'), n = curPage(v), w = v.querySelector('.pe-pg[data-n="' + n + '"]'); if (!w || !w._r) return;
    var p = S.pages[n], vr = v.getBoundingClientRect(), pr = w.getBoundingClientRect();
    var y = clamp(((vr.top + vr.height * 0.3) - pr.top) / w.clientHeight, 0.02, 0.9);
    push(); p.ov.push({ t: 'txt', s: '', x: 0.1, y: y, size: 12, b: false, c: COLORS[0], r: 0 });
    S.cur = { n: n, ov: p.ov.length - 1, fresh: true }; refreshLayers(); toolbar();
  }
  function curTarget() {
    if (!S.cur) return null;
    var p = S.pages[S.cur.n];
    if (S.cur.ov != null) return { p: p, o: p.ov[S.cur.ov], kind: 'ov' };
    var it = S.cur.it, ed = p.ed[it.n];
    return { p: p, it: it, o: ed || { s: it.s, size: Math.round(it.size * 10) / 10, b: false, c: COLORS[0] }, kind: 'ed' };
  }
  function fmtBar() {
    var b = el('<div class="pe-fmt"><input type="text" enterkeyhint="done" autocomplete="off">' +
      '<div class="pe-frow"><div class="pe-g"><button data-f="-">−</button><b></b><button data-f="+">+</button></div><div class="pe-sp"></div>' +
      '<button class="pe-fb" data-f="b">B</button><div class="pe-sp"></div>' +
      COLORS.map(function (c) { return '<button class="pe-dot" data-c="' + c + '" style="background:' + c + '"></button>'; }).join('') +
      '<button class="pe-trash" data-f="del">' + IC.trash + '</button>' +
      '<button class="pe-plus btn3d" data-f="new">' + IC.plus + '</button></div></div>');
    var inp = b.querySelector('input');
    syncFmt(b);
    var first = true;
    inp.addEventListener('input', function () { var t = curTarget(); if (!t) return; if (first) { push(); first = false; } apply(t, { s: inp.value }); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
    b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-f],[data-c]'); if (!x) return; var t = curTarget(); if (!t) return;
      if (x.dataset.f === 'new') { addText(); return; }
      if (x.dataset.f === 'del') {
        push();
        if (t.kind === 'ov') t.p.ov.splice(S.cur.ov, 1); else delete t.p.ed[t.it.n];
        S.cur = null; refreshLayers(); toolbar(); return;
      }
      push();
      if (x.dataset.f === '-') apply(t, { size: Math.max(5, Math.round((t.o.size - 1) * 2) / 2) });
      else if (x.dataset.f === '+') apply(t, { size: Math.min(72, Math.round((t.o.size + 1) * 2) / 2) });
      else if (x.dataset.f === 'b') apply(t, { b: !t.o.b });
      else if (x.dataset.c) apply(t, { c: x.dataset.c });
      syncFmt(b);
    });
    if (S.cur && (S.cur.fresh || S.cur.ed != null)) setTimeout(function () { inp.focus(); var l = inp.value.length; try { inp.setSelectionRange(l, l); } catch (e) { } }, 30);
    if (S.cur) S.cur.fresh = false;
    keyboardLift(b);
    return b;
  }
  function syncFmt(b) {
    var t = curTarget(); if (!t) return;
    var inp = b.querySelector('input'); if (document.activeElement !== inp) inp.value = t.o.s || '';
    b.querySelector('.pe-g b').textContent = t.o.size;
    b.querySelector('[data-f="b"]').classList.toggle('on', !!t.o.b);
    b.querySelectorAll('.pe-dot').forEach(function (d) { d.classList.toggle('on', d.dataset.c === t.o.c); });
  }
  function apply(t, ch) {
    if (t.kind === 'ov') Object.assign(t.o, ch);
    else { t.p.ed[t.it.n] = Object.assign({}, t.o, ch); }
    S.dirty = true;
    var w = S.root.querySelector('.pe-pg[data-n="' + S.cur.n + '"]'); if (w && w._r) layer(w, t.p, S.cur.n);
  }
  // giữ thanh định dạng ngay trên bàn phím iOS
  function keyboardLift(b) {
    var vv = window.visualViewport; if (!vv) return;
    function f() { if (!b.isConnected) { vv.removeEventListener('resize', f); vv.removeEventListener('scroll', f); return; } var gap = window.innerHeight - vv.height - vv.offsetTop; b.style.bottom = (gap > 40 ? gap + 8 : '') + (gap > 40 ? 'px' : ''); }
    vv.addEventListener('resize', f); vv.addEventListener('scroll', f); f();
  }

  /* ---------- chữ ký mới: Vẽ / Chụp ảnh / Ảnh có sẵn ---------- */
  function newSign(cb) { // cb: nơi khác (công cụ Chữ ký của phần quét tài liệu) nhận chữ ký vừa tạo
    var st = { mode: 'draw', color: COLORS[1], thick: 4, img: null, crop: null, tint: 'keep' };
    var o = el('<div class="pe-new"><div class="pe-hd"><button class="pe-rb" data-x="back" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹' + '</button><div class="pe-t">' + T('Chữ ký mới', 'New signature', '新しい署名') + '</div><button class="pe-rb" data-x="undo">' + IC.undo + '</button></div>' +
      '<div class="pe-nb"><div class="pe-seg pe-ms"><button data-m="draw">' + IC.pen + T('Vẽ', 'Draw', '手書き') + '</button><button data-m="cam"' + (SH.noCam ? ' hidden' : '') + '>' + IC.cam + T('Chụp ảnh', 'Photo', '撮影') + '</button><button data-m="pic">' + IC.img + T('Ảnh có sẵn', 'Image', '画像') + '</button></div><div class="pe-mb"></div></div>' +
      '<div class="pe-nbot"></div><input type="file" accept="image/*" hidden class="pe-cfi" capture="environment"><input type="file" accept="image/*" hidden class="pe-pfi"></div>');
    document.body.appendChild(o);
    var strokes = [], pad = null;
    function bottom() {
      var bt = o.querySelector('.pe-nbot');
      bt.innerHTML = (st.mode === 'draw' ? '<button class="pe-btn ghost" style="flex:0 0 110px" data-x="clear">' + T('Xóa', 'Clear', '消去') + '</button>' : '') +
        '<button class="pe-btn btn3d" style="flex:1" data-x="save">' + IC.check + T('Lưu vào thư viện', 'Save for next time', '次回用に登録') + '</button>';
    }
    function mode() {
      o.querySelectorAll('.pe-ms button').forEach(function (b) { b.classList.toggle('on', b.dataset.m === st.mode); });
      o.querySelector('[data-x="undo"]').style.visibility = st.mode === 'draw' ? '' : 'hidden';
      var mb = o.querySelector('.pe-mb'); mb.innerHTML = '';
      if (st.mode === 'draw') drawPad(mb); else photo(mb);
      bottom();
    }
    function drawPad(mb) {
      mb.innerHTML = '<div class="pe-pad"><canvas></canvas></div><div class="pe-cols">' +
        COLORS.map(function (c) { return '<button class="pe-dot' + (c === st.color ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '"></button>'; }).join('') +
        '<div class="pe-thk">' + [2.5, 4, 7].map(function (t) { return '<button data-t="' + t + '"' + (t === st.thick ? ' class="on"' : '') + '><i style="height:' + Math.round(t * 0.8 + 0.5) + 'px"></i></button>'; }).join('') + '</div></div>';
      var box = mb.querySelector('.pe-pad'), cv = box.querySelector('canvas'), dpr = Math.min(window.devicePixelRatio || 1, 3);
      cv.width = box.clientWidth * dpr; cv.height = box.clientHeight * dpr;
      var ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      pad = { cv: cv, ctx: ctx, dpr: dpr };
      function redraw() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        strokes.forEach(function (s) {
          ctx.strokeStyle = s.c; ctx.fillStyle = s.c;
          if (s.p.length === 1) { ctx.beginPath(); ctx.arc(s.p[0][0], s.p[0][1], s.w / 2, 0, 7); ctx.fill(); return; }
          for (var i = 1; i < s.p.length; i++) {
            var a = s.p[i - 1], b = s.p[i]; ctx.lineWidth = s.w * (0.75 + 0.5 * (b[2] || 0.5));
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          }
        });
      }
      pad.redraw = redraw; redraw();
      var cur = null;
      box.addEventListener('pointerdown', function (e) {
        var r = box.getBoundingClientRect(); box.setPointerCapture(e.pointerId);
        cur = { c: st.color, w: st.thick, p: [[e.clientX - r.left, e.clientY - r.top, e.pressure || 0.5]] }; strokes.push(cur); redraw();
      });
      box.addEventListener('pointermove', function (e) {
        if (!cur) return; var r = box.getBoundingClientRect();
        (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(function (ev) { cur.p.push([ev.clientX - r.left, ev.clientY - r.top, ev.pressure || 0.5]); });
        redraw();
      });
      box.addEventListener('pointerup', function () { cur = null; });
      box.addEventListener('pointercancel', function () { cur = null; });
      mb.querySelector('.pe-cols').addEventListener('click', function (e) {
        var b = e.target.closest('[data-c],[data-t]'); if (!b) return;
        if (b.dataset.c) st.color = b.dataset.c; else st.thick = +b.dataset.t;
        mb.querySelectorAll('.pe-dot').forEach(function (d) { d.classList.toggle('on', d.dataset.c === st.color); });
        mb.querySelectorAll('.pe-thk button').forEach(function (d) { d.classList.toggle('on', +d.dataset.t === st.thick); });
      });
    }
    function photo(mb) {
      if (!st.img) {
        mb.innerHTML = '<button class="pe-pick">' + (st.mode === 'cam' ? IC.cam + T('Chụp chữ ký hoặc con dấu', 'Take a photo of the signature or stamp', '署名や印鑑を撮影') : IC.img + T('Chọn ảnh chữ ký hoặc con dấu', 'Choose an image', '画像を選択')) + '</button>';
        mb.querySelector('.pe-pick').addEventListener('click', function () { o.querySelector(st.mode === 'cam' ? '.pe-cfi' : '.pe-pfi').click(); });
        return;
      }
      mb.innerHTML = '<div class="pe-photo"><canvas></canvas><div class="pe-crop"><i class="a"></i><i class="b"></i></div></div>' +
        '<div class="pe-arrow">' + IC.down + '</div><div class="pe-res"><canvas></canvas></div>' +
        '<div class="pe-lb">' + T('Màu nét', 'Ink color', 'インクの色') + '</div><div class="pe-seg pe-tint">' +
        '<button data-k="keep">' + T('Giữ gốc', 'Original', '元の色') + '</button>' +
        '<button data-k="#1A1A1A"><span class="pe-sw" style="background:#1A1A1A"></span>' + T('Đen', 'Black', '黒') + '</button>' +
        '<button data-k="#1B3A8A"><span class="pe-sw" style="background:#1B3A8A"></span>' + T('Xanh', 'Blue', '青') + '</button>' +
        '<button data-k="#D5232B"><span class="pe-sw" style="background:#D5232B"></span>' + T('Đỏ', 'Red', '赤') + '</button></div>';
      var ph = mb.querySelector('.pe-photo'), cv = ph.querySelector('canvas'), im = st.img;
      var dw = Math.min(ph.clientWidth, 250 * im.width / im.height), sc = dw / im.width, dh = im.height * sc;
      ph.classList.toggle('alpha', !!st.alpha);
      ph.style.width = dw + 'px'; ph.style.marginLeft = 'auto'; ph.style.marginRight = 'auto';
      cv.width = Math.round(dw * 2); cv.height = Math.round(dh * 2); cv.style.height = dh + 'px';
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      if (!st.crop) st.crop = { x: 0.06, y: 0.15, w: 0.88, h: 0.7 };
      var cr = ph.querySelector('.pe-crop');
      function pos() { cr.style.left = st.crop.x * dw + 'px'; cr.style.top = st.crop.y * dh + 'px'; cr.style.width = st.crop.w * dw + 'px'; cr.style.height = st.crop.h * dh + 'px'; }
      pos();
      var tmr = 0;
      function preview() { clearTimeout(tmr); tmr = setTimeout(function () { var out = extract(800), rc = mb.querySelector('.pe-res canvas'); if (!out || !rc) return; rc.width = out.width; rc.height = out.height; rc.getContext('2d').drawImage(out, 0, 0); }, 60); }
      ph.addEventListener('pointerdown', function (e) {
        e.preventDefault(); ph.setPointerCapture(e.pointerId);
        var r = ph.getBoundingClientRect(), c0 = Object.assign({}, st.crop), sx = e.clientX, sy = e.clientY;
        var which = e.target.classList.contains('a') ? 'a' : e.target.classList.contains('b') ? 'b' : e.target === cr ? 'm' : 'n';
        if (which === 'n') { // kéo một khung mới
          var x0 = (e.clientX - r.left) / dw, y0 = (e.clientY - r.top) / dh;
          c0 = st.crop = { x: x0, y: y0, w: 0.02, h: 0.02 }; which = 'b'; pos();
        }
        function mv(ev) {
          var dx = (ev.clientX - sx) / dw, dy = (ev.clientY - sy) / dh, c = st.crop;
          if (which === 'm') { c.x = clamp(c0.x + dx, 0, 1 - c0.w); c.y = clamp(c0.y + dy, 0, 1 - c0.h); }
          else if (which === 'a') { var nx = clamp(c0.x + dx, 0, c0.x + c0.w - 0.05), ny = clamp(c0.y + dy, 0, c0.y + c0.h - 0.05); c.w = c0.w + c0.x - nx; c.h = c0.h + c0.y - ny; c.x = nx; c.y = ny; }
          else { c.w = clamp(c0.w + dx, 0.05, 1 - c0.x); c.h = clamp(c0.h + dy, 0.05, 1 - c0.y); }
          pos(); preview();
        }
        function up() { ph.removeEventListener('pointermove', mv); ph.removeEventListener('pointerup', up); preview(); }
        ph.addEventListener('pointermove', mv); ph.addEventListener('pointerup', up);
      });
      function tint() { mb.querySelectorAll('.pe-tint button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === st.tint); }); }
      mb.querySelector('.pe-tint').addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; st.tint = b.dataset.k; tint(); preview(); });
      tint(); preview();
    }
    // cắt vùng chọn, xoá nền giấy (độ sáng theo ngưỡng Otsu), cắt sát nét
    function extract(maxW) {
      var im = st.img, c = st.crop, sx = c.x * im.width, sy = c.y * im.height, sw = c.w * im.width, sh = c.h * im.height;
      var k = Math.min(1, (maxW || 1400) / sw), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var x = cv.getContext('2d'); x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
      var d = x.getImageData(0, 0, w, h), a = d.data, n = w * h, L = new Uint8Array(n), hist = new Array(256).fill(0);
      for (var i = 0; i < n; i++) { var r = a[i * 4], g = a[i * 4 + 1], b = a[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); var l = 0.299 * r + 0.587 * g + 0.114 * b; l = l - (mx - mn) * 0.35; L[i] = clamp(Math.round(l), 0, 255); hist[L[i]]++; }
      var sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i];
      var sB = 0, wB = 0, best = 0, thr = 128;
      for (i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; var wF = n - wB; if (!wF) break; sB += i * hist[i]; var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; thr = i; } }
      // mức giấy = trung bình phần sáng; mức mực = trung bình phần tối
      var pS = 0, pN = 0, iS = 0, iN = 0; for (i = 0; i < n; i++) { if (L[i] > thr) { pS += L[i]; pN++; } else { iS += L[i]; iN++; } }
      var paper = pN ? pS / pN : 255, ink = iN ? iS / iN : 0, hi = paper - (paper - thr) * 0.35, lo = ink + (thr - ink) * 0.3;
      var tc = st.tint !== 'keep' ? hex(st.tint) : null, minX = w, minY = h, maxX = -1, maxY = -1;
      for (i = 0; i < n; i++) {
        if (st.alpha) { // PNG đã xoá nền
          if (tc) { a[i * 4] = tc[0]; a[i * 4 + 1] = tc[1]; a[i * 4 + 2] = tc[2]; }
          if (a[i * 4 + 3] > 20) { var qx = i % w, qy = (i / w) | 0; if (qx < minX) minX = qx; if (qx > maxX) maxX = qx; if (qy < minY) minY = qy; if (qy > maxY) maxY = qy; }
          continue;
        }
        var al = clamp((hi - L[i]) / Math.max(1, hi - lo), 0, 1);
        if (al < 0.08) al = 0;
        if (tc) { a[i * 4] = tc[0]; a[i * 4 + 1] = tc[1]; a[i * 4 + 2] = tc[2]; }
        else { var f = 0.75; a[i * 4] = a[i * 4] * f; a[i * 4 + 1] = a[i * 4 + 1] * f; a[i * 4 + 2] = a[i * 4 + 2] * f; }
        a[i * 4 + 3] = Math.round(al * 255);
        if (al > 0.3) { var px = i % w, py = (i / w) | 0; if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py; }
      }
      x.putImageData(d, 0, 0);
      if (maxX < 0) return cv;
      var pad = Math.round(Math.max(w, h) * 0.02), tx0 = Math.max(0, minX - pad), ty0 = Math.max(0, minY - pad), tw = Math.min(w, maxX + pad) - tx0, th = Math.min(h, maxY + pad) - ty0;
      var out = document.createElement('canvas'); out.width = tw; out.height = th; out.getContext('2d').drawImage(cv, tx0, ty0, tw, th, 0, 0, tw, th);
      return out;
    }
    function trimDrawn() {
      if (!strokes.length) return null;
      var cv = pad.cv, x = cv.getContext('2d'), d = x.getImageData(0, 0, cv.width, cv.height).data, w = cv.width, h = cv.height, minX = w, minY = h, maxX = -1, maxY = -1;
      for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 10) { if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      if (maxX < 0) return null;
      var p = 8 * pad.dpr; minX = Math.max(0, minX - p); minY = Math.max(0, minY - p); maxX = Math.min(w - 1, maxX + p); maxY = Math.min(h - 1, maxY + p);
      var out = document.createElement('canvas'); out.width = maxX - minX + 1; out.height = maxY - minY + 1;
      out.getContext('2d').drawImage(cv, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
      return out;
    }
    // ảnh có nền trong suốt thật sự (hơn 2% điểm ảnh trong suốt)
    function seeThrough(c) {
      var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, t = 0;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 128) t++;
      return t > d.length / 4 * 0.02;
    }
    function fileIn(inp) {
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
        var u = URL.createObjectURL(f);
        loadImg(u).then(function (im) {
          // thu nhỏ ảnh quá lớn để xử lý nhanh trên iPhone
          var k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          URL.revokeObjectURL(u); st.alpha = seeThrough(c); st.crop = null;
          if (st.alpha) { // thêm lề trong suốt để khung cắt lấy trọn chữ ký và hai nút góc không bị khuất
            var m = document.createElement('canvas'); m.width = Math.round(c.width * 1.16); m.height = Math.round(c.height * 1.16); m.getContext('2d').drawImage(c, Math.round(c.width * 0.08), Math.round(c.height * 0.08)); c = m; st.crop = { x: 0.04, y: 0.05, w: 0.92, h: 0.9 };
          }
          st.img = c; mode();
        }).catch(function () { toast(T('Không mở được ảnh', 'Couldn’t open the image', '画像を開けません')); });
      });
    }
    fileIn(o.querySelector('.pe-cfi')); fileIn(o.querySelector('.pe-pfi'));
    o.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m],[data-x]'); if (!b) return;
      if (b.dataset.m) { if (st.mode !== b.dataset.m) { st.mode = b.dataset.m; st.img = null; st.crop = null; mode(); if (st.mode !== 'draw') o.querySelector(st.mode === 'cam' ? '.pe-cfi' : '.pe-pfi').click(); } return; }
      var x = b.dataset.x;
      if (x === 'back') o.remove();
      else if (x === 'undo') { strokes.pop(); if (pad) pad.redraw(); }
      else if (x === 'clear') { strokes = []; if (pad) pad.redraw(); }
      else if (x === 'save') {
        var c = st.mode === 'draw' ? trimDrawn() : st.img ? extract(1400) : null;
        if (!c) { toast(st.mode === 'draw' ? T('Hãy ký vào khung trước', 'Sign in the box first', '枠内に署名してください') : T('Hãy chọn ảnh trước', 'Choose an image first', '先に画像を選んでください')); return; }
        if (c.width > 1400) { var k = 1400 / c.width, c2 = document.createElement('canvas'); c2.width = 1400; c2.height = Math.round(c.height * k); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
        signs.add({ data: c.toDataURL('image/png'), w: c.width, h: c.height, kind: st.mode === 'draw' ? 'draw' : 'photo' }).then(function (it) {
          o.remove(); if (cb) return cb(it); S.signs.unshift(it); toolbar(); place(it);
        }).catch(function () { toast(T('Không lưu được chữ ký', 'Couldn’t save', '保存できません')); });
      }
    });
    mode();
  }
  function hex(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }

  /* ---------- lưu ---------- */
  function changes() {
    var c = { rot: 0, ins: 0, sig: 0, ed: 0, txt: 0, del: 0 }, orig = S.srcs.a.doc.numPages, seen = {};
    S.pages.forEach(function (p) {
      if (p.rot) c.rot++; if (p.was !== undefined) { c.ed++; seen[p.was] = 1; } else if (p.k !== 'a') c.ins++; else seen[p.i] = 1;
      p.ov.forEach(function (o) { if (o.lock) c.ed++; else if (o.t === 'img') c.sig++; else if (o.s) c.txt++; });
      c.ed += Object.keys(p.ed).length;
    });
    c.del = orig - Object.keys(seen).length;
    return c;
  }
  // các trang đã Move vào file này, gom theo file nguồn (trang chèn rồi lại xoá đi thì không tính, file nguồn giữ nguyên)
  function moved() {
    var m = {}; S.pages.forEach(function (p) { if (!p.mv) return; var o = m[p.mv] = m[p.mv] || { name: S.srcs[p.k].name, total: S.srcs[p.k].doc.numPages, list: [] }; if (o.list.indexOf(p.i) < 0) o.list.push(p.i); });
    return m;
  }
  // chỉ chạy sau khi file đích đã lưu xong: bỏ các trang đã Move khỏi file nguồn; lấy hết trang thì file nguồn không còn
  function dropMoved(m) {
    return Object.keys(m).reduce(function (pr, id) {
      return pr.then(function () { return SH.docs.get(id); }).then(function (r) {
        if (!r) return; var L = window.PDFLib, o = m[id];
        return L.PDFDocument.load(r.bytes, { ignoreEncryption: true }).then(function (d) {
          if (d.getPageCount() !== o.total) return; // file nguồn đã khác lúc mở: không đụng vào
          var keep = d.getPageIndices().filter(function (i) { return o.list.indexOf(i) < 0; });
          if (!keep.length) return SH.docs.remove(id);
          return L.PDFDocument.create().then(function (n) { return n.copyPages(d, keep).then(function (ps) { ps.forEach(function (p) { n.addPage(p); }); n.setProducer('MeishiDesk'); return n.save(); }); })
            .then(function (b) { return SH.docs.replace(id, { bytes: b, pages: keep.length }); });
        });
      }).catch(function (e) { console.error(e); toast(T('Chưa bỏ được trang khỏi file nguồn', 'Couldn’t take the pages out of the source file', '元のファイルから移動できませんでした')); });
    }, Promise.resolve());
  }
  function saveSheet() {
    var c = changes(), tags = [];
    if (c.rot) tags.push(T('Xoay ', 'Rotated ', '回転 ') + c.rot);
    if (c.del) tags.push(T('Xóa ', 'Deleted ', '削除 ') + c.del);
    if (c.ins) tags.push(T('Chèn ', 'Inserted ', '挿入 ') + c.ins);
    if (c.sig) tags.push(T('Chữ ký ', 'Signatures ', '署名 ') + c.sig);
    if (c.ed) tags.push(T('Sửa chữ ', 'Edited text ', '文字修正 ') + c.ed);
    if (c.txt) tags.push(T('Thêm chữ ', 'Added text ', '文字追加 ') + c.txt);
    var mvs = moved();
    Object.keys(mvs).forEach(function (id) { tags.push(T('Lấy khỏi ', 'Moved from ', '移動元: ') + mvs[id].name + ': ' + mvs[id].list.length + ' ' + T('trang', 'pages', 'ページ')); });
    var canOver = !!(S.id && SH.docs && SH.docs.replace);
    var mode = 'new', suggested = /(_da ky|_signed|_署名済み)$/i.test(S.name) ? S.name : S.name + (c.sig ? T('_da ky', '_signed', '_署名済み') : T('_da sua', '_edited', '_編集済み'));
    var sh = SH.sheet('<h2>' + T('Lưu tài liệu', 'Save document', '書類を保存') + '</h2>' +
      '<div class="pe-sum"><div class="pe-pdfi"><b>PDF</b></div><div><b style="font-size:14px">' + S.pages.length + ' ' + T('trang', 'pages', 'ページ') + '</b><div class="pe-chg">' + tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div></div></div>' +
      (canOver ? '<div class="pe-opt" data-m="over"><div class="pe-rd"></div><div><b>' + T('Lưu đè', 'Overwrite', '上書き保存') + '</b><small></small></div></div>' : '') +
      '<div class="pe-opt on" data-m="new"><div class="pe-rd"></div><div style="flex:1;min-width:0"><b>' + T('Lưu thành file mới', 'Save as new file', '別名で保存') + '</b>' +
      '<div class="pe-name"><input type="text" autocomplete="off"><span>.pdf</span></div></div></div>' +
      '<div class="pe-row2"><button class="pe-btn ghost" style="flex:0 0 110px" data-g="save">' + T('Lưu', 'Save', '保存') + '</button>' +
      '<button class="pe-btn btn3d" style="flex:1" data-g="share">' + IC.share + T('Lưu và chia sẻ', 'Save & share', '保存して共有') + '</button></div>');
    sh.classList.add('pe-sheet');
    if (canOver) sh.querySelector('[data-m="over"] small').textContent = S.name + '.pdf';
    var inp = sh.querySelector('.pe-name input'); inp.value = suggested;
    sh.querySelectorAll('.pe-opt').forEach(function (op) { op.addEventListener('click', function () { mode = op.dataset.m; sh.querySelectorAll('.pe-opt').forEach(function (x) { x.classList.toggle('on', x === op); }); }); });
    inp.addEventListener('focus', function () { mode = 'new'; sh.querySelectorAll('.pe-opt').forEach(function (x) { x.classList.toggle('on', x.dataset.m === 'new'); }); });
    sh.querySelectorAll('[data-g]').forEach(function (b) {
      b.addEventListener('click', function () {
        var share = b.dataset.g === 'share', name = mode === 'over' ? S.name : (inp.value.trim().replace(/\.pdf$/i, '') || suggested);
        name = name.replace(/[\\/:*?"<>|]+/g, '-');
        sh.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
        var lab = b.lastChild.textContent; b.lastChild.textContent = T('Đang lưu…', 'Saving…', '保存中…');
        build().then(function (bytes) {
          var file = new File([bytes], name + '.pdf', { type: 'application/pdf' });
          var store = !SH.docs ? Promise.resolve(null) : mode === 'over' ? SH.docs.replace(S.id, { name: name, bytes: bytes, pages: S.pages.length }).then(function () { return S.id; }) : SH.docs.save({ name: name, bytes: bytes, pages: S.pages.length });
          return store.then(function (id) { return dropMoved(mvs).then(function () { return id; }); }).then(function (id) {
            document.dispatchEvent(new CustomEvent('sh:docs', { detail: id }));
            if (SH.pdfEditor.onSave) try { SH.pdfEditor.onSave({ id: id, name: name, bytes: bytes }); } catch (e) { }
            sh.close(); S.dirty = false; close(true);
            toast(T('Đã lưu ', 'Saved ', '保存しました ') + name + '.pdf');
            if (share) return shareFile(file);
          });
        }).catch(function (e) {
          b.lastChild.textContent = lab;
          if (!e || !e.cancel) { console.error(e); toast(T('Không lưu được: ', 'Couldn’t save: ', '保存できません: ') + (e && e.message || '')); }
          sh.querySelectorAll('button').forEach(function (x) { x.disabled = false; });
        });
      });
    });
  }
  function shareFile(file) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file] }).catch(function (e) { if (e && e.name !== 'AbortError') toast(T('Không mở được bảng chia sẻ', 'Couldn’t open sharing', '共有できません')); });
    }
    SH.chat.save(file, file.name);
  }

  // Ghép file mới bằng pdf-lib: chép trang gốc, đặt góc xoay, phủ chữ đã sửa, vẽ chữ mới và chữ ký.
  function build() {
    return Promise.all([loadEdit(), loadView()]).then(function (libs) {
      var L = libs[0], out, docs = {}, fonts = {};
      var needFont = S.pages.some(function (p) { return Object.keys(p.ed).length || p.ov.some(function (o) { return o.t === 'txt' && o.s; }); });
      return L.PDFDocument.create().then(function (d) {
        out = d; out.registerFontkit(window.fontkit);
        var keys = {}; S.pages.forEach(function (p) { keys[p.k] = 1; });
        return Promise.all(Object.keys(keys).map(function (k) { return L.PDFDocument.load(S.srcs[k].bytes, { ignoreEncryption: true }).then(function (x) { docs[k] = x; }); }));
      }).then(function () {
        if (!needFont) return;
        return Promise.all([font('Roboto-Regular.ttf'), font('Roboto-Bold.ttf')]).then(function (f) {
          return Promise.all([out.embedFont(f[0], { subset: true }), out.embedFont(f[1], { subset: true })]);
        }).then(function (f) { fonts.r = f[0]; fonts.b = f[1]; });
      }).then(function () {
        var imgs = {};
        return S.pages.reduce(function (pr, p) {
          return pr.then(function () {
            return out.copyPages(docs[p.k], [p.i]).then(function (cp) {
              var pg = cp[0]; out.addPage(pg);
              var base = pg.getRotation().angle || 0, R = ((base + p.rot) % 360 + 360) % 360;
              pg.setRotation(L.degrees(R));
              return Promise.all([getPage(p.k, p.i), getText(p.k, p.i)]).then(function (r) {
                var jp = r[0], items = r[1], vp = jp.getViewport({ scale: 1, rotation: R });
                // chữ có sẵn đã sửa: phủ trắng chỗ cũ rồi viết chữ mới đúng vị trí
                items.forEach(function (it) {
                  var ed = p.ed[it.n]; if (!ed) return;
                  pg.drawRectangle({ x: it.x - 0.5, y: it.y - it.size * 0.25, width: it.w + 1, height: it.size * 1.2, color: L.rgb(1, 1, 1) });
                  if (ed.s) pg.drawText(ed.s, { x: it.x, y: it.y, size: ed.size || it.size, font: ed.b ? fonts.b : fonts.r, color: rgb(L, ed.c) });
                });
                return p.ov.reduce(function (q, o) {
                  return q.then(function () {
                    if (o.t === 'txt') {
                      if (!o.s) return;
                      var asc = o.size * 0.93, f = o.b ? fonts.b : fonts.r;
                      // điểm gốc dòng chữ (trên trang đang hiển thị) → toạ độ PDF
                      var bx = o.x * vp.width, by = o.y * vp.height, rr = (o.r || 0) * Math.PI / 180;
                      var ox = bx - Math.sin(rr) * asc, oy = by + Math.cos(rr) * asc;
                      var P = vp.convertToPdfPoint(ox, oy);
                      pg.drawText(o.s, { x: P[0], y: P[1], size: o.size, font: f, color: rgb(L, o.c), rotate: L.degrees(R - (o.r || 0)) });
                      return;
                    }
                    var sg = o.data ? o : sigById(o.sig); if (!sg) return;
                    var em = !o.data && imgs[o.sig] ? Promise.resolve(imgs[o.sig]) : out.embedPng(sg.data).then(function (e) { if (!o.data) imgs[o.sig] = e; return e; });
                    return em.then(function (e) {
                      var x = o.x * vp.width, y = o.y * vp.height, w = o.w * vp.width, h = o.h * vp.height, r0 = o.r || 0;
                      // góc dưới-trái của ảnh khi nhìn thẳng ảnh (đã tính ảnh xoay theo trang)
                      var anchor = r0 === 0 ? [x, y + h] : r0 === 90 ? [x, y] : r0 === 180 ? [x + w, y] : [x + w, y + h];
                      var iw = (r0 === 90 || r0 === 270) ? h : w, ih = (r0 === 90 || r0 === 270) ? w : h;
                      var P = vp.convertToPdfPoint(anchor[0], anchor[1]);
                      pg.drawImage(e, { x: P[0], y: P[1], width: iw, height: ih, rotate: L.degrees(R - r0) });
                    });
                  });
                }, Promise.resolve());
              });
            });
          });
        }, Promise.resolve());
      }).then(function () { out.setProducer('MeishiDesk'); return out.save(); });
    });
  }
  function rgb(L, h) { var c = hex(h || '#1A1A1A'); return L.rgb(c[0] / 255, c[1] / 255, c[2] / 255); }

  // cỡ trang (pt) theo chiều đang hiển thị, để chữ mới hiện đúng cỡ trên màn
  function ptW(p) {
    var w = S.root && S.root.querySelector('.pe-pg[data-n="' + S.pages.indexOf(p) + '"]');
    return w && w._r ? w._r.v1.width : 595;
  }

  // ảnh nhỏ vài trang đầu, cho danh sách Tài liệu PDF
  function thumbs(bytes, n) {
    return pdfjsOpen(bytes).then(function (doc) {
      var out = [], q = Promise.resolve();
      for (var i = 1; i <= Math.min(n, doc.numPages); i++) (function (i) {
        q = q.then(function () { return doc.getPage(i); }).then(function (pg) {
          var v = pg.getViewport({ scale: 1 }), k = 300 / Math.max(v.width, v.height), vp = pg.getViewport({ scale: k }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { out.push(c.toDataURL('image/jpeg', 0.8)); });
        });
      })(i);
      return q.then(function () { out.total = doc.numPages; doc.destroy(); return out; });
    });
  }
  /* ---------- đặt ảnh lên trang của một PDF có sẵn (bước 3 của quét tài liệu) ---------- */
  function sheets(bytes) {
    return pdfjsOpen(bytes).then(function (doc) {
      return {
        n: doc.numPages,
        size: function (i) { return doc.getPage(i + 1).then(function (pg) { var v = pg.getViewport({ scale: 1 }); return [v.width, v.height]; }); },
        render: function (i, width) {
          return doc.getPage(i + 1).then(function (pg) {
            var vp = pg.getViewport({ scale: width / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return c.toDataURL('image/jpeg', 0.85); });
          });
        }
      };
    });
  }
  // items: [{page, cx, cy, w, h (pt, theo trang đang hiển thị), rot (độ, theo chiều kim đồng hồ), jpg: Uint8Array}]; file gốc không đổi
  function stamp(bytes, items) {
    return Promise.all([loadEdit(), pdfjsOpen(bytes)]).then(function (r) {
      var L = r[0], view = r[1];
      return L.PDFDocument.load(bytes.slice(0), { ignoreEncryption: true }).then(function (d) {
        if (d.isEncrypted) throw new Error(T('File PDF này có mật khẩu', 'This PDF is password protected', 'このPDFはパスワードで保護されています'));
        return items.reduce(function (p, it) {
          return p.then(function () { return Promise.all([d.embedJpg(it.jpg), view.getPage(it.page + 1)]); }).then(function (x) {
            var vp = x[1].getViewport({ scale: 1 }), a = it.rot * Math.PI / 180;
            // góc dưới-trái của ảnh (trước khi xoay) nhìn trên màn, rồi đổi sang toạ độ PDF
            var P = vp.convertToPdfPoint(it.cx - it.w / 2 * Math.cos(a) - it.h / 2 * Math.sin(a), it.cy - it.w / 2 * Math.sin(a) + it.h / 2 * Math.cos(a));
            d.getPage(it.page).drawImage(x[0], { x: P[0], y: P[1], width: it.w, height: it.h, rotate: L.degrees(x[1].rotate - it.rot) });
          });
        }, Promise.resolve()).then(function () { view.destroy(); return d.save(); });
      });
    });
  }
  SH.pdfEditor = { sheets: sheets, stamp: stamp, open: open, newSign: newSign, thumbs: thumbs, close: function () { close(true); }, build: function () { return build(); }, _state: function () { return S; } };
})();
