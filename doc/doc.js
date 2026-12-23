/* SalesHub — quét tài liệu ra PDF (Kevin 23/12/2026).
 * Chụp một hoặc nhiều tờ liên tiếp, app tự tìm 4 góc giấy. Góc bị gập (dập ghim) thì kéo dài hai cạnh giấy
 * còn thẳng cho tới khi gặp nhau để nội suy góc thứ tư, rồi căng phẳng và làm đẹp (cân bằng trắng, khử bóng, tăng tương phản).
 * Chọn trang → đặt tên → A4 / A3 / Theo ảnh → "Kín trang" hoặc "Trên giấy trắng" (xếp, xoay, phóng to ảnh tự do) → PDF → chia sẻ.
 * Mọi xử lý chạy trên máy, ảnh không gửi đi đâu. PDF lưu trong SalesHub.docs (10 file gần nhất). */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var esc = function (s) { return SH.esc(s); };
  var MAXPX = 2400, OPT_KEY = 'saleshub.docOpts';
  var root = null, stream = null, pages = [], relay = null, cap = null, comp = null;

  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function stopCam() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
  function close() {
    stopCam(); if (root) { root.remove(); root = null; } pages.forEach(function (p) { p.gone = true; }); pages = []; comp = null; relay = null; document.body.style.overflow = '';
    var c = cap; cap = null; if (c && c.resolve) c.resolve([]);
  }
  document.addEventListener('sh:rotate', function () { if (root && relay) relay(); });
  function page(title, body, foot, back, cls, right) {
    if (!root) {
      root = el('<div class="sc-ov dc-ov"></div>'); document.body.appendChild(root); document.body.style.overflow = 'hidden';
      ['selectstart', 'contextmenu'].forEach(function (k) { root.addEventListener(k, function (e) { if (!/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) e.preventDefault(); }); });
    }
    relay = null;
    root.className = 'sc-ov dc-ov' + (cls ? ' ' + cls : '');
    root.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="Back">' + (back ? '‹' : '✕') + '</button><b>' + esc(title) + '</b><span class="dc-hr">' + (right || '') + '</span></div><div class="sc-bd">' + body + '</div>' + (foot ? '<div class="sc-ft">' + foot + '</div>' : '');
    root.querySelector('.sc-x').onclick = back || ask;
    return root;
  }
  // Đóng khi còn trang chưa xuất: hỏi trước
  function ask() {
    if (!pages.length || cap) return close();
    var s = SH.sheet('<h2>' + T('Bỏ ' + pages.length + ' trang đã chụp?', 'Discard ' + pages.length + ' scanned pages?', pages.length + 'ページを破棄しますか？') + '</h2><div class="dc-two"><button class="sc-ghost" data-close>' + T('Ở lại', 'Stay', '戻る') + '</button><button class="btnp btn3d" data-a="x">' + T('Bỏ', 'Discard', '破棄') + '</button></div>');
    s.querySelector('[data-a=x]').onclick = function () { s.close(); close(); };
  }
  function scaled(img, w, h, max) {
    var k = Math.min(1, (max || MAXPX) / Math.max(w, h)), c = cv(w * k, h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }

  /* =====================================================================
   * 1. Tìm 4 góc tờ giấy, nội suy góc bị gập
   * Thu nhỏ ảnh → tách vùng sáng (giấy) bằng ngưỡng Otsu → lấy vùng lớn nhất → bao lồi → rút gọn thành đa giác.
   * 4 cạnh dài nhất là 4 mép giấy; mép bị gập chỉ để lại một cạnh chéo ngắn và bị bỏ qua.
   * Mỗi mép được khớp lại bằng các điểm biên thật, góc = giao điểm hai mép kề nhau.
   * Hai mép được chọn không liền nhau trên đa giác nghĩa là góc giữa chúng đã mất: đánh dấu là góc nội suy.
   * ===================================================================== */
  function grayOf(c, size) {
    var k = Math.min(1, size / Math.max(c.width, c.height)), s = cv(c.width * k, c.height * k), g = s.getContext('2d');
    g.drawImage(c, 0, 0, s.width, s.height);
    var d = g.getImageData(0, 0, s.width, s.height).data, n = s.width * s.height, y = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) y[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return { y: y, w: s.width, h: s.height, k: s.width / c.width };
  }
  function otsu(y) {
    var h = new Array(256).fill(0), n = y.length, i; for (i = 0; i < n; i++) h[y[i]]++;
    var sum = 0; for (i = 0; i < 256; i++) sum += i * h[i];
    var sb = 0, wb = 0, best = 0, t = 128;
    for (i = 0; i < 256; i++) { wb += h[i]; if (!wb) continue; var wf = n - wb; if (!wf) break; sb += i * h[i]; var mb = sb / wb, mf = (sum - sb) / wf, v = wb * wf * (mb - mf) * (mb - mf); if (v > best) { best = v; t = i; } }
    return t;
  }
  function blob(G, thr) {
    var w = G.w, h = G.h, n = w * h, m = new Uint8Array(n), lab = new Int32Array(n), st = new Int32Array(n), i;
    for (i = 0; i < n; i++) m[i] = G.y[i] > thr ? 1 : 0;
    var best = 0, bestL = 0, L = 0;
    for (i = 0; i < n; i++) {
      if (!m[i] || lab[i]) continue;
      L++; var sp = 0, cnt = 0; st[sp++] = i; lab[i] = L;
      while (sp) {
        var p = st[--sp], x = p % w; cnt++;
        if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = L; st[sp++] = p - 1; }
        if (x < w - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = L; st[sp++] = p + 1; }
        if (p >= w && m[p - w] && !lab[p - w]) { lab[p - w] = L; st[sp++] = p - w; }
        if (p < n - w && m[p + w] && !lab[p + w]) { lab[p + w] = L; st[sp++] = p + w; }
      }
      if (cnt > best) { best = cnt; bestL = L; }
    }
    if (best < n * 0.08) return null;
    // lấp lỗ (chữ, hình) theo từng hàng để biên chỉ còn mép ngoài
    var pts = [];
    for (var yy = 0; yy < h; yy++) {
      var a = -1, b = -1;
      for (var xx = 0; xx < w; xx++) if (lab[yy * w + xx] === bestL) { if (a < 0) a = xx; b = xx; }
      if (a >= 0) { pts.push([a, yy]); if (b !== a) pts.push([b, yy]); }
    }
    for (var x2 = 0; x2 < w; x2++) {
      var t0 = -1, t1 = -1;
      for (var y2 = 0; y2 < h; y2++) if (lab[y2 * w + x2] === bestL) { if (t0 < 0) t0 = y2; t1 = y2; }
      if (t0 >= 0) { pts.push([x2, t0]); if (t1 !== t0) pts.push([x2, t1]); }
    }
    return { pts: pts, area: best };
  }
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  function hull(p) {
    p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  function segDist(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function dp(pts, eps) {
    if (pts.length < 3) return pts;
    var a = pts[0], b = pts[pts.length - 1], md = 0, mi = 0;
    for (var i = 1; i < pts.length - 1; i++) { var d = segDist(pts[i], a, b); if (d > md) { md = d; mi = i; } }
    if (md <= eps) return [a, b];
    var l = dp(pts.slice(0, mi + 1), eps), r = dp(pts.slice(mi), eps);
    return l.slice(0, -1).concat(r);
  }
  function simplify(h, eps) {
    // tách vòng kín tại hai điểm xa nhau nhất (xấp xỉ) rồi rút gọn từng nửa
    var i0 = 0, i1 = 0, lo = Infinity, hi = -Infinity;
    h.forEach(function (p, i) { var s = p[0] + p[1]; if (s < lo) { lo = s; i0 = i; } if (s > hi) { hi = s; i1 = i; } });
    if (i0 === i1) return h;
    var a = i0 < i1 ? h.slice(i0, i1 + 1) : h.slice(i0).concat(h.slice(0, i1 + 1));
    var b = i1 < i0 ? h.slice(i1, i0 + 1) : h.slice(i1).concat(h.slice(0, i0 + 1));
    return dp(a, eps).slice(0, -1).concat(dp(b, eps).slice(0, -1));
  }
  function fitLine(pts, a, b) {
    // các điểm biên nằm sát đoạn a-b → đường thẳng khớp nhất (trục chính); thiếu điểm thì dùng chính đoạn a-b
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, tol = Math.max(1.5, L * 0.02);
    var sel = pts.filter(function (p) { var t = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy; return t > -0.05 * L && t < 1.05 * L && Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux) < tol; });
    if (sel.length < 6) return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: [ux, uy] };
    var mx = 0, my = 0; sel.forEach(function (p) { mx += p[0]; my += p[1]; }); mx /= sel.length; my /= sel.length;
    var sxx = 0, sxy = 0, syy = 0; sel.forEach(function (p) { var x = p[0] - mx, y = p[1] - my; sxx += x * x; sxy += x * y; syy += y * y; });
    var th = 0.5 * Math.atan2(2 * sxy, sxx - syy), d = [Math.cos(th), Math.sin(th)];
    if (d[0] * ux + d[1] * uy < 0) d = [-d[0], -d[1]];
    return { p: [mx, my], d: d };
  }
  function meet(l1, l2) {
    var den = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0]; if (Math.abs(den) < 1e-6) return null;
    var t = ((l2.p[0] - l1.p[0]) * l2.d[1] - (l2.p[1] - l1.p[1]) * l2.d[0]) / den;
    return [l1.p[0] + t * l1.d[0], l1.p[1] + t * l1.d[1]];
  }
  function area(q) { var a = 0; for (var i = 0; i < q.length; i++) { var j = (i + 1) % q.length; a += q[i][0] * q[j][1] - q[j][0] * q[i][1]; } return Math.abs(a) / 2; }
  function convex(q) { var s = 0; for (var i = 0; i < 4; i++) { var c = cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4]); if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; }
  // Xếp góc theo thứ tự trên-trái, trên-phải, dưới-phải, dưới-trái (giữ đánh dấu góc nội suy đi theo)
  function orderQ(q, inf) {
    var cx = 0, cy = 0; q.forEach(function (p) { cx += p[0] / 4; cy += p[1] / 4; });
    var idx = [0, 1, 2, 3].sort(function (a, b) { return Math.atan2(q[a][1] - cy, q[a][0] - cx) - Math.atan2(q[b][1] - cy, q[b][0] - cx); });
    var s = 0; idx.forEach(function (v, i) { if (q[v][0] + q[v][1] < q[idx[s]][0] + q[idx[s]][1]) s = i; });
    idx = idx.slice(s).concat(idx.slice(0, s));
    return { pts: idx.map(function (i) { return q[i]; }), inf: idx.map(function (i) { return inf.indexOf(i) >= 0; }) };
  }
  function detectDoc(c, size) {
    var G = grayOf(c, size || 360), B = blob(G, otsu(G.y)); if (!B) return null;
    var h = hull(B.pts); if (h.length < 4) return null;
    var per = 0; for (var i = 0; i < h.length; i++) per += Math.hypot(h[(i + 1) % h.length][0] - h[i][0], h[(i + 1) % h.length][1] - h[i][1]);
    var poly = simplify(h, per * 0.012); if (poly.length < 4) return null;
    var n = poly.length, len = poly.map(function (p, i) { var q = poly[(i + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    var pick = len.map(function (l, i) { return i; }).sort(function (a, b) { return len[b] - len[a]; }).slice(0, 4).sort(function (a, b) { return a - b; });
    if (Math.min.apply(null, pick.map(function (i) { return len[i]; })) < per * 0.06) return null;
    var lines = pick.map(function (i) { return fitLine(B.pts, poly[i], poly[(i + 1) % n]); });
    var q = [], inf = [];
    for (var k = 0; k < 4; k++) {
      var p = meet(lines[k], lines[(k + 1) % 4]); if (!p) return null;
      q.push(p);
      var gap = (pick[(k + 1) % 4] - pick[k] + n) % n; if (gap > 1) inf.push(k);
    }
    if (!convex(q)) return null;
    var W = G.w, H = G.h;
    if (q.some(function (p) { return p[0] < -0.3 * W || p[0] > 1.3 * W || p[1] < -0.3 * H || p[1] > 1.3 * H; })) return null;
    var a = area(q); if (a < B.area * 0.85 || a > B.area * 1.6) return null;
    var o = orderQ(q, inf);
    return { pts: o.pts.map(function (p) { return [p[0] / G.k, p[1] / G.k]; }), inf: o.inf };
  }
  function fullPts(c) { return [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]]; }
  function find(c) {
    var r = detectDoc(c, 420);
    if (r) return Promise.resolve(r);
    var v = SH.vision;
    return (v && v.corners ? v.corners(c, 3000) : Promise.resolve(null)).then(function (p) { return p ? { pts: p, inf: [false, false, false, false] } : null; }).catch(function () { return null; });
  }

  /* =====================================================================
   * 2. Căng phẳng + làm đẹp
   * ===================================================================== */
  function solve(A, b) {
    var n = b.length, i, j, r;
    for (i = 0; i < n; i++) {
      var m = i; for (r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
      var t = A[i]; A[i] = A[m]; A[m] = t; var u = b[i]; b[i] = b[m]; b[m] = u;
      if (Math.abs(A[i][i]) < 1e-9) return null;
      for (r = i + 1; r < n; r++) { var f = A[r][i] / A[i][i]; for (j = i; j < n; j++) A[r][j] -= f * A[i][j]; b[r] -= f * b[i]; }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) { var s = b[i]; for (j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
    return x;
  }
  var A4 = Math.SQRT2;
  function warp(src, p, max) {
    var d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var W = Math.max(d(p[0], p[1]), d(p[3], p[2])), H = Math.max(d(p[0], p[3]), d(p[1], p[2]));
    if (W < 20 || H < 20) return null;
    var r = H / W; // gần đúng tỉ lệ A4 thì làm tròn về đúng A4
    if (Math.abs(r / A4 - 1) < 0.07) H = W * A4; else if (Math.abs(r * A4 - 1) < 0.07) H = W / A4;
    var k = Math.min(1, (max || MAXPX) / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    var dst = [[0, 0], [W, 0], [W, H], [0, H]], A = [], B = [];
    for (var i = 0; i < 4; i++) {
      var x = dst[i][0], y = dst[i][1], X = p[i][0], Y = p[i][1];
      A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); B.push(X);
      A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); B.push(Y);
    }
    var hm = solve(A, B); if (!hm) return null;
    var sw = src.width, sh = src.height, s = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    var out = cv(W, H), g = out.getContext('2d'), im = g.createImageData(W, H), o = im.data, q = 0;
    for (var v = 0; v < H; v++) for (var u = 0; u < W; u++, q += 4) {
      var z = hm[6] * u + hm[7] * v + 1, fx = (hm[0] * u + hm[1] * v + hm[2]) / z, fy = (hm[3] * u + hm[4] * v + hm[5]) / z;
      if (fx < 0 || fy < 0 || fx > sw - 1.001 || fy > sh - 1.001) { o[q] = o[q + 1] = o[q + 2] = 255; o[q + 3] = 255; continue; } // góc nội suy nằm ngoài ảnh: tô trắng
      var x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, a = (y0 * sw + x0) * 4, b2 = a + sw * 4;
      for (var c = 0; c < 3; c++) o[q + c] = (s[a + c] * (1 - ax) + s[a + 4 + c] * ax) * (1 - ay) + (s[b2 + c] * (1 - ax) + s[b2 + 4 + c] * ax) * ay;
      o[q + 3] = 255;
    }
    g.putImageData(im, 0, 0); return out;
  }
  function rotC(c, k) {
    k = ((k % 4) + 4) % 4; if (!k) return c;
    var o = k % 2 ? cv(c.height, c.width) : cv(c.width, c.height), g = o.getContext('2d');
    g.translate(o.width / 2, o.height / 2); g.rotate(k * Math.PI / 2); g.drawImage(c, -c.width / 2, -c.height / 2); return o;
  }
  /* Nền giấy ước lượng ở ảnh nhỏ (lấy điểm sáng nhất quanh mỗi ô để bỏ chữ, rồi làm mịn), phóng lại cỡ thật.
   * Chia từng điểm cho nền: khử bóng tay/điện thoại và ám vàng (cân bằng trắng), sau đó kéo giãn độ tương phản. */
  function background(c) {
    var w = Math.max(8, Math.round(c.width / 16)), h = Math.max(8, Math.round(c.height / 16)), s = cv(w, h), g = s.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h);
    var im = g.getImageData(0, 0, w, h), d = im.data;
    for (var pass = 0; pass < 3; pass++) {
      var src = new Uint8ClampedArray(d);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        for (var ch = 0; ch < 3; ch++) {
          var m = 0;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            var xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            var v = src[(yy * w + xx) * 4 + ch]; if (v > m) m = v;
          }
          d[i + ch] = m;
        }
      }
    }
    g.putImageData(im, 0, 0);
    var b = cv(c.width, c.height), bg = b.getContext('2d'); bg.imageSmoothingQuality = 'high';
    var m2 = cv(w, h), mg = m2.getContext('2d'); mg.filter = 'blur(1.5px)'; mg.drawImage(s, 0, 0); // Safari bỏ qua filter: vẫn dùng được
    bg.drawImage(m2, 0, 0, c.width, c.height);
    return bg.getImageData(0, 0, c.width, c.height).data;
  }
  var LOOKS = ['auto', 'color', 'gray', 'bw'];
  function lookName(k) { return { auto: T('Tự động', 'Auto', '自動'), color: T('Màu gốc', 'Original', '元の色'), gray: T('Xám', 'Gray', 'グレー'), bw: T('Đen trắng', 'B&W', '白黒') }[k]; }
  function beautify(c, mode) {
    if (mode === 'color') return c;
    var o = cv(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0);
    var im = g.getImageData(0, 0, o.width, o.height), d = im.data, bg = background(c), n = d.length, i;
    var hist = new Uint32Array(256);
    for (i = 0; i < n; i += 4) {
      for (var ch = 0; ch < 3; ch++) { var b = bg[i + ch] || 1, v = d[i + ch] * 255 / b; d[i + ch] = v > 255 ? 255 : v; }
      hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
    }
    // điểm đen: 1% tối nhất (giới hạn để trang trắng tinh không bị đen hoá)
    var cum = 0, tot = n / 4, lo = 0; for (i = 0; i < 256; i++) { cum += hist[i]; if (cum > tot * 0.01) { lo = i; break; } }
    lo = Math.min(lo, 110); var hi = 238, span = hi - lo, lut = new Uint8ClampedArray(256);
    for (i = 0; i < 256; i++) { var t = (i - lo) / span; t = t < 0 ? 0 : t > 1 ? 1 : t; lut[i] = Math.round(255 * Math.pow(t, 1.25)); }
    for (i = 0; i < n; i += 4) {
      var r = lut[d[i] | 0], gg = lut[d[i + 1] | 0], bb = lut[d[i + 2] | 0], l = (r * 77 + gg * 150 + bb * 29) >> 8;
      if (mode === 'auto') { d[i] = l + (r - l) * 1.2; d[i + 1] = l + (gg - l) * 1.2; d[i + 2] = l + (bb - l) * 1.2; }
      else if (mode === 'gray') { d[i] = d[i + 1] = d[i + 2] = l; }
      else { var w = l > 165 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = w; }
    }
    g.putImageData(im, 0, 0); return o;
  }
  // Trang đã căng phẳng + làm đẹp (lưu sẵn, chỉ tính lại khi đổi góc/kiểu/xoay)
  /* Góc nội suy: phần tam giác bị gập để lộ mặt bàn. Loang từ góc vào các điểm tối hơn hẳn nền giấy rồi tô trắng. */
  function patch(c, inf) {
    if (!inf || !inf.some(Boolean)) return c;
    var W = c.width, H = c.height, g = c.getContext('2d'), im = g.getImageData(0, 0, W, H), d = im.data, n = W * H, y = new Uint8Array(n), i;
    for (i = 0; i < n; i++) y[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    var hs = new Uint32Array(256); for (i = 0; i < n; i += 7) hs[y[i]]++;
    var tot = 0, half = 0, med = 255; for (i = 0; i < 256; i++) tot += hs[i]; for (i = 255; i >= 0; i--) { half += hs[i]; if (half > tot * 0.35) { med = i; break; } }
    var thr = med * 0.78, R = Math.min(W, H) * 0.35, seen = new Uint8Array(n), st = new Int32Array(n);
    [[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]].forEach(function (c0, k) {
      if (!inf[k]) return;
      var sp = 0, s0 = c0[1] * W + c0[0]; if (y[s0] >= thr) return;
      st[sp++] = s0; seen[s0] = 1;
      while (sp) {
        var q = st[--sp], x = q % W, yy = (q - x) / W;
        d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = med;
        [q - 1, q + 1, q - W, q + W].forEach(function (r, j) {
          if (r < 0 || r >= n || seen[r] || (j === 0 && x === 0) || (j === 1 && x === W - 1)) return;
          var rx = r % W, ry = (r - rx) / W; if (Math.hypot(rx - c0[0], ry - c0[1]) > R || y[r] >= thr) return;
          seen[r] = 1; st[sp++] = r;
        });
        void yy;
      }
    });
    g.putImageData(im, 0, 0); return c;
  }
  /* Tài liệu dài: mỗi ảnh lớn chiếm khoảng 17 MB khi mở, iPhone hết bộ nhớ sẽ cho ra trang trắng.
   * Vì vậy trang chỉ giữ ảnh gốc và ảnh thành phẩm ở dạng JPEG nén, khi cần mới mở ra rồi giải phóng ngay. */
  function free(c) { if (c) c.width = c.height = 0; }
  function pack(c) { return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res(b); else rej(new Error('jpeg')); }, 'image/jpeg', 0.92); }); }
  function unpack(b, max) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(b), img = new Image();
      img.onload = function () { var c = scaled(img, img.naturalWidth, img.naturalHeight, max); URL.revokeObjectURL(u); res(c); };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('image')); };
      img.src = u;
    });
  }
  function srcOf(p) { return p.src ? Promise.resolve(p.src) : p.srcB ? unpack(p.srcB) : p.wait.then(function () { return p.srcB ? unpack(p.srcB) : p.src || Promise.reject(new Error('image')); }); }
  // Căng phẳng + làm đẹp một trang, giữ kết quả dạng JPEG (p.outB) và ảnh nhỏ (p.thumb)
  function make(p) {
    if (p.outB) return Promise.resolve();
    if (p.job) return p.job;
    var ver = p.ver, job = p.wait.then(function () { return srcOf(p); }).then(function (src) {
      return later(function () {
        var w = warp(src, p.pts || fullPts(src)) || src, out = rotC(patch(beautify(w, p.look), p.inf), p.rot);
        if (src !== p.src && src !== out) free(src);
        return out;
      });
    }).then(function (out) {
      var t = scaled(out, out.width, out.height, 360), w = out.width, h = out.height;
      return pack(out).then(function (b) { if (out !== p.src) free(out); if (p.ver === ver) { p.outB = b; p.thumb = t; p.w = w; p.h = h; } });
    });
    p.job = job;
    function end() { if (p.job === job) p.job = null; }
    job.then(end, end);
    return job.then(function () { return p.ver === ver ? undefined : make(p); });
  }
  function dirty(p) { p.ver++; p.outB = null; p.thumb = null; p.job = null; }
  function newPage() { return { src: null, srcB: null, pts: null, inf: [false, false, false, false], look: 'auto', rot: 0, outB: null, ver: 0, ready: false }; }
  function locate(p) {
    return find(p.src).then(function (r) { if (r) { p.pts = r.pts; p.inf = r.inf; } return pack(p.src); }).then(function (b) {
      p.srcB = b; p.ready = true; if (!p.hold) free(p.src); p.src = null;
    });
  }
  function addPage(src) {
    var p = newPage(); p.src = src; p.time = Date.now(); p.mini = scaled(src, src.width, src.height, 360);
    pages.push(p); p.wait = locate(p);
    return p;
  }
  // Ảnh trong Album: mở lần lượt từng ảnh, không mở cùng lúc cả loạt
  var line = Promise.resolve();
  function addFile(f, meta) {
    var p = newPage(); p.time = meta.time; p.num = meta.num; pages.push(p);
    p.wait = line = line.then(function () {
      if (p.gone) return;
      return unpack(f).then(function (c) { p.src = c; p.mini = scaled(c, c.width, c.height, 360); if (p.onmini) p.onmini(); return locate(p); })
        .catch(function () { p.bad = true; });
    });
    return p;
  }
  function dropBad() {
    var bad = pages.filter(function (p) { return p.bad; }); if (!bad.length) return;
    pages = pages.filter(function (p) { return !p.bad; });
    SH.toast(T('Không mở được ' + bad.length + ' ảnh', 'Cannot open ' + bad.length + ' photos', bad.length + '枚の画像を開けません'));
  }

  /* Thứ tự ảnh: iPhone không cho app biết thứ tự bấm chọn trong Album, nên lấy giờ chụp ghi trong ảnh (EXIF),
   * không có thì lấy số trong tên file (IMG_1234). */
  function exifTime(buf) {
    var v = new DataView(buf), n = v.byteLength, o = 2;
    if (n < 4 || v.getUint16(0) !== 0xFFD8) return 0;
    while (o + 10 < n) {
      var mk = v.getUint16(o), len = v.getUint16(o + 2);
      if ((mk >> 8) !== 0xFF || mk === 0xFFDA) return 0;
      if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) break;
      o += 2 + len;
    }
    var b = o + 10; if (b + 8 > n) return 0;
    var le = v.getUint16(b) === 0x4949, u16 = function (x) { return v.getUint16(x, le); }, u32 = function (x) { return v.getUint32(x, le); };
    function tag(ifd, id) { var c = u16(ifd); for (var i = 0; i < c; i++) { var e = ifd + 2 + i * 12; if (u16(e) === id) return e; } return 0; }
    function str(e) { var c = u32(e + 4), a = c > 4 ? b + u32(e + 8) : e + 8, t = ''; for (var i = 0; i < c; i++) { var ch = v.getUint8(a + i); if (!ch) break; t += String.fromCharCode(ch); } return t; }
    var x = tag(b + u32(b + 4), 0x8769); if (!x) return 0;
    var ex = b + u32(x + 8), d = tag(ex, 0x9003), sub = tag(ex, 0x9291); if (!d) return 0;
    var m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(str(d)); if (!m) return 0;
    return new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() + (sub ? Math.round(parseFloat('0.' + (str(sub).trim() || '0')) * 1000) || 0 : 0);
  }
  function metaOf(f) {
    var m = /(\d{3,})\D*$/.exec((f.name || '').replace(/\.\w+$/, '')), num = m ? +m[1] : null;
    return f.slice(0, 262144).arrayBuffer().then(function (b) { return exifTime(b); }).catch(function () { return 0; })
      .then(function (t) { return { f: f, time: t, num: num }; });
  }
  function basis(list) {
    if (list.length < 2) return '';
    if (list.every(function (p) { return p.time; })) return 'time';
    var seen = {}; return list.every(function (p) { if (p.num == null || seen[p.num]) return false; return (seen[p.num] = true); }) ? 'num' : '';
  }
  function sorted(list) {
    var k = basis(list); if (!k) return list.slice();
    return list.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) { return a.p[k] - b.p[k] || (a.p.num || 0) - (b.p.num || 0) || a.i - b.i; }).map(function (x) { return x.p; });
  }

  /* =====================================================================
   * 3. Camera: chụp liên tiếp, viền xanh khi thấy tờ giấy, tự chụp khi máy đứng yên
   * ===================================================================== */
  function open() { close(); pages = []; if (SH.vision) SH.vision.preload(); camera(); }
  function camera() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return pickLib();
    var autoOn = (SH.jget(OPT_KEY) || {}).auto !== false, sub = cap && cap.direct;
    page(T('Quét tài liệu', 'Scan documents', '書類スキャン'),
      '<div class="sc-cam"><video playsinline muted autoplay></video><canvas class="sc-ovl"></canvas><div class="sc-flash"></div>' +
      '<button class="dc-auto' + (autoOn ? ' on' : '') + '" data-a="auto"><i></i>' + T('Tự chụp', 'Auto', '自動撮影') + '</button></div>',
      (cap ? '' : '<div class="dc-modes"><button data-a="card">' + T('Danh thiếp', 'Cards', '名刺') + '</button><button class="on">' + T('Tài liệu', 'Documents', '書類') + '</button></div>') +
      '<div class="sc-camrow"><button class="sc-ghost" data-a="lib">🖼 ' + T('Album', 'Album', 'アルバム') + '</button>' +
      '<button class="sc-shut" data-a="shut" aria-label="Chụp"><i></i></button>' +
      '<button class="sc-ghost sc-done" data-a="done"><span class="sc-stack"></span>' + T('Xong', 'Done', '完了') + ' <b>0</b></button></div>',
      function () { if (pages.length && !sub) grid(); else if (cap) back(); else close(); }, 'dark');
    var v = root.querySelector('video'), ov = root.querySelector('.sc-ovl'), wrap = root.querySelector('.sc-cam');
    var done = root.querySelector('[data-a=done]'), mine = root, timer = 0, small = null, hist = [], armed = true, picking = false;
    function count() {
      done.disabled = !pages.length; done.querySelector('b').textContent = pages.length;
      var st = done.querySelector('.sc-stack'); st.innerHTML = ''; var last = pages[pages.length - 1]; if (!last) return;
      if (last.mini) st.appendChild(scaled(last.mini, last.mini.width, last.mini.height, 60));
    }
    count();
    var card = root.querySelector('[data-a=card]');
    if (card) card.onclick = function () { close(); if (SH.scan) SH.scan.open(); };
    root.querySelector('[data-a=auto]').onclick = function (e) {
      autoOn = !autoOn; e.currentTarget.classList.toggle('on', autoOn);
      var o = SH.jget(OPT_KEY) || {}; o.auto = autoOn; SH.jset(OPT_KEY, o);
    };
    root.querySelector('[data-a=lib]').onclick = function () { picking = true; pickLib(false, function () { picking = false; }); };
    root.addEventListener('pointerdown', function (e) { if (!e.target.closest('[data-a=lib]')) picking = false; });
    done.onclick = function () { clearInterval(timer); if (!pages.length) return; stopCam(); if (sub) finishDirect(); else grid(); };
    function attach(s) { v.srcObject = s; var pr = v.play(); if (pr && pr.catch) pr.catch(function () { }); timer = setInterval(live, 280); }
    if (stream && stream.active) attach(stream);
    else navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } } }).then(function (s) {
      stream = s; if (root === mine && root.contains(v)) attach(s); else stopCam();
    }).catch(function () { clearInterval(timer); if (root === mine) pickLib(true); });
    function box() { var W = wrap.clientWidth, H = wrap.clientHeight, k = Math.min(W / v.videoWidth, H / v.videoHeight); return { k: k, x: (W - v.videoWidth * k) / 2, y: (H - v.videoHeight * k) / 2, W: W, H: H }; }
    function live() {
      if (!root || !root.contains(v)) return clearInterval(timer);
      if (!v.videoWidth || picking) return;
      var b = box(), dpr = window.devicePixelRatio || 1;
      if (ov.width !== Math.round(b.W * dpr) || ov.height !== Math.round(b.H * dpr)) { ov.width = Math.round(b.W * dpr); ov.height = Math.round(b.H * dpr); ov.style.width = b.W + 'px'; ov.style.height = b.H + 'px'; }
      var g = ov.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, b.W, b.H);
      small = scaled(v, v.videoWidth, v.videoHeight, 240);
      var r = detectDoc(small, 240), q = small.width / v.videoWidth;
      if (!r) { hist = []; armed = true; return; }
      quad(g, r.pts.map(function (p) { return [b.x + p[0] / q * b.k, b.y + p[1] / q * b.k]; }), r.inf);
      // tự chụp: 4 góc gần như đứng yên trong ~1 giây
      hist.push(r.pts); if (hist.length > 4) hist.shift();
      var diag = Math.hypot(small.width, small.height), still = hist.length === 4 && hist[0].every(function (p, i) { return Math.hypot(p[0] - hist[3][i][0], p[1] - hist[3][i][1]) < diag * 0.012; });
      if (!still) { if (hist.length === 4 && !hist[0].every(function (p, i) { return Math.hypot(p[0] - hist[3][i][0], p[1] - hist[3][i][1]) < diag * 0.05; })) armed = true; return; }
      if (autoOn && armed) { armed = false; hist = []; shoot(); }
    }
    function shoot() {
      if (!v.videoWidth) return;
      addPage(scaled(v, v.videoWidth, v.videoHeight));
      var f = root.querySelector('.sc-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
      if (navigator.vibrate) navigator.vibrate(30);
      count();
    }
    root.querySelector('[data-a=shut]').onclick = function () { armed = false; hist = []; shoot(); };
  }
  function quad(g, p, inf) {
    var i;
    g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); p.forEach(function (pt, n) { if (n) g.lineTo(pt[0], pt[1]); else g.moveTo(pt[0], pt[1]); }); g.closePath();
    g.fillStyle = 'rgba(46,204,113,.13)'; g.fill();
    for (i = 0; i < 4; i++) {
      var a = p[i], b = p[(i + 1) % 4], dash = inf[i] || inf[(i + 1) % 4];
      g.setLineDash(dash ? [8, 6] : []); g.strokeStyle = dash ? '#FFB020' : '#2ECC71';
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    g.setLineDash([]);
    for (i = 0; i < 4; i++) {
      g.beginPath(); g.arc(p[i][0], p[i][1], inf[i] ? 9 : 5, 0, Math.PI * 2);
      if (inf[i]) { g.setLineDash([4, 3]); g.strokeStyle = '#FFB020'; g.stroke(); g.setLineDash([]); } else { g.fillStyle = '#2ECC71'; g.fill(); }
    }
  }
  function pickLib(denied, onCancel, onPick) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.style.display = 'none'; document.body.appendChild(i);
    if (denied) SH.toast(T('Chưa mở được camera trong app, chọn ảnh có sẵn', 'Camera unavailable, choose photos', 'カメラが使えません。写真を選んでください'));
    function none() {
      i.remove(); if (onCancel) onCancel();
      // không còn camera để quay lại (máy không cho mở camera): về màn trước
      if (denied) { if (pages.length && !(cap && cap.direct)) grid(); else if (cap) back(); else close(); }
    }
    i.addEventListener('cancel', none);
    i.onchange = function () {
      var fs = Array.prototype.slice.call(i.files || []); if (!fs.length) return none();
      i.remove(); if (onPick) onPick();
      busy(true);
      Promise.all(fs.map(metaOf)).then(function (ms) {
        busy(false);
        var had = pages.length;
        sorted(ms).forEach(function (m) { addFile(m.f, m); });
        if (cap && cap.direct) finishDirect(); else if (fs.length > 1) order(had); else grid();
      });
    };
    i.click();
  }
  // Tạo PDF từ ảnh trong Album, không cần mở camera
  function fromAlbum(onPick) { pages = []; if (SH.vision) SH.vision.preload(); pickLib(false, null, onPick); }
  function ready() { return Promise.all(pages.map(function (p) { return p.wait; })); }
  function busy(on) {
    var b = root && root.querySelector('.dc-busy');
    if (on && root && !b) root.appendChild(el('<div class="dc-busy"><div class="sc-spin"></div></div>'));
    if (!on && b) b.remove();
  }
  // Xử lý trong lúc rảnh để màn hình không đứng
  function later(f) { return new Promise(function (res) { setTimeout(function () { res(f()); }, 20); }); }
  function each(list, f) { var out = [], q = Promise.resolve(); list.forEach(function (x) { q = q.then(function () { return f(x); }).then(function (r) { out.push(r); }); }); return q.then(function () { return out; }); }
  // Ảnh thành phẩm dạng nén: load() mở ra khi ghi PDF; small = kèm ảnh nhỏ để xếp trên giấy trắng
  function finals(list, small) {
    return each(list.filter(function (p) { return !p.bad; }), function (p) {
      return make(p).then(function () {
        var b = p.outB, h = { width: p.w, height: p.h, load: function () { return unpack(b); } };
        return small ? unpack(b, 1100).then(function (c) { h.ds = c; return h; }) : h;
      });
    });
  }
  function canvases(list) { return each(list.filter(function (p) { return !p.bad; }), function (p) { return make(p).then(function () { return unpack(p.outB); }); }); }

  /* =====================================================================
   * Thứ tự trang: số hiện ngay trên ảnh, chạm ảnh theo thứ tự muốn xếp để đánh số 1, 2, 3...
   * ===================================================================== */
  // had = số trang đã có thứ tự từ trước; ảnh vừa chọn trong Album để trống, bấm ảnh nào ghi số ảnh đó
  function order(had) {
    stopCam();
    var show = pages.slice(), seq = pages.slice(0, had), k = basis(pages);
    page(T('Thứ tự trang', 'Page order', 'ページ順'),
      '<div class="dc-ob">' + '<button class="sc-ghost" data-a="time">' + (!k ? T('Đánh số hết', 'Number all', 'すべて番号付け') : k === 'time' ? T('Theo giờ chụp', 'By time', '撮影順') : T('Theo tên ảnh', 'By name', '名前順')) + '</button>' +
      '<button class="sc-ghost" data-a="rev">' + T('Đảo ngược', 'Reverse', '逆順') + '</button><button class="sc-ghost" data-a="clr">' + T('Đánh số lại', 'Renumber', '番号を付け直す') + '</button></div><div class="dc-run"></div><div class="dc-grid dc-og"></div>',
      '<button class="btnp btn3d" data-a="ok"></button>', function () { grid(); });
    var g = root.querySelector('.dc-og'), ok = root.querySelector('[data-a=ok]'), run = root.querySelector('.dc-run');
    // thanh số: bấm ảnh thứ mấy thì số đó sáng lên, bỏ một ảnh thì các số sau dồn lại
    run.innerHTML = show.map(function (p, i) { return '<button data-n="' + i + '">' + (i + 1) + '</button>'; }).join('');
    function lights() {
      var n = seq.length;
      Array.prototype.forEach.call(run.children, function (b, i) { b.className = i < n ? (i === n - 1 ? 'on now' : 'on') : ''; });
      var b = run.children[Math.max(0, n - 1)];
      run.scrollTo({ left: b.offsetLeft - (run.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
    }
    // chạm một số đang sáng: cuộn tới ảnh mang số đó
    run.onclick = function (e) {
      var b = e.target.closest('button'), p = b && seq[+b.dataset.n]; if (!p) return;
      var c = g.children[show.indexOf(p)]; c.scrollIntoView({ block: 'center', behavior: 'smooth' });
      c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit');
    };
    function nums() {
      show.forEach(function (p, i) {
        var c = g.children[i], n = seq.indexOf(p); c.classList.toggle('sel', n >= 0); c.querySelector('.dc-on').textContent = n >= 0 ? n + 1 : '';
      });
      lights();
      ok.disabled = !seq.length;
      ok.textContent = T('Xong', 'Done', '完了') + ' · ' + seq.length + (seq.length < show.length ? ' / ' + show.length : '') + ' ' + T('trang', 'pages', 'ページ');
    }
    function draw() {
      g.innerHTML = show.map(function (p, i) { return '<button class="dc-pg" data-i="' + i + '"><div class="dc-a4"></div><span class="dc-on"></span></button>'; }).join('');
      show.forEach(function (p, i) {
        var a = g.children[i].firstChild;
        function put() { var t = p.thumb || p.mini; if (!t) return; var c = cv(t.width, t.height); c.getContext('2d').drawImage(t, 0, 0); a.innerHTML = ''; a.appendChild(c); }
        put(); p.onmini = put;
      });
      nums();
    }
    draw();
    g.onclick = function (e) {
      var c = e.target.closest('.dc-pg'); if (!c) return; var p = show[+c.dataset.i], n = seq.indexOf(p);
      if (n >= 0) seq.splice(n, 1); else seq.push(p); nums();
    };
    root.querySelector('[data-a=time]').onclick = function () { show = sorted(show); seq = show.slice(); draw(); };
    root.querySelector('[data-a=rev]').onclick = function () { var rest = show.filter(function (p) { return seq.indexOf(p) < 0; }); if (seq.length) { seq.reverse(); show = seq.concat(rest); } else show.reverse(); draw(); };
    root.querySelector('[data-a=clr]').onclick = function () { seq = []; nums(); };
    // ảnh chưa đánh số: để cuối, không chọn (không mất ảnh)
    ok.onclick = function () {
      var rest = show.filter(function (p) { return seq.indexOf(p) < 0; });
      seq.forEach(function (p) { p.sel = true; }); rest.forEach(function (p) { p.sel = false; });
      pages = seq.concat(rest); grid();
    };
  }

  /* =====================================================================
   * 4. Lưới trang: chọn, đổi thứ tự (giữ rồi kéo), chạm ảnh để chỉnh góc
   * ===================================================================== */
  function grid() {
    stopCam(); dropBad();
    if (!pages.length) return cap ? back() : close();
    pages.forEach(function (p) { if (p.sel === undefined) p.sel = true; });
    var nSel = function () { return pages.filter(function (p) { return p.sel; }).length; };
    var allOn = nSel() === pages.length;
    page(T('Tài liệu', 'Document', '書類') + ' · ' + pages.length + ' ' + T('trang', pages.length > 1 ? 'pages' : 'page', 'ページ'),
      '<div class="dc-top2">' + (pages.length > 1 ? '<button class="sc-ghost" data-a="ord">1·2·3 ' + T('Sắp thứ tự', 'Set order', '順番を変更') + '</button>' : '') + '<div class="dc-cnt"></div></div><div class="dc-grid"></div>',
      '<button class="btnp btn3d" data-a="pdf"></button>', ask, '',
      '<button class="dc-all" data-a="all">' + (allOn ? T('Bỏ chọn', 'Clear', '解除') : T('Chọn tất cả', 'Select all', '全選択')) + '</button>');
    var gEl = root.querySelector('.dc-grid'), btn = root.querySelector('[data-a=pdf]');
    function foot() {
      var n = nSel(); btn.disabled = !n;
      btn.textContent = cap ? T('Chèn ' + n + ' trang', 'Insert ' + n + ' pages', n + 'ページを挿入') : T('Tạo PDF (' + n + ' trang)', 'Create PDF (' + n + (n > 1 ? ' pages)' : ' page)'), 'PDF作成（' + n + 'ページ）');
      root.querySelector('.dc-cnt').textContent = n + ' / ' + pages.length + ' ' + T('đã chọn', 'selected', '選択中');
    }
    function cell(p, i) {
      return '<div class="dc-pg' + (p.sel ? ' sel' : '') + '" data-i="' + i + '"><div class="dc-a4"></div><button class="dc-cb" data-a="cb">' + (p.sel ? '✓' : '') + '</button><div class="dc-no">' + (i + 1) + '</div></div>';
    }
    function draw() {
      gEl.innerHTML = pages.map(cell).join('') + '<button class="dc-pg dc-add" data-a="add"><div class="dc-a4">＋</div><div class="dc-no">&nbsp;</div></button>';
      foot(); fill();
    }
    function fill() {
      // vẽ dần từng ô (tính góc + làm đẹp mất vài trăm ms mỗi trang)
      var q = Promise.resolve();
      pages.forEach(function (p, i) {
        q = q.then(function () { return root && root.contains(gEl) ? make(p) : null; }).then(function () { return later(function () {
          var c = gEl.querySelector('.dc-pg[data-i="' + i + '"] .dc-a4'); if (!c || !root || !root.contains(c) || !p.thumb) return;
          var t = p.thumb, im = cv(t.width, t.height); im.getContext('2d').drawImage(t, 0, 0); c.innerHTML = ''; c.appendChild(im);
        }); }).catch(function () { if (p.bad && root && root.contains(gEl)) grid(); });
      });
    }
    draw();
    var ob = root.querySelector('[data-a=ord]'); if (ob) ob.onclick = function () { order(pages.length); };
    root.querySelector('[data-a=all]').onclick = function () { var on = nSel() !== pages.length; pages.forEach(function (p) { p.sel = on; }); grid(); };
    btn.onclick = function () {
      var sel = pages.filter(function (p) { return p.sel; }); if (!sel.length) return;
      if (cap) { busy(true); return ready().then(function () { return canvases(sel); }).then(function (out) { var c = cap; cap = null; c.resolve(out); restore(c); }); }
      pdfSheet(sel);
    };
    // chạm / giữ-kéo (vuốt vẫn cuộn được danh sách, chỉ chặn cuộn khi đang kéo trang)
    gEl.addEventListener('touchmove', function (e) { if (press && press.drag) e.preventDefault(); }, { passive: false });
    var press = null;
    gEl.onpointerdown = function (e) {
      var c = e.target.closest('.dc-pg'); if (!c || c.classList.contains('dc-add')) return;
      press = { el: c, i: +c.dataset.i, x: e.clientX, y: e.clientY, cb: !!e.target.closest('[data-a=cb]'), drag: false, id: e.pointerId };
      press.t = setTimeout(function () { if (press) { press.drag = true; c.classList.add('drag'); if (navigator.vibrate) navigator.vibrate(15); } }, 380);
    };
    gEl.onpointermove = function (e) {
      if (!press) return;
      if (!press.drag) { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.t); press = null; } return; }
      e.preventDefault();
      press.el.style.transform = 'translate(' + (e.clientX - press.x) + 'px,' + (e.clientY - press.y) + 'px) scale(1.06)';
      var over = document.elementFromPoint(e.clientX, e.clientY), oc = over && over.closest('.dc-pg:not(.dc-add)');
      gEl.querySelectorAll('.dc-pg.tgt').forEach(function (x) { x.classList.remove('tgt'); });
      if (oc && oc !== press.el) oc.classList.add('tgt');
    };
    gEl.onpointerup = gEl.onpointercancel = function (e) {
      if (!press) return; clearTimeout(press.t); var pr = press; press = null;
      if (pr.drag) {
        var over = document.elementFromPoint(e.clientX, e.clientY), oc = over && over.closest('.dc-pg:not(.dc-add)');
        if (oc && oc !== pr.el) { var to = +oc.dataset.i, it = pages.splice(pr.i, 1)[0]; pages.splice(to, 0, it); }
        return draw();
      }
      if (e.type === 'pointercancel') return;
      if (pr.cb) { pages[pr.i].sel = !pages[pr.i].sel; pr.el.classList.toggle('sel', pages[pr.i].sel); pr.el.querySelector('.dc-cb').textContent = pages[pr.i].sel ? '✓' : ''; foot(); return; }
      edit(pr.i);
    };
    gEl.querySelector('[data-a=add]') && (gEl.onclick = function (e) { if (e.target.closest('[data-a=add]')) camera(); });
  }

  /* =====================================================================
   * 5. Chỉnh 4 góc một trang + chọn kiểu làm đẹp
   * ===================================================================== */
  function edit(n) {
    var p = pages[n]; if (!p) return grid();
    busy(true); p.hold = true;
    srcOf(p).then(function (S) { busy(false); editPage(n, p, S); }, function () { busy(false); grid(); });
  }
  function editPage(n, p, S) {
    var pts = (p.pts || fullPts(S)).map(function (q) { return q.slice(); }), inf = p.inf.slice(), look = p.look, rot = p.rot, touched = false;
    var IC = {
      rot: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
      del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
    };
    page(T('Trang', 'Page', 'ページ') + ' ' + (n + 1) + ' / ' + pages.length,
      '<div class="dc-edit"><div class="sc-stage"><canvas class="sc-src"></canvas><canvas class="sc-ovl"></canvas>' +
      [0, 1, 2, 3].map(function (i) { return '<div class="sc-h dc-h' + (inf[i] ? ' inf' : '') + '" data-i="' + i + '"></div>'; }).join('') + '<canvas class="sc-loupe" hidden></canvas></div>' +
      '<div class="dc-looks">' + LOOKS.map(function (k) { return '<button class="dc-lk' + (k === look ? ' on' : '') + '" data-k="' + k + '"><span class="dc-lt"></span>' + lookName(k) + '</button>'; }).join('') + '</div></div>',
      '<div class="dc-eb"><button class="sc-ghost dc-ic" data-a="rot" aria-label="Xoay">' + IC.rot + '</button><button class="sc-ghost dc-ic" data-a="del" aria-label="Xoá">' + IC.del + '</button><button class="btnp btn3d" data-a="ok">✓ ' + T('Duyệt', 'Done', '確定') + '</button></div>',
      function () { grid(); }, 'dc-ed');
    var st = root.querySelector('.sc-stage'), sc = root.querySelector('.sc-src'), ov = root.querySelector('.sc-ovl'), lp = root.querySelector('.sc-loupe');
    var hs = root.querySelectorAll('.dc-h'), B = null;
    function lay() {
      var W = st.clientWidth, H = st.clientHeight, s = S, k = Math.min((W - 40) / s.width, (H - 40) / s.height);
      B = { k: k, x: (W - s.width * k) / 2, y: (H - s.height * k) / 2, W: W, H: H };
      var dpr = window.devicePixelRatio || 1;
      sc.width = Math.round(s.width * k * dpr); sc.height = Math.round(s.height * k * dpr);
      sc.style.cssText = 'left:' + B.x + 'px;top:' + B.y + 'px;width:' + s.width * k + 'px;height:' + s.height * k + 'px';
      sc.getContext('2d').drawImage(s, 0, 0, sc.width, sc.height);
      ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr); ov.style.width = W + 'px'; ov.style.height = H + 'px';
      paint();
    }
    function scr(q) { return [B.x + q[0] * B.k, B.y + q[1] * B.k]; }
    function paint() {
      if (!B) return;
      var g = ov.getContext('2d'), dpr = window.devicePixelRatio || 1; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, B.W, B.H);
      var sp = pts.map(scr);
      g.lineWidth = 2.5; g.strokeStyle = '#FFD24D'; g.fillStyle = 'rgba(255,255,255,.1)';
      g.beginPath(); sp.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill();
      for (var i = 0; i < 4; i++) { var a = sp[i], b = sp[(i + 1) % 4], d = inf[i] || inf[(i + 1) % 4]; g.setLineDash(d ? [7, 6] : []); g.strokeStyle = d ? '#FFB020' : '#FFD24D'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.setLineDash([]);
      hs.forEach(function (h, i) { h.style.left = sp[i][0] + 'px'; h.style.top = sp[i][1] + 'px'; h.classList.toggle('inf', !!inf[i]); });
    }
    function loupe(i) {
      var dpr = window.devicePixelRatio || 1, S = 110; // phóng 3 lần so với màn hình
      lp.hidden = false; lp.width = S * dpr; lp.height = S * dpr; lp.classList.toggle('r', scr(pts[i])[0] < B.W / 2);
      var g = lp.getContext('2d'), c = pts[i], half = S / 2 / 3 / B.k;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#222'; g.fillRect(0, 0, lp.width, lp.height);
      g.drawImage(S, c[0] - half, c[1] - half, half * 2, half * 2, 0, 0, lp.width, lp.height);
      g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(lp.width / 2 - 10 * dpr, lp.height / 2); g.lineTo(lp.width / 2 + 10 * dpr, lp.height / 2); g.moveTo(lp.width / 2, lp.height / 2 - 10 * dpr); g.lineTo(lp.width / 2, lp.height / 2 + 10 * dpr); g.stroke();
    }
    hs.forEach(function (h) {
      h.onpointerdown = function (e) {
        e.preventDefault(); h.setPointerCapture(e.pointerId);
        var i = +h.dataset.i, r = st.getBoundingClientRect(), s = S;
        function mv(ev) {
          var x = (ev.clientX - r.left - B.x) / B.k, y = (ev.clientY - r.top - B.y) / B.k;
          pts[i] = [Math.max(-s.width * 0.3, Math.min(s.width * 1.3, x)), Math.max(-s.height * 0.3, Math.min(s.height * 1.3, y))];
          inf[i] = false; touched = true; paint(); loupe(i);
        }
        function up() { h.onpointermove = h.onpointerup = h.onpointercancel = null; lp.hidden = true; chipThumbs(); }
        h.onpointermove = mv; h.onpointerup = h.onpointercancel = up;
      };
    });
    function chipThumbs() {
      setTimeout(function () {
        if (!root || !root.contains(st)) return;
        var sm = scaled(S, S.width, S.height, 700), k = sm.width / S.width;
        var w = warp(sm, pts.map(function (q) { return [q[0] * k, q[1] * k]; }), 220); if (!w) return;
        w = rotC(w, rot);
        root.querySelectorAll('.dc-lk').forEach(function (b) {
          var t = beautify(w, b.dataset.k), slot = b.querySelector('.dc-lt'); slot.innerHTML = ''; slot.appendChild(t);
        });
      }, 30);
    }
    root.querySelector('.dc-looks').onclick = function (e) {
      var b = e.target.closest('.dc-lk'); if (!b) return; look = b.dataset.k;
      root.querySelectorAll('.dc-lk').forEach(function (x) { x.classList.toggle('on', x === b); });
    };
    root.querySelector('[data-a=rot]').onclick = function () { rot = (rot + 1) % 4; chipThumbs(); SH.toast(T('Đã xoay trang', 'Page rotated', '回転しました'), 1200); };
    root.querySelector('[data-a=del]').onclick = function () { pages.splice(n, 1); grid(); };
    root.querySelector('[data-a=ok]').onclick = function () {
      var changed = look !== p.look || rot !== p.rot || JSON.stringify(pts) !== JSON.stringify(p.pts);
      p.pts = pts; p.inf = inf; p.look = look; p.rot = rot; p.hold = false; if (changed) dirty(p);
      busy(true); make(p).then(grid, grid);
    };
    relay = lay;
    requestAnimationFrame(function () { lay(); chipThumbs(); });
    p.wait.then(function () { if (!root || !root.contains(st) || touched || !p.pts) return; pts = p.pts.map(function (q) { return q.slice(); }); inf = p.inf.slice(); paint(); chipThumbs(); });
  }

  /* =====================================================================
   * 6. Tạo PDF: tên, khổ giấy, cách đặt ảnh, chất lượng
   * ===================================================================== */
  var PAPER = { A4: [210, 297], A3: [297, 420] }, PT = 72 / 25.4;
  var QUAL = { s: { max: 1400, q: 0.62 }, m: { max: 2000, q: 0.78 }, h: { max: 2800, q: 0.9 } };
  function opts() { var o = SH.jget(OPT_KEY) || {}; return { paper: o.paper || 'A4', place: o.place || 'fill', qual: o.qual || 'm', auto: o.auto }; }
  function seg(name, cur, list) { return '<div class="dc-seg" data-n="' + name + '">' + list.map(function (x) { return '<button data-v="' + x[0] + '"' + (x[0] === cur ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; }
  function pdfSheet(sel) {
    var o = opts(), name = SH.docs.defName();
    var mini = function (fill) { return '<svg viewBox="0 0 46 65" width="40" height="56"><rect x=".5" y=".5" width="45" height="64" fill="#fff" stroke="#ccc"/>' + (fill ? '<rect x="1" y="1" width="44" height="63" fill="#FBF8F0"/>' : '<rect x="10" y="8" width="26" height="36" fill="#FBF8F0" stroke="#bbb"/>') + '<g fill="#444">' + [0, 1, 2, 3, 4, 5].map(function (i) { return fill ? '<rect x="6" y="' + (8 + i * 8) + '" width="' + (32 - i % 3 * 6) + '" height="2"/>' : '<rect x="13" y="' + (12 + i * 5) + '" width="' + (18 - i % 3 * 4) + '" height="1.5"/>'; }).join('') + '</g></svg>'; };
    var s = SH.sheet('<h2>' + T('Tạo file PDF', 'Create PDF', 'PDF作成') + '</h2>' +
      '<div class="dc-lb">' + T('Tên file', 'File name', 'ファイル名') + '</div><div class="dc-fld"><input class="sh-in" id="dcName" value="' + esc(name) + '"><span>.pdf</span></div>' +
      '<div class="dc-lb">' + T('Khổ giấy', 'Paper size', '用紙サイズ') + '</div>' + seg('paper', o.paper, [['A4', 'A4'], ['A3', 'A3'], ['img', T('Theo ảnh', 'Fit photo', '画像に合わせる')]]) +
      '<div class="dc-lb">' + T('Đặt ảnh', 'Placement', '配置') + '</div><div class="dc-place" data-n="place">' +
      '<button data-v="fill"' + (o.place === 'fill' ? ' class="on"' : '') + '>' + mini(true) + '<span>' + T('Kín trang', 'Full page', '全面') + '</span></button>' +
      '<button data-v="white"' + (o.place === 'white' ? ' class="on"' : '') + '>' + mini(false) + '<span>' + T('Trên giấy trắng', 'On white paper', '白紙に配置') + '</span></button></div>' +
      '<div class="dc-lb">' + T('Chất lượng', 'Quality', '画質') + '</div>' + seg('qual', o.qual, [['s', T('Nhẹ', 'Small', '軽量')], ['m', T('Vừa', 'Medium', '標準')], ['h', T('Nét nhất', 'Best', '高画質')]]) +
      '<button class="btnp btn3d dc-go" data-a="go"></button>');
    var go = s.querySelector('[data-a=go]');
    function label() {
      var white = o.place === 'white';
      go.textContent = white ? T('Tiếp: xếp ảnh lên giấy ›', 'Next: arrange on paper ›', '次へ：用紙に配置 ›') : T('Chia sẻ', 'Share', '共有');
      var b = s.querySelector('[data-n=paper] [data-v=img]'); b.disabled = white; if (white && o.paper === 'img') { o.paper = 'A4'; mark(); }
    }
    function mark() { s.querySelectorAll('[data-n] [data-v]').forEach(function (b) { b.classList.toggle('on', o[b.parentNode.dataset.n] === b.dataset.v); }); }
    s.addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]'); if (!b || b.disabled) return;
      o[b.parentNode.dataset.n] = b.dataset.v; mark(); label();
      var sv = SH.jget(OPT_KEY) || {}; sv.paper = o.paper; sv.place = o.place; sv.qual = o.qual; SH.jset(OPT_KEY, sv);
    });
    label();
    go.onclick = function () {
      var nm = SH.docs.cleanName(s.querySelector('#dcName').value); s.close();
      busy(true);
      ready().then(function () { return finals(sel, o.place === 'white'); }).then(function (cs) {
        if (o.place === 'white') { busy(false); return compose(cs, { paper: o.paper, qual: o.qual, name: nm }); }
        return fillPdf(cs, o.paper, QUAL[o.qual]).then(function (pdf) { return deliver(nm, pdf, cs.length); });
      }).catch(function (e) { busy(false); SH.toast(T('Chưa tạo được PDF', 'Could not create the PDF', 'PDFを作成できません') + (e && e.message ? ': ' + e.message : '')); });
    };
  }
  function pageFor(c, paper) {
    var land = c.width > c.height;
    if (paper === 'img') { var L = 297 * PT, r = c.height / c.width; return land ? [L, L * r] : [L / r, L]; }
    var P = PAPER[paper]; return land ? [P[1] * PT, P[0] * PT] : [P[0] * PT, P[1] * PT];
  }
  function fillPdf(cs, paper, q) {
    var list = cs.map(function (c) {
      var pg = pageFor(c, paper), W = pg[0], H = pg[1], ia = c.width / c.height, pa = W / H, w = W, h = H;
      if (Math.abs(ia / pa - 1) > 0.08) { if (ia > pa) h = W / ia; else w = H * ia; }   // khác tỉ lệ nhiều: giữ nguyên hình, căn giữa
      return { w: W, h: H, imgs: [{ c: c, m: [w, 0, 0, h, (W - w) / 2, (H - h) / 2] }] };
    });
    return makePdf(list, q);
  }
  function deliver(name, pdf, n) {
    return SH.docs.save({ name: name, bytes: pdf, pages: n }).then(function (id) { return SH.docs.get(id); }).then(function (r) {
      busy(false);
      close();
      return SH.docs.share(r).then(function () { done(r); }, function () { shareAgain(r); });
    });
  }
  function done(r) { SH.toast(T('Đã lưu ', 'Saved ', '保存しました：') + r.name + '.pdf ' + T('vào Tài liệu PDF', 'to PDF documents', ''), 3000); }
  // iPhone chỉ cho mở bảng chia sẻ ngay sau một lần chạm: tạo PDF lâu quá thì hỏi chạm lại
  function shareAgain(r) {
    var s = SH.sheet('<h2>' + T('Đã tạo ', 'Created ', '作成：') + esc(r.name) + '.pdf</h2><div class="dc-two"><button class="sc-ghost" data-close>' + T('Xong', 'Done', '完了') + '</button><button class="btnp btn3d" data-a="sh">' + T('Chia sẻ', 'Share', '共有') + '</button></div>');
    s.querySelector('[data-a=sh]').onclick = function () { s.close(); SH.docs.share(r).catch(function () { }); };
  }

  /* =====================================================================
   * 7. Trên giấy trắng: xếp ảnh tự do lên tờ A4/A3 trắng
   * Kéo để di chuyển, kéo góc / hai ngón để phóng to thu nhỏ, kéo nút đỏ để xoay (tự dừng ở 0/90/180/270°),
   * chạm hai lần để chỉnh độ xoay chính xác. Chụp thêm bao nhiêu ảnh cũng được, các ảnh chồng lên nhau tự do.
   * Đơn vị trên trang: mm, gốc ở góc trên trái.
   * ===================================================================== */
  function item(c, P, slot) {
    var ds = c.ds || scaled(c, c.width, c.height, 1100), ia = c.width / c.height, M = 10;
    var w = P[0] - M * 2, h = w / ia; if (h > P[1] - M * 2) { h = P[1] - M * 2; w = h * ia; }
    if (slot) { w *= 0.62; h *= 0.62; }
    return { c: c, ds: ds, w: w, h: h, cx: P[0] / 2 + (slot ? (slot % 4) * 8 - 12 : 0), cy: P[1] / 2 + (slot ? (slot % 4) * 8 - 12 : 0), rot: 0 };
  }
  function compose(cs, o) {
    var P = PAPER[o.paper] || PAPER.A4;
    comp = { o: o, P: P, pages: cs.length ? cs.map(function (c) { return { items: [item(c, P)] }; }) : [{ items: [] }], cur: 0, sel: null };
    drawComp();
  }
  var CIC = {
    cam: '<svg viewBox="0 0 24 24"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    img: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/></svg>',
    top: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
  };
  function drawComp(panel) {
    var C = comp, pg = C.pages[C.cur], n = C.pages.length;
    page(T('Trên giấy trắng', 'On white paper', '白紙に配置') + ' · ' + C.o.paper,
      '<div class="dc-comp"><div class="dc-desk"><div class="dc-page"><div class="dc-sheet"></div><div class="dc-top"></div></div><div class="dc-deg" hidden></div></div>' +
      (panel ? '<div class="dc-dial"><div class="dc-dh"><span>' + T('Độ xoay', 'Rotation', '回転') + '</span><b class="dc-dv"></b></div><input type="range" min="-180" max="180" step="1" class="dc-rg">' +
        '<div class="dc-qk">' + [0, 90, 180, 270].map(function (a) { return '<button data-q="' + a + '">' + a + '°</button>'; }).join('') + '<button data-d="-1">↺ 1°</button><button data-d="1">↻ 1°</button></div></div>'
        : '<div class="dc-strip">' + C.pages.map(function (x, i) { return '<button class="dc-sp' + (i === C.cur ? ' on' : '') + '" data-p="' + i + '"><canvas></canvas><i>' + (i + 1) + '</i></button>'; }).join('') + '<button class="dc-sp dc-spadd" data-p="add">＋</button></div>' +
        '<div class="dc-tools"><button class="btnp btn3d" data-a="cam">' + CIC.cam + '<span>' + T('Chụp', 'Scan', '撮影') + '</span></button><button class="sc-ghost" data-a="lib">' + CIC.img + '<span>' + T('Ảnh có sẵn', 'Photos', '写真') + '</span></button><button class="sc-ghost" data-a="top">' + CIC.top + '<span>' + T('Lên trên', 'To front', '前面へ') + '</span></button><button class="sc-ghost" data-a="del">' + CIC.del + '<span>' + T('Xoá', 'Delete', '削除') + '</span></button></div>') + '</div>',
      panel ? '<div class="dc-two"><button class="sc-ghost" data-a="cancel">' + T('Huỷ', 'Cancel', '取消') + '</button><button class="btnp btn3d" data-a="ok">✓ ' + T('Xong', 'Done', '完了') + '</button></div>'
        : '<button class="btnp btn3d" data-a="make">' + T('Tạo PDF (' + n + ' trang)', 'Create PDF (' + n + (n > 1 ? ' pages)' : ' page)'), 'PDF作成（' + n + 'ページ）') + '</button>',
      function () { if (panel) return drawComp(); comp = null; grid(); }, 'dc-cp');
    var desk = root.querySelector('.dc-desk'), pgEl = root.querySelector('.dc-page'), sheet = root.querySelector('.dc-sheet'), top = root.querySelector('.dc-top'), deg = root.querySelector('.dc-deg'), S = 1;
    function lay() {
      var W = desk.clientWidth - 24, H = desk.clientHeight - 24; S = Math.min(W / C.P[0], H / C.P[1]);
      pgEl.style.width = C.P[0] * S + 'px'; pgEl.style.height = C.P[1] * S + 'px'; render();
    }
    function render() {
      sheet.innerHTML = ''; top.innerHTML = '';
      pg.items.forEach(function (it, i) {
        var e = it.el || (it.el = (function () { var x = cv(it.ds.width, it.ds.height); x.getContext('2d').drawImage(it.ds, 0, 0); x.className = 'dc-it'; return x; })());
        place(e, it); e.dataset.i = i; sheet.appendChild(e);
      });
      var s = pg.items[C.sel];
      if (s) {
        var b = el('<div class="dc-sel"><i data-h="0"></i><i data-h="1"></i><i data-h="2"></i><i data-h="3"></i><b data-h="r">⟳</b></div>');
        place(b, s); top.appendChild(b);
      }
      thumbs();
    }
    function place(e, it) {
      e.style.left = (it.cx - it.w / 2) * S + 'px'; e.style.top = (it.cy - it.h / 2) * S + 'px';
      e.style.width = it.w * S + 'px'; e.style.height = it.h * S + 'px'; e.style.transform = 'rotate(' + it.rot + 'deg)';
    }
    function thumbs() {
      root.querySelectorAll('.dc-sp canvas').forEach(function (t, i) {
        var P = C.P, k = 40 / P[0]; t.width = 40 * 2; t.height = Math.round(P[1] * k * 2); var g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height);
        C.pages[i].items.forEach(function (it) { g.save(); g.translate(it.cx * k * 2, it.cy * k * 2); g.rotate(it.rot * Math.PI / 180); g.drawImage(it.ds, -it.w * k, -it.h * k, it.w * k * 2, it.h * k * 2); g.restore(); });
      });
    }
    function showDeg(it, snapped) { deg.hidden = false; deg.textContent = norm(it.rot) + '°' + (snapped ? ' ✓' : ''); }
    function guides(v, h) {
      top.querySelectorAll('.dc-gd').forEach(function (g) { g.remove(); });
      if (v != null) top.appendChild(el('<div class="dc-gd v" style="left:' + v * S + 'px"></div>'));
      if (h != null) top.appendChild(el('<div class="dc-gd h" style="top:' + h * S + 'px"></div>'));
    }
    function snapRot(a, tol) { var r = Math.round(a / 90) * 90; return Math.abs(a - r) <= tol ? { a: r, s: true } : { a: a, s: false }; }
    // cử chỉ trên tờ giấy
    var ptrs = {}, g0 = null, lastTap = 0;
    function mm(e) { var r = pgEl.getBoundingClientRect(); return [(e.clientX - r.left) / S, (e.clientY - r.top) / S]; }
    function hit(p) {
      for (var i = pg.items.length - 1; i >= 0; i--) {
        var it = pg.items[i], a = -it.rot * Math.PI / 180, dx = p[0] - it.cx, dy = p[1] - it.cy;
        var x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
        if (Math.abs(x) <= it.w / 2 + 2 && Math.abs(y) <= it.h / 2 + 2) return i;
      }
      return -1;
    }
    desk.onpointerdown = function (e) {
      if (panel) return;
      e.preventDefault(); desk.setPointerCapture(e.pointerId);
      ptrs[e.pointerId] = mm(e);
      var ids = Object.keys(ptrs), it = pg.items[C.sel];
      if (ids.length === 2 && it) {
        var a = ptrs[ids[0]], b = ptrs[ids[1]];
        g0 = { kind: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), w: it.w, h: it.h, rot: it.rot }; return;
      }
      var p = ptrs[e.pointerId], h = e.target.dataset && e.target.dataset.h;
      if (h && it) {
        g0 = h === 'r' ? { kind: 'rot' } : { kind: 'size', d: Math.hypot(p[0] - it.cx, p[1] - it.cy), w: it.w, h: it.h }; return;
      }
      var i = hit(p);
      if (i < 0) { C.sel = null; g0 = null; render(); return; }
      var now = Date.now();
      if (i === C.sel && now - lastTap < 320) { lastTap = 0; g0 = null; return drawComp(true); }
      lastTap = now;
      if (C.sel !== i) { C.sel = i; render(); }
      it = pg.items[i]; g0 = { kind: 'move', p: p, cx: it.cx, cy: it.cy };
    };
    desk.onpointermove = function (e) {
      if (!ptrs[e.pointerId] || !g0) return;
      ptrs[e.pointerId] = mm(e);
      var it = pg.items[C.sel]; if (!it) return;
      var p = ptrs[e.pointerId], el2 = it.el, box = top.querySelector('.dc-sel');
      if (g0.kind === 'move') {
        var cx = g0.cx + p[0] - g0.p[0], cy = g0.cy + p[1] - g0.p[1], gv = null, gh = null;
        if (Math.abs(cx - C.P[0] / 2) < 3) { cx = C.P[0] / 2; gv = cx; }
        if (Math.abs(cy - C.P[1] / 2) < 3) { cy = C.P[1] / 2; gh = cy; }
        it.cx = cx; it.cy = cy; guides(gv, gh);
      } else if (g0.kind === 'size') {
        var k = Math.max(20 / g0.w, Math.hypot(p[0] - it.cx, p[1] - it.cy) / g0.d); it.w = g0.w * k; it.h = g0.h * k;
      } else if (g0.kind === 'rot') {
        var r = snapRot(Math.atan2(p[1] - it.cy, p[0] - it.cx) * 180 / Math.PI + 90, 5);
        it.rot = r.a; showDeg(it, r.s); guides(r.s ? it.cx : null, r.s ? it.cy : null);
        if (r.s && !g0.s && navigator.vibrate) navigator.vibrate(10); g0.s = r.s;
      } else if (g0.kind === 'pinch') {
        var ids = Object.keys(ptrs); if (ids.length < 2) return;
        var a = ptrs[ids[0]], b = ptrs[ids[1]], k2 = Math.max(20 / g0.w, Math.hypot(a[0] - b[0], a[1] - b[1]) / g0.d);
        it.w = g0.w * k2; it.h = g0.h * k2;
        var rr = snapRot(g0.rot + (Math.atan2(b[1] - a[1], b[0] - a[0]) - g0.ang) * 180 / Math.PI, 4); it.rot = rr.a; showDeg(it, rr.s);
      }
      place(el2, it); if (box) place(box, it);
    };
    desk.onpointerup = desk.onpointercancel = function (e) {
      delete ptrs[e.pointerId];
      if (!Object.keys(ptrs).length) { g0 = null; guides(null, null); deg.hidden = true; thumbs(); }
      else if (g0 && g0.kind === 'pinch') g0 = null;
    };
    relay = lay; requestAnimationFrame(lay);
    if (panel) return dial();
    root.querySelector('.dc-strip').onclick = function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return;
      if (b.dataset.p === 'add') { C.pages.push({ items: [] }); C.cur = C.pages.length - 1; }
      else C.cur = +b.dataset.p;
      C.sel = null; drawComp();
    };
    root.querySelector('[data-a=cam]').onclick = function () { more(true); };
    root.querySelector('[data-a=lib]').onclick = function () { more(false); };
    root.querySelector('[data-a=top]').onclick = function () { var i = C.sel; if (i == null || !pg.items[i]) return; pg.items.push(pg.items.splice(i, 1)[0]); C.sel = pg.items.length - 1; render(); };
    root.querySelector('[data-a=del]').onclick = function () {
      var i = C.sel;
      if (i != null && pg.items[i]) { pg.items.splice(i, 1); C.sel = null; return render(); }
      if (!pg.items.length && C.pages.length > 1) { C.pages.splice(C.cur, 1); C.cur = Math.max(0, C.cur - 1); drawComp(); }
    };
    root.querySelector('[data-a=make]').onclick = makeComp;
    function dial() {
      var it = pg.items[C.sel], before = it.rot, rg = root.querySelector('.dc-rg'), dv = root.querySelector('.dc-dv');
      function set(a) { a = norm(a); it.rot = a; rg.value = a; dv.textContent = a + '°'; if (it.el) place(it.el, it); var b = top.querySelector('.dc-sel'); if (b) place(b, it); }
      set(it.rot);
      rg.oninput = function () { var r = snapRot(+rg.value, 2); set(r.a); };
      root.querySelector('.dc-qk').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.q != null) set(+b.dataset.q); else set(it.rot + +b.dataset.d); };
      root.querySelector('[data-a=cancel]').onclick = function () { it.rot = before; drawComp(); };
      root.querySelector('[data-a=ok]').onclick = function () { drawComp(); };
    }
  }
  function norm(a) { a = Math.round(a) % 360; if (a > 180) a -= 360; if (a <= -180) a += 360; return a; }
  // Chụp / chọn thêm ảnh: tự bắt góc + làm đẹp rồi thả lên trang đang xem
  function more(camera) {
    var C = comp, keep = pages;
    cap = { direct: true, comp: C, keep: keep, resolve: function (cs) {
      var pg = C.pages[C.cur], base = pg.items.length;
      cs.forEach(function (c, i) { pg.items.push(item(c, C.P, base + i + 1)); });
      if (cs.length) C.sel = pg.items.length - 1;
    } };
    pages = [];
    if (camera) openCam(); else pickLib(false, back);
  }
  function openCam() { camera(); }
  function finishDirect() {
    busy(true);
    ready().then(function () { dropBad(); return finals(pages, true); }).then(function (cs) { var c = cap; cap = null; c.resolve(cs); restore(c); });
  }
  function back() { var c = cap; cap = null; if (c) { c.resolve([]); restore(c); } }
  function restore(c) {
    stopCam();
    if (c.comp) { pages = c.keep; comp = c.comp; busy(false); return drawComp(); }
    if (c.external) { pages = []; if (root) { root.remove(); root = null; } document.body.style.overflow = ''; }
  }
  function makeComp() {
    var C = comp, W = C.P[0] * PT, H = C.P[1] * PT;
    var list = C.pages.filter(function (p) { return p.items.length; }).map(function (p) {
      return { w: W, h: H, imgs: p.items.map(function (it) {
        var a = -it.rot * Math.PI / 180, w = it.w * PT, h = it.h * PT, cx = it.cx * PT, cy = H - it.cy * PT;
        var m = [w * Math.cos(a), w * Math.sin(a), -h * Math.sin(a), h * Math.cos(a)];
        return { c: it.c, m: m.concat([cx - 0.5 * (m[0] + m[2]), cy - 0.5 * (m[1] + m[3])]) };
      }) };
    });
    if (!list.length) return SH.toast(T('Trang còn trống, bấm Chụp để thêm ảnh', 'The page is empty, tap Scan to add photos', 'ページが空です。撮影して追加してください'));
    busy(true);
    makePdf(list, QUAL[C.o.qual]).then(function (pdf) { return deliver(C.o.name, pdf, list.length); })
      .catch(function (e) { busy(false); SH.toast(T('Chưa tạo được PDF', 'Could not create the PDF', 'PDFを作成できません') + (e && e.message ? ': ' + e.message : '')); });
  }

  /* =====================================================================
   * 8. Ghi file PDF (ảnh JPEG nhúng thẳng, không cần thư viện)
   * pages: [{w, h (pt), imgs: [{c: canvas, m: [a b c d e f] = ma trận đặt ảnh (ô vuông đơn vị → trang)}]}]
   * ===================================================================== */
  function jpeg(c, q) {
    if (c.load) return c.load().then(function (x) { return jpeg(x, q).then(function (j) { free(x); return j; }); });
    var k = Math.min(1, q.max / Math.max(c.width, c.height)), s = k < 1 ? scaled(c, c.width, c.height, q.max) : c;
    return new Promise(function (res, rej) { s.toBlob(function (b) { if (!b) return rej(new Error('jpeg')); b.arrayBuffer().then(function (a) { res({ b: new Uint8Array(a), w: s.width, h: s.height }); }); }, 'image/jpeg', q.q); });
  }
  function makePdf(list, q) {
    var enc = new TextEncoder(), parts = [], off = [], pos = 0, objs = 2, pageIds = [];
    function add(x) { var u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); pos += u.length; }
    function obj(id, body, stream) {
      off[id] = pos; add(id + ' 0 obj\n' + body);
      if (stream) { add('\nstream\n'); add(stream); add('\nendstream'); }
      add('\nendobj\n');
    }
    var f = function (n) { return (Math.round(n * 1000) / 1000).toString(); };
    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    var chain = Promise.resolve();
    list.forEach(function (p) {
      chain = chain.then(function () {
        return p.imgs.reduce(function (pr, im) { return pr.then(function (arr) { return later(function () { return jpeg(im.c, q); }).then(function (j) { arr.push(j); return arr; }); }); }, Promise.resolve([]));
      }).then(function (js) {
        var pid = ++objs, cid = ++objs, ids = js.map(function () { return ++objs; }), cs = '';
        p.imgs.forEach(function (im, i) { cs += 'q ' + im.m.map(f).join(' ') + ' cm /I' + i + ' Do Q\n'; });
        var csb = enc.encode(cs);
        obj(pid, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(p.w) + ' ' + f(p.h) + '] /Resources << /XObject << ' + ids.map(function (id, i) { return '/I' + i + ' ' + id + ' 0 R'; }).join(' ') + ' >> >> /Contents ' + cid + ' 0 R >>');
        obj(cid, '<< /Length ' + csb.length + ' >>', csb);
        js.forEach(function (j, i) { obj(ids[i], '<< /Type /XObject /Subtype /Image /Width ' + j.w + ' /Height ' + j.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + j.b.length + ' >>', j.b); });
        pageIds.push(pid);
      });
    });
    return chain.then(function () {
      obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
      obj(2, '<< /Type /Pages /Kids [' + pageIds.map(function (i) { return i + ' 0 R'; }).join(' ') + '] /Count ' + pageIds.length + ' >>');
      var xref = pos, s = 'xref\n0 ' + (objs + 1) + '\n0000000000 65535 f \n';
      for (var i = 1; i <= objs; i++) s += ('000000000' + off[i]).slice(-10) + ' 00000 n \n';
      add(s + 'trailer\n<< /Size ' + (objs + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      var out = new Uint8Array(pos), o = 0; parts.forEach(function (u) { out.set(u, o); o += u.length; }); return out;
    });
  }

  SH.docscan = {
    open: open, fromAlbum: fromAlbum,
    // Dùng cho phần Sửa PDF (Chèn trang → Chụp): mở camera chế độ Tài liệu, trả về các trang đã căng phẳng (canvas)
    capture: function () {
      return new Promise(function (res) { close(); pages = []; cap = { external: true, resolve: res }; if (SH.vision) SH.vision.preload(); camera(); });
    },
    makePdf: makePdf,
    _test: { detectDoc: detectDoc, warp: warp, beautify: beautify, makePdf: makePdf, fillPdf: fillPdf, pages: function () { return pages; }, comp: function () { return comp; } }
  };
})();
