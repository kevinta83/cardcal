/* MeishiDesk — phần tính toán trên điểm ảnh của tính năng quét tài liệu: tìm 4 góc giấy, căng phẳng, làm đẹp, vá góc gập, lọc đốm.
 * Không đụng tới giao diện, nên chạy được ở hai nơi: trong trang (SalesHub.pixels) và trong luồng nền (Worker, cuối file).
 * Chạy nền để lúc app đang xử lý trang thì vuốt, phóng to vẫn mượt. */
(function (G) {
  'use strict';
  var MAXPX = 2400;
  function cv(w, h) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (typeof document === 'undefined') return new OffscreenCanvas(w, h); var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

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
  /* Khổ thật của tờ giấy. Chụp nghiêng làm chiều xa máy ngắn lại, nên không đo thẳng trên ảnh mà tính ngược phép chiếu của ống kính
   * ra tỉ lệ dài/rộng, rồi đưa về đúng khổ A (A4, A3 cùng tỉ lệ). Mọi trang vì vậy bằng nhau dù chụp nghiêng khác nhau.
   * fit: 'A' = luôn là khổ A, 'free' = theo đúng tờ giấy, bỏ trống = khổ A trừ khi rõ ràng là giấy khác (hoá đơn dài, danh thiếp). */
  function shape(sw, sh, p, fit, max) {
    var d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }, W = Math.max(d(p[0], p[1]), d(p[3], p[2])), H = Math.max(d(p[0], p[3]), d(p[1], p[2]));
    if (W < 20 || H < 20) return null;
    var D = Math.max(sw, sh), m = [p[0], p[1], p[3], p[2]].map(function (q) { return [(q[0] - sw / 2) / D, (q[1] - sh / 2) / D, 1]; }), r = H / W;
    function x3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    var c14 = x3(m[0], m[3]), k2 = dot(c14, m[2]) / dot(x3(m[1], m[3]), m[2]), k3 = dot(c14, m[1]) / dot(x3(m[2], m[3]), m[1]);
    if (isFinite(k2) && isFinite(k3) && k2 > 0 && k3 > 0) {
      var u = [0, 1, 2].map(function (i) { return k2 * m[1][i] - m[0][i]; }), v = [0, 1, 2].map(function (i) { return k3 * m[2][i] - m[0][i]; });
      var f2 = Math.abs(u[2] * v[2]) > 1e-4 ? -(u[0] * v[0] + u[1] * v[1]) / (u[2] * v[2]) : 0; if (!(f2 > 0.36 && f2 < 4)) f2 = 0.64; // tiêu cự: tính được thì dùng, không thì lấy của máy ảnh điện thoại
      var q = Math.sqrt(((v[0] * v[0] + v[1] * v[1]) / f2 + v[2] * v[2]) / ((u[0] * u[0] + u[1] * u[1]) / f2 + u[2] * u[2])); if (q > r * 0.6 && q < r * 1.7) r = q;
    }
    var l = Math.max(r, 1 / r), isA = fit === 'A' || fit !== 'free' && l > 1.17 && l < 1.75;
    if (isA) r = r >= 1 ? A4 : 1 / A4;
    W = Math.max(W, H / r); H = W * r; var k = Math.min(1, (max || MAXPX) / Math.max(W, H));
    return { W: Math.round(W * k), H: Math.round(H * k), fit: isA ? 'A' : 'free' };
  }
  function warp(src, p, max, fit) {
    var z = shape(src.width, src.height, p, fit, max); if (!z) return null; var W = z.W, H = z.H;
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
  function paper(d, W, H, card) {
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
    if (card) return { b: B.map(function (a) { return plane2(a, Y, w, h); }), w: w, h: h, S: S };
    var k3 = blur(K, 6), k1 = blur(K, 1), out = [];
    for (c = 0; c < 3; c++) {
      var v = new Float32Array(n); for (i = 0; i < n; i++) v[i] = B[c][i] * K[i];
      var f3 = blur(v, 6), f1 = blur(v, 1), o = new Float32Array(n);
      for (i = 0; i < n; i++) { var far = f3[i] / (k3[i] || 1e-6), a = Math.min(1, k1[i] * 1.6); o[i] = Math.max(8, (f1[i] / (k1[i] || 1e-6)) * a + far * (1 - a)); }
      out.push(o);
    }
    return { b: out, w: w, h: h, S: S };
  }
  /* Làm đẹp: chia cho màu giấy tại chỗ (hết bóng, hết ám vàng) → nền về trắng đều, chữ mờ của mặt sau biến mất
   * → chữ đậm và nét hơn → mực màu, con dấu tươi hơn (chỉ tăng màu ở chỗ có màu thật, giấy và chữ đen vẫn trung tính). */
  /* Danh thiếp: mảng màu nhạt là thiết kế của thẻ, không phải bóng. Nên chỉ bù một mặt sáng cong đều (bậc hai) khớp với nền thẻ;
   * ô nào tối hơn mặt đó (chữ, mảng màu) bị loại dần rồi khớp lại. Nhờ vậy ô nền xám, xanh nhạt vẫn còn. */
  function plane2(a, Y, w, h) {
    var n = w * h, on = new Uint8Array(n), f = new Float32Array(n), it, i, j, k, v, s = Array.prototype.slice.call(Y).sort(function (p, q) { return p - q; })[n >> 1];
    function bas(i) { var x = (i % w) / w * 2 - 1, y = (i / w | 0) / h * 2 - 1; return [1, x, y, x * x, x * y, y * y]; }
    function fit(src) {
      var M = [], c = []; for (j = 0; j < 6; j++) M.push([0, 0, 0, 0, 0, 0, 0]);
      for (i = 0; i < n; i++) if (on[i]) { v = bas(i); for (j = 0; j < 6; j++) { for (k = 0; k < 6; k++) M[j][k] += v[j] * v[k]; M[j][6] += v[j] * src[i]; } }
      for (j = 0; j < 6; j++) M[j][j] += j > 2 ? n * 0.002 : 1e-3;
      for (j = 0; j < 6; j++) { var b = j; for (k = j + 1; k < 6; k++) if (Math.abs(M[k][j]) > Math.abs(M[b][j])) b = k; var t = M[j]; M[j] = M[b]; M[b] = t; for (k = 0; k < 6; k++) if (k !== j) { var q = M[k][j] / M[j][j]; for (i = j; i < 7; i++) M[k][i] -= q * M[j][i]; } }
      for (j = 0; j < 6; j++) c.push(M[j][6] / M[j][j]);
      for (i = 0; i < n; i++) { v = bas(i); f[i] = 0; for (j = 0; j < 6; j++) f[i] += c[j] * v[j]; }
    }
    for (i = 0; i < n; i++) on[i] = Y[i] > s * 0.7 ? 1 : 0;
    for (it = 0; it < 10; it++) { fit(Y); var lim = 0.9 + it * 0.007; for (i = 0; i < n; i++) on[i] = Y[i] > f[i] * lim ? 1 : 0; }
    fit(a); return f.map(function (z) { return Math.max(8, z); });
  }
  function step01(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function beautify(c, mode, clean, o2) { // clean: 0 tắt, 1 nhẹ (mặc định), 2 vừa, 3 mạnh
    if (mode === 'color') return c;
    var W = c.width, H = c.height, n = W * H, o = cv(W, H), g = o.getContext('2d'); g.drawImage(c, 0, 0);
    var im = g.getImageData(0, 0, W, H), d = im.data, bg = paper(d, W, H, o2 && o2.card), w = bg.w, h = bg.h, S = bg.S, L = new Uint8Array(n), x, y, i, j, ch;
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
    if (!o2 || !o2.card) flatten(d, L, W, H);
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
    var A = null, C2 = null, Dk = null;
    if (mode === 'auto') { // sắc màu làm mịn riêng để hết hạt màu và viền tím quanh chữ
      A = new Int16Array(n); C2 = new Int16Array(n); Dk = new Int16Array(n); for (i = 0, j = 0; i < n; i++, j += 4) { A[i] = (d[j] - L[i]) * 8; C2[i] = (d[j + 2] - L[i]) * 8; Dk[i] = Math.max(0, 245 - L[i]) * 8; }
      var sg = Math.max(1.6, Math.min(3, W / 700)); A = soften(A, W, H, sg); C2 = soften(C2, W, H, sg); Dk = soften(Dk, W, H, sg);
    }
    for (y = 0, i = 0, j = 0; y < H; y++) for (x = 0; x < W; x++, i++, j += 4) {
      var f = F[i], q = L[i] - f, s = Math.abs(q), l = s <= core * 0.5 ? f : f + (q > 0 ? 1 : -1) * Math.min(s, (s - core * 0.5) * 2) * (1 + sharp * Math.min(1, s / (core * 2)));
      if (x && y && x < W - 1 && y < H - 1) { // không vượt quá sáng nhất / tối nhất quanh điểm đó: nét gọn mà không có viền
        var m0 = Math.min(L[i], L[i - 1], L[i + 1], L[i - W], L[i + W], L[i - W - 1], L[i - W + 1], L[i + W - 1], L[i + W + 1]), m1 = Math.max(L[i], L[i - 1], L[i + 1], L[i - W], L[i + W], L[i - W - 1], L[i - W + 1], L[i + W - 1], L[i + W + 1]);
        l = l < m0 ? m0 : l > m1 ? m1 : l;
      } else l = L[i];
      if (mode === 'bw') { var z = (l - 150) * 255 / 56; d[j] = d[j + 1] = d[j + 2] = z < 0 ? 0 : z > 255 ? 255 : z; continue; }
      var e0 = l | 0, e = e0 > 254 ? 255 : lut[e0] + (lut[e0 + 1] - lut[e0]) * (l - e0); if (mode === 'gray') { d[j] = d[j + 1] = d[j + 2] = e; continue; }
      /* Màu tính theo "độ màu trên mỗi phần mực": nét bút mảnh bị nhoè vào giấy trắng vẫn giữ đúng màu của mực,
       * không bị pha loãng thành xám. Mực đen (độ màu rất thấp) vẫn là đen. */
      var den = Math.max(24, Dk[i] / 8), r = A[i] / 8 / den, b2 = C2[i] / 8 / den, gr = -(r * 77 + b2 * 29) / 150, cs = Math.max(r, b2, gr) - Math.min(r, b2, gr);
      var vv = (o2 && o2.vivid) || 0, blue = b2 > r && b2 > gr, k = step01((cs - (blue ? 0.06 : 0.11) * (1 - 0.4 * vv)) / 0.07) * step01((cs * den - 7 + 2 * vv) / 10); // vv: thanh kéo Màu sắc
      if (!k) { d[j] = d[j + 1] = d[j + 2] = e; continue; }
      var red = r > b2 && r > gr && gr < r * 0.2 && b2 < r * 0.35, dark = Math.min(den, Math.max(0, 245 - l));
      if (den <= 24) dark = Math.max(dark, 24 * Math.min(1, cs)); // vùng màu nhạt (bút dạ quang, ô tô nền)
      var ec = Math.min(255, l * (blue ? 0.92 : 1.05)); if (e > ec) ec += (e - ec) * step01((l - 160) / 60); // sát giấy thì để trắng, không thành viền xám
      e = e * (1 - k) + ec * k; // mực màu, con dấu, ảnh giữ độ sáng thật
      // càng nhạt màu thì đẩy tươi càng nhiều; mực xanh đẩy mạnh hơn vì máy ảnh hay làm xỉn, con dấu đỏ tươi thêm một chút
      k *= dark * ((blue ? 1.45 : red ? 1.48 : 1.18) + (blue ? 1 : 0.2) * Math.max(0, 1 - cs / 0.8)) * (1 + 0.9 * vv); d[j] = e + r * k; d[j + 1] = e + gr * k; d[j + 2] = e + b2 * k;
    }
    g.putImageData(im, 0, 0); return o;
  }
  /* Bóng còn sót sau lượt cân sáng đầu: vạt giấy gập ở góc, nếp nhăn, mép giấy cong. Đó là mảng xám trung tính chuyển dần.
   * Chia ô nhỏ, lấy mức giấy của từng ô, gom các ô xám liền nhau thành mảng: mảng vuông vức đều màu là ô tô nền của bảng thì giữ,
   * mảng quá tối giữa trang là hình ảnh thì giữ, còn lại chia thêm một lần cho hết bóng (chữ nằm trong bóng vẫn còn). */
  function flatten(d, L, W, H) {
    var S = Math.max(4, Math.round(Math.min(W, H) / 200)), w = Math.ceil(W / S), h = Math.ceil(H / S), n = w * h, Q = new Float32Array(n), C = new Uint8Array(n), hist = new Uint16Array(256), x, y, i, k, px, py, M = Math.min(w, h);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      hist.fill(0); var cnt = 0, col = 0; for (py = y * S; py < Math.min(H, y * S + S); py++) for (px = x * S; px < Math.min(W, x * S + S); px += 1) { i = py * W + px; hist[L[i]]++; cnt++; var a = d[i * 4], b = d[i * 4 + 2]; col += Math.abs(a - b) + Math.abs(a - d[i * 4 + 1]); }
      var acc = 0; for (k = 255; k > 0; k--) { acc += hist[k]; if (acc >= cnt * 0.3) break; } Q[y * w + x] = k; C[y * w + x] = col / cnt > 26 ? 1 : 0;
    }
    // ô nằm lọt trong nét chữ to thì lấy mức giấy của ô sáng cạnh nó, để chữ không bị coi là bóng
    var R = new Float32Array(n), T = new Float32Array(n), G = new Float32Array(n).fill(245), seen = new Uint8Array(n), any = false;
    function ext(a, o, up) { for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var m = a[y * w + x]; for (var v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (var u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) { var z = a[v * w + u]; if (up ? z > m : z < m) m = z; } o[y * w + x] = m; } }
    ext(Q, T, true); ext(T, R, false);
    for (i = 0; i < n; i++) if (R[i] < 243 && !C[i] && !seen[i]) {
      var st = [i], c = [], x0 = w, x1 = 0, y0 = h, y1 = 0, lo = 255, corner = 0, hi = 0, sum = 0; seen[i] = 1;
      while (st.length) { k = st.pop(); c.push(k); x = k % w; y = k / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); lo = Math.min(lo, R[k]); hi = Math.max(hi, R[k]); sum += R[k]; if (Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) < M * 0.34) corner++;
        [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y ? k - w : -1, y < h - 1 ? k + w : -1].forEach(function (z) { if (z >= 0 && !seen[z] && R[z] < 243 && !C[z]) { seen[z] = 1; st.push(z); } }); }
      var bw = x1 - x0 + 1, bh = y1 - y0 + 1, full = c.length / (bw * bh), inCorner = corner > c.length * 0.8;
      var fill = full > 0.8 && bw > 3 && bh > 2 && Math.abs(sum / c.length - lo) < 14; // ô tô nền
      var srt = c.map(function (z) { return R[z]; }).sort(function (a, b) { return a - b; }), dk = srt[Math.floor(srt.length * 0.12)];
      if (fill || dk < (inCorner ? 95 : 188)) continue;
      any = true; c.forEach(function (z) { G[z] = Math.max(R[z], dk * 0.92); });
    }
    if (!any) return;
    ext(G, T, false); for (i = 0; i < n; i++) T[i] = Math.max(T[i], G[i] * 0.94); // nới bóng ra một ô để sạch mép; riêng nét chữ thì chia theo mức giấy đúng chỗ nó, không bị phai
    for (y = 0, i = 0; y < H; y++) { var fy = Math.max(0, Math.min(h - 1, (y + 0.5) / S - 0.5)), r0 = Math.min(Math.max(0, h - 2), fy | 0), ty = fy - r0, r1 = Math.min(h - 1, r0 + 1);
      for (x = 0; x < W; x++, i++) { var fx = Math.max(0, Math.min(w - 1, (x + 0.5) / S - 0.5)), c0 = Math.min(Math.max(0, w - 2), fx | 0), c1 = Math.min(w - 1, c0 + 1), tx = fx - c0;
        var a0 = r0 * w + c0, a1 = r0 * w + c1, b0 = r1 * w + c0, b1 = r1 * w + c1, gg = (T[a0] * (1 - tx) + T[a1] * tx) * (1 - ty) + (T[b0] * (1 - tx) + T[b1] * tx) * ty; if (gg > 244) continue;
        if (L[i] < gg * 0.86) gg = Math.max(gg, (G[a0] * (1 - tx) + G[a1] * tx) * (1 - ty) + (G[b0] * (1 - tx) + G[b1] * tx) * ty); var f = 246 / gg, j = i * 4;
        L[i] = Math.min(255, L[i] * f); d[j] = Math.min(255, d[j] * f); d[j + 1] = Math.min(255, d[j + 1] * f); d[j + 2] = Math.min(255, d[j + 2] * f); } }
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
    var all = foldsOf(c, inf); c.found = all.map(Boolean); var F = all.map(function (f, k) { return off && off[k] ? null : f; }); if (!F.some(Boolean)) return c;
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
  /* ---------- Đũa thần của Ví giấy tờ ----------
   * Dùng đúng thuật toán làm đẹp danh thiếp (beautify, card): cân sáng, giấy sạch, chữ đậm nét, mực màu và con dấu tươi.
   * Khác danh thiếp ở hai chỗ: vùng ảnh chân dung (mảng đặc, không phải chữ) chỉ sáng và nét thêm, không bị "scan" thành đen trắng;
   * thẻ nền tối hoặc màu đậm thì kéo dải sáng, tăng nét. k (0..1): mức hiệu ứng, trộn với ảnh gốc. */
  function cardTone(c, k) {
    if (!(k > 0)) return c;
    var W = c.width, H = c.height, o = cv(W, H), g = o.getContext('2d', { willReadFrequently: true }), s = stats(c), soft = gradeTone(lift(c, s), { c: 0.1, s: 0.55, v: 0.22 }), q;
    g.drawImage(soft, 0, 0);
    var m = s.pale ? solid(c) : 'all';
    if (m !== 'all') {
      var b = beautify(c, 'auto', 0, { sharp: 0.5, card: true }); ink(b);
      if (m) { q = b.getContext('2d'); q.globalCompositeOperation = 'destination-out'; q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(m, 0, 0, W, H); q.globalCompositeOperation = 'source-over'; }
      g.drawImage(b, 0, 0);
    }
    if (k < 1) { g.globalAlpha = 1 - k; g.drawImage(c, 0, 0); g.globalAlpha = 1; }
    return o;
  }
  function small(c, w) { var t = cv(w, Math.max(8, Math.round(w * c.height / c.width))), g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height); return { w: t.width, h: t.height, d: g.getImageData(0, 0, t.width, t.height).data }; }
  // dải sáng của ảnh, và thẻ có phải nền sáng không
  function stats(c) {
    var t = small(c, 96), h = new Uint32Array(256), n = t.w * t.h, i, j, a = 0, lo = 0, hi = 255, pale = 0;
    for (i = 0, j = 0; i < n; i++, j += 4) { var r = t.d[j], q = t.d[j + 1], b = t.d[j + 2], mx = Math.max(r, q, b), mn = Math.min(r, q, b); h[(r * 77 + q * 150 + b * 29) >> 8]++; }
    for (i = 0; i < 256; i++) { a += h[i]; if (a > n * 0.01) { lo = i; break; } } for (a = 0, i = 255; i >= 0; i--) { a += h[i]; if (a > n * 0.04) { hi = i; break; } }
    for (i = 0, j = 0; i < n; i++, j += 4) { mx = Math.max(t.d[j], t.d[j + 1], t.d[j + 2]); mn = Math.min(t.d[j], t.d[j + 1], t.d[j + 2]); if (mx > Math.max(60, hi * 0.52) && mx - mn < mx * 0.3) pale++; }      // so với chỗ sáng nhất của chính ảnh: chụp thiếu sáng vẫn nhận ra thẻ nền sáng
    return { lo: Math.min(lo, 70), hi: Math.max(hi, 110), pale: pale > n * 0.6 };
  }
  function lift(c, s) { // kéo dải sáng ra đủ, giữ sắc màu
    var W = c.width, H = c.height, o = cv(W, H), g = o.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0);
    var im = g.getImageData(0, 0, W, H), d = im.data, L = new Uint8ClampedArray(256), lo = s.lo * (s.pale ? 0.75 : 0.3), k = Math.min(s.pale ? 1.9 : 1.6, 246 / Math.max(60, s.hi - lo)), i; for (i = 0; i < 256; i++) L[i] = (i - lo) * k + 4 * (1 - i / 255);
    for (i = 0; i < d.length; i += 4) { d[i] = L[d[i]]; d[i + 1] = L[d[i + 1]]; d[i + 2] = L[d[i + 2]]; } g.putImageData(im, 0, 0); return o;
  }
  // mặt nạ (canvas nhỏ, độ trong) của các mảng đặc tối hoặc đậm màu, đủ lớn: ảnh chân dung, hình in. Chữ và hoa văn thưa không tính
  function solid(c) {
    var t = small(c, 240), w = t.w, h = t.h, n = w * h, a = new Float32Array(n), a2 = new Uint8Array(n), b = new Float32Array(n), i, j, x, y, z, R = 4, l = new Float32Array(n), pr = new Float32Array(h), pc = new Float32Array(w), pm = 0, near = 0;
    // độ sáng của giấy tại từng chỗ = mức sáng của hàng x mức sáng của cột: bóng đổ một bên thẻ không bị nhầm là ảnh
    for (i = 0, j = 0; i < n; i++, j += 4) l[i] = (t.d[j] * 77 + t.d[j + 1] * 150 + t.d[j + 2] * 29) / 256;
    var p88 = function (v) { v.sort(function (e1, e2) { return e1 - e2; }); return v[Math.floor(v.length * 0.88)]; }, V;
    for (y = 0; y < h; y++) pr[y] = p88(Array.prototype.slice.call(l, y * w, y * w + w));
    for (x = 0; x < w; x++) { V = []; for (y = 0; y < h; y++) V.push(l[y * w + x] / Math.max(20, pr[y])); pc[x] = p88(V); }
    pm = p88(Array.prototype.slice.call(pc));
    for (i = 0, j = 0; i < n; i++, j += 4) {
      var pa = Math.max(20, pr[(i / w) | 0] * Math.min(1, pc[i % w] / Math.max(0.2, pm))), sat = (Math.max(t.d[j], t.d[j + 1], t.d[j + 2]) - Math.min(t.d[j], t.d[j + 1], t.d[j + 2])) / pa;
      a[i] = l[i] < pa * 0.82 || sat > 0.3 ? 1 : 0; a2[i] = l[i] < pa * 0.93 || sat > 0.3 ? 1 : 0; if (l[i] > pa * 0.9) near++;
    }
    if (near < n * 0.5) return 'all';      // quá nửa không phải giấy: cả trang là một tấm ảnh
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var sum = 0, m = 0; for (var dy = -R; dy <= R; dy++) for (var dx = -R; dx <= R; dx++) { var X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; sum += a[Y * w + X]; m++; } b[y * w + x] = sum / m > 0.72 ? 1 : 0; }
    var seen = new Uint8Array(n), keep = new Uint8Array(n), any = false;
    for (i = 0; i < n; i++) {
      if (!b[i] || seen[i]) continue; var st = [i], L = [], x0 = w, x1 = 0, y0 = h, y1 = 0; seen[i] = 1;
      while (st.length) { z = st.pop(); L.push(z); x = z % w; y = (z / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x && b[z - 1] && !seen[z - 1]) { seen[z - 1] = 1; st.push(z - 1); } if (x < w - 1 && b[z + 1] && !seen[z + 1]) { seen[z + 1] = 1; st.push(z + 1); } if (y && b[z - w] && !seen[z - w]) { seen[z - w] = 1; st.push(z - w); } if (y < h - 1 && b[z + w] && !seen[z + w]) { seen[z + w] = 1; st.push(z + w); } }
      var bw = x1 - x0 + 1, bh = y1 - y0 + 1, face = L.length > n * 0.012 && bw > w * 0.09 && bh > h * 0.16 && bw < w * 0.75 && bh / bw > 0.55 && L.length > bw * bh * 0.4; if (!face) continue; any = true;
      // nới từng cạnh ra đúng mép ảnh, không lấn sang nền thẻ (tránh viền xám quanh ảnh)
      var row = function (yy) { for (var c0 = 0, q0 = x0; q0 <= x1; q0++) c0 += a2[yy * w + q0]; return c0 > bw * 0.8; }, col = function (xx) { for (var c0 = 0, q0 = y0; q0 <= y1; q0++) c0 += a2[q0 * w + xx]; return c0 > bh * 0.8; }, e;
      for (e = 0; e < 12 && y0 > 0 && row(y0 - 1); e++) y0--; for (e = 0; e < 12 && y1 < h - 1 && row(y1 + 1); e++) y1++; for (e = 0; e < bw * 0.6 && x0 > 0 && col(x0 - 1); e++) x0--; for (e = 0; e < bw * 0.6 && x1 < w - 1 && col(x1 + 1); e++) x1++;
      for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) keep[y * w + x] = 1;      // lấy cả khung chữ nhật: nền ảnh thẻ cũng thuộc về ảnh
    }
    if (!any) return null;
    var o = cv(w, h), g = o.getContext('2d'), im = g.createImageData(w, h);
    for (i = 0; i < n; i++) im.data[i * 4 + 3] = keep[i] * 255;
    g.putImageData(im, 0, 0); return o;
  }
  // mực màu (con dấu, tiêu đề đỏ, xanh) đậm lại sau khi nền được kéo trắng
  function ink(c) {
    var g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, c.width, c.height), d = im.data, i, q, mx, mn;
    for (i = 0; i < d.length; i += 4) { mx = Math.max(d[i], d[i + 1], d[i + 2]); mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx - mn < 24) continue; q = 1 + 0.42 * Math.min(1, (mx - mn - 24) / 50); d[i] = 255 - (255 - d[i]) * q; d[i + 1] = 255 - (255 - d[i + 1]) * q; d[i + 2] = 255 - (255 - d[i + 2]) * q; }
    g.putImageData(im, 0, 0);
  }
  function clampI(v, n) { return v < 0 ? 0 : v >= n ? n - 1 : v; }
  // Chỉnh màu của Ví giấy tờ g = {e: phơi sáng, t: nhiệt độ, s: độ nét, v: rực rỡ, c: tương phản}, mỗi giá trị -1..1
  function gradeOn(g) { return !!(g && (g.e || g.t || g.s || g.v || g.c)); }
  function gradeTone(c, g) {
    var W = c.width, H = c.height, o = cv(W, H), q = o.getContext('2d', { willReadFrequently: true }); q.drawImage(c, 0, 0);
    var im = q.getImageData(0, 0, W, H), d = im.data, n = W * H, i, j, x, y, t = g.t || 0, v = g.v || 0, ct = g.c || 0, sh = g.s || 0, ex = g.e || 0;
    var L = null, B = null;
    if (sh) {                                                   // độ nét: hiệu giữa ảnh và bản làm mềm (box blur 3x3, hai lượt)
      L = new Float32Array(n); for (i = 0, j = 0; i < n; i++, j += 4) L[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
      B = new Float32Array(n); var T2 = new Float32Array(n);
      for (var pass = 0; pass < 2; pass++) {
        var S0 = pass ? B : L, D0 = pass ? T2 : B;
        for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
          var a0 = x ? x - 1 : x, b0 = x < W - 1 ? x + 1 : x, ya = y ? y - 1 : y, yb = y < H - 1 ? y + 1 : y;
          D0[y * W + x] = (S0[ya * W + a0] + S0[ya * W + x] + S0[ya * W + b0] + S0[y * W + a0] + S0[y * W + x] + S0[y * W + b0] + S0[yb * W + a0] + S0[yb * W + x] + S0[yb * W + b0]) / 9;
        }
        if (pass) B = T2;
      }
    }
    var EL = null; if (ex) { EL = new Float32Array(256); var eg = Math.pow(2, -ex * 0.9); for (i = 0; i < 256; i++) EL[i] = 255 * Math.pow(i / 255, eg); }
    var rg = 1 + 0.16 * t, bg = 1 - 0.16 * t, gg = 1 + 0.03 * t, kc = 1 + ct * 0.9, amt = sh * 1.4;
    for (i = 0, j = 0; i < n; i++, j += 4) {
      var r = d[j], gr = d[j + 1], b = d[j + 2];
      if (EL) { r = EL[r | 0]; gr = EL[gr | 0]; b = EL[b | 0]; }
      if (t) { r *= rg; gr *= gg; b *= bg; }
      if (ct) { r = (r - 128) * kc + 128; gr = (gr - 128) * kc + 128; b = (b - 128) * kc + 128; }
      if (v) {
        var l = 0.299 * r + 0.587 * gr + 0.114 * b, mx = Math.max(r, gr, b), mn = Math.min(r, gr, b), sat = mx > 0 ? (mx - mn) / mx : 0, k = v > 0 ? 1 + v * 0.9 * (1 - sat) : 1 + v * 0.9;
        r = l + (r - l) * k; gr = l + (gr - l) * k; b = l + (b - l) * k;
      }
      if (sh) { var df = (L[i] - B[i]) * amt; r += df; gr += df; b += df; }
      d[j] = r < 0 ? 0 : r > 255 ? 255 : r; d[j + 1] = gr < 0 ? 0 : gr > 255 ? 255 : gr; d[j + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    q.putImageData(im, 0, 0); return o;
  }
  // Ảnh gốc + 4 góc + tuỳ chọn → trang nền hoàn chỉnh
  function base(src, a) {
    var pts = a.pts || fullPts(src), w = warp(src, pts, 0, a.fit) || src, m = a.raw || (w === src && !a.plain) ? w : mend(w, a.inf, a.nofold);
    var o = a.raw || (a.plain && !a.vivid) ? m : beautify(m, a.look, a.clean, { sharp: a.sharp, vivid: a.vivid, keep: a.keep });
    if (a.mild && !a.raw) o = cardTone(o, a.mag == null ? 1 : a.mag);
    if (a.gr && gradeOn(a.gr)) o = gradeTone(o, a.gr);   // Ví giấy tờ: các thanh Màu của người dùng, áp dụng cả khi tắt Đũa thần
    return { c: rotC(o, a.rot || 0), spk: o.boxes || [], folds: (m.mended || [0, 0, 0, 0]).map(Boolean), found: m.found || [false, false, false, false] };
  }
  var API = { detectDoc: detectDoc, fullPts: fullPts, shape: shape, warp: warp, rotC: rotC, beautify: beautify, mend: mend, foldsOf: foldsOf, base: base };
  if (typeof document !== 'undefined') { (G.SalesHub = G.SalesHub || {}).pixels = API; return; }

  /* ---------- luồng nền ---------- */
  function canvasOf(b) { return createImageBitmap(b).then(function (m) { var c = cv(m.width, m.height); c.getContext('2d', { willReadFrequently: true }).drawImage(m, 0, 0); m.close(); return c; }); }
  G.onmessage = function (e) {
    var q = e.data;
    canvasOf(q.blob).then(function (c) {
      if (q.op === 'find') return { r: detectDoc(c, 420, false, q.extra) };
      var o = base(c, q), t = o.c, k = Math.min(1, 360 / Math.max(t.width, t.height)), s = cv(t.width * k, t.height * k); s.getContext('2d').drawImage(t, 0, 0, s.width, s.height);
      return t.convertToBlob({ type: 'image/jpeg', quality: 0.92 }).then(function (b) { return { r: { blob: b, w: t.width, h: t.height, spk: o.spk, folds: o.folds, found: o.found, thumb: s.transferToImageBitmap() } }; });
    }).then(function (m) { m.id = q.id; G.postMessage(m, m.r && m.r.thumb ? [m.r.thumb] : []); }, function (x) { G.postMessage({ id: q.id, err: String(x && x.message || x) }); });
  };
})(typeof self !== 'undefined' ? self : this);
