/* MeishiDesk — Ghi chú trên ảnh (công cụ của Chỉnh ảnh): Viết tay, Tô sáng, Thêm chữ, Vẽ khối, Làm mờ.
 * Mỗi nét là một mục trong danh sách S.nt, toạ độ theo điểm ảnh của ảnh làm việc nên phóng to, dời, xoay, cắt ảnh đều đi theo:
 *   pen, hl {c, w, p:[[x, y]...]}      txt {s, x, y, r, size, c, f, b, i, u}
 *   sh  {k, x, y, w, h, r, ...} khối có khung  |  {k, pts:[[x, y]...]} đường, tứ giác (kéo từng đỉnh)
 *       nền: fc, fa   viền: lc, la, lw, ls ('s' liền, 'd' đứt)   q: đầu nhọn ô lời thoại, tính theo bề rộng, cao của khung
 *   blur {x, y, w, h, r, v: 0..100}    luôn nằm dưới các nét khác
 * paint() dùng chung cho màn hình và ảnh lưu; attach() lo thao tác tay và khung công cụ. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, PI = Math.PI;
  function FT() { return SH.pdfEditor && SH.pdfEditor.fonts; }
  function rot(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  /* ---------- hình khối ---------- */
  function star(n, inr) { var o = []; for (var i = 0; i < n * 2; i++) { var a = -PI / 2 + i * PI / n, r = i % 2 ? inr : 1; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return fill1(o); }
  function gon(n) { var o = []; for (var i = 0; i < n; i++) { var a = -PI / 2 + i * 2 * PI / n; o.push([Math.cos(a), Math.sin(a)]); } return fill1(o); }
  function fill1(o) { // giãn cho vừa khung -0,5..0,5
    var xs = o.map(function (p) { return p[0]; }), ys = o.map(function (p) { return p[1]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    return o.map(function (p) { return [(p[0] - x0) / (x1 - x0) - 0.5, (p[1] - y0) / (y1 - y0) - 0.5]; });
  }
  var POLY = {
    rect: [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], tri: [[0, -.5], [.5, .5], [-.5, .5]], rtri: [[-.5, -.5], [.5, .5], [-.5, .5]], dia: [[0, -.5], [.5, 0], [0, .5], [-.5, 0]],
    para: [[-.25, -.5], [.5, -.5], [.25, .5], [-.5, .5]], trap: [[-.25, -.5], [.25, -.5], [.5, .5], [-.5, .5]], pent: gon(5), hex: [[-.25, -.5], [.25, -.5], [.5, 0], [.25, .5], [-.25, .5], [-.5, 0]],
    st3: star(3, .24), st4: star(4, .38), st5: star(5, .4), st6: star(6, .56), blk: [[-.5, -.22], [.08, -.22], [.08, -.5], [.5, 0], [.08, .5], [.08, .22], [-.5, .22]]
  };
  // đường và tứ giác: các đỉnh trong khung -0,5..0,5 lúc mới vẽ, sau đó kéo từng đỉnh
  var PTS = { line: [[-.5, 0], [.5, 0]], arr: [[-.5, 0], [.5, 0]], arr2: [[-.5, 0], [.5, 0]], zig: [[-.5, .3], [-.17, -.3], [.17, .3], [.5, -.3]], elb: [[-.5, -.4], [0, -.4], [0, .4], [.5, .4]], quad: [[-.42, -.4], [.5, -.5], [.36, .5], [-.5, .34]] };
  var KINDS = ['line', 'arr', 'arr2', 'zig', 'elb', 'rect', 'rr', 'oval', 'tri', 'rtri', 'quad', 'dia', 'para', 'trap', 'pent', 'hex', 'st3', 'st4', 'st5', 'st6', 'bub', 'obub', 'heart', 'cloud', 'blk'];
  function isOpen(k) { return !!PTS[k] && k !== 'quad'; }
  function trace(g, o) { // vẽ đường bao, gốc ở tâm khối
    var w = o.w, h = o.h, k = o.k, i, P;
    g.beginPath();
    if (o.pts) { o.pts.forEach(function (p, j) { if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); if (k === 'quad') g.closePath(); return; }
    if ((P = POLY[k])) { P.forEach(function (p, j) { if (j) g.lineTo(p[0] * w, p[1] * h); else g.moveTo(p[0] * w, p[1] * h); }); g.closePath(); return; }
    if (k === 'oval') { g.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * PI); return; }
    if (k === 'heart') { g.moveTo(0, h * .5); g.bezierCurveTo(-w * .2, h * .3, -w * .5, h * .08, -w * .5, -h * .18); g.bezierCurveTo(-w * .5, -h * .58, -w * .08, -h * .62, 0, -h * .26); g.bezierCurveTo(w * .08, -h * .62, w * .5, -h * .58, w * .5, -h * .18); g.bezierCurveTo(w * .5, h * .08, w * .2, h * .3, 0, h * .5); g.closePath(); return; }
    if (k === 'cloud') { P = [[-.3, .42], [-.48, .1], [-.3, -.24], [0, -.38], [.3, -.24], [.48, .1], [.3, .42]]; g.moveTo(P[0][0] * w, P[0][1] * h); for (i = 1; i < P.length; i++) { var a = P[i - 1], b = P[i], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; g.quadraticCurveTo(mx * 1.62 * w, (my - .06) * 1.62 * h, b[0] * w, b[1] * h); } g.closePath(); return; }
    var qx = o.q ? o.q[0] * w : 0, qy = o.q ? o.q[1] * h : 0;
    if (k === 'obub') {
      var t = Math.atan2(qy / h, qx / w), s = Math.hypot(qx / w * 2, qy / h * 2) > 1.03 ? .24 : 0;
      if (!s) { g.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * PI); return; }
      g.moveTo(qx, qy); g.ellipse(0, 0, w / 2, h / 2, 0, t + s, t - s + 2 * PI); g.closePath(); return;
    }
    var r = Math.min(w, h) * (k === 'bub' ? .2 : .18), X = w / 2, Y = h / 2, bw = Math.min(w, h) * .17, sd = -1, c = 0;       // rr, bub: chữ nhật bo góc, ô lời thoại mở miệng ở cạnh gần đầu nhọn
    if (k === 'bub' && (Math.abs(qx) > X || Math.abs(qy) > Y)) { if (Math.abs(qy) / h >= Math.abs(qx) / w) { sd = qy < 0 ? 0 : 2; bw = Math.min(bw, X - r); c = clamp(qx * .6, -X + r + bw, X - r - bw); } else { sd = qx > 0 ? 1 : 3; bw = Math.min(bw, Y - r); c = clamp(qy * .6, -Y + r + bw, Y - r - bw); } }
    g.moveTo(-X + r, -Y); if (sd === 0) { g.lineTo(c - bw, -Y); g.lineTo(qx, qy); g.lineTo(c + bw, -Y); } g.arcTo(X, -Y, X, Y, r);
    if (sd === 1) { g.lineTo(X, c - bw); g.lineTo(qx, qy); g.lineTo(X, c + bw); } g.arcTo(X, Y, -X, Y, r);
    if (sd === 2) { g.lineTo(c + bw, Y); g.lineTo(qx, qy); g.lineTo(c - bw, Y); } g.arcTo(-X, Y, -X, -Y, r);
    if (sd === 3) { g.lineTo(-X, c + bw); g.lineTo(qx, qy); g.lineTo(-X, c - bw); } g.arcTo(-X, -Y, X, -Y, r); g.closePath();
  }
  function head(g, a, b, lw) { // mũi tên tại b, hướng từ a
    var t = Math.atan2(b[1] - a[1], b[0] - a[0]), L = lw * 3.6; g.beginPath(); g.moveTo(b[0] + Math.cos(t) * lw * .8, b[1] + Math.sin(t) * lw * .8);
    [.5, -.5].forEach(function (s) { g.lineTo(b[0] - Math.cos(t + s) * L, b[1] - Math.sin(t + s) * L); }); g.closePath(); g.fill();
  }
  function shape(g, o) {
    g.save(); if (!o.pts) { g.translate(o.x, o.y); g.rotate(o.r || 0); } g.lineJoin = 'round';
    if (o.fc && !isOpen(o.k)) { trace(g, o); g.globalAlpha = o.fa; g.fillStyle = o.fc; g.fill(); }
    if (o.lc) {
      var P = o.pts, a = P, n = P && P.length, lw = o.lw; g.globalAlpha = 1; g.strokeStyle = g.fillStyle = o.lc; g.lineWidth = lw; g.globalAlpha = o.la;
      if (o.k === 'arr' || o.k === 'arr2') { var cut = function (p, q) { var d = dist(p, q), m = Math.min(lw * 2, d * .5) / (d || 1); return [q[0] + (p[0] - q[0]) * m, q[1] + (p[1] - q[1]) * m]; }; a = P.slice(); a[n - 1] = cut(P[n - 2], P[n - 1]); if (o.k === 'arr2') a[0] = cut(P[1], P[0]); }   // thân dừng trước đầu mũi tên
      if (o.ls === 'd') { g.setLineDash([lw * 2.6, lw * 2]); g.lineCap = 'butt'; } else g.lineCap = o.k === 'arr' || o.k === 'arr2' ? 'butt' : 'round';
      trace(g, a === P ? o : { k: o.k, pts: a }); g.stroke(); g.setLineDash([]);
      if (a !== P) { head(g, P[n - 2], P[n - 1], lw); if (o.k === 'arr2') head(g, P[1], P[0], lw); }
    }
    g.restore();
  }

  /* ---------- chữ ---------- */
  function font(o) { return (o.i ? 'italic ' : '') + (o.b ? '700 ' : '400 ') + o.size + 'px ' + (FT() ? FT().stack(o) : 'Arial,sans-serif'); }
  var mg = null;
  function tdim(o) { mg = mg || cv(4, 4).getContext('2d'); mg.font = font(o); var L = (o.s || ' ').split('\n'), w = 0; L.forEach(function (s) { w = Math.max(w, mg.measureText(s || ' ').width); }); return { w: Math.max(w, o.size * .6) + o.size * .3, h: L.length * o.size * 1.25 + o.size * .1, L: L }; }
  function text(g, o) {
    var d = tdim(o); g.save(); g.translate(o.x, o.y); g.rotate(o.r || 0); g.font = font(o); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.c;
    d.L.forEach(function (s, i) { var y = (i - (d.L.length - 1) / 2) * o.size * 1.25; g.fillText(s, 0, y); if (o.u && s) { var w = g.measureText(s).width; g.fillRect(-w / 2, y + o.size * .42, w, Math.max(1, o.size * .06)); } });
    g.restore();
  }
  function stroke(g, o) {
    var p = o.p, i; g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = o.c; g.lineWidth = o.w; if (o.t === 'hl') { g.globalCompositeOperation = 'multiply'; g.globalAlpha = o.a; g.lineCap = 'butt'; }
    g.beginPath(); g.moveTo(p[0][0], p[0][1]); if (p.length === 1) g.lineTo(p[0][0] + .01, p[0][1]); else { for (i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); g.lineTo(p[i][0], p[i][1]); }
    g.stroke(); g.restore();
  }

  /* ---------- làm mờ ----------
   * Lấy phần ảnh dưới khung ra (kèm lề để mép không bị viền tối), thu nhỏ dần, làm mờ Gauss trên bản nhỏ rồi phóng lại.
   * Không dùng ctx.filter vì Safari không có. */
  function gauss(d, w, h, s) {
    var R = Math.ceil(s * 2.6), K = [], i, x, y, z, t = new Float32Array(w * h * 4), o = new Float32Array(w * h * 4), sum = 0; for (i = -R; i <= R; i++) { K.push(Math.exp(-i * i / (2 * s * s))); sum += K[i + R]; }
    for (i = 0; i < w * h; i++) { var a = d[i * 4 + 3] / 255; o[i * 4] = d[i * 4] * a; o[i * 4 + 1] = d[i * 4 + 1] * a; o[i * 4 + 2] = d[i * 4 + 2] * a; o[i * 4 + 3] = a; }
    function pass(A, B, dx) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var r = 0, g = 0, b = 0, al = 0; for (i = -R; i <= R; i++) { z = ((dx ? y : clamp(y + i, 0, h - 1)) * w + (dx ? clamp(x + i, 0, w - 1) : x)) * 4; var k = K[i + R]; r += A[z] * k; g += A[z + 1] * k; b += A[z + 2] * k; al += A[z + 3] * k; } z = (y * w + x) * 4; B[z] = r / sum; B[z + 1] = g / sum; B[z + 2] = b / sum; B[z + 3] = al / sum; } }
    pass(o, t, true); pass(t, o, false);
    for (i = 0; i < w * h; i++) { var q = o[i * 4 + 3]; if (q > .001) { d[i * 4] = o[i * 4] / q; d[i * 4 + 1] = o[i * 4 + 1] / q; d[i * 4 + 2] = o[i * 4 + 2] / q; } d[i * 4 + 3] = q > .02 ? 255 : 0; }
  }
  function patch(o, ph) {
    var s = Math.max(.6, Math.pow(o.v / 100, 1.35) * ph.M * .04), q = Math.max(1, s / 2.5), n = 0; while (q / Math.pow(2, n) > 1.99) n++;
    var pad = Math.ceil(s / q * 2.6) + 1, w = Math.ceil(o.w / q) + pad * 2, h = Math.ceil(o.h / q) + pad * 2, m = Math.pow(2, n), c = cv(w * m, h * m), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.translate(c.width / 2, c.height / 2); g.scale(m / q, m / q); g.rotate(-(o.r || 0)); g.translate(-o.x, -o.y); ph.draw(g);
    for (; m > 1; m /= 2) { var c2 = cv(c.width / 2, c.height / 2); g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
    var im = g.getImageData(0, 0, w, h); gauss(im.data, w, h, s / q); g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(im, 0, 0);
    return { c: c, pw: w * q, ph: h * q };
  }
  var memo = {};
  function blur(g, o, ph) {
    if (!o.v) return; var k = ph.key + JSON.stringify(o), p = memo[k]; if (!p) { var ks = Object.keys(memo); if (ks.length > 14) memo = {}; p = memo[k] = patch(o, ph); }
    g.save(); g.translate(o.x, o.y); g.rotate(o.r || 0); g.beginPath(); g.rect(-o.w / 2, -o.h / 2, o.w, o.h); g.clip(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(p.c, -p.pw / 2, -p.ph / 2, p.pw, p.ph); g.restore();
  }
  // v = khung nhìn {cx, cy, hp, ang}; ph = ảnh nền {key, M: cạnh dài, draw(g) vẽ ảnh theo toạ độ ảnh}
  function paint(g, list, W, H, v, ph) {
    if (!list.length) return; var k = H / v.hp; g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.rotate(-v.ang); g.translate(-v.cx, -v.cy);
    list.forEach(function (o) { if (o.t === 'blur') blur(g, o, ph); });
    list.forEach(function (o) { if (o.t === 'sh') shape(g, o); else if (o.t === 'txt') text(g, o); else if (o.t !== 'blur') stroke(g, o); });
    g.restore();
  }

  /* ---------- khung công cụ và thao tác tay ---------- */
  var COL = ['#FFFFFF', '#111111', '#E3261C', '#1FA24A', '#1F6FEB', '#FFC91F', '#8E44D6'], HLC = ['#FFE24A', '#A8F0B4', '#9FD8FF', '#FFB3D1', '#FFC58A'];
  var MEM = { pen: { c: '#E3261C', s: 25 }, hl: { c: '#FFE24A', s: 45, a: 75 }, txt: { c: '#E3261C', f: '', b: true }, sh: { k: 'rect', fc: '', fa: 1, lc: '#E3261C', la: 1, lw: 30, ls: 's' }, blur: { v: 60 } };
  var IC = {
    pen: '<path d="M3 20c3-1 4-6 7-6s1 5 4 5 3-3 7-3"/><path d="m13 9 5.500-5.500a1.800 1.800 0 0 1 2.600 2.600l-5.600 5.400-3.500 1z"/>',
    hl: '<path d="m9 11-5 5v3h5l4-4"/><path d="m21 10-5.500 5.500-7-7L14 3z"/><path d="M3 22h18" stroke-width="3"/>', txt: '<path d="M4 7V4h16v3M12 4v16M9 20h6"/>',
    sh: '<rect x="3" y="10" width="11" height="11" rx="2"/><path d="M8.500 6.500a5.700 5.700 0 1 1 9 7.300"/>',
    blur: '<path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/><path d="M9 9v.01M12 9v.01M15 9v.01M9 12v.01M12 12v.01M15 12v.01M9 15v.01M12 15v.01M15 15v.01" stroke-width="2.600"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  var pics = {};
  function icon(k, on) { // hình nhỏ của một khối, vẽ bằng đúng đường bao sẽ đặt lên ảnh
    var key = k + on; if (pics[key]) return pics[key]; var c = cv(66, 60), g = c.getContext('2d'), o = { t: 'sh', k: k, x: 33, y: 30, w: 42, h: 40, r: 0, lc: on ? '#DA251D' : '#2A3350', la: 1, lw: 4.500, ls: 's' };
    if (k === 'rr' || k === 'rect' || k === 'para' || k === 'trap' || k === 'cloud' || k === 'blk') o.h = 32; if (/bub$/.test(k)) { o.h = 28; o.y = 25; o.q = [-.32, .95]; } if (PTS[k]) o.pts = PTS[k].map(function (p) { return [33 + p[0] * 42, 30 + p[1] * 40]; });
    shape(g, o); return pics[key] = c.toDataURL();
  }
  function names() { return { line: T('Đường thẳng', 'Line', '直線'), arr: T('Mũi tên', 'Arrow', '矢印'), arr2: T('Mũi tên hai đầu', 'Double arrow', '両方向矢印'), zig: T('Đường gấp khúc', 'Polyline', '折れ線'), elb: T('Đường vuông góc', 'Elbow connector', '直角の線'), rect: T('Hình vuông', 'Square', '正方形'), rr: T('Vuông bo góc', 'Rounded rectangle', '角丸四角形'), oval: T('Hình tròn', 'Circle', '円'), tri: T('Tam giác', 'Triangle', '三角形'), rtri: T('Tam giác vuông', 'Right triangle', '直角三角形'), quad: T('Tứ giác', 'Quadrilateral', '四角形'), dia: T('Hình thoi', 'Diamond', 'ひし形'), para: T('Hình bình hành', 'Parallelogram', '平行四辺形'), trap: T('Hình thang', 'Trapezoid', '台形'), pent: T('Ngũ giác', 'Pentagon', '五角形'), hex: T('Lục giác', 'Hexagon', '六角形'), st3: T('Sao 3 cánh', '3-point star', '星3'), st4: T('Sao 4 cánh', '4-point star', '星4'), st5: T('Sao 5 cánh', '5-point star', '星5'), st6: T('Sao 6 cánh', '6-point star', '星6'), bub: T('Ô lời thoại', 'Speech bubble', '吹き出し'), obub: T('Ô lời thoại tròn', 'Round speech bubble', '丸い吹き出し'), heart: T('Trái tim', 'Heart', 'ハート'), cloud: T('Đám mây', 'Cloud', '雲'), blk: T('Mũi tên khối', 'Block arrow', '右矢印') }; }

  // h: {S, stage, panel, view(), size() cạnh dài của ảnh, draw(), commit(), lay()}
  function attach(h) {
    var S = h.S, tool = 'pen', part = 'l', sel = -1, act = null, list = function () { return S.nt; };
    function K() { return h.stage.clientHeight / h.view().hp; }
    function n2s(p) { var V = h.view(), d = rot([p[0] - V.cx, p[1] - V.cy], -V.ang), k = K(); return [d[0] * k + h.stage.clientWidth / 2, d[1] * k + h.stage.clientHeight / 2]; }
    function s2n(p) { var V = h.view(), k = K(), d = rot([(p[0] - h.stage.clientWidth / 2) / k, (p[1] - h.stage.clientHeight / 2) / k], V.ang); return [d[0] + V.cx, d[1] + V.cy]; }
    function xy(e) { var r = h.stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function cur() { return list()[sel] || null; }
    function put(ch, i) { i = i == null ? sel : i; S.nt = list().map(function (o, j) { return j === i ? Object.assign({}, o, ch) : o; }); }
    function box(o) { if (o.t === 'txt') { var d = tdim(o); return { w: d.w, h: d.h }; } return o; }
    function lwOf(v) { return h.size() * (.0012 + v / 100 * .016); }
    function corners(o) { var b = box(o); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) { var d = rot([s[0] * b.w / 2, s[1] * b.h / 2], o.r || 0); return n2s([o.x + d[0], o.y + d[1]]); }); }
    function knobs(o) { // các núm của mục đang chọn, theo toạ độ màn hình
      var W = h.stage.clientWidth, H = h.stage.clientHeight, L = [], inn = function (p, m) { return [clamp(p[0], m, W - m), clamp(p[1], m, H - m)]; };
      if (o.pts) {
        o.pts.forEach(function (p, i) { L.push({ k: 'v', i: i, p: n2s(p) }); });
        var top = L.reduce(function (a, b) { return b.p[1] < a.p[1] ? b : a; }).p; L.push({ k: 'x', p: inn([top[0], top[1] - 34], 18) }); return L;
      }
      var C = corners(o), m = [(C[0][0] + C[2][0]) / 2, (C[0][1] + C[2][1]) / 2], out = function (c, d) { var l = dist(c, m) || 1; return [c[0] + (c[0] - m[0]) / l * d, c[1] + (c[1] - m[1]) / l * d]; };
      C.forEach(function (c, i) { L.push({ k: 'c', i: i, p: c }); });
      if (o.q) { var d = rot([o.q[0] * o.w, o.q[1] * o.h], o.r || 0); L.push({ k: 'q', p: n2s([o.x + d[0], o.y + d[1]]) }); }
      L.push({ k: 'x', p: inn(out(C[0], 30), 18) }, { k: 'r', p: inn(out(C[1], 30), 18) }); return L;
    }
    function overlay(g) {
      var o = cur(); if (!o || tool === 'pen' || tool === 'hl') return; var L = knobs(o), C = o.pts ? null : corners(o);
      g.save(); g.lineWidth = 1.500; if (C) { [['rgba(20,14,18,.55)', 3.200], ['#fff', 1.500]].forEach(function (s) { g.strokeStyle = s[0]; g.lineWidth = s[1]; g.beginPath(); C.forEach(function (c, i) { if (i) g.lineTo(c[0], c[1]); else g.moveTo(c[0], c[1]); }); g.closePath(); g.stroke(); }); }
      L.forEach(function (n) {
        var x = n.p[0], y = n.p[1], big = n.k === 'x' || n.k === 'r'; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 5; g.beginPath(); g.arc(x, y, big ? 13 : 8.500, 0, 2 * PI); g.fillStyle = n.k === 'q' ? '#FFC21A' : '#fff'; g.fill(); g.shadowBlur = 0; g.shadowColor = 'transparent';
        g.strokeStyle = '#DA251D'; g.lineWidth = 2; g.lineCap = 'round';
        if (n.k === 'x') { g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke(); }
        else if (n.k === 'r') { g.beginPath(); g.arc(x, y, 5.500, -PI * .35, PI * 1.25); g.stroke(); var ex = x + 5.500 * Math.cos(-PI * .35), ey = y + 5.500 * Math.sin(-PI * .35); g.beginPath(); g.moveTo(ex - 4, ey - .5); g.lineTo(ex + .4, ey); g.lineTo(ex + .6, ey - 4.400); g.stroke(); }
        else g.stroke();
      });
      g.restore();
    }
    function seg(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return dist(p, [a[0] + dx * t, a[1] + dy * t]); }
    function inside(o, s) {
      if (o.pts) { var P = o.pts.map(n2s), n = P.length, c = false, i, j, m = 1e9; for (i = 0; i < n - (o.k === 'quad' ? 0 : 1); i++) m = Math.min(m, seg(s, P[i], P[(i + 1) % n])); if (o.k === 'quad') for (i = 0, j = n - 1; i < n; j = i++) if ((P[i][1] > s[1]) !== (P[j][1] > s[1]) && s[0] < (P[j][0] - P[i][0]) * (s[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c || m < 16; }
      var q = s2n(s), b = box(o), d = rot([q[0] - o.x, q[1] - o.y], -(o.r || 0)), e = 8 / K(); return Math.abs(d[0]) < b.w / 2 + e && Math.abs(d[1]) < b.h / 2 + e;
    }
    function hit(s, own) { var l = list(); for (var i = l.length - 1; i >= 0; i--) if (/^(txt|sh|blur)$/.test(l[i].t) && (l[i].t === tool) === own && inside(l[i], s)) return i; return -1; }

    /* thêm mục mới: a, b là hai góc theo màn hình */
    function make(kind, a, b) {
      var V = h.view(), k = K(), p = s2n(a), q = s2n(b), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], w = Math.max(14, Math.abs(b[0] - a[0])) / k, hh = Math.max(14, Math.abs(b[1] - a[1])) / k, M = MEM.sh, o;
      if (kind === 'blur') return { t: 'blur', x: m[0], y: m[1], w: w, h: hh, r: V.ang, v: MEM.blur.v };
      o = { t: 'sh', k: M.k, fc: M.fc, fa: M.fa, lc: M.lc || (isOpen(M.k) || !M.fc ? '#E3261C' : ''), la: M.la, lw: lwOf(M.lw), ls: M.ls };
      if (PTS[M.k]) { if (PTS[M.k].length === 2) o.pts = [p, q]; else o.pts = PTS[M.k].map(function (z) { return s2n([(a[0] + b[0]) / 2 + z[0] * Math.abs(b[0] - a[0]), (a[1] + b[1]) / 2 + z[1] * Math.abs(b[1] - a[1])]); }); return o; }
      o.x = m[0]; o.y = m[1]; o.w = w; o.h = hh; o.r = V.ang; if (/bub$/.test(M.k)) o.q = [-.3, .85]; return o;
    }
    function insert(kind) { // bấm vào một hình: đặt ngay giữa phần ảnh đang thấy
      var W = h.stage.clientWidth, H = h.stage.clientHeight, z = Math.min(W, H) * .34, n = list().length % 4 * 12, x = W / 2 + n, y = H / 2 + n, r = kind === 'sh' && /^(line|arr2?|rr|bub|obub|cloud|zig|elb|blk|para|trap)$/.test(MEM.sh.k) ? .62 : 1, f = kind === 'sh' && /^(line|arr2?)$/.test(MEM.sh.k) ? 0 : 1;
      S.nt = list().concat([make(kind, [x - z / 2, y + z * r / 2 * (f ? -1 : .5)], [x + z / 2, y + (f ? z * r / 2 : -z * r / 4)])]); sel = list().length - 1; ui(); h.draw(); h.commit();
    }

    /* chạm và kéo (một ngón); hai ngón do màn Chỉnh ảnh lo: phóng to và dời ảnh */
    function down(e) {
      var s = xy(e), o = cur(), M = MEM[tool]; act = { s: s, was: S.nt, sel: sel };
      if (tool === 'pen' || tool === 'hl') { var w = tool === 'pen' ? h.size() * (.0015 + M.s / 100 * .018) : h.size() * (.008 + M.s / 100 * .05); act.k = 'ink'; S.nt = list().concat([Object.assign({ t: tool, c: M.c, w: w, p: [s2n(s)] }, tool === 'hl' ? { a: .25 + M.a / 100 * .75 } : {})]); return h.draw(); }
      if (o && o.t === tool) { var n = knobs(o).map(function (z) { return { z: z, d: dist(z.p, s) }; }).filter(function (z) { return z.d < 24; }).sort(function (a, b) { return a.d - b.d; })[0]; if (n) { act.k = n.z.k; act.i = n.z.i; act.o = o; act.off = [n.z.p[0] - s[0], n.z.p[1] - s[1]]; return; } }
      var i = o && o.t === tool && inside(o, s) ? sel : hit(s, true);
      if (i >= 0) { if (i !== sel) { sel = i; load(cur()); ui(); } act.k = 'm'; act.o = cur(); return h.draw(); }
      act.k = tool === 'txt' ? 'tap' : 'new';
    }
    function move(e) {
      var a = act; if (!a) return; var s = xy(e), o = a.o, q, p; if (!a.on && a.k !== 'ink') { if (dist(s, a.s) < 6) return; a.on = true; }
      if (a.k === 'ink') {
        var l = list(), n = l[l.length - 1], P = n.p; q = s2n(s); if (dist(q, P[P.length - 1]) * K() < 1.500) return;
        if (n.t === 'hl' && !a.free) { if (Math.abs(s[1] - a.s[1]) < Math.max(10, Math.abs(s[0] - a.s[0]) * .18)) P = [P[0], s2n([s[0], a.s[1]])]; else { a.free = true; P = [P[0], q]; } } else P = P.concat([q]);   // tô ngang thì vệt tự thẳng
        S.nt = l.slice(0, -1).concat([Object.assign({}, n, { p: P })]); return h.draw();
      }
      if (a.k === 'new') { S.nt = a.was.concat([make(tool, a.s, s)]); sel = list().length - 1; return h.draw(); }
      if (a.k === 'm') { q = s2n(s); p = s2n(a.s); var dx = q[0] - p[0], dy = q[1] - p[1]; put(o.pts ? { pts: o.pts.map(function (z) { return [z[0] + dx, z[1] + dy]; }) } : { x: o.x + dx, y: o.y + dy }); return h.draw(); }
      if (a.k === 'x' || a.k === 'tap') return;
      q = s2n([s[0] + a.off[0], s[1] + a.off[1]]);
      if (a.k === 'v') { put({ pts: o.pts.map(function (z, i) { return i === a.i ? q : z; }) }); return h.draw(); }
      if (a.k === 'q') { p = rot([q[0] - o.x, q[1] - o.y], -(o.r || 0)); put({ q: [p[0] / o.w, p[1] / o.h] }); return h.draw(); }
      if (a.k === 'r') {
        var V = h.view(), c = n2s([o.x, o.y]), t = (o.r || 0) + Math.atan2(s[1] - c[1], s[0] - c[0]) - Math.atan2(a.s[1] - c[1], a.s[0] - c[0]), z = Math.round((t - V.ang) / (PI / 4)) * PI / 4 + V.ang; put({ r: Math.abs(t - z) < .07 ? z : t }); return h.draw();
      }
      if (o.t === 'txt') { var c2 = n2s([o.x, o.y]); put({ size: clamp(o.size * dist(s, c2) / (dist(a.s, c2) || 1), h.size() * .008, h.size() * .4) }); return h.draw(); }
      var sx = a.i === 1 || a.i === 2 ? 1 : -1, sy = a.i > 1 ? 1 : -1, r = o.r || 0, f = rot([-sx * o.w / 2, -sy * o.h / 2], r), F = [o.x + f[0], o.y + f[1]], v = rot([q[0] - F[0], q[1] - F[1]], -r), mn = 16 / K(), w2 = Math.max(mn, v[0] * sx), h2 = Math.max(mn, v[1] * sy), ce = rot([sx * w2 / 2, sy * h2 / 2], r);   // góc đối diện đứng yên
      put({ w: w2, h: h2, x: F[0] + ce[0], y: F[1] + ce[1] }); h.draw();
    }
    function up(e) {
      var a = act; act = null; if (!a) return;
      if (a.k === 'x' && !a.on) { S.nt = list().filter(function (o, i) { return i !== sel; }); sel = -1; ui(); }
      else if ((a.k === 'new' || a.k === 'tap') && !a.on) { var i = hit(xy(e), false); if (i >= 0) { tool = list()[i].t; sel = i; load(cur()); ui(); h.lay(); } else if (sel >= 0) { sel = -1; ui(); } }
      else if (a.k === 'new') ui();
      else if (a.k === 'ink') { var l = list(), n = l[l.length - 1]; if (n.t === 'hl' && n.p.length < 2) S.nt = a.was; }
      h.draw(); h.commit();
    }
    function cancel() { if (!act) return; S.nt = act.was; sel = act.sel; act = null; h.draw(); }

    /* khung công cụ */
    function load(o) { // chọn một mục: thanh màu, độ dày hiện đúng của mục đó
      if (!o) return; if (o.t === 'txt') Object.assign(MEM.txt, { c: o.c, f: o.f, b: o.b, i: o.i, u: o.u }); if (o.t === 'blur') MEM.blur.v = o.v;
      if (o.t === 'sh') Object.assign(MEM.sh, { k: o.k, fc: o.fc, fa: o.fa, lc: o.lc, la: o.la, ls: o.ls, lw: clamp(Math.round((o.lw / h.size() - .0012) / .016 * 100), 0, 100) });
    }
    function sl(k, v, cap) { return '<label class="phn-sl">' + (cap ? '<b>' + cap + '</b>' : '') + '<span class="pt-slr"><input type="range" class="pt-sl-red" min="0" max="100" data-n="' + k + '" value="' + v + '"' + (cap ? ' aria-label="' + cap + '"' : '') + '></span><em>' + v + '</em></label>'; }
    function dots(L, c, none) { return '<div class="phn-c">' + (none ? '<button class="no' + (c ? '' : ' on') + '" data-c="" aria-label="' + none + '"></button>' : '') + L.map(function (x) { return '<button data-c="' + x + '" style="--c:' + x + '"' + (x === c ? ' class="on"' : '') + ' aria-label="' + x + '"></button>'; }).join('') + '</div>'; }
    function two(k, L, v) { return '<div class="pt-md" data-g="' + k + '">' + L.map(function (x) { return '<button data-v="' + x[0] + '"' + (x[0] === v ? ' class="on"' : '') + ' aria-label="' + (x[2] || x[1]) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
    function html() {
      var M = MEM[tool], b = '', nm = names(), op = isOpen(MEM.sh.k);
      if (tool === 'pen') b = dots(COL, M.c) + sl('s', M.s, T('Nét', 'Size', 'サイズ'));
      if (tool === 'hl') b = dots(HLC, M.c) + '<div class="phn-2">' + sl('s', M.s, T('Nét', 'Size', 'サイズ')) + sl('a', M.a, T('Đậm', 'Strength', '濃さ')) + '</div>';
      if (tool === 'txt') b = '<textarea class="phn-in" rows="1" autocomplete="off" placeholder="' + T('Nhập chữ', 'Type text', '文字を入力') + '"></textarea><div class="phn-r"><button class="pe-fnt" data-a="font"><span></span><i>▾</i></button>' + ['b', 'i', 'u'].map(function (k) { return '<button class="pe-fb' + (k === 'i' ? ' pe-fi' : k === 'u' ? ' pe-fu' : '') + (M[k] ? ' on' : '') + '" data-f1="' + k + '">' + k.toUpperCase() + '</button>'; }).join('') + '</div>' + dots(COL, M.c);
      if (tool === 'sh') {
        var ln = part === 'l' || op;
        b = '<div class="phn-k">' + KINDS.map(function (k) { return '<button data-s1="' + k + '"' + (k === M.k ? ' class="on"' : '') + ' aria-label="' + nm[k] + '"><img alt="" src="' + icon(k, k === M.k) + '"></button>'; }).join('') + '</div>' +
          '<div class="phn-r">' + (op ? '' : two('part', [['f', T('Nền', 'Fill', '塗りつぶし')], ['l', T('Viền', 'Outline', '枠線')]], part)) + dots(COL, ln ? M.lc : M.fc, op ? '' : ln ? T('Bỏ viền', 'No outline', '枠線なし') : T('Bỏ nền', 'No fill', '塗りつぶしなし')) + '</div>' +
          (ln ? '<div class="phn-r' + (M.lc || op ? '' : ' off') + '">' + two('ls', [['s', '<i class="phn-ln"></i>', T('Nét liền', 'Solid', '実線')], ['d', '<i class="phn-ln d"></i>', T('Nét đứt', 'Dashed', '破線')]], M.ls) + sl('lw', M.lw, T('Dày', 'Weight', '太さ')) + sl('la', Math.round((1 - M.la) * 100), T('Độ trong suốt', 'Transparency', '透明度')) + '</div>' : '<div class="phn-r' + (M.fc ? '' : ' off') + '">' + sl('fa', Math.round((1 - M.fa) * 100), T('Độ trong suốt', 'Transparency', '透明度')) + '</div>');
      }
      if (tool === 'blur') b = '<div class="phn-r">' + sl('v', M.v, T('Độ mờ', 'Blur', 'ぼかし')) + '<button class="phn-add" data-a="add" aria-label="' + T('Thêm vùng mờ', 'Add blur area', 'ぼかしの範囲を追加') + '">' + svg('plus') + '</button></div>';
      return '<div class="pt-fx phn-t">' + [['pen', T('Viết tay', 'Draw', '手描き')], ['hl', T('Tô sáng', 'Highlight', 'マーカー')], ['txt', T('Thêm chữ', 'Text', '文字')], ['sh', T('Vẽ khối', 'Shapes', '図形')], ['blur', T('Làm mờ', 'Blur', 'ぼかし')]].map(function (t) { return '<button data-nt="' + t[0] + '"' + (t[0] === tool ? ' class="on"' : '') + '><i>' + svg(t[0]) + '</i>' + t[1] + '</button>'; }).join('') + '</div>' + b;
    }
    function set(ch) { // đổi kiểu: nhớ cho lần sau, và áp vào mục đang chọn
      Object.assign(MEM[tool], ch); var o = cur(); if (!o || o.t !== tool) return; var c = Object.assign({}, ch); if (c.lw != null) c.lw = lwOf(c.lw); delete c.s; delete c.a; put(c); if (tool === 'txt') fonts(); h.draw();
    }
    function fonts() { var F = FT(); if (!F) return; list().forEach(function (o) { if (o.t === 'txt') F.load(o).then(h.draw).catch(function () { }); }); }
    function ui() { if (!h.on()) return; var k = h.panel.querySelector('.phn-k'), x = k ? k.scrollLeft : -1; h.panel.innerHTML = html(); k = h.panel.querySelector('.phn-k'); if (k) { if (x >= 0) k.scrollLeft = x; var on = k.querySelector('.on'); if (on && (on.offsetLeft - k.offsetLeft < k.scrollLeft || on.offsetLeft - k.offsetLeft + on.offsetWidth > k.scrollLeft + k.clientWidth)) k.scrollLeft = on.offsetLeft - k.offsetLeft - k.clientWidth / 2; } wire(); }
    function wire() {
      var P = h.panel, all = function (q, f) { P.querySelectorAll(q).forEach(f); }, F = FT();
      all('[data-nt]', function (b) { b.onclick = function () { var t = b.dataset.nt; if (t === tool) return; tool = t; if (cur() && cur().t !== t) sel = -1; ui(); if (t === 'blur' && !list().some(function (o) { return o.t === 'blur'; })) insert('blur'); h.lay(); }; });
      all('[data-c]', function (b) { b.onclick = function () { var c = b.dataset.c, M = MEM.sh; if (tool !== 'sh') set({ c: c }); else if (part === 'l' || isOpen(M.k)) set({ lc: c, fc: !c && !M.fc && !isOpen(M.k) ? '#FFC91F' : M.fc }); else set({ fc: c, lc: !c && !M.lc ? '#E3261C' : M.lc }); ui(); h.commit(); }; });   // luôn còn nền hoặc viền để thấy khối
      all('[data-g] button', function (b) { b.onclick = function () { var g = b.parentNode.dataset.g; if (g === 'part') part = b.dataset.v; else set({ ls: b.dataset.v }); ui(); h.commit(); }; });
      all('[data-s1]', function (b) { b.onclick = function () { MEM.sh.k = b.dataset.s1; if (isOpen(MEM.sh.k) && !MEM.sh.lc) MEM.sh.lc = '#E3261C'; insert('sh'); }; });
      all('[data-n]', function (r) { r.oninput = function () { var k = r.dataset.n, ch = {}; ch[k] = k === 'la' || k === 'fa' ? 1 - r.value / 100 : +r.value; set(ch); r.closest('.phn-sl').querySelector('em').textContent = r.value; }; r.onchange = function () { h.commit(); }; });
      all('[data-f1]', function (b) { b.onclick = function () { var ch = {}; ch[b.dataset.f1] = !MEM.txt[b.dataset.f1]; set(ch); b.classList.toggle('on', ch[b.dataset.f1]); h.commit(); }; });
      var ad = P.querySelector('[data-a=add]'); if (ad) ad.onclick = function () { insert('blur'); };
      var inp = P.querySelector('.phn-in'); if (!inp) return; var M = MEM.txt, fb = P.querySelector('[data-a=font]'); if (!M.f && F) M.f = F.def();
      if (F) { fb.firstChild.textContent = F.label(M.f); fb.firstChild.style.fontFamily = F.stack({ f: M.f }); fb.onclick = function () { F.pick(M.f, function (id) { set({ f: id }); ui(); h.commit(); }); }; }
      var fit = function () { inp.rows = Math.min(3, inp.value.split('\n').length); }; inp.value = cur() && cur().t === 'txt' ? cur().s : ''; fit();
      inp.oninput = function () {
        fit(); var o = cur(); if (o && o.t === 'txt') put({ s: inp.value });
        else if (inp.value) { var p = s2n([h.stage.clientWidth / 2, h.stage.clientHeight * .42]); S.nt = list().concat([{ t: 'txt', s: inp.value, x: p[0], y: p[1], r: h.view().ang, size: Math.min(h.size() * .06, 34 / K()), c: M.c, f: M.f, b: !!M.b, i: !!M.i, u: !!M.u }]); sel = list().length - 1; }
        fonts(); h.draw();
      };
      inp.onblur = function () { if (list().some(function (o) { return o.t === 'txt' && !o.s.trim(); })) { S.nt = list().filter(function (o) { return o.t !== 'txt' || o.s.trim(); }); sel = -1; h.draw(); } h.commit(); };
    }
    return { ui: ui, down: down, move: move, up: up, cancel: cancel, overlay: overlay, reset: function () { sel = -1; act = null; if (h.on()) ui(); }, leave: function () { sel = -1; act = null; }, del: function () { if (!cur()) return false; S.nt = list().filter(function (o, i) { return i !== sel; }); sel = -1; ui(); h.draw(); h.commit(); return true; }, fonts: fonts };
  }
  SH.photoNotes = { paint: paint, attach: attach, KINDS: KINDS };
})();
