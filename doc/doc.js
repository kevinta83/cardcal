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
   * Không tách giấy theo độ sáng (bàn sáng màu gần bằng giấy thì sai), mà tìm 4 MÉP GIẤY:
   *  a. Mép giấy là chỗ màu hai bên khác nhau ổn định (chữ và đường kẻ thì hai bên đều là giấy nên bị loại).
   *  b. Gom các điểm mép thành đường thẳng (Hough), thử mọi bộ 4 đường, chấm điểm theo phần mép nhìn thấy thật.
   *  c. Dò lại từng mép trên ảnh lớn, khớp đường thẳng ở gần mỗi góc rồi lấy giao điểm.
   *  d. Hai mép đều đứt trước khi tới góc = góc bị gập: giao điểm chính là góc nội suy.
   * ===================================================================== */
  // Ảnh thu nhỏ 3 kênh: độ sáng và hai độ lệch màu, đã làm mịn nhẹ
  function planes(c, size) {
    var k = Math.min(1, size / Math.max(c.width, c.height)), s = c, sc = 1;
    while (sc * 0.5 > k) { var h = cv(s.width / 2, s.height / 2); h.getContext('2d').drawImage(s, 0, 0, h.width, h.height); s = h; sc *= 0.5; } // thu nhỏ từng nửa để không răng cưa
    var o = cv(c.width * k, c.height * k), g = o.getContext('2d'); g.drawImage(s, 0, 0, o.width, o.height);
    var w = o.width, H = o.height, n = w * H, d = g.getImageData(0, 0, w, H).data, P = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (var i = 0, j = 0; i < n; i++, j += 4) { P[0][i] = d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11; P[1][i] = (d[j] - d[j + 1]) * 1.2; P[2][i] = (d[j + 1] - d[j + 2]) * 1.2; }
    return { P: P.map(function (p) { return smooth(smooth(p, w, H), w, H); }), w: w, h: H, k: w / c.width };
  }
  function smooth(p, w, h) {
    var t = new Float32Array(p.length), o = new Float32Array(p.length), x, y, i;
    for (y = 0; y < h; y++) for (x = 0, i = y * w; x < w; x++, i++) t[i] = (p[x ? i - 1 : i] + 2 * p[i] + p[x < w - 1 ? i + 1 : i]) / 4;
    for (y = 0; y < h; y++) for (x = 0, i = y * w; x < w; x++, i++) o[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4;
    return o;
  }
  // Độ lệch hai bên một điểm theo hướng (nx, ny): dương = phía (nx, ny) sáng hơn
  function step(I, x, y, nx, ny, a, b) {
    var w = I.w, h = I.h, out = 0, sgn = 0, m = 0;
    for (var q = 0; q < 2; q++) {
      var r = q ? b : a, x1 = Math.round(x + nx * r), y1 = Math.round(y + ny * r), x2 = Math.round(x - nx * r), y2 = Math.round(y - ny * r);
      if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0 || x1 >= w || x2 >= w || y1 >= h || y2 >= h) return 0;
      var i1 = y1 * w + x1, i2 = y2 * w + x2, l = I.P[0][i1] - I.P[0][i2], u = I.P[1][i1] - I.P[1][i2], v = I.P[2][i1] - I.P[2][i2];
      if (!q) { out = [l, u, v]; } else { m = l * out[0] + u * out[1] + v * out[2]; var n0 = Math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2]), n1 = Math.sqrt(l * l + u * u + v * v); if (m <= 0.5 * n0 * n1) return 0; m = Math.min(n0, n1); sgn = l + out[0] >= 0 ? 1 : -1; }
    }
    return m * sgn;
  }
  function lineSet(I) {
    var w = I.w, h = I.h, n = w * h, NT = 90, D = Math.ceil(Math.hypot(w, h)), RS = 1.5, NR = Math.ceil(2 * D / RS) + 1;
    var cs = new Float32Array(NT), sn = new Float32Array(NT), i, x, y;
    for (i = 0; i < NT; i++) { cs[i] = Math.cos(i * Math.PI / NT); sn[i] = Math.sin(i * Math.PI / NT); }
    var gx = new Float32Array(n), gy = new Float32Array(n), mg = new Float32Array(n);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; var bm = 0;
      for (var ch = 0; ch < 3; ch++) { var p = I.P[ch], ax = p[i + 1] - p[i - 1], ay = p[i + w] - p[i - w], m = ax * ax + ay * ay; if (m > bm) { bm = m; gx[i] = ax; gy[i] = ay; } }
      mg[i] = Math.sqrt(bm);
    }
    var pts = [], a = 3, b = Math.max(5, Math.round(D / 80));
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x; var M = mg[i]; if (M < 1.6) continue;
      var nx = gx[i] / M, ny = gy[i] / M, ox = Math.round(nx), oy = Math.round(ny), f = i + oy * w + ox, z = i - oy * w - ox;
      if (mg[f] > M || mg[z] >= M) continue;
      var s = step(I, x, y, nx, ny, a, b), as = Math.abs(s); if (as < 3.5) continue;
      var th = Math.atan2(ny, nx); if (th < 0) th += Math.PI; if (th >= Math.PI) th -= Math.PI;
      // hướng về phía sáng, viết theo pháp tuyến chuẩn (th trong 0..π)
      var ct = Math.cos(th), st = Math.sin(th), same = nx * ct + ny * st > 0 ? 1 : -1;
      pts.push([x, y, th * NT / Math.PI, Math.min(1, as / 14) * (s > 0 ? same : -same)]);
    }
    if (pts.length < 40) return null;
    var acc = new Float32Array(NT * NR);
    pts.forEach(function (q) {
      var v = 0.25 + 0.75 * Math.abs(q[3]);
      for (var t = -2; t <= 2; t++) { var j = ((Math.round(q[2]) + t) % NT + NT) % NT; acc[j * NR + Math.round((q[0] * cs[j] + q[1] * sn[j] + D) / RS)] += v; }
    });
    var lines = [], minV = Math.min(w, h) * 0.07;
    for (var g = 0; g < 34; g++) {
      var bv = 0, bi = -1; for (i = 0; i < acc.length; i++) if (acc[i] > bv) { bv = acc[i]; bi = i; }
      if (bv < minV) break;
      var tj = Math.floor(bi / NR), rj = bi % NR;
      for (var dt = -4; dt <= 4; dt++) for (var dr = -4; dr <= 4; dr++) {
        var t2 = tj + dt, r2 = rj + dr; if (t2 < 0) { t2 += NT; r2 = NR - 1 - r2; } else if (t2 >= NT) { t2 -= NT; r2 = NR - 1 - r2; }
        if (r2 >= 0 && r2 < NR) acc[t2 * NR + r2] = 0;
      }
      // khớp lại theo các điểm nằm sát đường
      var L = { c: cs[tj], s: sn[tj], r: rj * RS - D };
      for (var it = 0; it < 2; it++) {
        var sw = 0, sx = 0, sy = 0, sel = [];
        pts.forEach(function (q) { var e = q[0] * L.c + q[1] * L.s - L.r, da = Math.abs(q[2] * Math.PI / NT - Math.atan2(L.s, L.c)); da = Math.min(da % Math.PI, Math.PI - da % Math.PI); if (Math.abs(e) < 2.6 && da < 0.2) { var v = Math.abs(q[3]); sel.push(q); sw += v; sx += v * q[0]; sy += v * q[1]; } });
        if (sel.length < 8) break; sx /= sw; sy /= sw; var xx = 0, xy = 0, yy = 0;
        sel.forEach(function (q) { var v = Math.abs(q[3]), u1 = q[0] - sx, u2 = q[1] - sy; xx += v * u1 * u1; xy += v * u1 * u2; yy += v * u2 * u2; });
        var ang = 0.5 * Math.atan2(2 * xy, xx - yy), nc = -Math.sin(ang), ns = Math.cos(ang); if (nc * L.c + ns * L.s < 0) { nc = -nc; ns = -ns; }
        if (nc * L.c + ns * L.s < 0.97) break; L = { c: nc, s: ns, r: sx * nc + sy * ns };
      }
      lines.push(profile(L, pts, D));
    }
    return lines;
  }
  // Dọc theo đường thẳng: chỗ nào có mép thật (cộng dồn để tính nhanh cho mọi đoạn). + / − = phía sáng nằm bên nào
  function profile(L, pts, D) {
    var N = 2 * D + 1, up = new Float32Array(N), dn = new Float32Array(N), a0 = Math.atan2(L.s, L.c);
    pts.forEach(function (q) {
      var e = q[0] * L.c + q[1] * L.s - L.r; if (e > 3.2 || e < -3.2) return;
      var da = Math.abs(q[2] * Math.PI / 90 - a0) % Math.PI; da = Math.min(da, Math.PI - da); if (da > 0.3) return;
      var flip = Math.cos(q[2] * Math.PI / 90) * L.c + Math.sin(q[2] * Math.PI / 90) * L.s < 0 ? -1 : 1, v = q[3] * flip, m = 0.35 + 0.65 * Math.abs(v), t = Math.round(-q[0] * L.s + q[1] * L.c) + D, A = v > 0 ? up : dn;
      for (var j = -1; j <= 1; j++) if (t + j >= 0 && t + j < N && A[t + j] < m) A[t + j] = m;
    });
    var U = new Float32Array(N + 1), V = new Float32Array(N + 1);
    for (var i = 0; i < N; i++) { U[i + 1] = U[i] + up[i]; V[i + 1] = V[i] + dn[i]; }
    L.U = U; L.V = V; L.D = D; return L;
  }
  function xing(a, b) { var d = a.c * b.s - a.s * b.c; if (Math.abs(d) < 0.2) return null; return [(a.r * b.s - b.r * a.s) / d, (a.c * b.r - b.c * a.r) / d]; }
  function sideScore(L, p, q, cx, cy) {
    if (L.border) return [0.42, 0.42, 0, 0];
    var a = -p[0] * L.s + p[1] * L.c, b = -q[0] * L.s + q[1] * L.c, lo = Math.min(a, b), hi = Math.max(a, b), len = hi - lo, N = L.U.length - 1, D = L.D;
    var f = function (A, x, y) { x = Math.max(0, Math.min(N, Math.round(x) + D)); y = Math.max(0, Math.min(N, Math.round(y) + D)); return A[y] - A[x]; };
    var inUp = cx * L.c + cy * L.s > L.r, I = inUp ? L.U : L.V, O = inUp ? L.V : L.U, e = Math.max(9, len * 0.12);
    // mép còn chạy tiếp ra ngoài góc (tính riêng ở đầu p và đầu q)
    var x0 = (f(I, lo - e, lo - 3) + 0.5 * f(O, lo - e, lo - 3)) / (e - 3), x1 = (f(I, hi + 3, hi + e) + 0.5 * f(O, hi + 3, hi + e)) / (e - 3);
    return [f(I, lo, hi) / len, f(O, lo, hi) / len, a < b ? x0 : x1, a < b ? x1 : x0];
  }
  function quads(I, lines) {
    var w = I.w, h = I.h, all = lines.slice(), best = [], n, i, j;
    [[1, 0, 1], [1, 0, w - 2], [0, 1, 1], [0, 1, h - 2]].forEach(function (b) { all.push({ c: b[0], s: b[1], r: b[2], border: true }); });
    n = all.length; var pairs = [], M = Math.min(w, h);
    // hai mép đối nhau: gần song song, cách nhau đủ xa ở giữa ảnh
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      var A = all[i], B = all[j], dt = Math.abs(A.c * B.c + A.s * B.s); if (dt < 0.8) continue;
      var sg = A.c * B.c + A.s * B.s < 0 ? -1 : 1; var gap = Math.abs((w / 2 * A.c + h / 2 * A.s - A.r) - sg * (w / 2 * B.c + h / 2 * B.s - B.r));
      if (gap < M * 0.16) continue; pairs.push([A, B, Math.atan2(A.s, A.c)]);
    }
    for (i = 0; i < pairs.length; i++) for (j = i + 1; j < pairs.length; j++) {
      var p = pairs[i], q = pairs[j], da = Math.abs(p[2] - q[2]) % Math.PI; da = Math.min(da, Math.PI - da); if (da < 0.95) continue;
      if (p[0] === q[0] || p[0] === q[1] || p[1] === q[0] || p[1] === q[1]) continue;
      var nb = (p[0].border ? 1 : 0) + (p[1].border ? 1 : 0) + (q[0].border ? 1 : 0) + (q[1].border ? 1 : 0); if (nb > 2) continue;
      var a = xing(p[0], q[0]), b = xing(q[0], p[1]), c = xing(p[1], q[1]), d = xing(q[1], p[0]); if (!a || !b || !c || !d) continue;
      var Q = [a, b, c, d], bad = false;
      for (var k = 0; k < 4; k++) if (Q[k][0] < -0.06 * w || Q[k][0] > 1.06 * w || Q[k][1] < -0.06 * h || Q[k][1] > 1.06 * h) { bad = true; break; }
      if (bad || !convex(Q)) continue;
      var ar = area(Q) / (w * h); if (ar < 0.035) continue;
      var cx = (a[0] + b[0] + c[0] + d[0]) / 4, cy = (a[1] + b[1] + c[1] + d[1]) / 4, S = [q[0], p[1], q[1], p[0]], si = 0, so = 0, mi = 1, ov = 0, cut = 0, ls = [], ex = [];
      for (k = 0; k < 4; k++) { var P0 = Q[k], P1 = Q[(k + 1) % 4], r = sideScore(S[k], P0, P1, cx, cy); si += r[0]; so += r[1]; ov += (r[2] + r[3]) / 2; ex.push(r); var t = Math.max(r[0], 0.6 * r[1]); mi = Math.min(mi, t); ls.push(Math.hypot(P1[0] - P0[0], P1[1] - P0[1])); }
      // hai mép kề cùng chạy tiếp qua cạnh k: cạnh k chỉ là đường kẻ hay mép chữ bên trong tờ giấy
      for (k = 0; k < 4; k++) cut = Math.max(cut, Math.min(ex[(k + 3) % 4][3], ex[(k + 1) % 4][2]));
      var skew = Math.max(ls[0] / ls[2], ls[2] / ls[0]) + Math.max(ls[1] / ls[3], ls[3] / ls[1]) - 2;
      var asp = (ls[0] + ls[2]) / (ls[1] + ls[3]); if (asp < 1) asp = 1 / asp; if (asp > 3.2) continue;
      var sc = Math.max(si, 0.8 * so) / 4 * 0.6 + mi * 0.45 - ov / 4 * 0.15 - Math.min(0.8, cut) * 0.45 - skew * 0.07 + 0.22 * Math.sqrt(Math.min(ar, 0.8)) - nb * 0.05;
      best.push({ q: Q, s: sc });
    }
    best.sort(function (x, y) { return y.s - x.s; });
    // giữ vài phương án khác hẳn nhau
    var out = []; for (i = 0; i < best.length && out.length < 4 && i < 400; i++) { if (!out.some(function (o) { return apart(o.q, best[i].q) < M * 0.04; })) out.push(best[i]); }
    return out;
  }
  function apart(a, b) { var m = 0; a.forEach(function (p) { var d = Infinity; b.forEach(function (q) { d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); }); m = Math.max(m, d); }); return m; }
  function convex(q) { var s = 0; for (var i = 0; i < 4; i++) { var a = q[i], b = q[(i + 1) % 4], d = q[(i + 2) % 4], c = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; }
  function area(q) { var a = 0; for (var i = 0; i < q.length; i++) { var j = (i + 1) % q.length; a += q[i][0] * q[j][1] - q[j][0] * q[i][1]; } return Math.abs(a) / 2; }
  // Xếp góc theo thứ tự trên-trái, trên-phải, dưới-phải, dưới-trái
  function orderQ(q) {
    var cx = 0, cy = 0; q.forEach(function (p) { cx += p[0] / 4; cy += p[1] / 4; });
    var o = q.slice().sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); }), s = 0;
    o.forEach(function (p, i) { if (p[0] + p[1] < o[s][0] + o[s][1]) s = i; });
    return o.slice(s).concat(o.slice(0, s));
  }
  // Khớp đường thẳng bền với điểm lạc: bỏ dần điểm lệch xa. pts: [t, e, trọng số]
  function fitTE(pts, tol) {
    if (pts.length < 5) return null;
    var es = pts.map(function (p) { return p[1]; }).sort(function (a, b) { return a - b; }), best = null, bn = -1;
    for (var i = 0; i < pts.length; i += Math.max(1, pts.length >> 4)) for (var j = i + 3; j < pts.length; j += Math.max(1, pts.length >> 4)) {
      var dt = pts[j][0] - pts[i][0]; if (Math.abs(dt) < 1) continue; var m = (pts[j][1] - pts[i][1]) / dt; if (Math.abs(m) > 0.12) continue; var b = pts[i][1] - m * pts[i][0], nn = 0;
      pts.forEach(function (p) { var e = Math.abs(p[1] - m * p[0] - b); if (e < tol) nn += p[2] * (1 - e / tol / 2); }); if (nn > bn) { bn = nn; best = [m, b]; }
    }
    if (!best) return { m: 0, b: es[es.length >> 1], n: 0 };
    for (var it = 0; it < 3; it++) {
      var sw = 0, st = 0, se = 0, tt = 0, te = 0, c = 0;
      pts.forEach(function (p) { if (Math.abs(p[1] - best[0] * p[0] - best[1]) < tol) { var v = p[2]; c++; sw += v; st += v * p[0]; se += v * p[1]; tt += v * p[0] * p[0]; te += v * p[0] * p[1]; } });
      var den = sw * tt - st * st; if (c < 4 || Math.abs(den) < 1e-6) break; var mm = (sw * te - st * se) / den; best = [mm, (se - mm * st) / sw];
    }
    return { m: best[0], b: best[1], n: c };
  }
  /* Dò lại từng mép trên ảnh lớn. Trả về góc chính xác, góc nào nội suy, và tỉ lệ mép nhìn thấy thật (dùng để so phương án) */
  function refine(I, q, band) {
    var NS = 72, cx = 0, cy = 0; q.forEach(function (p) { cx += p[0] / 4; cy += p[1] / 4; });
    var a = Math.max(2, Math.round(I.w * 0.003)), b2 = a * 3, sides = [];
    for (var k = 0; k < 4; k++) {
      var A = q[k], B = q[(k + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, nx = -uy, ny = ux;
      if ((cx - A[0]) * nx + (cy - A[1]) * ny < 0) { nx = -nx; ny = -ny; } // pháp tuyến hướng vào trong giấy
      var cand = [];
      for (var i = 0; i < NS; i++) {
        var t = (i + 0.5) / NS * L, bx = A[0] + ux * t, by = A[1] + uy * t, list = [];
        var v0 = 0, v1 = 0; for (var e = -band; e <= band + 1; e++) { var s = e > band ? 0 : step(I, bx + nx * e, by + ny * e, nx, ny, a, b2); if (Math.abs(v1) >= Math.abs(v0) && Math.abs(v1) > Math.abs(s) && Math.abs(v1) > 3.5) { var de = Math.abs(v0) - 2 * Math.abs(v1) + Math.abs(s); list.push([t, e - 1 + (de ? 0.5 * (Math.abs(v0) - Math.abs(s)) / de : 0), v1]); } v0 = v1; v1 = s; }
        cand.push(list);
      }
      sides.push({ A: A, u: [ux, uy], n: [nx, ny], L: L, cand: cand });
    }
    // giấy sáng hơn bàn (hay ngược lại) giống nhau ở cả 4 mép
    var pos = 0, neg = 0; sides.forEach(function (S) { S.cand.forEach(function (l) { var p = 0, m = 0; l.forEach(function (c) { if (c[2] > p) p = c[2]; if (-c[2] > m) m = -c[2]; }); pos += Math.min(p, 14); neg += Math.min(m, 14); }); });
    var sg = pos >= neg * 0.75 ? 1 : -1, tol = Math.max(1.6, band * 0.22), q01 = 0, qmin = 1;
    sides.forEach(function (S) {
      var P = []; S.cand.forEach(function (l) { l.forEach(function (c) { var v = c[2] * sg; if (v > 0) P.push([c[0], c[1], Math.min(1, v / 12)]); else P.push([c[0], c[1], Math.min(1, -v / 12) * 0.3]); }); });
      S.f = fitTE(P, tol * 1.6) || { m: 0, b: 0, n: 0 };
      S.hit = S.cand.map(function (l) { var h = null, bd = tol * 1.8; l.forEach(function (c) { var d = Math.abs(c[1] - S.f.m * c[0] - S.f.b); if (d < bd) { bd = d; h = c; } }); return h; });
      var nn = 0; S.hit.forEach(function (h) { if (h) nn += h[2] * sg > 0 ? 0.4 + 0.6 * Math.min(1, Math.abs(h[2]) / 12) : 0.25; }); S.cov = nn / NS; q01 += S.cov / 4; qmin = Math.min(qmin, S.cov);
      // mép cong nhẹ: đường khớp riêng cho nửa gần mỗi góc
      S.end = [0, 1].map(function (z) {
        var P2 = []; S.hit.forEach(function (h, i) { var w = z ? i / NS : 1 - i / NS; if (h && w > 0.58) P2.push([h[0], h[1], Math.min(1, Math.abs(h[2]) / 12)]); });
        var f = P2.length >= 9 ? fitTE(P2, tol) : null; return f && Math.abs(f.m - S.f.m) < 0.05 ? f : S.f;
      });
      S.near = [0, 1].map(function (z) { var c = 0, m = 7; for (var i = 0; i < m; i++) if (S.hit[z ? NS - 1 - i : i]) c++; return c / m; });
    });
    function ln(S, f) { return { p: [S.A[0] + S.n[0] * f.b, S.A[1] + S.n[1] * f.b], d: [S.u[0] + S.n[0] * f.m, S.u[1] + S.n[1] * f.m] }; }
    var out = [], inf = [];
    for (k = 0; k < 4; k++) {
      var S1 = sides[(k + 3) % 4], S2 = sides[k], l1 = ln(S1, S1.end[1]), l2 = ln(S2, S2.end[0]), den = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0]; if (Math.abs(den) < 0.2) return null;
      var tt = ((l2.p[0] - l1.p[0]) * l2.d[1] - (l2.p[1] - l1.p[1]) * l2.d[0]) / den; out.push([l1.p[0] + tt * l1.d[0], l1.p[1] + tt * l1.d[1]]);
      inf.push(S1.near[1] < 0.45 && S2.near[0] < 0.45 && S1.cov > 0.4 && S2.cov > 0.4);
    }
    return convex(out) ? { q: out, inf: inf, cov: q01, min: qmin } : null;
  }
  // Điểm chung để so các phương án: mép nhìn thấy thật + tờ giấy lớn hơn được ưu tiên nhẹ
  function rate(I, q) {
    var r = refine(I, q, Math.max(6, Math.round(I.w * 0.012))); if (!r) return null;
    var r2 = refine(I, r.q, Math.max(4, Math.round(I.w * 0.005))) || r; r = r2;
    r.s = r.cov * 0.6 + r.min * 0.45 + 0.2 * Math.sqrt(Math.min(0.8, area(r.q) / (I.w * I.h))); return r;
  }
  function pack4(I, r) {
    var o = orderQ(r.q), w = I.w, h = I.h;
    return { pts: o.map(function (p) { return [Math.max(-0.05 * w, Math.min(1.05 * w, p[0])) / I.k, Math.max(-0.05 * h, Math.min(1.05 * h, p[1])) / I.k]; }), inf: o.map(function (p) { return r.inf[r.q.indexOf(p)]; }), score: r.s, cov: r.cov, min: r.min };
  }
  /* size nhỏ + quick: dùng cho khung ngắm camera (nhanh). Mặc định: dò kỹ trên ảnh lớn */
  function detectDoc(c, size, quick, extra) {
    var I = planes(c, size || 360), ls = lineSet(I), qs = ls ? quads(I, ls) : [];
    if (quick) { if (!qs.length || qs[0].s < 0.62) return null; var r0 = refine(I, qs[0].q, 5); return r0 ? pack4(I, { q: r0.q, inf: r0.inf, s: qs[0].s, cov: r0.cov, min: r0.min }) : null; }
    var J = planes(c, 1100), z = J.k / I.k, best = null;
    qs.forEach(function (o, i) { var r = rate(J, o.q.map(function (p) { return [p[0] * z, p[1] * z]; })); if (!r) return; r.s += (o.s - qs[0].s) * 0.8 - i * 0.005; if (!best || r.s > best.s) best = r; });
    if (extra) { var e = rate(J, extra.map(function (p) { return [p[0] * J.k, p[1] * J.k]; })); if (e) { e.s += 0.2; if (!best || e.s > best.s) best = e; } }
    return best && best.cov > 0.3 && best.min > 0.08 ? pack4(J, best) : null;
  }
  function fullPts(c) { return [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]]; }
  function find(c) {
    var v = SH.vision, no = [false, false, false, false];
    return (v && v.corners ? v.corners(c, 3000) : Promise.resolve(null)).catch(function () { return null; }).then(function (m) {
      return detectDoc(c, 420, false, m) || (m ? { pts: m, inf: no } : null);
    });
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
    g.translate(o.width / 2, o.height / 2); g.rotate(k * Math.PI / 2); g.drawImage(c, -c.width / 2, -c.height / 2); g.setTransform(1, 0, 0, 1, 0, 0); return o;
  }
  /* Màu giấy tại từng vùng: chia trang thành ô nhỏ, mỗi ô lấy màu phần sáng (bỏ chữ). Ô toàn chữ đậm, ảnh hay con dấu
   * không phải màu giấy nên bị loại, rồi được điền từ các ô giấy xung quanh. Kết quả chỉ còn ánh sáng và bóng đổ. */
  function paper(d, W, H) {
    var S = Math.max(6, Math.round(Math.max(W, H) / 110)), w = Math.ceil(W / S), h = Math.ceil(H / S), n = w * h, B = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], Y = new Float32Array(n), x, y, i, c;
    var st = Math.max(1, S >> 3), hist = new Uint16Array(256);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      hist.fill(0); var cnt = 0, x0 = x * S, y0 = y * S, x1 = Math.min(W, x0 + S), y1 = Math.min(H, y0 + S), px, py, q, l;
      for (py = y0; py < y1; py += st) for (px = x0; px < x1; px += st) { q = (py * W + px) * 4; hist[(d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8]++; cnt++; }
      var acc = 0, lo = 255; for (; lo > 0; lo--) { acc += hist[lo]; if (acc >= cnt * 0.4) break; }
      var hi = 255; acc = 0; for (; hi > 0; hi--) { acc += hist[hi]; if (acc >= cnt * 0.05) break; }
      var s = [0, 0, 0], m = 0;
      for (py = y0; py < y1; py += st) for (px = x0; px < x1; px += st) { q = (py * W + px) * 4; l = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8; if (l >= lo && l <= hi) { s[0] += d[q]; s[1] += d[q + 1]; s[2] += d[q + 2]; m++; } }
      i = y * w + x; for (c = 0; c < 3; c++) B[c][i] = m ? s[c] / m : 255; Y[i] = B[0][i] * 0.3 + B[1][i] * 0.59 + B[2][i] * 0.11;
    }
    // sắc giấy chung (trung vị ở các ô sáng) để nhận ra ô có màu
    var top = Array.prototype.slice.call(Y).sort(function (a, b) { return a - b; })[Math.floor(n * 0.6)], R = [], G = [];
    for (i = 0; i < n; i++) if (Y[i] >= top * 0.8) { R.push(B[0][i] / Y[i]); G.push(B[2][i] / Y[i]); }
    var med = function (a) { a.sort(function (p, q) { return p - q; }); return a[a.length >> 1] || 1; }, mr = med(R), mb = med(G);
    // độ sáng giấy quanh ô: lớn nhất trong lân cận, hai mức gần và xa
    function maxf(a, r) { var t = new Float32Array(n), o = new Float32Array(n), j, m; for (y = 0; y < h; y++) for (x = 0; x < w; x++) { m = 0; for (j = Math.max(0, x - r); j <= Math.min(w - 1, x + r); j++) m = Math.max(m, a[y * w + j]); t[y * w + x] = m; } for (y = 0; y < h; y++) for (x = 0; x < w; x++) { m = 0; for (j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) m = Math.max(m, t[j * w + x]); o[y * w + x] = m; } return o; }
    var M1 = maxf(Y, 2), M2 = maxf(Y, 9), K = new Float32Array(n);
    for (i = 0; i < n; i++) { var tint = Math.abs(B[0][i] / (Y[i] + 1) - mr) + Math.abs(B[2][i] / (Y[i] + 1) - mb); K[i] = Y[i] > M1[i] * 0.86 && Y[i] > M2[i] * 0.5 && tint < 0.2 ? 1 : 0.0005; }
    // điền ô bị loại + làm mịn: trung bình có trọng số, từ rộng tới hẹp
    function blur(a, r) { var t = new Float32Array(n), o = new Float32Array(n), j, s; for (var p = 0; p < 2; p++) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) { s = 0; for (j = -r; j <= r; j++) s += a[y * w + Math.max(0, Math.min(w - 1, x + j))]; t[y * w + x] = s / (2 * r + 1); } o = new Float32Array(n); for (y = 0; y < h; y++) for (x = 0; x < w; x++) { s = 0; for (j = -r; j <= r; j++) s += t[Math.max(0, Math.min(h - 1, y + j)) * w + x]; o[y * w + x] = s / (2 * r + 1); } a = o; } return o; }
    var k3 = blur(K, 6), k1 = blur(K, 1), out = [];
    for (c = 0; c < 3; c++) {
      var v = new Float32Array(n); for (i = 0; i < n; i++) v[i] = B[c][i] * K[i];
      var f3 = blur(v, 6), f1 = blur(v, 1), o = new Float32Array(n);
      for (i = 0; i < n; i++) { var far = f3[i] / (k3[i] || 1e-6), a = Math.min(1, k1[i] * 1.6); o[i] = Math.max(8, (f1[i] / (k1[i] || 1e-6)) * a + far * (1 - a)); }
      out.push(o);
    }
    return { b: out, w: w, h: h, S: S };
  }
  var LOOKS = ['auto', 'color', 'gray', 'bw'];
  function lookName(k) { return { auto: T('Tự động', 'Auto', '自動'), color: T('Màu gốc', 'Original', '元の色'), gray: T('Xám', 'Gray', 'グレー'), bw: T('Đen trắng', 'B&W', '白黒') }[k]; }
  /* Làm đẹp: chia cho màu giấy tại chỗ (hết bóng, hết ám vàng) → nền về trắng đều, chữ mờ của mặt sau biến mất
   * → chữ đậm và nét hơn → mực màu, con dấu tươi hơn (chỉ tăng màu ở chỗ có màu thật, giấy và chữ đen vẫn trung tính). */
  function beautify(c, mode, clean, o2) { // clean: 0 tắt, 1 nhẹ (mặc định), 2 vừa, 3 mạnh
    if (mode === 'color') return c;
    var W = c.width, H = c.height, n = W * H, o = cv(W, H), g = o.getContext('2d'); g.drawImage(c, 0, 0);
    var im = g.getImageData(0, 0, W, H), d = im.data, bg = paper(d, W, H), w = bg.w, h = bg.h, S = bg.S, L = new Uint8Array(n), x, y, i, j, ch;
    var X0 = new Int32Array(W), XF = new Float32Array(W);
    for (x = 0; x < W; x++) { var fx = Math.max(0, Math.min(w - 1, (x + 0.5) / S - 0.5)); X0[x] = Math.min(w - 2 < 0 ? 0 : w - 2, fx | 0); XF[x] = fx - X0[x]; }
    for (y = 0, i = 0, j = 0; y < H; y++) {
      var fy = Math.max(0, Math.min(h - 1, (y + 0.5) / S - 0.5)), r0 = Math.min(Math.max(0, h - 2), fy | 0), ty = fy - r0, a0 = r0 * w, a1 = Math.min(h - 1, r0 + 1) * w;
      for (x = 0; x < W; x++, i++, j += 4) {
        var u = X0[x], u1 = Math.min(w - 1, u + 1), tx = XF[x];
        for (ch = 0; ch < 3; ch++) { var b = bg.b[ch], p = (b[a0 + u] * (1 - tx) + b[a0 + u1] * tx) * (1 - ty) + (b[a1 + u] * (1 - tx) + b[a1 + u1] * tx) * ty, v = d[j + ch] * 245 / p; d[j + ch] = v > 255 ? 255 : v; }
        L[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
      }
    }
    trimEdge(d, L, W, H);
    // độ hạt của ảnh đo ngay trên giấy trống; chỗ tối được nâng sáng nhiều nên hạt cũng to hơn (gain)
    var F, nd = new Uint32Array(256), nc = 0, gain = new Float32Array(w * h), g0 = 0, noise = 0;
    for (y = 2; y < H - 2; y += 5) for (x = 2; x < W - 2; x += 3) { i = y * W + x; if (L[i] > 170) { nd[Math.abs(L[i] - ((L[i - 2] + L[i + 2] + L[i - 2 * W] + L[i + 2 * W]) >> 2))]++; nc++; } }
    for (i = 0, j = 0; i < 256; i++) { j += nd[i]; if (j >= nc * 0.6) { noise = i; break; } } noise = Math.min(14, noise + 0.5);
    for (i = 0; i < w * h; i++) { gain[i] = 1 / (bg.b[0][i] * 0.3 + bg.b[1][i] * 0.59 + bg.b[2][i] * 0.11); g0 += gain[i]; } for (i = 0; i < w * h; i++) gain[i] = Math.max(0.6, Math.min(2.4, gain[i] * w * h / g0));
    if (noise > 1) L = grain(L, W, H, noise, gain, S, w, h);
    // điểm đen: mức của phần chữ đậm nhất; điểm trắng: sát dưới mức giấy, theo độ nhiễu thật của trang
    var hist = new Uint32Array(256); for (i = 0; i < n; i++) hist[L[i]]++;
    var acc = 0, lo = 0; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.012) { lo = i; break; } } lo = Math.min(lo, 105);
    var pk = 230; for (i = 215; i < 256; i++) if (hist[i] > hist[pk]) pk = i;
    var half = 0, need = 0; for (i = pk; i > 150; i--) need += hist[i]; for (i = pk; i > 150; i--) { half += hist[i]; if (half > need * 0.8) break; }
    var wp = Math.max(206, Math.min(230, pk - Math.max(14, (pk - i) * 1.3))), lut = new Float32Array(256);
    if (clean !== 0) { var sp = specks(d, L, W, H, wp, clean || 1, o2 && o2.keep); wipe(d, L, W, H, sp); o.specks = sp.length; o.boxes = sp.boxes || []; }
    // Như bản quét từ máy: mực than (không đen kịt), giấy trắng sạch, chuyển sắc mượt, không viền sáng quanh chữ
    var sharp = 4 * (o2 && o2.sharp != null ? o2.sharp : 0.5);
    F = soften(L, W, H, Math.max(0.8, Math.min(1.8, W / 1300)));
    var core = 1.6;
    // giấy đã hết hạt thì điểm trắng được đặt sát mức giấy hơn: nét mảnh, chữ xám, ô tô nền nhạt không bị mất
    var BK = 24, GAM, hf = new Uint32Array(256), pf = 230, tot = 0, sf = 0; for (i = 0; i < n; i += 5) hf[F[i] | 0]++;
    for (i = 215; i < 256; i++) if (hf[i] > hf[pf]) pf = i; for (i = pf; i > 180; i--) tot += hf[i]; for (i = pf; i > 180; i--) { sf += hf[i]; if (sf > tot * 0.8) break; }
    var w2 = Math.max(wp, Math.min(236, pf - Math.max(10, (pf - i) * 1.8)));
    // ảnh hơi mờ, chữ nhỏ thì mực bị loãng: kéo mức mực giữa về lại độ đậm bình thường; ảnh rõ thì không đụng tới
    var hi2 = new Uint32Array(256), inkN = 0, inkM = lo; for (i = 0; i < n; i += 3) if (L[i] < w2 - 22) { hi2[L[i]]++; inkN++; } for (i = 0, j = 0; i < 256; i++) { j += hi2[i]; if (j >= inkN * 0.4) { inkM = i; break; } }
    var tm = Math.max(0.02, Math.min(0.97, (inkM - lo) / (w2 - lo))); GAM = Math.max(1, Math.min(2, Math.log(0.42) / Math.log(tm)));
    for (i = 0; i < 256; i++) { var t = Math.max(0, Math.min(1, (i - lo) / (w2 - lo))); lut[i] = BK + (255 - BK) * Math.pow(t, GAM); }
    var A = null, C2 = null;
    if (mode === 'auto') { // sắc màu làm mịn riêng để hết hạt màu và viền tím quanh chữ
      A = new Int16Array(n); C2 = new Int16Array(n); for (i = 0, j = 0; i < n; i++, j += 4) { A[i] = (d[j] - L[i]) * 8; C2[i] = (d[j + 2] - L[i]) * 8; }
      A = soften(A, W, H, 1.3); C2 = soften(C2, W, H, 1.3);
    }
    for (y = 0, i = 0, j = 0; y < H; y++) for (x = 0; x < W; x++, i++, j += 4) {
      var f = F[i], q = L[i] - f, s = Math.abs(q), l = s <= core * 0.5 ? f : f + (q > 0 ? 1 : -1) * Math.min(s, (s - core * 0.5) * 2) * (1 + sharp * Math.min(1, s / (core * 2)));
      if (x && y && x < W - 1 && y < H - 1) { // không vượt quá sáng nhất / tối nhất quanh điểm đó: nét gọn mà không có viền
        var m0 = Math.min(L[i], L[i - 1], L[i + 1], L[i - W], L[i + W], L[i - W - 1], L[i - W + 1], L[i + W - 1], L[i + W + 1]), m1 = Math.max(L[i], L[i - 1], L[i + 1], L[i - W], L[i + W], L[i - W - 1], L[i - W + 1], L[i + W - 1], L[i + W + 1]);
        l = l < m0 ? m0 : l > m1 ? m1 : l;
      } else l = L[i];
      if (mode === 'bw') { var z = (l - 150) * 255 / 56; d[j] = d[j + 1] = d[j + 2] = z < 0 ? 0 : z > 255 ? 255 : z; continue; }
      var e0 = l | 0, e = e0 > 254 ? 255 : lut[e0] + (lut[e0 + 1] - lut[e0]) * (l - e0); if (mode === 'gray') { d[j] = d[j + 1] = d[j + 2] = e; continue; }
      var r = A[i] / 8, b2 = C2[i] / 8, gr = -(r * 77 + b2 * 29) / 150, cr = Math.max(r, b2, gr) - Math.min(r, b2, gr), k = cr < 9 ? 0 : cr > 34 ? 1 : (cr - 9) / 25; k = k * k * (3 - 2 * k);
      if (k) e = e * (1 - k) + Math.min(255, l * 1.05) * k; // mực màu, con dấu, ảnh giữ độ sáng thật
      k *= 1.18; d[j] = e + r * k; d[j + 1] = e + gr * k; d[j + 2] = e + b2 * k;
    }
    g.putImageData(im, 0, 0); return o;
  }
  // Khử hạt mà giữ cạnh: mỗi điểm chỉ lấy trung bình với các điểm quanh nó có độ sáng gần bằng, nên giấy sát chữ sạch mà nét chữ không nhoè
  function grain(L, W, H, noise, gain, S, w, h) {
    var o = new Uint8Array(L), T = [], q, k, x, y, i, off = [], sp = [], R = 2;
    for (q = 0; q < 10; q++) { var sr = Math.max(2.5, noise * 2.4 * (0.6 + q * 0.2)), t = new Float32Array(256); for (k = 0; k < 256; k++) t[k] = Math.exp(-k * k / (2 * sr * sr)); T.push(t); }
    for (y = -R; y <= R; y++) for (x = -R; x <= R; x++) if (x || y) { off.push(y * W + x); sp.push(Math.exp(-(x * x + y * y) / 5)); }
    var N = off.length;
    for (y = R; y < H - R; y++) {
      var gr = Math.min(h - 1, y / S | 0) * w;
      for (x = R; x < W - R; x++) {
        i = y * W + x; var c = L[i], tb = T[Math.min(9, Math.round((gain[gr + Math.min(w - 1, x / S | 0)] - 0.6) * 5))], a = c, b = 1;
        for (k = 0; k < N; k++) { var v = L[i + off[k]], u = tb[v > c ? v - c : c - v] * sp[k]; a += v * u; b += u; }
        o[i] = a / b + 0.5;
      }
    }
    return o;
  }
  // Làm mịn Gauss tách hai chiều (bán kính nhỏ), giữ nguyên kiểu mảng đủ chính xác cho bước làm nét
  function soften(a, W, H, sg) {
    var R = Math.max(1, Math.round(sg * 2)), K = [], t = 0, i, x, y, k, s, n = W * H, m = new Float32Array(n), o = new Float32Array(n);
    for (k = -R; k <= R; k++) { K.push(Math.exp(-k * k / (2 * sg * sg))); t += K[K.length - 1]; } for (k = 0; k < K.length; k++) K[k] /= t;
    for (y = 0; y < H; y++) for (x = 0, i = y * W; x < W; x++, i++) {
      s = a[i] * K[R];
      if (x >= R && x < W - R) for (k = 1; k <= R; k++) s += (a[i - k] + a[i + k]) * K[R + k]; else for (k = 1; k <= R; k++) s += (a[i - Math.min(k, x)] + a[i + Math.min(k, W - 1 - x)]) * K[R + k];
      m[i] = s;
    }
    for (y = 0; y < H; y++) { var y0 = y * W; for (x = 0; x < W; x++) o[y0 + x] = m[y0 + x] * K[R]; for (k = 1; k <= R; k++) { var u = Math.max(0, y - k) * W, v = Math.min(H - 1, y + k) * W, w = K[R + k]; for (x = 0; x < W; x++) o[y0 + x] += (m[u + x] + m[v + x]) * w; } }
    return o;
  }
  /* Mép giấy hơi cong nên sau khi căng phẳng còn dính viền mặt bàn mỏng: tô trắng viền đó.
   * Chỗ nào tối quá sâu vào trong (trang có dải màu, ảnh tràn lề) thì để nguyên. */
  function trimEdge(d, L, W, H) {
    var D = Math.round(Math.min(W, H) * 0.028), thr = 222;
    if (D < 3) return;
    function run(len, at) {
      var dep = new Int16Array(len), i, k;
      for (i = 0; i < len; i++) { var last = 0, ok = 0; for (k = 0; k < D; k++) { if (L[at(i, k)] < thr) { last = k + 1; ok = 0; } else if (++ok > 3 + D * 0.12) break; } dep[i] = k >= D - 1 ? -1 : last; if (Math.min(L[at(i, 0)], L[at(i, 1)], L[at(i, 2)]) >= thr) dep[i] = 0; }
      // viền bàn chạy dài liền mạch; nét chữ hay con dấu chạm mép chỉ là đoạn ngắn thì giữ lại
      for (i = 0; i < len;) { if (dep[i] <= 0) { i++; continue; } for (k = i; k < len && dep[k] > 0;) k++; if (k - i < len * 0.025 && i > 2 && k < len - 2) dep.fill(0, i, k); i = k; }
      for (i = 0; i < len; i++) { var m = 0; if (dep[i] < 0) continue; for (k = -4; k <= 4; k++) { var q = dep[Math.max(0, Math.min(len - 1, i + k))]; if (q > m) m = q; } if (m) for (k = 0; k < Math.min(D, m + 2); k++) { var p = at(i, k); L[p] = 245; d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = 245; } }
    }
    run(W, function (i, k) { return k * W + i; }); run(W, function (i, k) { return (H - 1 - k) * W + i; });
    run(H, function (i, k) { return i * W + k; }); run(H, function (i, k) { return i * W + W - 1 - k; });
  }
  /* Xoá đốm: tay cầm máy đổ bóng, bụi, vết bẩn còn sót thành đốm sau khi tăng tương phản.
   * Tách trang thành từng vệt mực rồi hỏi: vệt này có thuộc nội dung không? Chỉ xoá khi chắc chắn là không:
   *  - đốm nhỏ đứng một mình, xa mọi chữ (dấu thanh, dấu chấm, gạch đầu dòng, hàng chấm "....." luôn ở gần chữ hoặc thành hàng nên được giữ);
   *  - vệt nhạt hơn mực thật của trang nhiều lần, viền nhoè, không nằm trong dòng chữ.
   * Mực có màu (con dấu, chữ ký) không bao giờ bị xoá. L = độ sáng sau khi đã chia cho màu giấy. */
  function specks(d, L, W, H, wp, lv, keep) {
    var thr = wp - 10, n = W * H, runs = [], par = [], row0 = 0, x, y, i, j, k;
    function root(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
    for (y = 0; y < H; y++) {
      var from = row0, st = runs.length; i = y * W;
      for (x = 0; x < W;) {
        if (L[i + x] >= thr) { x++; continue; }
        var x0 = x; while (x < W && L[i + x] < thr) x++;
        var id = runs.length; runs.push([y, x0, x - 1]); par.push(id);
        while (from < st && runs[from][2] < x0 - 1) from++;
        for (k = from; k < st && runs[k][1] <= x; k++) { var a = root(k), b = root(id); if (a !== b) par[Math.max(a, b)] = Math.min(a, b); }
      }
      row0 = st;
      if (runs.length > 400000) return []; // ảnh chụp, nền hoa văn: không phải trang chữ
    }
    var C = {}, all = [];
    for (k = 0; k < runs.length; k++) {
      var r = root(k), q = runs[k], c = C[r]; if (!c) { c = C[r] = { x0: q[1], x1: q[2], y0: q[0], y1: q[0], n: 0, lo: 255, col: 0, runs: [], hs: null }; all.push(c); }
      if (q[1] < c.x0) c.x0 = q[1]; if (q[2] > c.x1) c.x1 = q[2]; c.y1 = q[0]; c.n += q[2] - q[1] + 1; c.runs.push(q);
      for (x = q[1], i = q[0] * W; x <= q[2]; x++) { var l = L[i + x]; if (l < c.lo) c.lo = l; }
    }
    // cỡ chữ và độ đậm mực của chính trang này
    var hs = [], ink = [];
    all.forEach(function (c) { c.w = c.x1 - c.x0 + 1; c.h = c.y1 - c.y0 + 1; c.m = Math.max(c.w, c.h); if (c.h > W * 0.005 && c.h < W * 0.05 && c.w < c.h * 4 && c.w > c.h * 0.2) { hs.push(c.h); ink.push(c.lo); } });
    if (hs.length < 25) return [];
    hs.sort(function (a, b) { return a - b; }); ink.sort(function (a, b) { return a - b; });
    var T = hs[hs.length >> 1], dark = wp - ink[Math.floor(ink.length * 0.4)]; if (dark < 40) return [];
    all.forEach(function (c) {
      c.r = (wp - c.lo) / dark; // 1 = đậm như chữ
      if (c.m > T * 5 && c.r > 0.35) return;
      var s = 0, v = 0; c.runs.forEach(function (q) { for (x = q[1]; x <= q[2]; x++) { j = (q[0] * W + x) * 4; var hi = Math.max(d[j], d[j + 1], d[j + 2]), lw = Math.min(d[j], d[j + 1], d[j + 2]); s += hi - lw; v++; } });
      c.col = s / v;
    });
    // vùng tam giác ở 4 góc: nơi có ghim dập và vạt giấy gập
    var MN = Math.min(W, H);
    function atCorner(c, f) { return Math.min(c.x1, W - 1 - c.x0) + Math.min(c.y1, H - 1 - c.y0) < MN * f; }
    // bản đồ khoảng cách tới nội dung chắc chắn (chữ, đường kẻ, dấu, hình)
    var g = Math.max(2, Math.round(T / 6)), w = Math.ceil(W / g), h = Math.ceil(H / g), M = new Uint8Array(w * h), D = new Float32Array(w * h).fill(1e6);
    function sure(c) { return c.r > 0.5 && (c.h > T * 0.55 || c.w > T * 1.6) || c.r > 0.3 && c.m > T * 5 || c.col > 34 && c.m > T * 0.5; }
    // vệt sát mép trang (viền giấy, bóng mép) không được tính là chữ
    var mg = Math.round(Math.min(W, H) * 0.028);
    function rim(c) { return c.col < 34 && (c.x1 < mg || c.y1 < mg || c.x0 > W - mg || c.y0 > H - mg); }
    all.forEach(function (c) { c.sure = sure(c) && !rim(c); });
    // chữ in nhạt, chữ xám: nhiều vệt cỡ chữ, đậm ngang nhau, nằm thành dòng → cũng là nội dung, dấu câu quanh nó được giữ theo
    var pale = all.filter(function (c) { return c.r > 0.14 && c.h > T * 0.4 && c.h < T * 2.6 && c.col < 40; });
    pale.forEach(function (c) { if (c.sure || rim(c)) return; var m = 0; pale.forEach(function (o) { if (o !== c && o.r > c.r * 0.6 && o.r < c.r * 1.8 && Math.abs(o.y0 + o.y1 - c.y0 - c.y1) < T * 1.2 && Math.abs(o.x0 + o.x1 - c.x0 - c.x1) < T * 8 + c.w + o.w) m += o.w > T * 2 ? 3 : 1; }); if (m >= 3) c.pale = true; });
    pale.forEach(function (c) { if (c.pale) c.sure = true; });
    // chữ thật luôn có bạn ở cạnh: vệt đặc, tròn, nhỏ hơn một chữ mà xung quanh trống hẳn là đốm
    function cells(c, f) { c.runs.forEach(function (q) { var yy = (q[0] / g | 0) * w; for (var xx = q[1] / g | 0; xx <= (q[2] / g | 0); xx++) f(yy + xx); }); }
    all.forEach(function (c) { if (c.sure) cells(c, function (i) { M[i] = 1; }); });
    function big(c) { return c.r < 0.75 ? 3 : 1.1; } // đốm nhạt hơn mực thì có thể to hơn một chữ
    all.forEach(function (c) {
      var staple = atCorner(c, 0.16) && c.m < T * 7 && c.m > T * 0.8 && c.n < c.m * T * 0.6; // ghim dập: vạch mảnh, một mình ở góc
      if (!c.sure || c.col > 34 || !staple && (c.m > T * big(c) || c.n < c.w * c.h * 0.6 || c.m > Math.min(c.w, c.h) * 2.6)) return;
      cells(c, function (i) { M[i] = 0; }); var z = 0;
      for (var yy = Math.max(0, (c.y0 - T * 2) / g | 0); yy <= Math.min(h - 1, (c.y1 + T * 2) / g | 0); yy++) for (var xx = Math.max(0, (c.x0 - T * 7) / g | 0); xx <= Math.min(w - 1, (c.x1 + T * 7) / g | 0); xx++) z += M[yy * w + xx];
      if (z) cells(c, function (i) { M[i] = 1; }); else { c.sure = false; c.staple = staple; }
    });
    all.forEach(function (c) { if (c.sure) c.runs.forEach(function (q) { var yy = (q[0] / g | 0) * w; for (x = q[1] / g | 0; x <= (q[2] / g | 0); x++) { M[yy + x] = 1; D[yy + x] = 0; } }); });
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; if (x) D[i] = Math.min(D[i], D[i - 1] + 1, y ? D[i - w - 1] + 1.4 : 1e6); if (y) D[i] = Math.min(D[i], D[i - w] + 1, x < w - 1 ? D[i - w + 1] + 1.4 : 1e6); }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) { i = y * w + x; if (x < w - 1) D[i] = Math.min(D[i], D[i + 1] + 1, y < h - 1 ? D[i + w + 1] + 1.4 : 1e6); if (y < h - 1) D[i] = Math.min(D[i], D[i + w] + 1, x ? D[i + w - 1] + 1.4 : 1e6); }
    function gap(c) { var m = 1e6; for (var yy = c.y0 / g | 0; yy <= (c.y1 / g | 0); yy++) for (var xx = c.x0 / g | 0; xx <= (c.x1 / g | 0); xx++) m = Math.min(m, D[yy * w + xx]); return m * g / T; }
    // có chữ cùng dòng trong tầm f lần cỡ chữ về hai phía
    function inLine(c, f) { var y0 = Math.max(0, ((c.y0 + c.y1) / 2 - T * 0.7) / g | 0), y1 = Math.min(h - 1, ((c.y0 + c.y1) / 2 + T * 0.7) / g | 0), x0 = Math.max(0, (c.x0 - T * f) / g | 0), x1 = Math.min(w - 1, (c.x1 + T * f) / g | 0), z = 0; for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) z += M[yy * w + xx]; return z >= 4; }
    var small = all.filter(function (c) { return !c.sure; }).sort(function (a, b) { return a.y0 - b.y0; });
    // hàng chấm, hàng gạch: từ 3 vệt giống nhau, cách đều, thẳng hàng
    function inRow(c, at) {
      var cy = (c.y0 + c.y1) / 2, cx = (c.x0 + c.x1) / 2, P = [], z, e;
      for (z = at; z >= 0 && small[z].y0 > c.y0 - T * 1.5; z--) add(small[z]); for (z = at + 1; z < small.length && small[z].y0 < c.y0 + T * 1.5; z++) add(small[z]);
      function add(o) { if (o === c || o.r < c.r * 0.55 || o.r > c.r * 1.8 || o.n > c.n * 2.6 || o.n * 2.6 < c.n) return; e = (o.x0 + o.x1) / 2 - cx; if (Math.abs(e) < T * 2.6 && Math.abs((o.y0 + o.y1) / 2 - cy) < Math.max(1.5, T * 0.16, c.h * 0.4)) P.push(e); }
      if (P.length < 2) return false; P.push(0); P.sort(function (a, b) { return a - b; }); z = P.indexOf(0);
      var near = [P[z - 1], P[z + 1], P[z - 2], P[z + 2]].map(function (v) { return v === undefined ? 0 : Math.abs(v); }), l = near[0], rr = near[1];
      return l && rr && Math.max(l, rr) < Math.min(l, rr) * 1.5 + 2 || l && near[2] && Math.abs(near[2] - 2 * l) < l * 0.6 + 2 || rr && near[3] && Math.abs(near[3] - 2 * rr) < rr * 0.6 + 2;
    }
    function crowd(c) { var m = 0; small.forEach(function (o) { if (o !== c && o.r > 0.45 && Math.abs(o.y0 + o.y1 - c.y0 - c.y1) < T * 1.2 && Math.abs(o.x0 + o.x1 - c.x0 - c.x1) < T * 12) m++; }); return m >= 3 && c.r > 0.45 || inLine(c, 2) && gap(c) < 0.8; }
    var out = [], low = T < 10;
    small.forEach(function (c, at) {
      if (c.col > 34) return;
      var G = gap(c), tiny = c.m < T * 0.6, why = 0;
      if (rim(c)) why = (c.m < T * 2.5 || c.r < 0.45) && !crowd(c) ? 1 : 0; // chữ bị cắt ở mép thì đứng thành dòng
      else if (c.r > 0.45 && c.m <= T * big(c) && c.m >= T * 0.6) why = lv > 1 && G > (lv > 2 ? 1.5 : 2) && !crowd(c) && !inLine(c, 7) && c.n > c.w * c.h * 0.6 && c.m < Math.min(c.w, c.h) * 2.6 ? 2 : 0;
      else if (tiny && c.r > 0.45) why = G > [0, 2, 1.15, 0.8][lv] && !inLine(c, [0, 7, 4, 2.5][lv]) ? 2 : 0; // đậm như mực: phải đứng hẳn một mình
      else if (c.r < 0.45) why = G > (c.r < 0.25 ? [0, 0.8, 0.5, 0.45][lv] : [0, 1.2, 0.8, 0.5][lv]) ? 3 : 0;      // nhạt: bóng, vết bẩn
      var thin = Math.min(c.w, c.h) < T * 0.3 && c.m > Math.min(c.w, c.h) * 4 && c.m > T * 0.8;
      if (why > 1 && thin) why = 0; // đoạn đường kẻ mảnh, nhạt
      if (why > 1 && low) why = 0; // ảnh quá nhỏ, dấu chấm và bụi trông như nhau: chỉ dọn viền giấy
      if (why > 1 && !(c.r < 0.2 && c.m < T * 0.35) && inRow(c, at)) why = 0;
      if (c.staple) why = 1;
      if (why && keep && keep.some(function (k) { return k[0] * W >= c.x0 - 3 && k[0] * W <= c.x1 + 3 && k[1] * H >= c.y0 - 3 && k[1] * H <= c.y1 + 3; })) why = 0; // người dùng đã lấy lại đốm này
      if (why) { c.why = why; out.push(c); }
    });
    // bóng của vạt giấy gập còn sót ở góc: mảng xám to, mềm, nhạt hơn mực
    all.forEach(function (c) { if (!c.why && !c.pale && c.col < 34 && c.r < 0.7 && c.m > T * 1.5 && Math.min(c.w, c.h) > T * 1.6 && atCorner(c, 0.3) && c.n > c.m * T * 0.5) { c.why = 1; out.push(c); } });
    out.all = all; out.thr = thr;
    out.boxes = out.filter(function (c) { return c.r > 0.2 && c.m > 2 && c.n > 5; }).sort(function (a, b) { return b.n * b.r - a.n * a.r; }).slice(0, 80).map(function (c) { return [(c.x0 + c.x1) / 2 / W, (c.y0 + c.y1) / 2 / H, c.m / MN]; });
    return out;
  }
  function wipe(d, L, W, H, list) {
    if (!list.all) return;
    var R = 2; list.forEach(function (c) { c.runs.forEach(function (q) { for (var y = Math.max(0, q[0] - R); y <= Math.min(H - 1, q[0] + R); y++) for (var x = Math.max(0, q[1] - R); x <= Math.min(W - 1, q[2] + R); x++) { var i = y * W + x; L[i] = 245; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 245; } }); });
    // phần giấy còn lại: hạt nhiễu li ti trong vùng bóng về trắng hẳn; sát nét chữ và chỗ có màu nhạt thật thì để nguyên
    var near = new Uint8Array(W * H); R = 3;
    list.all.forEach(function (c) { if (!c.why) c.runs.forEach(function (q) { for (var y = Math.max(0, q[0] - R); y <= Math.min(H - 1, q[0] + R); y++) near.fill(1, y * W + Math.max(0, q[1] - R), y * W + Math.min(W - 1, q[2] + R) + 1); }); });
    for (var i = 0, j = 0; i < W * H; i++, j += 4) if (!near[i] && L[i] >= Math.max(list.thr, 232) && Math.max(d[j], d[j + 1], d[j + 2]) - Math.min(d[j], d[j + 1], d[j + 2]) < 12) { L[i] = 245; d[j] = d[j + 1] = d[j + 2] = 245; }
  }
  // Trang đã căng phẳng + làm đẹp (lưu sẵn, chỉ tính lại khi đổi góc/kiểu/xoay)
  /* Góc bị gập (dập ghim) để lộ mặt bàn: tìm đường gập rồi tô phần ngoài bằng màu giấy nối tiếp từ vùng giấy quanh đó.
   * Đường gập = đường chéo cắt góc, suốt chiều dài đều là ranh giới giấy | không phải giấy.
   * Trả về cho từng góc [a, b]: chiều dài phần mất trên cạnh ngang và cạnh dọc (tỉ lệ theo cạnh ngắn), hoặc null. */
  function foldsOf(c, inf) {
    var I = planes(c, 520), w = I.w, h = I.h, M = Math.min(w, h), P = I.P;
    function at(x, y) { x = x < 0 ? 0 : x > w - 1 ? w - 1 : Math.round(x); y = y < 0 ? 0 : y > h - 1 ? h - 1 : Math.round(y); return y * w + x; }
    return [[0, 0, 1, 1], [w - 1, 0, -1, 1], [w - 1, h - 1, -1, -1], [0, h - 1, 1, -1]].map(function (C, k) {
      var best = null, sure = inf && inf[k];
      // góc đã biết là bị gập thì nhận cả góc nhỏ; góc khác chỉ sửa khi phần mất đủ lớn và cân, tránh tô nhầm mép giấy
      var mn = sure ? 0.025 : 0.06, rt = sure ? 3.2 : 2.2;
      for (var a = mn; a < 0.36; a *= 1.07) for (var b = Math.max(mn, a / rt); b < Math.min(0.36, a * rt); b *= 1.07) {
        var A = a * M, B = b * M, L = Math.hypot(A, B), nx = B / L * C[2], ny = A / L * C[3], hit = 0, sum = 0, N = 24; // pháp tuyến hướng vào trong giấy
        for (var i = 0; i < N; i++) {
          var t = (i + 0.5) / N, x = C[0] + C[2] * A * t, y = C[1] + C[3] * B * (1 - t);
          var i1 = at(x + nx * 3, y + ny * 3), i2 = at(x - nx * 3, y - ny * 3), l = P[0][i1] - P[0][i2], u = P[1][i1] - P[1][i2], v = P[2][i1] - P[2][i2], m = Math.sqrt(l * l + u * u + v * v);
          if (l < -4) m = 0; if (m > 5) hit++; sum += Math.min(m, 30);
        }
        var s = sum / N; if (hit < N * (sure ? 0.7 : 0.85) || s < (sure ? 6 : 14)) continue;
        s *= hit / N; if (!best || s > best.s) best = { s: s, a: a, b: b, nx: nx, ny: ny };
      }
      if (!best) return null;
      // phần ngoài đường gập phải khác giấy trên gần hết diện tích (chữ, con dấu hay đường kẻ chéo thì không)
      var ref = [0, 0, 0], q = [], A2 = best.a * M, B2 = best.b * M, r, z, j;
      for (r = 0; r < 20; r++) { z = (r + 0.5) / 20; j = at(C[0] + C[2] * A2 * z + best.nx * 7, C[1] + C[3] * B2 * (1 - z) + best.ny * 7); q.push([P[0][j], P[1][j], P[2][j]]); }
      q.sort(function (x, y) { return y[0] - x[0]; }); q = q.slice(0, 12); q.forEach(function (x) { for (z = 0; z < 3; z++) ref[z] += x[z] / q.length; });
      var diff = 0, all = 0;
      for (r = 0; r < 14; r++) for (z = 0; z < 14 - r; z++) { j = at(C[0] + C[2] * A2 * (r + 0.4) / 14.5, C[1] + C[3] * B2 * (z + 0.4) / 14.5); all++; if (P[0][j] < ref[0] + 6 && Math.abs(P[0][j] - ref[0]) + Math.abs(P[1][j] - ref[1]) + Math.abs(P[2][j] - ref[2]) > (sure ? 6 : 14)) diff++; }
      if (diff <= all * (sure ? 0.7 : 0.9)) return null;
      // vạt giấy gập nằm đè lên trang (đối xứng qua đường gập): thấy rõ hai mép của nó thì xoá luôn, dưới vạt không có gì đọc được
      // chụp nghiêng làm đỉnh vạt lệch khỏi điểm đối xứng nên dò quanh đó
      var p1 = [C[0] + C[2] * A2, C[1]], p2 = [C[0], C[1] + C[3] * B2], e0 = Math.abs(A2 * best.nx), flap = null, top = 23;
      for (var gu = -6; gu <= 6; gu++) for (var gv = -6; gv <= 6; gv++) {
        var Q = [C[0] + 2 * e0 * best.nx + gu * e0 * 0.09, C[1] + 2 * e0 * best.ny + gv * e0 * 0.09], tot = 0, low = 16;
        [p1, p2].forEach(function (E) {
          var dx = Q[0] - E[0], dy = Q[1] - E[1], l = Math.hypot(dx, dy) || 1, mx = -dy / l, my = dx / l, n = 0;
          if (mx * ((p1[0] + p2[0]) / 2 - Q[0]) + my * ((p1[1] + p2[1]) / 2 - Q[1]) > 0) { mx = -mx; my = -my; } // hướng ra ngoài vạt
          for (var i = 0; i < 16; i++) { var t = 0.1 + 0.8 * i / 15, x = E[0] + dx * t, y = E[1] + dy * t; if (P[0][at(x + mx * 3, y + my * 3)] - P[0][at(x - mx * 3, y - my * 3)] > 5) n++; }
          tot += n; low = Math.min(low, n);
        });
        if (low >= 10 && tot - (gu * gu + gv * gv) * 0.02 > top) { top = tot - (gu * gu + gv * gv) * 0.02; flap = [(Q[0] - C[0]) * C[2] / M, (Q[1] - C[1]) * C[3] / M]; }
      }
      // mặt sau tờ giấy là mảng trơn, sẫm đều hơn giấy; có chữ lẫn bên trong thì đó là nội dung trang, không được xoá
      if (flap) {
        var fx = flap[0] * M, fy = flap[1] * M, V = []; for (r = 1; r < 12; r++) for (z = 1; z < 12 - r; z++) { var w1 = r / 12, w2 = z / 12, w3 = 1 - w1 - w2; V.push(P[0][at(C[0] + C[2] * (A2 * w1 + fx * w3), C[1] + C[3] * (B2 * w2 + fy * w3))]); }
        V.sort(function (x, y) { return x - y; }); var vm = V[V.length >> 1], even = V.filter(function (x) { return Math.abs(x - vm) < 11; }).length; if (even < V.length * 0.85 || vm > ref[0] + 30) flap = null;
        if (flap) { var pap = []; for (r = 0; r < 16; r++) pap.push(P[0][at(C[0] + C[2] * fx * (1.15 + r * 0.05), C[1] + C[3] * fy * (1.15 + r * 0.05))]); pap.sort(function (x, y) { return y - x; }); if (pap[4] - vm < 6) flap = null; }
      }
      return [best.a, best.b, flap];
    });
  }
  function mend(c, inf, off) {
    var F = foldsOf(c, inf).map(function (f, k) { return off && off[k] ? null : f; }); if (!F.some(Boolean)) return c;
    var W = c.width, H = c.height, M = Math.min(W, H), g = c.getContext('2d');
    F.forEach(function (f, k) {
      if (!f) return;
      var A = f[0] * M, B = f[1] * M, flap = f[2], pad = Math.max(2, M * 0.007), R = Math.ceil(Math.min(M, Math.max(A, B) * 1.7 + M * 0.06)), ox = k === 1 || k === 2 ? W - R : 0, oy = k > 1 ? H - R : 0;
      var im = g.getImageData(ox, oy, R, R), d = im.data, len = Math.hypot(A, B), x, y, i, ch, S = Math.max(1, R / 90 | 0);
      // khoảng cách có dấu tới đường gập (âm = phần bị mất)
      function dist(x, y) {
        var u = k === 1 || k === 2 ? R - 1 - x : x, v = k > 1 ? R - 1 - y : y, e = (u * B + v * A - A * B) / len; if (!flap || e < 0) return e;
        // nằm trong tam giác vạt (hai đầu đường gập và đỉnh vạt) thì cũng là phần cần tô
        var qx = flap[0] * M, qy = flap[1] * M, d1 = ((u - A) * qy - v * (qx - A)) / Math.hypot(qx - A, qy), d2 = (u * (qy - B) - (v - B) * qx) / Math.hypot(qx, qy - B);
        return Math.max(d1, -d2) - pad * 1.5;
      }
      // màu giấy quanh góc: lấy các điểm sáng, khớp mặt phẳng màu (để sáng tối chuyển dần tự nhiên)
      var pts = [], cell = Math.max(6, R / 16 | 0);
      for (y = 0; y < R; y += cell) for (x = 0; x < R; x += cell) {
        var cs = []; for (var yy = y; yy < Math.min(R, y + cell); yy += S) for (var xx = x; xx < Math.min(R, x + cell); xx += S) { if (dist(xx, yy) < pad * 2) continue; i = (yy * R + xx) * 4; cs.push([d[i] + d[i + 1] * 2 + d[i + 2], d[i], d[i + 1], d[i + 2]]); }
        if (cs.length < 8) continue; cs.sort(function (p, q) { return p[0] - q[0]; }); var z = cs[Math.floor(cs.length * 0.75)]; pts.push([x + cell / 2, y + cell / 2, z[1], z[2], z[3], z[0]]);
      }
      if (pts.length < 6) return;
      var srt = pts.map(function (p) { return p[5]; }).sort(function (p, q) { return p - q; }), mid = srt[Math.floor(srt.length * 0.6)];
      pts = pts.filter(function (p) { return p[5] > mid * 0.82 && p[5] < mid * 1.2; });
      var K = [2, 3, 4].map(function (c1) {
        var N = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Y = [0, 0, 0], lo = 255, hi = 0;
        pts.forEach(function (p) { var v = [1, p[0] / R, p[1] / R], w = 1 / (0.15 + Math.abs(dist(p[0], p[1])) / R); for (var r = 0; r < 3; r++) { Y[r] += w * v[r] * p[c1]; for (var s = 0; s < 3; s++) N[r][s] += w * v[r] * v[s]; } lo = Math.min(lo, p[c1]); hi = Math.max(hi, p[c1]); });
        N[1][1] += 0.05 * N[0][0]; N[2][2] += 0.05 * N[0][0]; var m = Y[0] / N[0][0]; var o = solve(N, Y) || [m, 0, 0]; o.lo = lo - 6; o.hi = hi + 6; return o;
      });
      for (y = 0; y < R; y++) for (x = 0; x < R; x++) {
        var e = dist(x, y); if (e > pad * 2) continue; i = (y * R + x) * 4; var t = e < pad ? 1 : 2 - e / pad, n = (Math.random() - 0.5) * 3;
        for (ch = 0; ch < 3; ch++) { var q = K[ch], v = q[0] + q[1] * x / R + q[2] * y / R; v = Math.max(q.lo, Math.min(q.hi, v)) + n; d[i + ch] = d[i + ch] * (1 - t) + v * t; }
      }
      g.putImageData(im, ox, oy);
    });
    c.mended = F; return c;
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
  /* Mỗi trang có hai lớp: nền đã căng phẳng + làm đẹp (p.baseB), và các nét sửa tay vẽ đè lên (p.ed, xem doc/view.js).
   * Sửa tay không phải tính lại nền. Kết quả cuối ở p.outB, ảnh nhỏ ở p.thumb. */
  function base(p) {
    if (p.baseB) return unpack(p.baseB);
    var ver = p.ver;
    return p.wait.then(function () { return srcOf(p); }).then(function (src) {
      return later(function () {
        var w = warp(src, p.pts || fullPts(src)) || src, m = p.fix === false || w === src ? w : mend(w, p.inf, p.nofold);
        var o = beautify(m, p.look, p.clean, { sharp: p.sharp, keep: p.keep }), out = rotC(o, p.rot);
        if (p.ver === ver) { p.spk = o.boxes || []; p.folds = (m.mended || [0, 0, 0, 0]).map(Boolean); }
        if (src !== p.src && src !== out) free(src);
        return out;
      });
    }).then(function (out) { return pack(out).then(function (b) { if (p.ver === ver) p.baseB = b; return out; }); });
  }
  function make(p) {
    if (p.outB) return Promise.resolve();
    if (p.job) return p.job;
    var ver = p.ver, job = base(p).then(function (out) {
      var n = p.ed.length; if (n) SH.docscan.drawEdits(out.getContext('2d'), out.width, out.height, p.ed);
      var t = scaled(out, out.width, out.height, 360), w = out.width, h = out.height;
      return (n || !p.baseB ? pack(out) : Promise.resolve(p.baseB)).then(function (b) { if (out !== p.src) free(out); if (p.ver === ver) { p.outB = b; p.thumb = t; p.w = w; p.h = h; } });
    });
    p.job = job;
    function end() { if (p.job === job) p.job = null; }
    job.then(end, end);
    return job.then(function () { return p.ver === ver ? undefined : make(p); });
  }
  function dirtyEd(p) { p.ver++; p.outB = null; p.thumb = null; p.job = null; }
  function dirty(p) { dirtyEd(p); p.baseB = null; }
  function newPage() { return { src: null, srcB: null, pts: null, inf: [false, false, false, false], look: 'auto', rot: 0, clean: 1, sharp: 0.5, keep: [], nofold: [], ed: [], outB: null, baseB: null, ver: 0, ready: false }; }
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
      var r = detectDoc(small, 240, true), q = small.width / v.videoWidth;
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
  // giữ khung nhập liệu nằm trên bàn phím iPhone
  function lift(f) {
    var v = window.visualViewport; if (!v || !f) return;
    function go() { if (!f.isConnected) { v.removeEventListener('resize', go); v.removeEventListener('scroll', go); return; } var g = window.innerHeight - v.height - v.offsetTop; f.style.transform = g > 60 ? 'translateY(' + -g + 'px)' : ''; }
    v.addEventListener('resize', go); v.addEventListener('scroll', go);
  }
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
  function allBtn(on) { return '<button class="dc-rb dc-all' + (on ? ' on' : '') + '" data-a="all" aria-label="' + T('Chọn tất cả', 'Select all', '全選択') + '"><svg viewBox="0 0 24 24"><path d="M8 4h11a2 2 0 0 1 2 2v11"/><rect x="3" y="8" width="13" height="13" rx="2.5"/><path d="m6.5 14.500 2.300 2.300 4.200-4.400"/></svg></button>'; }
  // had = số trang đã có thứ tự từ trước; ảnh vừa chọn trong Album để trống, bấm ảnh nào ghi số ảnh đó
  function order(had) {
    stopCam();
    var show = pages.slice(), seq = pages.slice(0, had), k = basis(pages);
    page(T('Thứ tự trang', 'Page order', 'ページ順'),
      '<div class="dc-grid dc-og"></div>',
      '<button class="btnp btn3d" data-a="ok"></button>', function () { grid(); }, 'dc-gd2', allBtn());
    root.querySelector('[data-a=all]').onclick = function () {
      if (seq.length === show.length) seq = []; else show.forEach(function (p) { if (seq.indexOf(p) < 0) seq.push(p); }); nums();
    };
    var g = root.querySelector('.dc-og'), ok = root.querySelector('[data-a=ok]');
    function nums() {
      show.forEach(function (p, i) {
        var c = g.children[i], n = seq.indexOf(p); c.classList.toggle('sel', n >= 0); c.querySelector('.dc-on').textContent = n >= 0 ? n + 1 : '';
      });
      ok.disabled = !seq.length; root.querySelector('[data-a=all]').classList.toggle('on', seq.length === show.length);
      ok.textContent = T('Tiếp tục', 'Continue', '次へ') + ' (' + seq.length + ' / ' + show.length + ')';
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
    // ảnh chưa đánh số: để cuối, không chọn (không mất ảnh)
    ok.onclick = function () {
      var rest = show.filter(function (p) { return seq.indexOf(p) < 0; });
      seq.forEach(function (p) { p.sel = true; }); rest.forEach(function (p) { p.sel = false; });
      pages = seq.concat(rest); grid();
    };
  }

  /* =====================================================================
   * 4. Lưới trang: chọn, đổi thứ tự (giữ rồi kéo), chạm ảnh để xem thành quả
   * ===================================================================== */
  function grid() {
    stopCam(); dropBad();
    if (!pages.length) return cap ? back() : close();
    pages.forEach(function (p) { if (p.sel === undefined) p.sel = true; });
    var nSel = function () { return pages.filter(function (p) { return p.sel; }).length; };
    var allOn = nSel() === pages.length;
    page(pages.length + ' ' + T('trang', pages.length > 1 ? 'pages' : 'page', 'ページ'), '<div class="dc-grid"></div>',
      '<div class="dc-row2">' + (pages.length > 1 ? '<button class="dc-sq" data-a="ord" aria-label="' + T('Sắp thứ tự', 'Set order', '順番を変更') + '"><svg viewBox="0 0 24 24"><path d="M10 6h11M10 12h11M10 18h11M4 4v4M3 8h2M3 14h2l-2 3h2"/></svg></button>' : '') + '<button class="btnp btn3d" data-a="pdf"></button></div>',
      ask, 'dc-gd2', allBtn(allOn));
    var gEl = root.querySelector('.dc-grid'), btn = root.querySelector('[data-a=pdf]');
    function foot() {
      var n = nSel(); btn.disabled = !n;
      btn.textContent = cap ? T('Chèn ' + n + ' trang', 'Insert ' + n + ' pages', n + 'ページを挿入') : T('Tạo PDF (' + n + ' trang)', 'Create PDF (' + n + (n > 1 ? ' pages)' : ' page)'), 'PDF作成（' + n + 'ページ）');
      root.querySelector('[data-a=all]').classList.toggle('on', n === pages.length);
    }
    function cell(p, i) {
      return '<div class="dc-pg' + (p.sel ? ' sel' : '') + '" data-i="' + i + '"><div class="dc-a4"></div><button class="dc-cb" data-a="cb">' + (p.sel ? '✓' : '') + '</button><div class="dc-no">' + (i + 1) + '</div>' + (p.ed.some(function (e) { return e.t === 'img'; }) ? '<i class="dc-sgn"></i>' : '') + '</div>';
    }
    function draw() {
      gEl.innerHTML = pages.map(cell).join('') + '<button class="dc-pg dc-add" data-a="add"><div class="dc-a4">＋</div></button>';
      foot();
      pages.forEach(function (p, i) { var m = p.thumb || p.mini; if (m) gEl.querySelector('.dc-pg[data-i="' + i + '"] .dc-a4').appendChild(copy(m)); }); // chưa làm đẹp xong thì hiện ảnh gốc
      fill();
    }
    function copy(m) { var o = cv(m.width, m.height); o.getContext('2d').drawImage(m, 0, 0); return o; }
    function fill() {
      // vẽ dần từng ô (tính góc + làm đẹp mất vài trăm ms mỗi trang)
      var q = Promise.resolve();
      pages.forEach(function (p, i) {
        q = q.then(function () { return root && root.contains(gEl) ? make(p) : null; }).then(function () { return later(function () {
          var c = gEl.querySelector('.dc-pg[data-i="' + i + '"] .dc-a4'); if (!c || !root || !root.contains(c) || !p.thumb) return;
          c.innerHTML = ''; c.appendChild(copy(p.thumb));
        }); }).catch(function () { if (p.bad && root && root.contains(gEl)) grid(); });
      });
    }
    draw();
    var ob = root.querySelector('[data-a=ord]'); if (ob) ob.onclick = function () { order(pages.length); };
    root.querySelector('[data-a=all]').onclick = function () { var on = nSel() !== pages.length; pages.forEach(function (p) { p.sel = on; }); draw(); };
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
      SH.docscan.view(pages[pr.i]);
    };
    gEl.querySelector('[data-a=add]') && (gEl.onclick = function (e) { if (e.target.closest('[data-a=add]')) camera(); });
  }

  /* =====================================================================
   * 5. Chỉnh 4 góc một trang
   * ===================================================================== */
  function edit(p) {
    var n = pages.indexOf(p); if (n < 0) return grid();
    busy(true); p.hold = true;
    srcOf(p).then(function (S) { busy(false); editPage(p, S); }, function () { busy(false); SH.docscan.view(p); });
  }
  function editPage(p, S) {
    var pts = (p.pts || fullPts(S)).map(function (q) { return q.slice(); }), inf = p.inf.slice(), touched = false;
    function out() { p.hold = false; if (S !== p.src) free(S); SH.docscan.view(p); }
    page(T('Cắt góc', 'Corners', '四隅の調整'),
      '<div class="dc-edit"><div class="sc-stage"><canvas class="sc-src"></canvas><canvas class="sc-ovl"></canvas>' +
      [0, 1, 2, 3].map(function (i) { return '<div class="sc-h dc-h' + (inf[i] ? ' inf' : '') + '" data-i="' + i + '"></div>'; }).join('') + '<canvas class="sc-loupe" hidden></canvas></div></div>',
      '<div class="dc-two"><button class="dc-soft" data-a="no">' + T('Huỷ', 'Cancel', '取消') + '</button><button class="btnp btn3d" data-a="ok">' + T('Cắt trang', 'Crop page', '切り抜く') + '</button></div>',
      out, 'dc-ed', '<button class="dc-rb" data-a="auto" aria-label="' + T('Tự tìm góc', 'Find corners', '自動検出') + '"><svg viewBox="0 0 24 24"><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></svg></button>');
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
    // góc luôn nằm trên ảnh (cho ra ngoài mép ảnh tối đa 4 điểm) để ngón tay với tới được
    function clampQ(q) { var m = 4 / B.k; return [Math.max(-m, Math.min(S.width + m, q[0])), Math.max(-m, Math.min(S.height + m, q[1]))]; }
    function scr(q) { return [B.x + q[0] * B.k, B.y + q[1] * B.k]; }
    function paint() {
      if (!B) return;
      pts = pts.map(clampQ);
      var g = ov.getContext('2d'), dpr = window.devicePixelRatio || 1; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, B.W, B.H);
      var sp = pts.map(scr);
      g.lineWidth = 2.5; g.strokeStyle = '#FFC93C'; g.fillStyle = 'rgba(255,255,255,.1)';
      g.beginPath(); sp.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill();
      for (var i = 0; i < 4; i++) { var a = sp[i], b = sp[(i + 1) % 4], d = inf[i] || inf[(i + 1) % 4]; g.setLineDash(d ? [7, 6] : []); g.strokeStyle = d ? '#FFB020' : '#FFC93C'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.setLineDash([]);
      hs.forEach(function (h, i) { h.style.left = sp[i][0] + 'px'; h.style.top = sp[i][1] + 'px'; h.classList.toggle('inf', !!inf[i]); });
    }
    function loupe(i) {
      var dpr = window.devicePixelRatio || 1, Z = 110; // phóng 3 lần so với màn hình
      lp.hidden = false; lp.width = Z * dpr; lp.height = Z * dpr; lp.classList.toggle('r', scr(pts[i])[0] < B.W / 2);
      var g = lp.getContext('2d'), c = pts[i], half = Z / 2 / 3 / B.k;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#222'; g.fillRect(0, 0, lp.width, lp.height);
      g.drawImage(S, c[0] - half, c[1] - half, half * 2, half * 2, 0, 0, lp.width, lp.height);
      g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(lp.width / 2 - 10 * dpr, lp.height / 2); g.lineTo(lp.width / 2 + 10 * dpr, lp.height / 2); g.moveTo(lp.width / 2, lp.height / 2 - 10 * dpr); g.lineTo(lp.width / 2, lp.height / 2 + 10 * dpr); g.stroke();
    }
    hs.forEach(function (h) {
      h.onpointerdown = function (e) {
        e.preventDefault(); h.setPointerCapture(e.pointerId);
        var i = +h.dataset.i, r = st.getBoundingClientRect(), at = scr(pts[i]), ox = e.clientX - r.left - at[0], oy = e.clientY - r.top - at[1]; // giữ khoảng cách ngón tay – góc, không bị giật
        function mv(ev) {
          pts[i] = clampQ([(ev.clientX - r.left - ox - B.x) / B.k, (ev.clientY - r.top - oy - B.y) / B.k]);
          inf[i] = false; touched = true; paint(); loupe(i);
        }
        function up() { h.onpointermove = h.onpointerup = h.onpointercancel = null; lp.hidden = true; }
        h.onpointermove = mv; h.onpointerup = h.onpointercancel = up;
      };
    });
    root.querySelector('[data-a=no]').onclick = out;
    root.querySelector('[data-a=auto]').onclick = function () {
      busy(true); find(S).then(function (r) { busy(false); if (!root || !root.contains(st)) return; if (r) { pts = r.pts; inf = r.inf; } else { pts = fullPts(S); inf = [false, false, false, false]; } touched = true; paint(); });
    };
    root.querySelector('[data-a=ok]').onclick = function () {
      if (JSON.stringify(pts) !== JSON.stringify(p.pts)) { p.pts = pts; p.inf = inf; p.keep = []; dirty(p); }
      out();
    };
    relay = lay;
    requestAnimationFrame(lay);
    p.wait.then(function () { if (!root || !root.contains(st) || touched || !p.pts) return; pts = p.pts.map(function (q) { return q.slice(); }); inf = p.inf.slice(); paint(); });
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
    var s = page(T('Tạo PDF', 'Create PDF', 'PDF作成'), '<div class="dc-fan"></div>', '<div class="dv-panel">' +
      '<div class="dc-fld"><input class="sh-in" id="dcName" aria-label="' + T('Tên file', 'File name', 'ファイル名') + '" value="' + esc(name) + '"><span>.pdf</span></div>' +
      '<div class="dc-paper" data-n="paper">' + [['A4', 'A4', 38, 54], ['A3', 'A3', 50, 70], ['img', T('Theo ảnh', 'Fit photo', '画像に合わせる'), 42, 46]].map(function (x) { return '<button data-v="' + x[0] + '"' + (x[0] === o.paper ? ' class="on"' : '') + '><i style="width:' + x[2] + 'px;height:' + x[3] + 'px"></i>' + x[1] + '</button>'; }).join('') + '</div>' +
      seg('place', o.place, [['fill', T('Kín trang', 'Full page', '全面')], ['white', T('Trên giấy trắng', 'On white paper', '白紙に配置')]]) +
      seg('qual', o.qual, [['s', T('Nhẹ', 'Small', '軽量')], ['m', T('Vừa', 'Medium', '標準')], ['h', T('Nét nhất', 'Best', '高画質')]]) +
      '<button class="btnp btn3d dc-go" data-a="go"></button></div>', function () { grid(); }, 'dc-v dc-mk');
    var fan = s.querySelector('.dc-fan');
    sel.slice(0, 4).reverse().forEach(function (p, i, a) {
      var t = p.thumb || p.mini; if (!t) return; var c = scaled(t, t.width, t.height, 360), k = a.length - 1 - i;
      c.style.transform = 'translateX(' + (k * 20 - 12) + 'px) rotate(' + (k * 6 - 5) + 'deg)'; fan.appendChild(c);
    });
    lift(s.querySelector('.sc-ft'));
    var go = s.querySelector('[data-a=go]');
    function label() {
      var white = o.place === 'white';
      go.textContent = white ? T('Xếp ảnh lên giấy', 'Arrange on paper', '用紙に配置') : T('Tạo và chia sẻ', 'Create and share', '作成して共有');
      var b = s.querySelector('[data-n=paper] [data-v=img]'); b.disabled = white; if (white && o.paper === 'img') { o.paper = 'A4'; mark(); }
    }
    function mark() { s.querySelectorAll('[data-n] [data-v]').forEach(function (b) { b.classList.toggle('on', o[b.parentNode.dataset.n] === b.dataset.v); }); }
    s.querySelector('.dv-panel').addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]'); if (!b || b.disabled) return;
      o[b.parentNode.dataset.n] = b.dataset.v; mark(); label();
      var sv = SH.jget(OPT_KEY) || {}; sv.paper = o.paper; sv.place = o.place; sv.qual = o.qual; SH.jset(OPT_KEY, sv);
    });
    label();
    go.onclick = function () {
      var nm = SH.docs.cleanName(s.querySelector('#dcName').value);
      busy(true);
      ready().then(function () { return finals(sel, o.place === 'white'); }).then(function (cs) {
        if (o.place === 'white') { busy(false); return compose(cs, { paper: o.paper, qual: o.qual, name: nm }); }
        return fillPdf(cs, o.paper, QUAL[o.qual]).then(function (pdf) { return deliver(nm, pdf, cs.length, sel.slice(0, 3).map(function (p) { return p.thumb ? p.thumb.toDataURL('image/jpeg', 0.8) : ''; }).filter(Boolean)); });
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
  function deliver(name, pdf, n, thumbs) {
    return SH.docs.save({ name: name, bytes: pdf, pages: n, thumbs: thumbs }).then(function (id) { return SH.docs.get(id); }).then(function (r) {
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
    page(T('Giấy trắng', 'White paper', '白紙') + ' ' + C.o.paper,
      '<div class="dc-comp"><div class="dc-desk"><div class="dc-page"><div class="dc-sheet"></div><div class="dc-top"></div></div><div class="dc-deg" hidden></div></div>' +
      (panel ? '<div class="dc-dial"><div class="dc-dh"><span>' + T('Độ xoay', 'Rotation', '回転') + '</span><b class="dc-dv"></b></div><input type="range" min="-180" max="180" step="1" class="dc-rg">' +
        '<div class="dc-qk">' + [0, 90, 180, 270].map(function (a) { return '<button data-q="' + a + '">' + a + '°</button>'; }).join('') + '<button data-d="-1">↺ 1°</button><button data-d="1">↻ 1°</button></div></div>'
        : '<div class="dc-strip">' + C.pages.map(function (x, i) { return '<button class="dc-sp' + (i === C.cur ? ' on' : '') + '" data-p="' + i + '"><canvas></canvas><i>' + (i + 1) + '</i></button>'; }).join('') + '<button class="dc-sp dc-spadd" data-p="add">＋</button></div>' +
        '<div class="dc-tools"><button class="sc-ghost" data-a="cam">' + CIC.cam + '<span>' + T('Chụp', 'Scan', '撮影') + '</span></button><button class="sc-ghost" data-a="lib">' + CIC.img + '<span>' + T('Ảnh có sẵn', 'Photos', '写真') + '</span></button><button class="sc-ghost" data-a="top">' + CIC.top + '<span>' + T('Lên trên', 'To front', '前面へ') + '</span></button><button class="sc-ghost" data-a="del">' + CIC.del + '<span>' + T('Xoá', 'Delete', '削除') + '</span></button></div>') + '</div>',
      panel ? '<div class="dc-two"><button class="sc-ghost" data-a="cancel">' + T('Huỷ', 'Cancel', '取消') + '</button><button class="btnp btn3d" data-a="ok">✓ ' + T('Xong', 'Done', '完了') + '</button></div>'
        : '<button class="btnp btn3d" data-a="make">' + T('Tạo PDF (' + n + ' trang)', 'Create PDF (' + n + (n > 1 ? ' pages)' : ' page)'), 'PDF作成（' + n + 'ページ）') + '</button>',
      function () { if (panel) return drawComp(); comp = null; grid(); }, 'dc-v dc-cp');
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
    // phần dùng chung cho màn xem thành quả và các công cụ (doc/view.js)
    _in: {
      page: page, grid: function () { grid(); }, crop: edit, busy: busy, later: later, lift: lift, make: make, base: base, dirty: dirty, dirtyEd: dirtyEd, unpack: unpack, scaled: scaled, cv: cv, el: el, free: free,
      srcOf: srcOf, warp: warp, fullPts: fullPts, mend: mend, beautify: beautify, rotC: rotC, LOOKS: LOOKS, lookName: lookName,
      pages: function () { return pages; }, root: function () { return root; }, relay: function (f) { relay = f; },
      drop: function (p) { var i = pages.indexOf(p); if (i >= 0) pages.splice(i, 1); }
    },
    _test: { detectDoc: detectDoc, find: find, warp: warp, beautify: beautify, mend: mend, foldsOf: foldsOf, makePdf: makePdf, fillPdf: fillPdf, pages: function () { return pages; }, comp: function () { return comp; } }
  };
})();
