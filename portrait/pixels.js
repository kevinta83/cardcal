/* SalesHub — ảnh chân dung: phần tính toán trên điểm ảnh (tách nền, làm đẹp). Không đụng giao diện,
 * chạy được trong trang (SalesHub.portraitPx) và trong luồng nền (Worker, cuối file).
 *
 * Tách nền 2 bước:
 *  1. Mô hình MODNet (chạy ở portrait.js) cho mặt nạ người thô 512 px.
 *  2. Ở đây làm lại viền ở độ phân giải thật. Người đứng trước tường trơn nên biết được màu tường B và màu
 *     người F ở sát viền; mỗi điểm ảnh I ở viền là hỗn hợp I = a·F + (1−a)·B, giải ra a theo màu.
 *     Nhờ vậy giữ được sợi tóc mảnh. Sau đó lấy lại màu thật của tóc (bỏ màu tường lẫn vào viền),
 *     nên đặt lên nền mới không có quầng sáng.
 */
(function (G) {
  'use strict';

  /* ---------- công cụ cơ bản trên mảng Float32 một kênh ---------- */
  function box(p, w, h, r) {                      // làm mờ hộp vuông bán kính r (lặp 2 chiều, cộng dồn)
    r = Math.max(0, Math.round(r)); if (!r) return p.slice();
    var t = new Float32Array(p.length), o = new Float32Array(p.length), x, y, i, s, n = 2 * r + 1, row;
    for (y = 0; y < h; y++) {
      row = y * w; s = 0;
      for (x = -r; x <= r; x++) s += p[row + Math.min(w - 1, Math.max(0, x))];
      for (x = 0; x < w; x++) {
        t[row + x] = s / n;
        s += p[row + Math.min(w - 1, x + r + 1)] - p[row + Math.max(0, x - r)];
      }
    }
    for (x = 0; x < w; x++) {
      s = 0;
      for (y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (y = 0; y < h; y++) {
        o[y * w + x] = s / n;
        s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x];
      }
    }
    return o;
  }
  function down(p, w, h, f) {                     // thu nhỏ f lần (lấy trung bình)
    var W = Math.max(1, Math.floor(w / f)), H = Math.max(1, Math.floor(h / f)), o = new Float32Array(W * H), x, y, u, v, s;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      s = 0; for (v = 0; v < f; v++) for (u = 0; u < f; u++) s += p[(y * f + v) * w + x * f + u];
      o[y * W + x] = s / (f * f);
    }
    return { p: o, w: W, h: H };
  }
  function up(p, W, H, w, h) {                    // phóng to song tuyến về w×h
    var o = new Float32Array(w * h), kx = W / w, ky = H / h, x, y;
    for (y = 0; y < h; y++) {
      var fy = Math.min(H - 1, Math.max(0, (y + 0.5) * ky - 0.5)), y0 = Math.floor(fy), y1 = Math.min(H - 1, y0 + 1), dy = fy - y0;
      for (x = 0; x < w; x++) {
        var fx = Math.min(W - 1, Math.max(0, (x + 0.5) * kx - 0.5)), x0 = Math.floor(fx), x1 = Math.min(W - 1, x0 + 1), dx = fx - x0;
        o[y * w + x] = (p[y0 * W + x0] * (1 - dx) + p[y0 * W + x1] * dx) * (1 - dy) + (p[y1 * W + x0] * (1 - dx) + p[y1 * W + x1] * dx) * dy;
      }
    }
    return o;
  }
  // gần đúng Gauss bằng 3 lần làm mờ hộp; độ mờ lớn thì làm trên ảnh thu nhỏ
  function gauss(p, w, h, s) {
    if (s < 0.5) return p.slice();
    var f = s > 6 ? Math.max(1, Math.floor(s / 3)) : 1;
    if (f > 1) { var d = down(p, w, h, f); return up(gauss(d.p, d.w, d.h, s / f), d.w, d.h, w, h); }
    var r = Math.max(1, Math.round(Math.sqrt(4 * s * s / 3 + 1) / 2 - 0.5)), o = box(p, w, h, r);
    o = box(o, w, h, r); return box(o, w, h, r);
  }
  function erode(m, w, h, r, th) { var b = box(m, w, h, r), o = new Float32Array(m.length); for (var i = 0; i < o.length; i++) o[i] = b[i] >= (th || 0.999) ? 1 : 0; return o; }
  function dilate(m, w, h, r) { var b = box(m, w, h, r), o = new Float32Array(m.length); for (var i = 0; i < o.length; i++) o[i] = b[i] > 0.001 ? Math.max(m[i], Math.min(1, b[i] * 3)) : m[i]; return o; }
  // Lan màu từ vùng đã biết (mask = 1) ra chỗ chưa biết, ở ảnh thu nhỏ cho nhanh. Chỗ trống lớn thì nới rộng dần.
  function spread(P, m, w, h, s) {
    var f = Math.max(1, Math.floor(s / 3)), dm = down(m, w, h, f), out = [], k, i, pass;
    var dp = P.map(function (p) { var q = new Float32Array(p.length); for (i = 0; i < p.length; i++) q[i] = p[i] * m[i]; return down(q, w, h, f).p; });
    var W = dm.w, H = dm.h, res = dp.map(function () { return new Float32Array(W * H); }), done = new Uint8Array(W * H), ss = s / f;
    for (pass = 0; pass < 7; pass++) {
      var den = gauss(dm.p, W, H, ss), num = dp.map(function (q) { return gauss(q, W, H, ss); }), left = 0;
      for (i = 0; i < W * H; i++) {
        if (done[i]) continue;
        if (den[i] > 1e-3 || pass === 6) { for (k = 0; k < 3; k++) res[k][i] = num[k][i] / Math.max(den[i], 1e-6); done[i] = 1; } else left++;
      }
      if (!left) break; ss *= 2;
    }
    for (k = 0; k < 3; k++) out.push(up(res[k], W, H, w, h));
    return out;
  }
  // lọc dẫn hướng (guided filter): làm mượt p theo các cạnh của ảnh xám g
  function guided(g, p, w, h, r, eps) {
    var n = g.length, gp = new Float32Array(n), gg = new Float32Array(n), i;
    for (i = 0; i < n; i++) { gp[i] = g[i] * p[i]; gg[i] = g[i] * g[i]; }
    var mI = box(g, w, h, r), mP = box(p, w, h, r), mIP = box(gp, w, h, r), mII = box(gg, w, h, r), A = new Float32Array(n), B = new Float32Array(n);
    for (i = 0; i < n; i++) { var v = mII[i] - mI[i] * mI[i], c = mIP[i] - mI[i] * mP[i]; A[i] = c / (v + eps); B[i] = mP[i] - A[i] * mI[i]; }
    A = box(A, w, h, r); B = box(B, w, h, r);
    var o = new Float32Array(n); for (i = 0; i < n; i++) o[i] = A[i] * g[i] + B[i];
    return o;
  }
  function planes(rgba, n) {
    var P = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (var i = 0, j = 0; i < n; i++, j += 4) { P[0][i] = rgba[j] / 255; P[1][i] = rgba[j + 1] / 255; P[2][i] = rgba[j + 2] / 255; }
    return P;
  }
  function luma(P) { var n = P[0].length, o = new Float32Array(n); for (var i = 0; i < n; i++) o[i] = 0.299 * P[0][i] + 0.587 * P[1][i] + 0.114 * P[2][i]; return o; }

  /* ---------- 2. làm lại viền ---------- */
  function refine(I, a0, w, h) {
    var n = w * h, L = Math.max(w, h), band = Math.max(3, Math.round(L * 0.006)), i, k;
    var fgM = new Float32Array(n), bgM = new Float32Array(n), u = new Float32Array(n);
    for (i = 0; i < n; i++) { fgM[i] = a0[i] > 0.97 ? 1 : 0; bgM[i] = a0[i] < 0.03 ? 1 : 0; u[i] = Math.min(1, 4 * a0[i] * (1 - a0[i])); }
    fgM = erode(fgM, w, h, band); bgM = erode(bgM, w, h, band);
    var B = spread(I, bgM, w, h, L * 0.05), F = spread(I, fgM, w, h, L * 0.015);
    u = gauss(dilate(u, w, h, Math.max(2, band >> 1)), w, h, band * 0.5);
    var a = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var d0 = F[0][i] - B[0][i], d1 = F[1][i] - B[1][i], d2 = F[2][i] - B[2][i], n2 = d0 * d0 + d1 * d1 + d2 * d2;
      var ac = ((I[0][i] - B[0][i]) * d0 + (I[1][i] - B[1][i]) * d1 + (I[2][i] - B[2][i]) * d2) / Math.max(n2, 1e-4);
      ac = ac < 0 ? 0 : ac > 1 ? 1 : ac;
      var conf = 1 / (1 + Math.exp(-(Math.sqrt(n2) - 0.10) / 0.025));      // màu người và tường khác nhau đủ thì mới tin cách giải theo màu
      var wt = Math.min(1 - Math.max(fgM[i], bgM[i]), Math.min(1, u[i] * 1.5)) * conf;
      a[i] = a0[i] * (1 - wt) + ac * wt;
    }
    a = guided(luma(I), a, w, h, 1, 1e-4);
    for (i = 0; i < n; i++) a[i] = a[i] < 0.02 ? 0 : a[i] > 0.98 ? 1 : a[i];
    // màu thật ở viền: F = B + (I − B) / a; phía trong người giữ nguyên ảnh
    var Fo = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (i = 0; i < n; i++) {
      var t = (a[i] - 0.6) / 0.35; t = t < 0 ? 0 : t > 1 ? 1 : t; var q = Math.max(a[i], 0.08);
      for (k = 0; k < 3; k++) { var f = B[k][i] + (I[k][i] - B[k][i]) / q; f = f < 0 ? 0 : f > 1 ? 1 : f; Fo[k][i] = f * (1 - t) + I[k][i] * t; }
    }
    return { a: a, F: Fo, B: B };
  }

  /* ---------- 3. làm đẹp (đũa thần) ----------
   * Tự nhiên, không bệt: chỉ chỉnh vừa phải và giữ chi tiết da.
   *  - Cân bằng trắng nhẹ nhờ màu tường (tường gần trắng/xám thì coi như trung tính).
   *  - Sáng mặt: đưa độ sáng vùng da về mức đẹp, đường cong mềm (không cháy vùng sáng).
   *  - Da: làm mịn vùng tần số giữa (mụn, vết thâm), giữ lại kết cấu mịn (lỗ chân lông) để không giống da nhựa.
   *  - Mắt, tóc, áo: tăng nét nhẹ. Màu: tăng độ tươi cho màu nhạt, giữ nguyên màu đã đậm. */
  function beautify(F, a, B, skin, eyes, w, h, fs, s) {
    var n = w * h, i, k, o = [F[0].slice(), F[1].slice(), F[2].slice()];
    if (s <= 0) return o;
    // cân bằng trắng
    var br = 0, bg = 0, bb = 0, bn = 0;
    for (i = 0; i < n; i += 7) if (a[i] < 0.01) { br += B[0][i]; bg += B[1][i]; bb += B[2][i]; bn++; }
    var gain = [1, 1, 1];
    if (bn > 50) {
      br /= bn; bg /= bn; bb /= bn; var m = (br + bg + bb) / 3, ch = Math.max(Math.abs(br - m), Math.abs(bg - m), Math.abs(bb - m)) / Math.max(m, 0.05);
      var str = ch < 0.12 ? 0.6 : ch < 0.2 ? 0.6 * (0.2 - ch) / 0.08 : 0;  // tường có màu rõ (vàng, xanh) thì không cân theo tường
      gain = [br, bg, bb].map(function (c) { return 1 + (m / Math.max(c, 0.02) - 1) * str * s; });
    }
    for (k = 0; k < 3; k++) for (i = 0; i < n; i++) o[k][i] *= gain[k];
    var Y = luma(o), sk = [], sn = 0;
    for (i = 0; i < n; i += 3) if (skin[i] > 128) { sk.push(Y[i]); sn++; }
    var lift = 1;
    if (sn > 50) { sk.sort(function (x, y) { return x - y; }); var med = sk[Math.floor(sn * 0.6)]; lift = Math.min(1.3, Math.max(0.85, 0.68 / Math.max(med, 0.05))); lift = 1 + (lift - 1) * s; }
    var sm = new Float32Array(n), em = new Float32Array(n);
    for (i = 0; i < n; i++) { sm[i] = skin[i] / 255; em[i] = eyes[i] / 255; }
    sm = gauss(sm, w, h, fs * 0.02); em = gauss(em, w, h, fs * 0.01);
    var L = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var y = Math.min(1, Y[i]);
      L[i] = lift >= 1 ? 1 - Math.pow(1 - y, lift) : Math.pow(y, 1 / lift);   // sáng lên mà không cháy
    }
    var wide = gauss(L, w, h, fs * 0.08), mid = gauss(L, w, h, Math.max(1, fs * 0.006)), sharp = gauss(L, w, h, 1.2);
    var low = guided(L, L, w, h, Math.max(2, Math.round(fs * 0.025)), 0.0025);
    for (i = 0; i < n; i++) {
      var l = L[i];
      l += (l - wide[i]) * 0.22 * s * (1 - sm[i] * 0.7);                      // độ trong, không áp lên da
      var smooth = low[i] + (L[i] - mid[i]) * 0.65;                              // da mịn nhưng giữ kết cấu
      l = l * (1 - sm[i] * 0.55 * s) + smooth * sm[i] * 0.55 * s;
      l += (L[i] - sharp[i]) * (0.25 * (1 - sm[i]) + 0.8 * em[i]) * s;         // nét: tóc, áo, mắt
      L[i] = l;
    }
    for (i = 0; i < n; i++) {
      var y0 = Math.max(Y[i], 1e-3), r = o[0][i], g = o[1][i], b = o[2][i], ln = Math.max(0, L[i]);
      var c = ln / y0;                                                          // giữ màu, đổi độ sáng
      r = ln + (r - y0) * Math.min(c, 1.6); g = ln + (g - y0) * Math.min(c, 1.6); b = ln + (b - y0) * Math.min(c, 1.6);
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), cr = mx - mn, vb = 1 + 0.12 * s * (1 - Math.min(1, cr / 0.25)) * (1 - sm[i] * 0.5);
      o[0][i] = ln + (r - ln) * vb; o[1][i] = ln + (g - ln) * vb; o[2][i] = ln + (b - ln) * vb;
    }
    return o;
  }
  function rgbaOf(P, a, n) {
    var o = new Uint8ClampedArray(n * 4);
    for (var i = 0, j = 0; i < n; i++, j += 4) { o[j] = P[0][i] * 255 + 0.5; o[j + 1] = P[1][i] * 255 + 0.5; o[j + 2] = P[2][i] * 255 + 0.5; o[j + 3] = a ? a[i] * 255 + 0.5 : 255; }
    return o;
  }
  // Ảnh ghép sẵn trên nền màu (để xuất ảnh, không qua canvas nên không mất màu ở viền mờ)
  function compose(P, a, n, col) {
    var o = new Uint8ClampedArray(n * 4), c = [col[0] / 255, col[1] / 255, col[2] / 255];
    for (var i = 0, j = 0; i < n; i++, j += 4) { var t = a[i]; for (var k = 0; k < 3; k++) o[j + k] = (P[k][i] * t + c[k] * (1 - t)) * 255 + 0.5; o[j + 3] = 255; }
    return o;
  }

  var PX = { box: box, gauss: gauss, guided: guided, refine: refine, beautify: beautify, planes: planes, rgbaOf: rgbaOf, compose: compose };

  /* ---------- Worker: giữ kết quả tách nền của ảnh đang sửa để đổi mức làm đẹp cho nhanh ---------- */
  var jobs = {};
  function run(q) {
    if (q.op === 'cut') {
      var n = q.w * q.h, I = planes(new Uint8ClampedArray(q.rgba), n), r = refine(I, new Float32Array(q.a0), q.w, q.h);
      var bm = [0, 0, 0], c = 0;
      for (var i = 0; i < n; i += 5) if (r.a[i] < 0.01) { bm[0] += r.B[0][i]; bm[1] += r.B[1][i]; bm[2] += r.B[2][i]; c++; }
      jobs = {}; jobs[q.job] = { w: q.w, h: q.h, F: r.F, a: r.a, B: r.B };
      var al = new Uint8ClampedArray(n); for (i = 0; i < n; i++) al[i] = r.a[i] * 255 + 0.5;
      return { alpha: al.buffer, wall: c ? bm.map(function (v) { return Math.round(v / c * 255); }) : [235, 235, 235] };
    }
    var J = jobs[q.job]; if (!J) throw new Error('job');
    var nn = J.w * J.h;
    if (q.op === 'beauty') {
      var Fb = q.s > 0 ? beautify(J.F, J.a, J.B, new Uint8Array(q.skin), new Uint8Array(q.eyes), J.w, J.h, q.fs, q.s) : J.F;
      J.Fb = Fb;
      return { rgba: rgbaOf(Fb, J.a, nn).buffer };
    }
    if (q.op === 'compose') return { rgba: compose(J.Fb || J.F, J.a, nn, q.col).buffer };
    throw new Error('op');
  }
  PX.run = run;
  if (typeof document === 'undefined' && typeof G.postMessage === 'function') {
    G.onmessage = function (e) {
      var q = e.data, r;
      try { r = run(q); } catch (x) { return G.postMessage({ id: q.id, err: String(x && x.message || x) }); }
      var tr = []; for (var k in r) if (r[k] instanceof ArrayBuffer) tr.push(r[k]);
      G.postMessage({ id: q.id, r: r }, tr);
    };
  } else { (G.SalesHub = G.SalesHub || {}).portraitPx = PX; }
})(typeof self !== 'undefined' ? self : this);
