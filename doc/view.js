/* SalesHub — xem thành quả từng trang tài liệu và bộ công cụ sửa trang (Kevin 24/12/2026).
 * Chạm một trang trong lưới → trang đã làm đẹp hiện lớn, vuốt trái phải để xem trang kế, hai ngón để phóng to.
 * Thanh công cụ nổi vuốt ngang, mũi tên nhỏ mở đủ 12 công cụ.
 * Mọi nét sửa nằm trong p.ed (vẽ đè lên nền, xem make() trong doc.js). Toạ độ 0..1 theo trang đang hiển thị,
 * độ lớn tính theo cạnh ngắn của trang; xoay trang thì xoay cả các nét. */
(function () {
  'use strict';
  var SH = window.SalesHub, D = SH.docscan, X = D._in;
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var esc = function (s) { return SH.esc(s); };
  var P = {
    crop: '<path d="M4.500 9 20 4l-4.500 13.500L6.500 20z"/><g class="hol" stroke-width="1.700"><circle cx="4.500" cy="9" r="1.700"/><circle cx="6.500" cy="20" r="1.700"/><circle cx="15.500" cy="17.500" r="1.700"/></g><circle cx="20" cy="4" r="2.400" fill="currentColor"/>',
    rot: '<path d="M21 12a9 9 0 1 1-3-6.700L21 8"/><path d="M21 3v5h-5"/>',
    dot: '<circle cx="6" cy="7" r="1.200" fill="currentColor"/><circle cx="5" cy="16" r="1.800" fill="currentColor"/><circle cx="11" cy="20" r="1" fill="currentColor"/><path d="M15 3l1.800 4.700 4.700 1.800-4.700 1.800L15 16l-1.800-4.700-4.700-1.800 4.700-1.800z"/>',
    corner: '<path d="M20 4v16H4v-9l7-7z"/><path d="M11 4v7H4"/>',
    er: '<path d="m7 21-4.300-4.300a2 2 0 0 1 0-2.800L13 3.600a2 2 0 0 1 2.800 0l5 5a2 2 0 0 1 0 2.800L11 21"/><path d="M22 21H7M6 11l8 8"/>',
    pen: '<path d="M3 20c3-1 4-6 7-6s1 5 4 5 3-3 7-3"/><path d="m13 9 5.500-5.500a1.800 1.800 0 0 1 2.600 2.600l-5.600 5.400-3.500 1z"/>',
    hl: '<path d="m9 11-5 5v3h5l4-4"/><path d="m21 10-5.500 5.500-7-7L14 3z"/><path d="M3 22h18" stroke-width="3"/>',
    txt: '<path d="M4 7V4h16v3M12 4v16M9 20h6"/>',
    sg: '<path d="M3 17c4 0 7-13 10-13 3.500 0-4 13 0 13 2 0 2.500-4 4-4s1 3 4 3"/><path d="M3 21h18"/>',
    col: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18Z" fill="currentColor"/>',
    box: '<path d="M3 3l18 18"/><path d="M10.700 5.100A10.700 10.700 0 0 1 22 12a13 13 0 0 1-1.700 2.700M6.600 6.600A13 13 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 5.400-1.600"/>',
    cmp: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/><path d="m6 14 3-3 3 3"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    up: '<path d="m5 15 7-6 7 6"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', plus: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="M20 6 9 17l-5-5"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2.500"/><path d="M3 10h18M8 3v4M16 3v4"/>'
  };
  function I(n) { return '<svg viewBox="0 0 24 24">' + P[n] + '</svg>'; }
  function tools() {
    return [['crop', T('Cắt góc', 'Corners', '四隅')], ['rot', T('Xoay', 'Rotate', '回転')], ['dot', T('Lọc đốm', 'Specks', '汚れ除去')], ['corner', T('Góc đen', 'Dark corner', '黒い角')], ['er', T('Tẩy', 'Eraser', '消しゴム')],
      ['pen', T('Viết tay', 'Draw', '手書き')], ['hl', 'Highlight'], ['txt', T('Chữ', 'Text', '文字')], ['sg', T('Chữ ký', 'Signature', '署名')], ['col', T('Màu', 'Colour', '色')], ['box', T('Che', 'Cover', '隠す')], ['cmp', T('Ảnh gốc', 'Original', '元画像')]];
  }
  function nameOf(k) { var r = ''; tools().forEach(function (t) { if (t[0] === k) r = t[1]; }); return r; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- vẽ các nét sửa lên trang ---------- */
  function line(g, W, H, pts) {
    g.beginPath(); g.moveTo(pts[0][0] * W, pts[0][1] * H);
    if (pts.length === 1) g.lineTo(pts[0][0] * W + 0.01, pts[0][1] * H);
    else if (pts.length === 2) g.lineTo(pts[1][0] * W, pts[1][1] * H);
    else { for (var i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0] * W, pts[i][1] * H, (pts[i][0] + pts[i + 1][0]) / 2 * W, (pts[i][1] + pts[i + 1][1]) / 2 * H); g.lineTo(pts[i][0] * W, pts[i][1] * H); }
  }
  function fontOf(e, M) { return '600 ' + e.size * M + 'px Inter,system-ui,sans-serif'; }
  // góc trang k: 0 trên trái, 1 trên phải, 2 dưới phải, 3 dưới trái
  function tri(g, W, H, k, a) {
    var x = k === 1 || k === 2 ? W : 0, y = k > 1 ? H : 0, sx = x ? -1 : 1, sy = y ? -1 : 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + sx * a, y); g.lineTo(x, y + sy * a); g.closePath();
  }
  function draw(g, W, H, ed) {
    var M = Math.min(W, H);
    ed.forEach(function (e) {
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; var i, a;
      if (e.t === 'er') { // bốn lớp nét lồng nhau: giữa đậm, mép mờ dần để lẫn vào giấy
        g.strokeStyle = e.c; g.globalAlpha = 1 - Math.pow(1 - e.a * 0.985, 0.25);
        for (i = 0; i < 4; i++) { g.lineWidth = e.s * M * (1 - i * 0.13); line(g, W, H, e.pts); g.stroke(); }
      } else if (e.t === 'pen') { g.strokeStyle = e.c; g.lineWidth = e.s * M; line(g, W, H, e.pts); g.stroke(); }
      else if (e.t === 'hl') { g.globalCompositeOperation = 'multiply'; g.globalAlpha = e.a; g.strokeStyle = e.c; g.lineCap = 'butt'; g.lineWidth = e.s * M; line(g, W, H, e.pts); g.stroke(); }
      else if (e.t === 'box') { g.fillStyle = e.c; g.fillRect(e.x0 * W, e.y0 * H, (e.x1 - e.x0) * W, (e.y1 - e.y0) * H); }
      else if (e.t === 'cor') { a = e.s * M; g.fillStyle = e.c; g.globalAlpha = 0.6; for (i = 0; i < 5; i++) { tri(g, W, H, e.k, a * (1 - i * 0.02)); g.fill(); } }
      else if (e.t === 'txt') { g.translate(e.x * W, e.y * H); g.rotate(e.r * Math.PI / 180); g.font = fontOf(e, M); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = e.c; g.fillText(e.s, 0, 0); }
      else if (e.t === 'img') { g.translate(e.x * W, e.y * H); g.rotate(e.r * Math.PI / 180); g.drawImage(e.im, -e.w * M / 2, -e.w * M * e.q / 2, e.w * M, e.w * M * e.q); }
      g.restore();
    });
  }
  D.drawEdits = draw;
  function turn(e) { // xoay 90° theo chiều kim đồng hồ
    var f = function (p) { return [1 - p[1], p[0]]; }, o = Object.assign({}, e), a, b;
    if (e.pts) o.pts = e.pts.map(f);
    else if (e.t === 'box') { a = f([e.x0, e.y0]); b = f([e.x1, e.y1]); o.x0 = Math.min(a[0], b[0]); o.x1 = Math.max(a[0], b[0]); o.y0 = Math.min(a[1], b[1]); o.y1 = Math.max(a[1], b[1]); }
    else if (e.t === 'cor') o.k = (e.k + 1) % 4;
    else { a = f([e.x, e.y]); o.x = a[0]; o.y = a[1]; o.r = (e.r + 90) % 360; }
    return o;
  }

  /* ---------- khung phóng to / kéo: một ngón giao cho người gọi, hai ngón phóng to và di chuyển ---------- */
  function Zoom(host, box, on) {
    var z = { s: 1, x: 0, y: 0 }, ptr = {}, g0 = null, one = false, tap = 0;
    function put() { box.style.transform = 'translate(' + z.x + 'px,' + z.y + 'px) scale(' + z.s + ')'; host.style.setProperty('--z', 1 / z.s); }
    function lim() { if (z.s <= 1.02) { z.s = 1; z.x = z.y = 0; } var mx = box.offsetWidth * (z.s - 1) / 2 + 40, my = box.offsetHeight * (z.s - 1) / 2 + 40; if (z.s > 1) { z.x = clamp(z.x, -mx, mx); z.y = clamp(z.y, -my, my); } }
    function at(e) { var r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
    function ids() { return Object.keys(ptr); }
    function mid() { var k = ids(), a = ptr[k[0]], b = ptr[k[1]], r = host.getBoundingClientRect(); return { x: (a[0] + b[0]) / 2 - r.left - r.width / 2, y: (a[1] + b[1]) / 2 - r.top - r.height / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; }
    host.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.dv-hit')) return;
      e.preventDefault(); if (ids().length > 1) return; ptr[e.pointerId] = [e.clientX, e.clientY]; try { host.setPointerCapture(e.pointerId); } catch (x) { }
      if (ids().length === 2) { if (one) { one = false; on.cancel(); } g0 = { m: mid(), s: z.s, x: z.x, y: z.y }; return; }
      one = true; on.down(at(e), e);
    });
    host.addEventListener('pointermove', function (e) {
      if (!ptr[e.pointerId]) return; ptr[e.pointerId] = [e.clientX, e.clientY];
      if (g0 && ids().length === 2) { var m = mid(), k = clamp(g0.s * m.d / g0.m.d, 0.8, 6) / g0.s; z.s = g0.s * k; z.x = m.x - (g0.m.x - g0.x) * k; z.y = m.y - (g0.m.y - g0.y) * k; return put(); }
      if (one) on.move(at(e), e);
    });
    function up(e) {
      if (!ptr[e.pointerId]) return; delete ptr[e.pointerId];
      if (g0) { if (!ids().length) { g0 = null; lim(); put(); } return; }
      if (one) { one = false; if (e.type === 'pointercancel') on.cancel(); else on.up(at(e), e); }
    }
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
    return { z: z, put: put, lim: lim, box: box, reset: function () { z.s = 1; z.x = z.y = 0; put(); },
      dbl: function (e) { var n = Date.now(), t = n - tap < 300; tap = t ? 0 : n; if (!t) return false; if (z.s > 1) { z.s = 1; } else { var r = host.getBoundingClientRect(); z.s = 2.5; z.x = -(e.clientX - r.left - r.width / 2) * 1.5; z.y = -(e.clientY - r.top - r.height / 2) * 1.5; } lim(); put(); return true; } };
  }

  /* =====================================================================
   * Màn xem thành quả
   * ===================================================================== */
  var last = 'crop', open = false;
  function view(p) {
    var all = X.pages(); if (all.indexOf(p) < 0) return X.grid();
    var list = all.filter(function (q) { return q.sel || q === p; }), n = list.indexOf(p), slides = {};
    var root = X.page(' ', '<div class="dv-st"></div><div class="dv-strip"></div>', '<div class="dv-dock' + (open ? ' open' : '') + '"><div class="dv-tools">' +
      tools().map(function (t) { return '<button data-t="' + t[0] + '"' + (t[0] === last ? ' class="on"' : '') + '><i>' + I(t[0]) + '</i><span>' + t[1] + '</span></button>'; }).join('') +
      '</div><button class="dv-more" aria-label="' + T('Tất cả công cụ', 'All tools', 'すべてのツール') + '">' + I('up') + '</button></div>',
      function () { X.grid(); }, 'dc-v dc-vw', '<button class="dc-rb" data-a="del" aria-label="' + T('Xoá trang', 'Delete page', 'ページを削除') + '">' + I('del') + '</button>');
    var st = root.querySelector('.dv-st'), title = root.querySelector('.sc-hd b'), strip = root.querySelector('.dv-strip'), dock = root.querySelector('.dv-dock');
    var step = 0, sw = null;
    function alive() { return X.root() && X.root().contains(st); }
    function size(q) { var W = st.clientWidth, H = st.clientHeight, t = q.w ? q : q.thumb || q.mini || { width: 210, height: 297 }, w = t.w || t.width, h = t.h || t.height, k = Math.min((W - 52) / w, (H - 14) / h); return [w * k, h * k]; }
    function fit(s) { var z = size(s.p); s.box.style.width = z[0] + 'px'; s.box.style.height = z[1] + 'px'; }
    function paint(s, c) { var o = s.box.querySelector('canvas'), z = size(s.p), k = Math.min(1, 2400 / Math.max(c.width, c.height)); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); s.box.classList.add('has'); fit(s); return z; }
    function slide(i) {
      if (i < 0 || i >= list.length) return null; if (slides[i]) return slides[i];
      var q = list[i], e = X.el('<div class="dv-sl"><div class="dv-pg"><canvas></canvas></div></div>'), s = slides[i] = { p: q, e: e, box: e.firstChild }; st.appendChild(e);
      if (q.thumb || q.mini) paint(s, q.thumb || q.mini); else fit(s);
      X.make(q).then(function () { return alive() && slides[i] === s ? X.unpack(q.outB, Math.abs(i - n) ? 1100 : 2000) : null; }).then(function (c) { if (!c) return; if (slides[i] === s) { s.sharp = i === n; paint(s, c); place(); thumb(i); } X.free(c); }).catch(function () { });
      return s;
    }
    function place(dx, soft) {
      var cur = slides[n]; if (!cur) return; step = cur.box.offsetWidth / 2;
      Object.keys(slides).forEach(function (k) { var s = slides[k], d = +k - n, x = d ? (d > 0 ? 1 : -1) * (step + s.box.offsetWidth / 2 + 14) + (Math.abs(d) > 1 ? d * 400 : 0) : 0; s.e.classList.toggle('mv', !!soft); s.e.style.transform = 'translateX(' + (x + (dx || 0)) + 'px)'; s.e.classList.toggle('off', d !== 0); });
    }
    function thumb(i) { var b = strip.children[i], q = list[i], t = q.thumb || q.mini; if (!b || !t) return; var c = X.scaled(t, t.width, t.height, 160); b.innerHTML = ''; b.appendChild(c); }
    function show(soft) {
      title.textContent = T('Trang', 'Page', 'ページ') + ' ' + (n + 1) + ' / ' + list.length;
      Object.keys(slides).forEach(function (k) { if (Math.abs(+k - n) > 1) { slides[k].e.remove(); delete slides[k]; } });
      var s = slides[n]; if (s && !s.sharp && list[n].outB) { s.sharp = true; X.unpack(list[n].outB, 2000).then(function (c) { if (slides[n] === s && alive()) paint(s, c); X.free(c); }); }
      [n, n - 1, n + 1].forEach(slide); z.box = slides[n].box; zbox(); place(0, soft);
      Array.prototype.forEach.call(strip.children, function (b, i) { b.classList.toggle('on', i === n); });
      var b = strip.children[n]; if (b) strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, top: b.offsetTop - strip.clientHeight / 2 + b.offsetHeight / 2, behavior: soft ? 'smooth' : 'auto' });
    }
    function go(i) { if (i < 0 || i >= list.length || i === n) return place(0, true); z.reset(); n = i; show(true); }
    // một Zoom cho cả màn: hộp được phóng là trang đang xem
    var proxy = X.el('<div></div>'), z = Zoom(st, proxy, {
      down: function (a, e) { sw = { x: e.clientX, y: e.clientY, zx: z.z.x, zy: z.z.y }; },
      move: function (a, e) { if (!sw) return; var dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw.m = sw.m || Math.hypot(dx, dy) > 8; if (z.z.s > 1) { z.z.x = sw.zx + dx; z.z.y = sw.zy + dy; z.lim(); z.put(); } else if (sw.m) place(n + (dx < 0 ? 1 : -1) in slides ? dx : dx / 3); },
      up: function (a, e) { if (!sw) return; var dx = e.clientX - sw.x, m = sw.m; sw = null; if (!m) { z.dbl(e); return; } if (z.z.s > 1) return; if (Math.abs(dx) > 50) go(n + (dx < 0 ? 1 : -1)); else place(0, true); },
      cancel: function () { sw = null; place(0, true); }
    });
    function zbox() { // chuyển phép phóng sang đúng trang
      proxy.style.cssText = ''; z.put = function () { var b = slides[n] && slides[n].box; if (b) b.style.transform = 'translate(' + z.z.x + 'px,' + z.z.y + 'px) scale(' + z.z.s + ')'; };
      z.lim = function () { var b = slides[n].box, s = z.z; if (s.s <= 1.02) { s.s = 1; s.x = s.y = 0; return; } var mx = b.offsetWidth * (s.s - 1) / 2 + 40, my = b.offsetHeight * (s.s - 1) / 2 + 40; s.x = clamp(s.x, -mx, mx); s.y = clamp(s.y, -my, my); };
      z.reset = function () { z.z.s = 1; z.z.x = z.z.y = 0; z.put(); };
    }
    strip.innerHTML = list.map(function () { return '<button></button>'; }).join(''); list.forEach(function (q, i) { thumb(i); });
    strip.onclick = function (e) { var b = e.target.closest('button'); if (b) go(Array.prototype.indexOf.call(strip.children, b)); };
    dock.querySelector('.dv-more').onclick = function () { open = !open; dock.classList.toggle('open', open); };
    dock.querySelector('.dv-tools').onclick = function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return; var k = b.dataset.t, q = list[n]; last = k; open = false;
      if (k === 'crop') return X.crop(q);
      if (k === 'rot') {
        dock.querySelectorAll('[data-t]').forEach(function (o) { o.classList.toggle('on', o === b); }); dock.classList.remove('open');
        q.rot = (q.rot + 1) % 4; q.ed = q.ed.map(turn); X.dirty(q); X.busy(true);
        var fin = function () { X.busy(false); if (alive()) view(q); }; return X.make(q).then(fin, fin);
      }
      TOOL[k](q);
    };
    root.querySelector('[data-a=del]').onclick = function () {
      var q = list[n], s = SH.sheet('<h2>' + T('Xoá trang này?', 'Delete this page?', 'このページを削除しますか？') + '</h2><div class="dc-two"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', '残す') + '</button><button class="btnp btn3d" data-a="x">' + T('Xoá', 'Delete', '削除') + '</button></div>');
      s.querySelector('[data-a=x]').onclick = function () { s.close(); X.drop(q); var next = list[n + 1] || list[n - 1]; if (next) view(next); else X.grid(); };
    };
    show(); var on = dock.querySelector('.on'); if (on) dock.querySelector('.dv-tools').scrollLeft = Math.max(0, on.offsetLeft - 120);
    X.relay(function () { Object.keys(slides).forEach(function (k) { fit(slides[k]); }); z.reset(); place(); });
  }
  D.view = view;

  /* =====================================================================
   * Khung chung của một công cụ: trang lớn ở trên, bảng điều khiển ở dưới, Huỷ / Xong, hoàn tác
   * ===================================================================== */
  function stage(p, k, panel, o) {
    o = o || {}; var ed = p.ed.slice(), hist = [], bg = null, t = { p: p };
    var root = X.page(nameOf(k), '<div class="dv-st"><div class="dv-sl"><div class="dv-pg"><canvas></canvas><div class="dv-top"></div></div></div></div>',
      '<div class="dv-panel">' + panel + '<div class="dc-two">' + (o.only ? '' : '<button class="dc-soft" data-a="no">' + T('Huỷ', 'Cancel', '取消') + '</button>') + '<button class="btnp btn3d" data-a="ok">' + T('Xong', 'Done', '完了') + '</button></div></div>',
      function () { cancel(); }, 'dc-v dc-tl', o.right !== undefined ? o.right : '<button class="dc-rb" data-a="undo" aria-label="' + T('Hoàn tác', 'Undo', '元に戻す') + '" disabled>' + I('undo') + '</button>');
    var st = root.querySelector('.dv-st'), box = root.querySelector('.dv-pg'), c = box.querySelector('canvas'), top = box.querySelector('.dv-top'), ub = root.querySelector('[data-a=undo]'), raf = 0;
    t.root = root; t.box = box; t.top = top; t.st = st; t.q = function (s) { return root.querySelector(s); };
    t.alive = function () { return X.root() && X.root().contains(st); };
    t.ed = function () { return ed; };
    t.live = null; // nét đang vẽ
    function lay() { if (!bg) return; var K = Math.min((st.clientWidth - 40) / bg.width, (st.clientHeight - 14) / bg.height); box.style.width = bg.width * K + 'px'; box.style.height = bg.height * K + 'px'; if (o.lay) o.lay(t); }
    t.paint = function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; if (!bg) return; var g = c.getContext('2d'); g.drawImage(bg, 0, 0); draw(g, c.width, c.height, t.live ? ed.concat([t.live]) : ed); }); };
    t.set = function (next) { hist.push(ed); ed = next; if (ub) ub.disabled = false; t.paint(); };
    t.swap = function (next) { ed = next; t.paint(); }; // đang kéo dở: chưa ghi thêm bước hoàn tác
    t.mark = function () { hist.push(ed); if (ub) ub.disabled = false; };
    t.load = function () { X.busy(true); return X.make(p).then(function () { return X.base(p); }).then(function (b) { X.busy(false); if (!t.alive()) return; if (bg) X.free(bg); bg = X.scaled(b, b.width, b.height, 2000); if (bg !== b) X.free(b); box.classList.add('has'); c.width = bg.width; c.height = bg.height; lay(); t.paint(); if (o.ready) o.ready(t); }, function () { X.busy(false); }); };
    t.bg = function () { return bg; };
    t.M = function () { return Math.min(box.offsetWidth, box.offsetHeight); };
    function cancel() { if (o.cancel) o.cancel(t); if (bg) X.free(bg); view(p); }
    if (ub) ub.onclick = function () { if (!hist.length) return; ed = hist.pop(); ub.disabled = !hist.length; t.paint(); if (o.undo) o.undo(t); };
    var no = t.q('[data-a=no]'); if (no) no.onclick = cancel;
    t.q('[data-a=ok]').onclick = function () {
      if (ed !== p.ed) { p.ed = ed.filter(function (e) { return e.t !== 'txt' || e.s.trim(); }); X.dirtyEd(p); }
      if (o.ok) o.ok(t); if (bg) X.free(bg);
      X.busy(true); var fin = function () { X.busy(false); view(p); }; X.make(p).then(fin, fin);
    };
    var none = function () { };
    t.zoom = Zoom(st, box, { down: o.down ? function (a, e) { if (bg) o.down(t, a, e); } : none, move: o.move ? function (a, e) { o.move(t, a, e); } : none, up: o.up ? function (a, e) { o.up(t, a, e); } : none, cancel: function () { t.live = null; if (o.stop) o.stop(t); t.paint(); } });
    X.relay(function () { t.zoom.reset(); lay(); }); t.load();
    return t;
  }
  function slider(k, label, v, col) { return '<label class="dv-sr"><span>' + label + '</span><input type="range" min="0" max="100" value="' + v + '" data-s="' + k + '" style="--c:' + col + '"><em></em></label>'; }
  function dots(list, cur) { return '<div class="dv-cols">' + list.map(function (c) { return '<button data-c="' + c + '" style="--c:' + c + '"' + (c === cur ? ' class="on"' : '') + ' aria-label="' + c + '"></button>'; }).join('') + '</div>'; }
  function bind(t, st, after) {
    t.root.querySelectorAll('[data-s]').forEach(function (r) { r.style.setProperty('--v', r.value + '%'); r.oninput = function () { st[r.dataset.s] = +r.value; r.style.setProperty('--v', r.value + '%'); if (after) after(r.dataset.s); }; });
    t.root.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { st.c = b.dataset.c; t.root.querySelectorAll('[data-c]').forEach(function (x) { x.classList.toggle('on', x === b); }); if (after) after('c'); }; });
  }
  // màu giấy quanh một điểm (trang để màu gốc thì giấy không trắng)
  function paperAt(t, a, r) {
    var b = t.bg(), W = b.width, H = b.height, R = Math.max(12, Math.round(r * Math.min(W, H) * 1.4)), x = clamp(Math.round(a[0] * W) - R, 0, W - 1), y = clamp(Math.round(a[1] * H) - R, 0, H - 1), w = Math.min(W - x, R * 2), h = Math.min(H - y, R * 2);
    var d = b.getContext('2d').getImageData(x, y, w, h).data, l = []; for (var i = 0, s = Math.max(1, d.length / 4 / 3000 | 0) * 4; i < d.length; i += s) l.push([d[i] + 2 * d[i + 1] + d[i + 2], d[i], d[i + 1], d[i + 2]]);
    l.sort(function (p, q) { return p[0] - q[0]; }); var m = l[Math.floor(l.length * 0.8)]; return 'rgb(' + m[1] + ',' + m[2] + ',' + m[3] + ')';
  }
  // nét vẽ tự do dùng chung cho Tẩy, Viết tay, Highlight
  function strokeTool(p, k, panel, st, make, straight) {
    var cur = null, ring;
    function dia() { return make().s; }
    function ringAt(a) { if (!ring) { ring = X.el('<div class="dv-ring"></div>'); t.top.appendChild(ring); } var d = dia() * t.M(); ring.style.cssText = 'left:' + a[0] * 100 + '%;top:' + a[1] * 100 + '%;width:' + d + 'px;height:' + d + 'px'; }
    function off() { if (ring) { ring.remove(); ring = null; } }
    var t = stage(p, k, panel, {
      down: function (t, a) { cur = make(a, t); cur.pts = [a]; t.live = cur; ringAt(a); t.paint(); },
      move: function (t, a) {
        if (!cur) return; var q = cur.pts, l = q[q.length - 1], W = t.box.offsetWidth, H = t.box.offsetHeight;
        if (Math.hypot((a[0] - l[0]) * W, (a[1] - l[1]) * H) < 1.2 / t.zoom.z.s) return;
        if (straight) { var f = cur.f || q[0], dx = (a[0] - f[0]) * W, dy = (a[1] - f[1]) * H; cur.f = f; if (!cur.free && Math.abs(dy) < Math.max(10, Math.abs(dx) * 0.18)) cur.pts = [f, [a[0], f[1]]]; else { if (!cur.free) { cur.free = true; cur.pts = [f]; } cur.pts.push(a); } }
        else q.push(a);
        ringAt(a); t.paint();
      },
      up: function (t) { off(); if (!cur) return; var e = cur; cur = null; t.live = null; delete e.f; if (k !== 'hl' || e.pts.length > 1) t.set(t.ed().concat([e])); else t.paint(); },
      stop: function () { cur = null; off(); }
    });
    bind(t, st, function () { prev(); });
    function prev() { var e = t.q('.dv-sr em'); if (e) { var d = clamp(dia() * 360, 3, 30); e.innerHTML = '<i style="width:' + d + 'px;height:' + d + 'px;background:' + (st.c || '#C8285F') + ';opacity:' + (st.a == null ? 1 : 0.2 + st.a / 125) + '"></i>'; } }
    prev(); return t;
  }

  /* ---------- vật đặt trên trang (chữ, chữ ký): chạm để chọn, kéo, nút xoay-phóng, nút xoá ---------- */
  function objTool(p, k, type, panel, hook) {
    var sel = -1, g = null, fr = null;
    function dim(e) { var M = t.M(); if (e.t === 'img') return [e.w * M, e.w * M * e.q]; var x = X.cv(4, 4).getContext('2d'); x.font = fontOf(e, M); return [Math.max(20, x.measureText(e.s || ' ').width) + 10, e.size * M * 1.35]; }
    function frame() {
      if (fr) { fr.remove(); fr = null; } var e = t.ed()[sel]; if (!e) return;
      var d = dim(e); fr = X.el('<div class="dv-ob"><button class="dv-hit" data-h="x">' + I('x') + '</button><button class="dv-hit" data-h="r">' + I('rot') + '</button></div>');
      fr.style.cssText = 'left:' + e.x * 100 + '%;top:' + e.y * 100 + '%;width:' + d[0] + 'px;height:' + d[1] + 'px;transform:translate(-50%,-50%) rotate(' + e.r + 'deg)'; t.top.appendChild(fr);
      fr.querySelector('[data-h=x]').onclick = function () { var s = sel; sel = -1; t.set(t.ed().filter(function (o, i) { return i !== s; })); frame(); hook.pick(null); };
      fr.querySelector('[data-h=r]').onpointerdown = function (ev) {
        ev.preventDefault(); ev.stopPropagation(); var h = ev.currentTarget; h.setPointerCapture(ev.pointerId);
        var r = t.box.getBoundingClientRect(), cx = r.left + e.x * r.width, cy = r.top + e.y * r.height, a0 = Math.atan2(ev.clientY - cy, ev.clientX - cx), d0 = Math.hypot(ev.clientX - cx, ev.clientY - cy) || 1, o = Object.assign({}, e); t.mark();
        h.onpointermove = function (m) {
          var a = o.r + (Math.atan2(m.clientY - cy, m.clientX - cx) - a0) * 180 / Math.PI, s = Math.hypot(m.clientX - cx, m.clientY - cy) / d0, n = Math.round(a / 90) * 90; if (Math.abs(a - n) < 4) a = n;
          put(o.t === 'img' ? { r: a, w: clamp(o.w * s, 0.05, 1.5) } : { r: a, size: clamp(o.size * s, 0.01, 0.3) }); var f = fr, q = dim(t.ed()[sel]); f.style.width = q[0] + 'px'; f.style.height = q[1] + 'px'; f.style.transform = 'translate(-50%,-50%) rotate(' + a + 'deg)';
        };
        h.onpointerup = h.onpointercancel = function () { h.onpointermove = null; frame(); };
      };
    }
    function put(ch) { t.swap(t.ed().map(function (o, i) { return i === sel ? Object.assign({}, o, ch) : o; })); }
    function hit(a) {
      var W = t.box.offsetWidth, H = t.box.offsetHeight, l = t.ed();
      for (var i = l.length - 1; i >= 0; i--) { var e = l[i]; if (e.t !== type) continue; var d = dim(e), th = -e.r * Math.PI / 180, x = (a[0] - e.x) * W, y = (a[1] - e.y) * H; if (Math.abs(x * Math.cos(th) - y * Math.sin(th)) < d[0] / 2 + 8 && Math.abs(x * Math.sin(th) + y * Math.cos(th)) < d[1] / 2 + 8) return i; }
      return -1;
    }
    var t = stage(p, k, panel, {
      down: function (t, a) { sel = hit(a); frame(); hook.pick(t.ed()[sel] || null); if (sel >= 0) { var e = t.ed()[sel]; g = { a: a, x: e.x, y: e.y }; } },
      move: function (t, a) { if (!g) return; if (!g.m) { g.m = 1; t.mark(); } put({ x: clamp(g.x + a[0] - g.a[0], 0, 1), y: clamp(g.y + a[1] - g.a[1], 0, 1) }); var e = t.ed()[sel]; if (fr) { fr.style.left = e.x * 100 + '%'; fr.style.top = e.y * 100 + '%'; } },
      up: function () { g = null; }, stop: function () { g = null; }, lay: function () { frame(); }, undo: function () { sel = -1; frame(); hook.pick(null); }, ready: function () { if (hook.ready) hook.ready(); }
    });
    t.put = put; t.frame = frame; t.cur = function () { return t.ed()[sel]; };
    t.add = function (e) { t.set(t.ed().concat([e])); sel = t.ed().length - 1; frame(); hook.pick(e); };
    return t;
  }

  var INK = ['#1C1719', '#2440B5', '#DA251D', '#0B8472', '#F08A00'], MEM = { pen: { c: '#2440B5', s: 25 }, hl: { c: '#FFE24A', s: 45, a: 70 }, er: { s: 35, a: 100 }, txt: { c: '#1C1719' }, box: { c: '#000000' } };
  var TOOL = {
    er: function (p) {
      var m = MEM.er;
      strokeTool(p, 'er', slider('s', T('Độ lớn', 'Size', '太さ'), m.s, '#C8285F') + slider('a', T('Độ đậm', 'Strength', '強さ'), m.a, '#C8285F'), m, function (a, t) { var s = 0.006 + Math.pow(m.s / 100, 1.6) * 0.14; return { t: 'er', s: s, a: 0.15 + m.a / 100 * 0.85, c: t ? paperAt(t, a, s) : '#fff' }; });
    },
    pen: function (p) { var m = MEM.pen; strokeTool(p, 'pen', dots(INK, m.c) + slider('s', T('Độ lớn', 'Size', '太さ'), m.s, '#2A3350'), m, function () { return { t: 'pen', s: 0.0015 + m.s / 100 * 0.018, c: m.c }; }); },
    hl: function (p) { var m = MEM.hl; strokeTool(p, 'hl', dots(['#FFE24A', '#A8F0B4', '#9FD8FF', '#FFB3D1', '#FFC58A'], m.c) + slider('s', T('Độ lớn', 'Size', '太さ'), m.s, '#E0B400') + slider('a', T('Độ đậm', 'Strength', '濃さ'), m.a, '#E0B400'), m, function () { return { t: 'hl', s: 0.01 + m.s / 100 * 0.06, a: 0.25 + m.a / 100 * 0.75, c: m.c }; }, true); },
    box: function (p) {
      var m = MEM.box, f = null, t = stage(p, 'box', dots(['#000000', '#FFFFFF', '#2A3350', '#DA251D'], m.c), {
        down: function (t, a) { f = a; }, stop: function () { f = null; },
        move: function (t, a) { if (!f) return; t.live = { t: 'box', c: m.c, x0: clamp(Math.min(f[0], a[0]), 0, 1), y0: clamp(Math.min(f[1], a[1]), 0, 1), x1: clamp(Math.max(f[0], a[0]), 0, 1), y1: clamp(Math.max(f[1], a[1]), 0, 1) }; t.paint(); },
        up: function (t) { var e = t.live; f = null; t.live = null; if (e && (e.x1 - e.x0) * t.box.offsetWidth > 4 && (e.y1 - e.y0) * t.box.offsetHeight > 4) t.set(t.ed().concat([e])); else t.paint(); }
      }); bind(t, m);
    },
    txt: function (p) {
      var m = MEM.txt, d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; }, inp;
      var t = objTool(p, 'txt', 'txt', '<div class="dv-in"><input class="sh-in" enterkeyhint="done" autocomplete="off" aria-label="' + T('Nội dung chữ', 'Text', '文字') + '"><button class="dc-sq" data-a="day" aria-label="' + T('Chèn ngày hôm nay', 'Insert today', '今日の日付') + '">' + I('cal') + '</button></div>' + dots(INK, m.c), { pick: function (e) { inp.value = e ? e.s : ''; if (!e) inp.blur(); } });
      inp = t.q('.dv-in input'); X.lift(t.q('.sc-ft'));
      function mk(s) { return { t: 'txt', s: s, x: 0.5, y: 0.45, r: 0, size: 0.03, c: m.c }; }
      inp.oninput = function () { if (t.cur()) { t.put({ s: inp.value }); t.frame(); } else if (inp.value) { var v = inp.value; t.add(mk(v)); } };
      inp.onkeydown = function (e) { if (e.key === 'Enter') inp.blur(); };
      t.q('[data-a=day]').onclick = function () { t.add(mk(z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear())); };
      bind(t, m, function (k) { if (k === 'c' && t.cur()) { t.mark(); t.put({ c: m.c }); } });
    },
    sg: function (p) {
      var lib = [], S = SH.signatures, t = objTool(p, 'sg', 'img', '<div class="dv-sg"></div>', { pick: function () { } });
      function img(it) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = it.data; }); }
      function add(it) { img(it).then(function (im) { var n = t.ed().filter(function (e) { return e.t === 'img'; }).length; t.add({ t: 'img', im: im, x: 0.5 + n % 3 * 0.06, y: 0.6 + n % 3 * 0.05, w: it.w > it.h * 1.4 ? 0.3 : 0.2, q: it.h / it.w, r: 0 }); }); }
      function bar() {
        var b = t.q('.dv-sg'); if (!b) return; b.innerHTML = lib.map(function (it, i) { return '<button data-i="' + i + '"><img alt="" src="' + esc(it.data) + '"></button>'; }).join('') + '<button class="add" data-i="new" aria-label="' + T('Chữ ký mới', 'New signature', '新しい署名') + '">' + I('plus') + '</button>';
        b.onclick = function (e) { var x = e.target.closest('[data-i]'); if (!x) return; if (x.dataset.i === 'new') SH.pdfEditor.newSign(function (it) { lib.unshift(it); bar(); add(it); }); else add(lib[+x.dataset.i]); };
      }
      bar(); S.list().then(function (l) { lib = l || []; bar(); }).catch(function () { });
    },
    corner: function (p) {
      var was = p.nofold.slice(), k0 = null, size = 38, t;
      function un(k) { return (k - p.rot + 4) % 4; } // góc trên trang đang xem → góc trước khi xoay
      function manual(k) { return t.ed().filter(function (e) { return e.t === 'cor' && e.k === k; })[0]; }
      function s() { return 0.03 + size / 100 * 0.32; }
      function dots4() {
        t.top.innerHTML = [0, 1, 2, 3].map(function (k) { var e = manual(k), on = e || p.folds && p.folds[un(k)]; return '<button class="dv-hit dv-cn c' + k + (on ? ' on' : '') + '" data-k="' + k + '" aria-label="' + T('Góc', 'Corner', '角') + ' ' + (k + 1) + '">' + I(on ? 'ok' : 'plus') + '</button>'; }).join('');
      }
      t = stage(p, 'corner', slider('w', T('Độ rộng', 'Width', '幅'), size, '#6240D0'), { ready: dots4, undo: dots4, cancel: function () { if (JSON.stringify(was) !== JSON.stringify(p.nofold)) { p.nofold = was; X.dirty(p); } } });
      t.top.onclick = function (ev) {
        var b = ev.target.closest('[data-k]'); if (!b) return; var k = +b.dataset.k, e = manual(k);
        if (e) { t.set(t.ed().filter(function (o) { return o !== e; })); k0 = null; return dots4(); }
        if (p.folds && p.folds[un(k)]) { p.nofold = p.nofold.slice(); p.nofold[un(k)] = true; X.dirty(p); return t.load(); }
        var c = [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]][k]; k0 = k; t.set(t.ed().concat([{ t: 'cor', k: k, s: s(), c: paperAt(t, [c[0] + (c[0] < 0.5 ? 1 : -1) * 0.2, c[1] + (c[1] < 0.5 ? 1 : -1) * 0.15], 0.1) }])); dots4();
      };
      bind(t, {}, function () { size = +t.q('[data-s=w]').value; if (k0 != null) t.swap(t.ed().map(function (e) { return e.t === 'cor' && e.k === k0 ? Object.assign({}, e, { s: s() }) : e; })); });
    },
    dot: function (p) {
      var was = { c: p.clean, k: p.keep }, t;
      function map(b) { var a = [b[0], b[1]]; for (var i = 0; i < p.rot; i++) a = [1 - a[1], a[0]]; return a; }
      function rings() {
        var bx = p.clean ? p.spk || [] : [], M = t.M();
        t.top.innerHTML = bx.map(function (b, i) { var a = map(b), d = Math.max(20, b[2] * M + 10); return '<button class="dv-hit dv-spk" data-i="' + i + '" style="left:' + a[0] * 100 + '%;top:' + a[1] * 100 + '%;width:' + d + 'px;height:' + d + 'px"></button>'; }).join('') +
          p.keep.map(function (b, i) { var a = map(b); return '<button class="dv-hit dv-spk back" data-k="' + i + '" style="left:' + a[0] * 100 + '%;top:' + a[1] * 100 + '%;width:24px;height:24px"></button>'; }).join('');
      }
      function redo() { X.dirty(p); t.load(); }
      t = stage(p, 'dot', '<div class="dc-seg">' + [T('Tắt', 'Off', 'オフ'), T('Nhẹ', 'Light', '弱'), T('Vừa', 'Medium', '中'), T('Mạnh', 'Strong', '強')].map(function (n, i) { return '<button data-l="' + i + '"' + (i === p.clean ? ' class="on"' : '') + '>' + n + '</button>'; }).join('') + '</div>',
        { right: '', ready: rings, lay: function (t) { if (t.bg()) rings(); }, cancel: function () { if (p.clean !== was.c || p.keep !== was.k) { p.clean = was.c; p.keep = was.k; X.dirty(p); } } });
      t.top.onclick = function (e) {
        var b = e.target.closest('.dv-spk'); if (!b) return;
        if (b.dataset.k != null) p.keep = p.keep.filter(function (x, i) { return i !== +b.dataset.k; }); else p.keep = p.keep.concat([p.spk[+b.dataset.i]]);
        redo();
      };
      t.q('.dc-seg').onclick = function (e) { var b = e.target.closest('[data-l]'); if (!b) return; p.clean = +b.dataset.l; t.root.querySelectorAll('[data-l]').forEach(function (x) { x.classList.toggle('on', x === b); }); redo(); };
    },
    col: function (p) {
      var was = { l: p.look, s: p.sharp }, sm = null, all = X.pages().filter(function (q) { return q.sel; }), every = false, tm = 0;
      var t = stage(p, 'col', '<div class="dc-looks">' + X.LOOKS.map(function (k) { return '<button class="dc-lk' + (k === p.look ? ' on' : '') + '" data-k="' + k + '"><span class="dc-lt"></span>' + X.lookName(k) + '</button>'; }).join('') + '</div>' + slider('n', T('Độ nét', 'Sharpness', 'シャープ'), Math.round(p.sharp * 100), '#DA251D') +
        (all.length > 1 ? '<label class="dv-sw">' + T('Áp dụng cho ' + all.length + ' trang', 'Apply to ' + all.length + ' pages', all.length + 'ページに適用') + '<input type="checkbox"><i></i></label>' : ''),
        { right: '', cancel: function () { if (p.look !== was.l || p.sharp !== was.s) { p.look = was.l; p.sharp = was.s; X.dirty(p); } },
          ok: function () { if (every) all.forEach(function (q) { if (q !== p && (q.look !== p.look || q.sharp !== p.sharp)) { q.look = p.look; q.sharp = p.sharp; X.dirty(q); } }); } });
      X.srcOf(p).then(function (s) { return X.later(function () { var k = X.scaled(s, s.width, s.height, 700), f = k.width / s.width; if (s !== p.src) X.free(s); return X.warp(k, (p.pts || X.fullPts({ width: k.width / f, height: k.height / f })).map(function (q) { return [q[0] * f, q[1] * f]; }), 480); }); }).then(function (w) {
        if (!w || !t.alive()) return; sm = X.rotC(X.scaled(w, w.width, w.height, 260), p.rot); t.root.querySelectorAll('.dc-lk').forEach(function (b) { var s = b.querySelector('.dc-lt'); s.innerHTML = ''; s.appendChild(X.scaled(X.beautify(sm, b.dataset.k, 0), sm.width, sm.height, 260)); });
      }).catch(function () { });
      t.q('.dc-looks').onclick = function (e) { var b = e.target.closest('.dc-lk'); if (!b || b.dataset.k === p.look) return; p.look = b.dataset.k; t.root.querySelectorAll('.dc-lk').forEach(function (x) { x.classList.toggle('on', x === b); }); X.dirty(p); t.load(); };
      bind(t, {}, function () { clearTimeout(tm); tm = setTimeout(function () { if (!t.alive()) return; p.sharp = +t.q('[data-s=n]').value / 100; X.dirty(p); t.load(); }, 250); });
      var c = t.q('.dv-sw input'); if (c) c.onchange = function () { every = c.checked; };
    },
    cmp: function (p) {
      var t = stage(p, 'cmp', '', { only: true, right: '', ready: function () { X.busy(true); X.srcOf(p).then(function (s) { return X.later(function () { var w = X.warp(s, p.pts || X.fullPts(s)) || s, r = X.rotC(w, p.rot), c = X.scaled(r, r.width, r.height, 2000); if (s !== p.src) X.free(s); return c; }); }).then(function (c) { X.busy(false); if (!t.alive()) return; c.className = 'dv-org'; t.top.innerHTML = '<div class="dv-cut"><i></i></div><b class="l">' + T('Gốc', 'Original', '元') + '</b><b class="r">' + T('Đã sửa', 'Edited', '編集後') + '</b>'; t.top.insertBefore(c, t.top.firstChild); set(0.5); }, function () { X.busy(false); }); },
        down: function (t, a) { set(a[0]); }, move: function (t, a) { set(a[0]); } });
      function set(v) { v = clamp(v, 0, 1); var c = t.q('.dv-org'), l = t.q('.dv-cut'); if (!c) return; c.style.clipPath = 'inset(0 ' + (1 - v) * 100 + '% 0 0)'; c.style.webkitClipPath = c.style.clipPath; l.style.left = v * 100 + '%'; }
    }
  };
})();
