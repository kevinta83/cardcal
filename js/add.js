/* Thêm ảnh, file: một kiểu duy nhất cho cả app.
 * Mọi chỗ cần ảnh hoặc file đều dùng hai nút Ảnh và File (SH.add.btns + SH.add.bind), không tự tạo <input type=file>.
 *   SH.add.photo(o)  cửa sổ ảnh: nửa trên camera, nửa dưới ảnh trong Kho ảnh. Vuốt lên: ảnh đầy màn. Vuốt xuống: camera đầy màn.
 *   SH.add.file(o)   cửa sổ file: Từ thiết bị, Kho PDF, Kho ảnh, File khác, rồi các file mới nhất.
 *   SH.add.panel()   bản nửa màn hình đặt dưới ô nhập của chat.
 * o: done(files), cancel(), multi (mặc định true), camera (false: không camera; 'tile': chỉ ô Chụp ảnh),
 *    kho (false: không hiện ảnh trong Kho, dùng khi đang thêm vào chính Kho file), start ('cam': mở camera đầy màn),
 * Máy tính (SH.noCam): chỉ một nút chung cho ảnh và file, một cửa sổ SH.add.any, và kéo thả hoặc Ctrl+V vào đúng cửa sổ có nút đó (SH.add.zone).
 *    accept ('' mọi file | 'img' | 'doc' ảnh và PDF | 'pdf'), video (album nhận cả video), extra [[icon, chữ, việc]] */
(function () {
  'use strict';
  var SH = window.SalesHub, T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  // iOS: không có kiểu ảnh/video thì mở thẳng ứng dụng Tệp, không hiện bảng 3 dòng của máy
  var ANY = 'application/octet-stream,application/pdf,text/plain,text/csv,application/json,application/zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.json,.vcf,.cardcal,.memo,.dwg';
  function F() { return SH.files; }
  function esc(s) { return SH.esc ? SH.esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function s(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var I = {
    img: s('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.500-3.500L6 21"/>'),
    file: s('<path d="M4 20h16a1.500 1.500 0 0 0 1.500-1.500V8A1.500 1.500 0 0 0 20 6.500h-8L9.800 4H4A1.500 1.500 0 0 0 2.500 5.500v13A1.500 1.500 0 0 0 4 20z"/>'),
    cam: s('<path d="M4 7h3l2-3h6l2 3h3a1.500 1.500 0 0 1 1.500 1.500V18A1.500 1.500 0 0 1 20 19.500H4A1.500 1.500 0 0 1 2.500 18V8.500A1.500 1.500 0 0 1 4 7z"/><circle cx="12" cy="13" r="3.600"/>'),
    lib: s('<rect x="7" y="3" width="14" height="14" rx="3"/><path d="M17 17v1a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3h1"/><path d="m21 12-3-3-7 8"/>'),
    dev: s('<rect x="6.500" y="2" width="11" height="20" rx="2.600"/><path d="M10.500 19h3"/>'),
    x: s('<path d="M6 6l12 12M18 6 6 18"/>'),
    flip: s('<path d="M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500l2-2.500M20 20v-5h-5"/>'),
    scan: s('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>'),
    pdf: s('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
    clip: s('<path d="m21 11.500-8.600 8.600a5.500 5.500 0 0 1-7.800-7.800l8.900-8.900a3.700 3.700 0 0 1 5.200 5.200l-8.800 8.800a1.800 1.800 0 0 1-2.600-2.600l8-8"/>'),
    up: s('<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1.500 1.500 0 0 0 1.500 1.500h13A1.500 1.500 0 0 0 20 19v-3"/>'),
    oth: s('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>')
  };
  var W = {
    img: function () { return T('Ảnh', 'Photo', '写真'); }, file: function () { return T('File', 'File', 'ファイル'); },
    device: function () { return T('Từ thiết bị', 'From device', '端末から'); }, album: function () { return T('Từ Album thiết bị', 'Device album', '端末のアルバム'); },
    take: function () { return T('Chụp ảnh', 'Take photo', '写真の撮影'); }, close: function () { return T('Đóng', 'Close', '閉じる'); }
  };
  function touch() { return matchMedia('(pointer:coarse)').matches; }
  function kindOk(r, o) { return o.accept === 'pdf' ? r.kind === 'pdf' : o.accept === 'doc' ? r.kind === 'pdf' || r.kind === 'img' : o.accept === 'img' ? r.kind === 'img' : true; }
  function fileOk(f, o) { var p = f.type === 'application/pdf' || /\.pdf$/i.test(f.name), i = /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(f.name); return o.accept === 'pdf' ? p : o.accept === 'doc' ? p || i : o.accept === 'img' ? i || !!o.video && /^video\//.test(f.type) : true; }

  /* ---------- hộp chọn của thiết bị ---------- */
  function native(accept, multi, capture, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.multiple = !!multi; if (accept) i.accept = accept; if (capture) i.setAttribute('capture', 'environment'); i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () { var a = [].slice.call(i.files); i.remove(); if (a.length) cb(a); };
    i.addEventListener('cancel', function () { i.remove(); });
    i.click();
  }
  function checked(o, cb) {
    return function (a) {
      var ok = a.filter(function (f) { return fileOk(f, o); });
      if (ok.length < a.length) SH.toast(o.accept === 'pdf' ? T('Chỉ nhận file PDF', 'PDF files only', 'PDFのみ選択できます') : o.accept === 'img' ? T('Chỉ nhận ảnh', 'Photos only', '写真のみ選択できます') : T('Chỉ nhận ảnh và PDF', 'Photos and PDFs only', '写真とPDFのみ選択できます'), 3000, true);
      if (ok.length) cb(ok);
    };
  }
  function fromAlbum(o, cb) { native(o.video ? 'image/*,video/*' : 'image/*', o.multi !== false, false, checked({ accept: 'img', video: o.video }, cb)); }
  function fromCam(o, cb) { native('image/*', false, true, cb); }
  function fromDevice(o, cb) {
    var a = o.accept === 'pdf' ? 'application/pdf,.pdf' : o.accept === 'img' ? 'image/*' : o.accept === 'doc' ? (IOS ? 'application/pdf,application/octet-stream' : 'application/pdf,.pdf,image/*') : IOS ? ANY : '';
    native(a, o.multi !== false, false, checked(o, cb));
  }

  // iPhone: bảng 3 lựa chọn của iOS không mở thẳng Album được, nên bật sẵn nó ở nửa dưới ngay khi mở cửa sổ Ảnh.
  // iOS neo bảng vào khung của ô chọn file, nên đặt một ô vô hình ở mép trên phần ảnh. Chạm ra ngoài thì bảng đóng, dùng camera như thường.
  function menuBelow(ov, o, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.multiple = o.multi !== false; i.accept = o.video ? 'image/*,video/*' : 'image/*'; i.className = 'ad-ios'; i.tabIndex = -1; i.setAttribute('aria-hidden', 'true');
    i.onchange = function () { var a = [].slice.call(i.files); i.remove(); if (a.length) checked({ accept: 'img', video: o.video }, cb)(a); };
    i.addEventListener('cancel', function () { i.remove(); });
    ov.appendChild(i); i.click();
  }

  /* ---------- lưới ảnh và danh sách file ---------- */
  var PAGE = 60;
  function newest(a, b) { return b.created - a.created; }
  function load() { return Promise.all([F().list(), SH.folders.ready()]).then(function (r) { return r[0].slice().sort(newest); }); }
  function deep(id, out) { SH.folders.subs(id).forEach(function (g) { out.push(g); deep(g.id, out); }); return out; }
  function isPic(r, o) { return r.kind === 'img' || !!o.video && r.kind === 'vid'; }

  // Vùng ảnh: box chứa .ad-ch (thư mục) và .ad-g (lưới). ctl: on(key) số thứ tự hoặc 0, tap(rec, el), cells() ô đầu
  function photoView(box, o, ctl) {
    var all = [], cur = '', shown = PAGE, ch = box.querySelector('.ad-ch'), g = box.querySelector('.ad-g'), map = {};
    function inside() {
      if (!cur) return all.filter(function (r) { return isPic(r, o) && !r.por; });
      return SH.folders.files(cur, all).filter(function (r) { return isPic(r, o); }).sort(newest);
    }
    function chips() {
      var l = deep('k:img', []).concat(deep('', []).filter(function (x) { return SH.folders.isMy(x.id); })).filter(function (x) { return SH.folders.files(x.id, all).some(function (r) { return isPic(r, o); }); });
      ch.hidden = !l.length;
      ch.innerHTML = [{ id: '', name: T('Kho ảnh', 'Photos', '写真') }].concat(l).map(function (x) { return '<button type="button" class="ad-chip' + (x.id === cur ? ' on' : '') + '" data-dir="' + esc(x.id) + '">' + esc(x.name) + '</button>'; }).join('');
    }
    function draw() {
      var l = inside(), y = g.scrollTop; map = {};
      g.innerHTML = ctl.cells() + l.slice(0, shown).map(function (r) { map[r.k] = r; return '<button type="button" class="ad-p' + (r.kind === 'vid' ? ' v' : '') + '" data-k="' + esc(r.k) + '" aria-label="' + esc(F().title(r)) + '">' + F().pic(r) + '<i></i></button>'; }).join('');
      F().fill(g, map); g.scrollTop = y; marks();
      g.onscroll = l.length > shown ? function () { if (g.scrollTop + g.clientHeight > g.scrollHeight - 500) { shown += PAGE; draw(); } } : null;
    }
    function marks() { g.querySelectorAll('[data-k]').forEach(function (b) { var n = ctl.on(b.dataset.k); b.classList.toggle('on', !!n); b.setAttribute('aria-pressed', !!n); b.querySelector('i').textContent = n || ''; }); }
    ch.onclick = function (e) { var b = e.target.closest('[data-dir]'); if (!b) return; cur = b.dataset.dir; shown = PAGE; g.scrollTop = 0; chips(); draw(); };
    g.addEventListener('click', function (e) { var b = e.target.closest('.ad-p[data-k]'); if (b && map[b.dataset.k]) ctl.tap(map[b.dataset.k]); });
    draw();
    if (o.kho !== false) load().then(function (a) { all = a; if (!g.isConnected) return; chips(); draw(); });
    return { marks: marks, draw: draw };
  }

  var KHO = [['pdf', 'pdf', '#A91510', '#F0564A,#CF231B'], ['img', 'img', '#1B5593', '#4B98DB,#2467AA'], ['oth', 'oth', '#6F7C93', '#A7B2C6,#8794AB']];
  function fileView(box, o, ctl) {
    var all = [], kho = '', dir = '', shown = PAGE, map = {}, top = box.querySelector('.ad-f4'), ch = box.querySelector('.ad-ch'), hd = box.querySelector('.ad-s'), g = box.querySelector('.ad-l');
    function can(k) { return !o.accept || k === 'pdf' && o.accept !== 'img' || k === 'img' && o.accept !== 'pdf'; }
    function tiles() {
      top.innerHTML = '<button type="button" data-x="dev"><span class="ad-dv">' + I.dev + '</span>' + W.device() + '</button>' + KHO.map(function (k) {
        return '<button type="button" data-kho="' + k[0] + '" class="' + (kho === k[0] ? 'on' : '') + '" aria-pressed="' + (kho === k[0]) + '"' + (can(k[0]) ? '' : ' disabled') + '><span class="ad-fd" style="--d:' + k[2] + ';--c:linear-gradient(' + k[3] + ')"><u></u><s></s><em></em><em></em><b>' + I[k[1]] + '</b></span>' + esc(SH.folders.loaded() ? SH.folders.kname(k[0]) : '') + '</button>';
      }).join('');
    }
    function rows() { return SH.folders.loaded() ? (dir ? SH.folders.files(dir, all) : kho ? all.filter(function (r) { return SH.folders.khoOf(r) === kho; }) : all).filter(function (r) { return kindOk(r, o); }).sort(newest) : []; }
    function draw() {
      var l = rows(), y = g.scrollTop, fs = SH.folders.loaded() ? (kho ? deep('k:' + kho, []) : deep('', []).filter(function (x) { return SH.folders.isMy(x.id); })).filter(function (x) { return SH.folders.files(x.id, all).some(function (r) { return kindOk(r, o); }); }) : [];
      tiles(); map = {};
      ch.innerHTML = (o.extra || []).map(function (x, i) { return '<button type="button" class="ad-chip" data-ex="' + i + '">' + x[0] + esc(x[1]) + '</button>'; }).join('') + fs.map(function (x) { return '<button type="button" class="ad-chip' + (x.id === dir ? ' on' : '') + '" data-dir="' + esc(x.id) + '">' + I.file + esc(x.name) + '</button>'; }).join('');
      ch.hidden = !ch.innerHTML;
      hd.textContent = dir ? SH.folders.name(dir) : kho ? SH.folders.kname(kho) : T('Mới nhất', 'Recent', '最近');
      g.innerHTML = l.slice(0, shown).map(function (r) { map[r.k] = r; return '<button type="button" data-k="' + esc(r.k) + '">' + F().pic(r) + '<span><b>' + esc(F().title(r)) + '</b><small>' + F().sub(r) + '</small></span><i></i></button>'; }).join('') || '<p>' + T('Chưa có file', 'No files yet', 'ファイルがありません') + '</p>';
      F().fill(g, map); g.scrollTop = y; marks();
      g.onscroll = l.length > shown ? function () { if (g.scrollTop + g.clientHeight > g.scrollHeight - 400) { shown += PAGE; draw(); } } : null;
    }
    function marks() { g.querySelectorAll('[data-k]').forEach(function (b) { var n = ctl.on(b.dataset.k); b.classList.toggle('on', !!n); b.setAttribute('aria-pressed', !!n); b.querySelector('i').textContent = n || ''; }); }
    top.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.x) return ctl.device(); kho = kho === b.dataset.kho ? '' : b.dataset.kho; dir = ''; shown = PAGE; g.scrollTop = 0; draw(); };
    ch.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.ex) return ctl.extra(o.extra[+b.dataset.ex]); dir = dir === b.dataset.dir ? '' : b.dataset.dir; shown = PAGE; g.scrollTop = 0; draw(); };
    g.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (b && map[b.dataset.k]) ctl.tap(map[b.dataset.k]); });
    draw(); load().then(function (a) { all = a; if (g.isConnected) draw(); });
    return { marks: marks, draw: draw };
  }
  function cell(id, ic, t) { return '<button type="button" class="ad-t ' + id + '" data-x="' + id + '">' + ic + '<span>' + t + '</span></button>'; }

  /* ---------- cửa sổ ---------- */
  function win(html, o, cls) {
    var ov = document.createElement('div'); ov.className = 'ad-ov ' + cls; ov.innerHTML = html; document.body.appendChild(ov);
    var a = document.activeElement; if (a && a.blur && a !== document.body) a.blur();
    var w = { el: ov, onend: null, ended: false };
    w.end = function (files) { if (w.ended) return; w.ended = true; if (w.onend) w.onend(); ov.remove(); if (files && files.length) o.done(files); else if (o.cancel) o.cancel(); };
    return w;
  }
  // Danh sách đang chọn: ảnh vừa chụp (file) hoặc mục trong kho (rec)
  function picker(o, w, onchange) {
    var sel = [], P = {
      on: function (k) { for (var i = 0; i < sel.length; i++) if (sel[i].k === k) return i + 1; return 0; },
      n: function () { return sel.length; }, list: function () { return sel; },
      add: function (x) { sel.push(x); onchange(); },
      tap: function (x) { if (o.multi === false) { sel = [x]; return P.go(); } var n = P.on(x.k); if (n) sel.splice(n - 1, 1); else sel.push(x); onchange(); },
      go: function (more) {
        if (P.busy) return; P.busy = true;
        Promise.all(sel.map(function (x) { return x.file || F().file(x); })).then(function (a) { w.end(a.concat(more || [])); }, function () { P.busy = false; F().gone(); });
      }
    };
    return P;
  }
  function head(t) { return '<div class="ad-hd"><h2>' + t + '</h2><button type="button" class="ad-x" data-a="close" aria-label="' + W.close() + '">' + I.x + '</button></div>'; }

  /* ---------- máy tính: một cửa sổ cho cả ảnh và file ---------- */
  function any(o) {
    o = o || {}; if (o.kho === false) return fromDevice(o, o.done);
    var all = [], cur = '', q = '', shown = PAGE, map = {}, multi = o.multi !== false, title = o.accept === 'img' ? T('Thêm ảnh', 'Add photos', '写真の追加') : o.accept === 'pdf' ? T('Thêm PDF', 'Add PDF', 'PDFの追加') : T('Thêm ảnh, file', 'Add photos or files', '写真・ファイルの追加');
    var w = win('<div class="ad-bot ad-pcw">' + head(title) + '<button type="button" class="ad-dzb" data-x="dev">' + I.up + '<b>' + T('Kéo thả vào đây', 'Drop here', 'ここにドロップ') + '</b><span>' + T('Chọn từ máy tính', 'Browse this computer', 'パソコンから選択') + '</span></button>' +
      '<div class="ad-pc"><nav></nav><div class="ad-pr"><input type="search" placeholder="' + T('Tìm trong Kho file', 'Search Files', 'ファイルの検索') + '"><div class="ad-gl"></div></div></div>' +
      '<div class="ad-ft"><span></span><button type="button" data-a="close">' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button type="button" class="btnp btn3d" data-x="go" disabled>' + T('Thêm', 'Add', '追加') + '</button></div></div>', o, 'ad-any');
    var ov = w.el, nav = ov.querySelector('nav'), g = ov.querySelector('.ad-gl'), ft = ov.querySelector('.ad-ft');
    var P = picker(o, w, function () { marks(); var n = P.n(); ft.firstChild.textContent = n ? T('Đã chọn ' + n, n + ' selected', n + '件選択') : ''; ft.lastChild.disabled = !n; });
    function ok(r) { return o.accept === 'img' ? isPic(r, o) : kindOk(r, o); }
    function rows() {
      var l = !cur ? all : cur.slice(0, 2) === 'k:' ? all.filter(function (r) { return SH.folders.khoOf(r) === cur.slice(2); }) : SH.folders.files(cur, all);
      return l.filter(ok).filter(function (r) { return !q || SH.match(q, [F().title(r)]); }).sort(newest);
    }
    function menu() {
      var ld = SH.folders.loaded(), it = [['', T('Mới nhất', 'Recent', '最近'), I.file]];
      if (ld) {
        KHO.forEach(function (k) { if (o.accept === 'pdf' && k[0] !== 'pdf' || o.accept === 'img' && k[0] === 'pdf' || o.accept === 'img' && !o.video && k[0] === 'oth' || o.accept === 'doc' && k[0] === 'oth') return; it.push(['k:' + k[0], SH.folders.kname(k[0]), I[k[1]]]); });
        deep('', []).filter(function (x) { return SH.folders.isMy(x.id) && SH.folders.files(x.id, all).some(ok); }).forEach(function (x) { it.push([x.id, x.name, I.file]); });
      }
      nav.innerHTML = it.map(function (x) { return '<button type="button" data-dir="' + esc(x[0]) + '" class="' + (cur === x[0] ? 'on' : '') + '">' + x[2] + '<span>' + esc(x[1]) + '</span></button>'; }).join('') + ((o.extra || []).length ? '<hr>' + o.extra.map(function (x, i) { return '<button type="button" data-ex="' + i + '">' + x[0] + '<span>' + esc(x[1]) + '</span></button>'; }).join('') : '');
    }
    function draw() {
      var l = rows(), y = g.scrollTop; map = {};
      g.innerHTML = l.slice(0, shown).map(function (r) { map[r.k] = r; return '<button type="button" data-k="' + esc(r.k) + '" title="' + esc(F().title(r)) + '">' + F().pic(r) + '<b>' + esc(F().title(r)) + '</b><i></i></button>'; }).join('') || '<p>' + T('Chưa có file', 'No files yet', 'ファイルがありません') + '</p>';
      F().fill(g, map); g.scrollTop = y; marks();
      g.onscroll = l.length > shown ? function () { if (g.scrollTop + g.clientHeight > g.scrollHeight - 400) { shown += PAGE; draw(); } } : null;
    }
    function marks() { g.querySelectorAll('[data-k]').forEach(function (b) { var n = P.on(b.dataset.k); b.classList.toggle('on', !!n); b.setAttribute('aria-pressed', !!n); b.querySelector('i').textContent = n && multi ? n : ''; }); }
    ov.onclick = function (e) {
      if (e.target === ov || e.target.closest('[data-a=close]')) return w.end();
      var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
      if (d.x === 'dev') fromDevice(o, function (a) { P.go(a); }); else if (d.x === 'go') P.go();
      else if (d.ex) { var x = o.extra[+d.ex]; w.end(); x[2](); } else if (d.dir !== undefined) { cur = d.dir; shown = PAGE; g.scrollTop = 0; menu(); draw(); } else if (d.k && map[d.k]) P.tap(map[d.k]);
    };
    ov.querySelector('input').oninput = function () { q = this.value.trim(); shown = PAGE; draw(); };
    function esc1(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); w.end(); } }
    document.addEventListener('keydown', esc1, true); w.onend = function () { document.removeEventListener('keydown', esc1, true); };
    zone(ov.querySelector('.ad-bot'), Object.assign({}, o, { done: function (a) { P.go(a); } }));
    menu(); load().then(function (a) { all = a; if (g.isConnected) { menu(); draw(); } });
  }

  /* Kéo thả từ Windows (hoặc dán Ctrl+V) vào cả cửa sổ có nút thêm file, không cần bấm nút */
  var zones = [], hint = null;
  function hasFiles(e) { return e.dataTransfer && [].indexOf.call(e.dataTransfer.types, 'Files') >= 0; }
  function mark(host) {
    if (!host) { if (hint) { hint.remove(); hint = null; } return; }
    if (!hint) { hint = document.createElement('div'); hint.className = 'ad-hint'; hint.innerHTML = I.up + '<b>' + T('Thả file vào đây', 'Drop files here', 'ここにドロップ') + '</b>'; document.body.appendChild(hint); }
    var r = host.getBoundingClientRect(); hint.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + getComputedStyle(host).borderRadius;
  }
  function take(host, fs) {
    var o = host._zo, im = fs.every(function (f) { return /^image\//.test(f.type); }), q = typeof o === 'function' ? o(im ? 'img' : 'any') : o; if (!q || !fs.length) return;
    checked(q, function (a) { q.done(q.multi === false ? a.slice(0, 1) : a); })(fs);
  }
  function zone(host, o) {
    if (!SH.noCam || !host) return; var had = host._zo; host._zo = o; if (had) return;
    zones = zones.filter(function (z) { return z.isConnected; }).concat(host);
    host.addEventListener('dragover', function (e) { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; mark(host); });
    host.addEventListener('dragleave', function (e) { if (!e.relatedTarget || !host.contains(e.relatedTarget)) mark(null); });
    host.addEventListener('drop', function (e) { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); mark(null); take(host, [].slice.call(e.dataTransfer.files)); });
  }
  document.addEventListener('paste', function (e) {
    var fs = [].slice.call(e.clipboardData.files), z = zones.filter(function (x) { return x.isConnected && x.offsetHeight; }).pop(), a = document.activeElement; if (!fs.length || !z) return;
    if (a && /INPUT|TEXTAREA/.test(a.tagName) && e.clipboardData.getData('text/plain')) return;
    e.preventDefault(); e.stopImmediatePropagation(); take(z, fs);
  }, true);

  function file(o) {
    o = o || {}; if (SH.noCam) return any(o);
    var w = win('<div class="ad-bot"><div class="ad-gr"></div>' + head(T('Thêm file', 'Add files', 'ファイルの追加')) + '<div class="ad-f4"></div><div class="ad-ch" hidden></div><div class="ad-s"></div><div class="ad-l"></div><div class="ad-ft" hidden><button type="button" class="btnp btn3d"></button></div></div>', o, 'ad-file');
    var ov = w.el, ft = ov.querySelector('.ad-ft'), v, P = picker(o, w, function () { v.marks(); var n = P.n(); ft.hidden = !n; ft.firstChild.textContent = T('Thêm ' + n + ' file', 'Add ' + n + (n > 1 ? ' files' : ' file'), n + '件の追加'); });
    v = fileView(ov, o, { on: P.on, tap: P.tap, device: function () { fromDevice(o, function (a) { P.go(a); }); }, extra: function (x) { w.end(); x[2](); } });
    ft.firstChild.onclick = function () { P.go(); };
    ov.onclick = function (e) { if (e.target === ov || e.target.closest('[data-a=close]')) w.end(); };
    pull(ov, { get: function () { return 0; }, min: 0, stops: [0], down: function () { w.end(); }, scroller: function () { return ov.querySelector('.ad-l'); } });
  }

  function photo(o) {
    o = o || {}; if (SH.noCam) return any(Object.assign({}, o, { accept: o.accept || 'img' }));
    var canCam = o.camera !== false && o.camera !== 'tile' && !SH.noCam && touch() && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    var tile = o.camera === 'tile' && touch() && !SH.noCam, multi = o.multi !== false;
    var w = win('<div class="ad-cam"><video playsinline muted autoplay></video><button type="button" class="ad-cb l" data-a="close" aria-label="' + W.close() + '">' + I.x + '</button><button type="button" class="ad-cb r" data-x="flip" aria-label="' + T('Đổi camera', 'Switch camera', 'カメラの切り替え') + '">' + I.flip + '</button><button type="button" class="ad-shot" data-x="shot" aria-label="' + W.take() + '"></button><button type="button" class="ad-last" data-x="half" hidden></button><button type="button" class="btnp btn3d ad-ok" data-x="go" hidden>' + T('Xong', 'Done', '完了') + '</button></div>' +
      '<div class="ad-bot"><div class="ad-gr"></div>' + head(T('Thêm ảnh', 'Add photos', '写真の追加')) + '<div class="ad-ch" hidden></div><div class="ad-g"></div><div class="ad-ft" hidden><button type="button" class="btnp btn3d" data-x="go"></button></div></div>', o, 'ad-photo');
    var ov = w.el, vid = ov.querySelector('video'), stream = null, face = 'environment', shots = [], urls = [], v, f = 0, seq = 0, tick = 0;
    var ft = ov.querySelector('.ad-bot .ad-ft'), last = ov.querySelector('.ad-last'), ok = ov.querySelector('.ad-ok');
    var P = picker(o, w, function () {
      var n = P.n(), sh = shots.filter(function (x) { return P.on(x.k); });
      v.marks(); ft.hidden = !n; ft.firstChild.textContent = T('Thêm ' + n + ' ảnh', 'Add ' + n + (n > 1 ? ' photos' : ' photo'), n + '枚の追加');
      ok.hidden = !n; last.hidden = !sh.length; if (sh.length) last.innerHTML = '<img alt="" src="' + sh[sh.length - 1].url + '"><b>' + n + '</b>';
    });
    function set(x, anim) { f = x; ov.classList.toggle('mv', !anim); ov.style.setProperty('--f', x); if (anim) ov.dataset.st = x <= 0 ? 'up' : x >= 1 ? 'cam' : 'half'; }
    function stop() { tick++; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; vid.srcObject = null; }
    function start() {
      stop(); var my = tick;
      navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: face }, width: { ideal: 2560 }, height: { ideal: 1440 } } }).then(function (st) {
        if (my !== tick || w.ended) return st.getTracks().forEach(function (t) { t.stop(); });
        stream = st; vid.srcObject = st; vid.classList.toggle('mir', face === 'user'); var p = vid.play(); if (p) p.catch(function () { });
      }, function () { if (my !== tick || w.ended) return; canCam = false; tile = touch(); set(0, true); ov.classList.add('nocam'); v.draw(); SH.toast(T('Chưa mở được camera', 'Camera unavailable', 'カメラを開けません'), 3000, true); });
    }
    function vis() { if (!canCam) return; if (document.hidden) stop(); else if (!stream) start(); }
    function snap() { // chụp đúng phần đang thấy trên màn hình
      var vw = vid.videoWidth, vh = vid.videoHeight, bw = vid.clientWidth, bh = vid.clientHeight; if (!stream || !vw || !bw || !bh) return;
      var k = Math.max(bw / vw, bh / vh), sw = bw / k, sh = bh / k, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(sw); c.height = Math.round(sh);
      if (face === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
      g.drawImage(vid, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
      ov.classList.add('flash'); setTimeout(function () { ov.classList.remove('flash'); }, 140);
      c.toBlob(function (b) {
        if (!b || w.ended) return; var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; }, n = ++seq;
        var x = { k: 's:' + n, file: new File([b], T('anh', 'photo', '写真') + '-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()) + (n > 1 ? '-' + n : '') + '.jpg', { type: 'image/jpeg' }) };
        if (!multi) return P.tap(x);
        x.url = URL.createObjectURL(b); urls.push(x.url); shots.push(x); v.draw(); P.add(x);
      }, 'image/jpeg', 0.92);
    }
    w.onend = function () { stop(); document.removeEventListener('visibilitychange', vis); setTimeout(function () { urls.forEach(function (u) { URL.revokeObjectURL(u); }); }, 1000); };
    v = photoView(ov, o, {
      on: P.on, tap: P.tap,
      cells: function () { return (tile ? cell('cap', I.cam, W.take()) : '') + cell('alb', I.lib, touch() ? W.album() : W.device()) + shots.slice().reverse().map(function (x) { return '<button type="button" class="ad-p" data-k="' + x.k + '" data-shot="' + x.k + '" aria-label="' + esc(x.file.name) + '"><img alt="" src="' + x.url + '"><i></i></button>'; }).join(''); }
    });
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('[data-a=close]')) return w.end();
      var b = e.target.closest('[data-x],[data-shot]'); if (!b) return; var x = b.dataset.x;
      if (b.dataset.shot) return P.tap(shots.filter(function (q) { return q.k === b.dataset.shot; })[0]);
      if (x === 'shot') snap(); else if (x === 'flip') { face = face === 'user' ? 'environment' : 'user'; start(); } else if (x === 'half') set(0.5, true); else if (x === 'go') P.go();
      else if (x === 'alb') fromAlbum(o, function (a) { P.go(a); }); else if (x === 'cap') fromCam(o, function (a) { P.go(a); });
    });
    if (canCam) { set(o.start === 'cam' ? 1 : 0.5, true); start(); document.addEventListener('visibilitychange', vis); if (IOS && o.start !== 'cam') menuBelow(ov, o, function (a) { P.go(a); }); } else { ov.classList.add('nocam'); set(0, true); }
    pull(ov, {
      get: function () { return f; }, set: set, stops: function () { return canCam ? [0, 0.5, 1] : [0]; },
      down: function () { if (!canCam) w.end(); }, scroller: function () { return ov.querySelector('.ad-g'); }
    });
  }

  /* Vuốt dọc: lên thì phần chọn mở rộng, xuống thì camera mở rộng (không có camera thì đóng cửa sổ).
   * Trong lưới, chỉ giành cử chỉ khi lưới đang ở đầu trang hoặc đang ở nửa màn hình. */
  function pull(ov, c) {
    var d = null;
    function stops() { return typeof c.stops === 'function' ? c.stops() : c.stops; }
    ov.addEventListener('touchstart', function (e) {
      var p = e.touches[0]; if (e.touches.length !== 1 || p.clientX <= 28) { d = null; return; }
      d = { x: p.clientX, y: p.clientY, f: c.get(), on: false, in: !!(e.target.closest && e.target.closest('.ad-g,.ad-l')), side: !!(e.target.closest && e.target.closest('.ad-ch')), ly: p.clientY, lt: e.timeStamp, v: 0 };
    }, { passive: true });
    ov.addEventListener('touchmove', function (e) {
      if (!d) return; var p = e.touches[0], dy = p.clientY - d.y, dx = p.clientX - d.x, st = stops();
      if (!d.on) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
        if (Math.abs(dx) > Math.abs(dy)) { d = null; return; }
        if (d.in && (dy < 0 ? d.f <= 0 : c.scroller().scrollTop > 0)) { d = null; return; } // để lưới tự cuộn
        if (dy < 0 && d.f <= st[0]) { d = null; return; }
        d.on = true; d.y = p.clientY; dy = 0;
      }
      if (e.cancelable) e.preventDefault();
      var dt = e.timeStamp - d.lt; if (dt > 0) d.v = (p.clientY - d.ly) / dt; d.ly = p.clientY; d.lt = e.timeStamp; d.dy = dy;
      if (st.length > 1) c.set(Math.max(0, Math.min(1, d.f + dy / ov.clientHeight)), false);
      else ov.style.setProperty('--dy', Math.max(0, dy) + 'px');
    }, { passive: false });
    function end() {
      var q = d, st = stops(); d = null; if (!q || !q.on) return; var dy = q.dy || 0;
      if (st.length < 2) { ov.style.removeProperty('--dy'); if (dy > 110 || dy > 30 && q.v > 0.5) c.down(); return; }
      var to = q.f + dy / ov.clientHeight + q.v * 0.15, best = st.reduce(function (a, b) { return Math.abs(b - to) < Math.abs(a - to) ? b : a; });
      if (best === q.f && Math.abs(dy) > 40) { var i = st.indexOf(q.f) + (dy > 0 ? 1 : -1); if (st[i] !== undefined) best = st[i]; }
      c.set(best, true);
    }
    ov.addEventListener('touchend', end); ov.addEventListener('touchcancel', end);
  }

  /* ---------- nửa màn hình trong chat ----------
   * o thêm: has(key) số thứ tự hoặc 0, toggle(key, rec), stage(files), closed(). Bấm ảnh là đưa ngay vào ô nhập. */
  function panel(host, kind, o) {
    var P = { kind: kind }, v, ctl = { on: o.has, tap: function (r) { o.toggle(r); }, extra: function (x) { P.close(); x[2](); }, device: function () { fromDevice(o, o.stage); } };
    host.className = 'ad-half'; host.hidden = false;
    host.innerHTML = '<div class="ad-gr"></div>' + (kind === 'img' ? '<div class="ad-ch" hidden></div><div class="ad-g"></div>' : '<div class="ad-f4"></div><div class="ad-ch" hidden></div><div class="ad-s"></div><div class="ad-l"></div>');
    ctl.cells = function () { return (touch() && !SH.noCam ? cell('cap', I.cam, W.take()) : '') + cell('alb', I.lib, touch() ? W.album() : W.device()); };
    P.close = function () { if (host.hidden) return; host.hidden = true; host.innerHTML = ''; host.style.height = ''; o.closed(); };
    P.marks = function () { v.marks(); };
    function full(start) { P.close(); var q = { video: o.video, extra: o.extra, done: o.stage, start: start }; if (kind === 'img') photo(q); else file(q); }
    v = (kind === 'img' ? photoView : fileView)(host, o, ctl);
    host.onclick = function (e) { var b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'cap') full('cam'); else if (b.dataset.x === 'alb') fromAlbum(o, o.stage); };
    if (host._pull) return host._pull.c = { P: P, full: full }, P;
    var ref = host._pull = { c: { P: P, full: full } }, d = null, h0 = 0;
    host.addEventListener('touchstart', function (e) { var p = e.touches[0]; d = e.touches.length === 1 && p.clientX > 28 ? { x: p.clientX, y: p.clientY, sc: e.target.closest('.ad-g,.ad-l'), on: false } : null; h0 = host.offsetHeight; }, { passive: true });
    host.addEventListener('touchmove', function (e) {
      if (!d) return; var p = e.touches[0], dy = p.clientY - d.y, dx = p.clientX - d.x;
      if (!d.on) { if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return; if (Math.abs(dx) > Math.abs(dy) || dy > 0 && d.sc && d.sc.scrollTop > 0) { d = null; return; } d.on = true; }
      if (e.cancelable) e.preventDefault(); d.dy = dy; host.style.height = Math.max(0, h0 - dy) + 'px';
    }, { passive: false });
    function end() { var q = d; d = null; if (!q || !q.on) return; host.style.height = ''; if (q.dy < -50) ref.c.full(); else if (q.dy > 50) ref.c.P.close(); }
    host.addEventListener('touchend', end); host.addEventListener('touchcancel', end);
    return P;
  }

  /* ---------- hai nút Ảnh và File ---------- */
  // cls: '' nút vuông chỉ có icon; 'w' nút rộng có chữ
  function btns(cls, only) {
    var w = /\bw\b/.test(cls || '');
    if (SH.noCam && cls === 'w') return '<button type="button" class="ad-dzb" data-add="any">' + I.up + '<b>' + T('Kéo thả ảnh, file vào đây', 'Drop photos or files here', '写真・ファイルをここにドロップ') + '</b><span>' + T('hoặc bấm để chọn', 'or click to browse', 'またはクリックして選択') + '</span></button>';
    if (SH.noCam) { var n = only === 'img' ? W.img() : T('Ảnh, file', 'Photo, file', '写真・ファイル'); return '<button type="button" class="ad-b' + (cls ? ' ' + cls : '') + '" data-add="any" title="' + T('Thêm ảnh, file', 'Add photos or files', '写真・ファイルの追加') + '" aria-label="' + T('Thêm ảnh, file', 'Add photos or files', '写真・ファイルの追加') + '">' + I.clip + (w ? '<span>' + n + '</span>' : '') + '</button>'; }
    return ['img', 'file'].filter(function (k) { return !only || only === k; }).map(function (k) { return '<button type="button" class="ad-b' + (cls ? ' ' + cls : '') + '" data-add="' + k + '" aria-label="' + (k === 'img' ? T('Thêm ảnh', 'Add photos', '写真の追加') : T('Thêm file', 'Add files', 'ファイルの追加')) + '">' + I[k] + (w ? '<span>' + W[k]() + '</span>' : '') + '</button>'; }).join('');
  }
  // o: tùy chọn, hoặc hàm (loại) trả về tùy chọn; loại: 'img', 'file', trên máy tính là 'any'
  function bind(root, o) {
    [].forEach.call(root.querySelectorAll('[data-add]'), function (b) { b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); var k = b.dataset.add, q = typeof o === 'function' ? o(k) : o; if (q) (k === 'any' ? any : k === 'img' ? photo : file)(q); }; });
    if (SH.noCam && root.querySelector('[data-add]')) zone(root.closest('.sh-sheet,.tr-sh,.sc-ov,#dlg') || root, o);
  }
  SH.add = { photo: photo, file: file, any: any, zone: zone, device: function (o) { fromDevice(o, o.done); }, panel: panel, btns: btns, bind: bind, ic: I, native: native };
})();
