/* MeishiDesk — ảnh chân dung: phần tính toán trên điểm ảnh (tách nền, làm đẹp). Không đụng giao diện,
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
    var a = new Float32Array(n), cf = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var d0 = F[0][i] - B[0][i], d1 = F[1][i] - B[1][i], d2 = F[2][i] - B[2][i], n2 = d0 * d0 + d1 * d1 + d2 * d2;
      var ac = ((I[0][i] - B[0][i]) * d0 + (I[1][i] - B[1][i]) * d1 + (I[2][i] - B[2][i]) * d2) / Math.max(n2, 1e-4);
      ac = ac < 0 ? 0 : ac > 1 ? 1 : ac;
      var conf = 1 / (1 + Math.exp(-(Math.sqrt(n2) - 0.10) / 0.025));      // màu người và tường khác nhau đủ thì mới tin cách giải theo màu
      var wt = Math.min(1 - Math.max(fgM[i], bgM[i]), Math.min(1, u[i] * 1.5)) * conf;
      cf[i] = conf;
      // áo trắng trước tường trắng: không giải được theo màu thì dùng mặt nạ của mô hình, làm gọn lại cho khỏi nhòe
      var am = (a0[i] - 0.2) / 0.6; am = am < 0 ? 0 : am > 1 ? 1 : am; am = am * am * (3 - 2 * am); am = a0[i] * conf + am * (1 - conf);
      a[i] = am * (1 - wt) + ac * wt;
    }
    a = guided(luma(I), a, w, h, 1, 1e-4);
    for (i = 0; i < n; i++) a[i] = a[i] < 0.02 ? 0 : a[i] > 0.98 ? 1 : a[i];
    // màu thật ở viền: F = B + (I − B) / a; phía trong người giữ nguyên ảnh
    var Fo = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (i = 0; i < n; i++) {
      var t = (a[i] - 0.6) / 0.35; t = t < 0 ? 0 : t > 1 ? 1 : t; var q = Math.max(a[i], 0.08);
      for (k = 0; k < 3; k++) { var f = B[k][i] + (I[k][i] - B[k][i]) / q; f = f < 0 ? 0 : f > 1 ? 1 : f; f = F[k][i] + (f - F[k][i]) * cf[i]; Fo[k][i] = f * (1 - t) + I[k][i] * t; }
    }
    return { a: a, F: Fo, B: B, S: F };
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

  /* ---------- 4. chỉnh da bằng thanh kéo ----------
   * Làm trên khung chữ nhật quanh mặt và cổ (ROI) nên kéo tới đâu thấy tới đó.
   * Các lớp mờ tính sẵn một lần (layers); mỗi lần kéo chỉ pha lại theo từng điểm ảnh (applyFix).
   * Tách ảnh thành độ sáng y và hai độ lệch màu u = R − y, v = B − y. */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function step(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function crop(p, w, R, div) { var o = new Float32Array(R.w * R.h); for (var y = 0; y < R.h; y++) for (var x = 0; x < R.w; x++) o[y * R.w + x] = p[(y + R.y) * w + x + R.x] / (div || 1); return o; }
  function mblur(p, m, w, h, s) {                // làm mờ chỉ trong vùng da, không lẫn tóc, áo, nền
    var n = p.length, q = new Float32Array(n), i; for (i = 0; i < n; i++) q[i] = p[i] * m[i];
    var a = gauss(q, w, h, s), b = gauss(m, w, h, s), o = new Float32Array(n);
    for (i = 0; i < n; i++) o[i] = b[i] > 0.02 ? a[i] / b[i] : p[i]; return o;
  }
  function median(a) { a.sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : 0; }

  // mk: các mặt nạ cùng cỡ ảnh. oval (mặt trừ mắt, mày, môi), hole (mắt, mày, môi), eyes, teeth (trong miệng), nose (cánh mũi)
  function faceBase(Fb, a, mk, w, h, fs, R) {
    var n = R.w * R.h, i, r = crop(Fb[0], w, R), g = crop(Fb[1], w, R), b = crop(Fb[2], w, R), al = crop(a, w, R);
    var y = new Float32Array(n), u = new Float32Array(n), v = new Float32Array(n);
    for (i = 0; i < n; i++) { y[i] = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i]; u[i] = r[i] - y[i]; v[i] = b[i] - y[i]; }
    var ov = crop(mk.oval, w, R, 255), ho = crop(mk.hole, w, R, 255), ys = [], ps = [], qs = [];
    for (i = 0; i < n; i += 5) if (ov[i] > 0.5) { ys.push(y[i]); ps.push(u[i] / (y[i] + 0.05)); qs.push(v[i] / (y[i] + 0.05)); }
    var my = median(ys), mp = median(ps), mq = median(qs);
    var sp = Math.max(0.05, 2 * median(ps.map(function (t) { return Math.abs(t - mp); }))), sq = Math.max(0.05, 2 * median(qs.map(function (t) { return Math.abs(t - mq); })));
    var m = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var dark = step(0.38, 0.62, y[i] / Math.max(my, 0.05));                 // tóc, gọng kính, lỗ mũi: không phải da
      var dp = (u[i] / (y[i] + 0.05) - mp) / sp, dq = (v[i] / (y[i] + 0.05) - mq) / sq, cm = 1 - step(1.6, 2.8, Math.sqrt(dp * dp + dq * dq));
      m[i] = Math.max(ov[i], cm * (1 - ov[i])) * dark * (1 - ho[i]) * step(0.85, 0.99, al[i]);
    }
    m = gauss(m, R.w, R.h, Math.max(1, fs * 0.008));
    var fd = Math.max(4, fs * 0.22);                                          // nhạt dần về mép vùng xử lý: không để lại vạch ngang cổ
    for (i = 0; i < n; i++) { var ex = i % R.w, ey = (i / R.w) | 0, far = 1e9; if (R.y + R.h < h) far = R.h - 1 - ey; if (R.x > 0) far = Math.min(far, ex * 2); if (R.x + R.w < w) far = Math.min(far, (R.w - 1 - ex) * 2); if (R.y > 0) far = Math.min(far, ey * 2); if (far < fd) m[i] *= Math.max(ov[i], step(0, 1, far / fd)); }
    return { R: R, fs: fs, y: y, u: u, v: v, m: m, al: al, hole: ho, my: my, mp: mp,
      nose: crop(mk.nose, w, R, 255), eyes: gauss(crop(mk.eyes, w, R, 255), R.w, R.h, fs * 0.006), teeth: crop(mk.teeth, w, R, 255) };
  }
  /* Tìm mụn, vết thâm: đốm nhỏ, tròn, sẫm hoặc đỏ hơn da quanh nó, ở 3 cỡ. Đốm dài (nếp nhăn, gọng kính, tóc) bị loại. */
  function findSpots(J) {
    var w = J.R.w, h = J.R.h, n = w * h, i, x, y, V = new Float32Array(n), ok = new Float32Array(n), out = [];
    var hd = box(J.hole, w, h, J.fs * 0.03), nd = box(J.nose, w, h, J.fs * 0.012), md = box(J.m, w, h, J.fs * 0.022);
    for (i = 0; i < n; i++) { V[i] = (-J.y[i] + 0.9 * J.u[i]) / Math.max(J.my, 0.1); ok[i] = hd[i] < 0.01 && nd[i] < 0.01 && md[i] > 0.93 ? 1 : 0; }
    [0.008, 0.013, 0.021].forEach(function (q) {
      var s = Math.max(1, J.fs * q), A = gauss(V, w, h, s), B = gauss(V, w, h, s * 1.8), D = new Float32Array(n), e = Math.max(1, Math.round(s));
      for (i = 0; i < n; i++) D[i] = A[i] - B[i];
      for (y = 2 * e; y < h - 2 * e; y++) for (x = 2 * e; x < w - 2 * e; x++) {
        i = y * w + x; var d = D[i]; if (d < 0.012 || !ok[i]) continue;
        if (d < D[i - 1] || d < D[i + 1] || d < D[i - w] || d < D[i + w] || d < D[i - w - 1] || d < D[i + w + 1] || d < D[i - w + 1] || d < D[i + w - 1]) continue;
        var xx = D[i - e] + D[i + e] - 2 * d, yy = D[i - e * w] + D[i + e * w] - 2 * d, xy = (D[i + e * w + e] + D[i - e * w - e] - D[i + e * w - e] - D[i - e * w + e]) / 4, det = xx * yy - xy * xy, tr = xx + yy;
        if (det <= 0 || tr * tr / det > 5.2) continue;
        out.push({ x: x, y: y, r: s * 1.9, d: d });
      }
    });
    out.sort(function (a, b) { return b.d - a.d; });
    var keep = [];
    out.forEach(function (p) { if (keep.length < 160 && !keep.some(function (k) { return Math.hypot(k.x - p.x, k.y - p.y) < Math.max(k.r, p.r); })) keep.push(p); });
    return keep;
  }
  /* Vá một đốm: màu nền lấy từ vòng da quanh đốm, vân da mượn của chỗ bên cạnh, nên không để lại vệt nhòe */
  function heal(P, J, sp, k, cov) {
    var w = J.R.w, h = J.R.h, r = Math.max(2, sp.r), ro = r * 1.75, N = 20, pts = [], j, c;
    for (j = 0; j < N; j++) {
      var an = j / N * 2 * Math.PI, sx = Math.round(sp.x + Math.cos(an) * ro), sy = Math.round(sp.y + Math.sin(an) * ro), e = Math.max(1, Math.round(r * 0.3)), sum = [0, 0, 0], wt = 0;
      for (var yy = sy - e; yy <= sy + e; yy++) for (var xx = sx - e; xx <= sx + e; xx++) {
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; var q = yy * w + xx, mm = J.m[q]; if (mm < 0.5) continue;
        for (c = 0; c < 3; c++) sum[c] += P[c][q] * mm; wt += mm;
      }
      if (wt) pts.push({ x: sx, y: sy, c: sum.map(function (t) { return t / wt; }) });
    }
    if (pts.length < 5) return;
    var best = null, bv = 1e9;                                                   // chỗ da phẳng nhất cạnh đốm để mượn vân
    for (j = 0; j < 12; j++) {
      var a2 = j / 12 * 2 * Math.PI, ox = Math.round(Math.cos(a2) * r * 2.6), oy = Math.round(Math.sin(a2) * r * 2.6), va = 0, cnt = 0, mi = 1;
      for (var ty = -r; ty <= r; ty += 2) for (var tx = -r; tx <= r; tx += 2) { var px = Math.round(sp.x + ox + tx), py = Math.round(sp.y + oy + ty); if (px < 0 || py < 0 || px >= w || py >= h) { mi = 0; continue; } var z = py * w + px; mi = Math.min(mi, J.m[z]); va += J.grain[z] * J.grain[z]; cnt++; }
      if (mi > 0.6 && va / cnt < bv) { bv = va / cnt; best = [ox, oy]; }
    }
    var x0 = Math.max(0, Math.floor(sp.x - r * 1.35)), x1 = Math.min(w - 1, Math.ceil(sp.x + r * 1.35)), y0 = Math.max(0, Math.floor(sp.y - r * 1.35)), y1 = Math.min(h - 1, Math.ceil(sp.y + r * 1.35));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var i = y * w + x, t = (1 - step(0.75, 1.3, Math.hypot(x - sp.x, y - sp.y) / r)) * k * Math.min(1, J.m[i] * 1.6); if (t <= 0) continue;
      var W = 0, S0 = 0, S1 = 0, S2 = 0;
      for (j = 0; j < pts.length; j++) { var dd = (x - pts[j].x) * (x - pts[j].x) + (y - pts[j].y) * (y - pts[j].y), ww = 1 / (dd + 1); W += ww; S0 += ww * pts[j].c[0]; S1 += ww * pts[j].c[1]; S2 += ww * pts[j].c[2]; }
      var gr = best ? J.grain[(y + best[1]) * w + x + best[0]] || 0 : 0;
      P[0][i] += (S0 / W + gr - P[0][i]) * t; P[1][i] += (S1 / W - P[1][i]) * t; P[2][i] += (S2 / W - P[2][i]) * t;
      if (t > cov[i]) cov[i] = t;
    }
  }
  // lớp tính sẵn, tính lại khi đổi mụn
  // Vùng xét bóng nhờn: vùng da, thêm các mảng lóa trắng lọt giữa da (bị loại khỏi vùng da vì đã mất màu)
  function shineMask(J) {
    if (J.ms) return J.ms; var w = J.R.w, h = J.R.h, n = w * h, b = new Float32Array(n), r = Math.max(2, Math.round(J.fs * 0.1)), i, o;
    for (i = 0; i < n; i++) b[i] = J.m[i] > 0.5 ? 1 : 0;
    o = box(b, w, h, r); for (i = 0; i < n; i++) o[i] = o[i] > 1e-3 ? 1 : 0; o = box(o, w, h, r); for (i = 0; i < n; i++) o[i] = o[i] > 0.998 ? 1 : 0;        // nở ra rồi co lại: chỉ lấp lỗ, không lấn ra nền
    for (i = 0; i < n; i++) o[i] = Math.max(J.m[i], o[i] * (1 - J.hole[i]) * step(0.88, 1.02, J.y[i] / Math.max(J.my, 0.1)));
    J.holeB = gauss(J.hole, w, h, Math.max(1, J.fs * 0.03)); return J.ms = gauss(o, w, h, Math.max(1, J.fs * 0.006));
  }
  /* Màu da tham chiếu cho Bóng nhờn: lan từ vùng da quanh đó vào. Hai lượt: lượt sau loại hẳn các chỗ sáng hơn mức của lượt trước,
   * nên mảng bóng lớn không tự kéo mức tham chiếu lên. Vùng đã tô tay chỉ góp rất ít, để kết quả theo màu da bên ngoài vết tô. */
  function around(L, J, paint, s) {
    var w = J.R.w, h = J.R.h, n = w * h, md = new Float32Array(n), i, r, k, m = shineMask(J), ho = J.holeB;
    r = [mblur(L.y, m, w, h, s * 1.2)];
    for (k = 0; k < 2; k++) {
      for (i = 0; i < n; i++) md[i] = J.m[i] * (1 - step(0.0, 0.05, L.y[i] - r[0][i])) * (1 - step(0.05, 0.13, r[0][i] - L.y[i])) * (1 - step(0.82, 0.93, L.y[i])) * (1 - Math.min(1, ho[i] * 2.5)) * step(0.45, 0.75, L.u[i] / (L.y[i] + 0.05) / Math.max(0.02, J.mp)) * (paint ? 1 - 0.96 * paint[i] : 1);
      r = spread([L.y, L.u, L.v], md, w, h, s);
    }
    r = r.map(function (p) { return gauss(p, w, h, s * 0.5); });
    if (paint) for (i = 0; i < n; i++) { var lo = step(0.0, 0.025, L.wide[i] - r[0][i]); r[0][i] += (L.wide[i] - 0.008 - r[0][i]) * lo; r[1][i] += (L.uW[i] - r[1][i]) * lo; r[2][i] += (L.vW[i] - r[2][i]) * lo; }      // tô sát tóc, sát mắt: không để mức tham chiếu tối hơn hẳn da mặt
    return r;
  }
  function layers(J, taps, s) {
    var w = J.R.w, h = J.R.h, n = w * h, i, fs = J.fs;
    if (!J.grain) { var g0 = gauss(J.y, w, h, Math.max(1, fs * 0.005)); J.grain = new Float32Array(n); for (i = 0; i < n; i++) J.grain[i] = J.y[i] - g0[i]; }
    if (!J.spots) J.spots = findSpots(J);
    var P = [J.y.slice(), J.u.slice(), J.v.slice()], cov = new Float32Array(n), cut = 0.075 - 0.063 * s, used = 0;
    if (s > 0) J.spots.forEach(function (p) { if (p.d >= cut) { heal(P, J, p, Math.min(1, 0.5 + s), cov); used++; } });
    taps.forEach(function (p) { heal(P, J, { x: p[0] - J.R.x, y: p[1] - J.R.y, r: p[2] }, 1, cov); });
    var L = { y: P[0], u: P[1], v: P[2], cov: cov, used: used };
    L.low = guided(L.y, L.y, w, h, Math.max(2, Math.round(fs * 0.03)), 0.004);
    var f = gauss(L.y, w, h, Math.max(0.8, fs * 0.004)); L.fine = new Float32Array(n); for (i = 0; i < n; i++) L.fine[i] = L.y[i] - f[i];
    L.uS = mblur(L.u, J.m, w, h, fs * 0.02); L.vS = mblur(L.v, J.m, w, h, fs * 0.02);
    // da xung quanh, không tính chỗ bóng: chỗ sáng hơn mức này nhiều là bóng nhờn
    var ref = around(L, J, null, fs * 0.11); L.wide = ref[0]; L.uW = ref[1]; L.vW = ref[2];
    L.near = mblur(L.y, J.ms, w, h, Math.max(1, fs * 0.018));
    return L;
  }
  // q: { smooth, spot, shine, teeth } 0..1; pm = vùng tô tay cho Bóng nhờn
  function applyFix(J, L, q, pm) {
    var pS = pm && pm.shine, ref = pS ? pm.ref : [L.wide, L.uW, L.vW], n = J.R.w * J.R.h, o = new Uint8ClampedArray(n * 4), att = new Float32Array(n), i, j;
    for (i = 0, j = 0; i < n; i++, j += 4) {
      var y0 = L.y[i], y = y0, yb = y0, u = L.u[i], v = L.v[i], m = J.m[i], t, k;
      if (m > 0.003) {
        if (q.smooth) { t = q.smooth * m; y -= (y0 - L.low[i] - L.fine[i] * 0.8) * 0.95 * t; u += (L.uS[i] - u) * 0.6 * t; v += (L.vS[i] - v) * 0.6 * t; }
      }
      if (q.shine && J.ms[i] > 0.003) {                                         // bóng nhờn
        var pw = pS ? pS[i] : 1, big = pw > 0 ? L.near[i] - ref[0][i] - (pS ? 0 : 0.035) : 0;
        if (big > 0) {                                                          // hạ nền sáng về mức da bên cạnh; vân da giữ lại, đốm lóa nhỏ hạ bớt; màu bạc trở về màu da
          t = q.shine * J.ms[i] * pw; k = y; var dt = y - L.near[i], hot = Math.min(1, big / 0.05);
          y -= (big * (pS ? 0.96 : 0.8) + (dt > 0 ? dt * 0.65 * hot : 0)) * t; k = y / Math.max(k, 0.02); yb *= k; u *= k; v *= k;
          k = hot * 0.92 * t; u += (ref[1][i] - u) * k; v += (ref[2][i] - v) * k;
        }
      }
      if (q.teeth && J.teeth[i] > 0.05) {
        k = J.teeth[i] * step(0.28, 0.45, y0) * (1 - step(0.10, 0.2, u)) * q.teeth; y += (1 - y) * 0.22 * k; u *= 1 - 0.6 * k; v *= 1 - 0.75 * k;
      }
      k = yb > 0.02 ? clamp(y / yb, 0.7, 1.2) : 1; u *= k; v *= k;
      var r = y + u, b = y + v, g = (y - 0.299 * r - 0.114 * b) / 0.587;
      o[j] = r * 255 + 0.5; o[j + 1] = g * 255 + 0.5; o[j + 2] = b * 255 + 0.5; o[j + 3] = J.al[i] * 255 + 0.5;
      att[i] = Math.max(L.cov[i], m * q.smooth * 0.35);
    }
    return { rgba: o, att: att };
  }

  /* ---------- 4c. Trắng da ----------
   * Không phải tăng sáng cả ảnh: chỉ đổi vùng da (mặt, cổ, tay... của mọi người trong ảnh, mặt nạ do mô hình tách).
   * Làm trong không gian màu OKLab (đúng cảm nhận mắt người):
   *  - Nâng phần sáng nền của da theo đường cong hình chuông: da sáng vừa lên nhiều, bóng đổ và chỗ sáng sẵn lên ít,
   *    nên mặt vẫn có khối và không cháy. Vân da (chi tiết nhỏ) cộng lại nguyên vẹn.
   *  - Giảm vàng xỉn, kéo sắc da về trắng hồng, đồng thời làm đều các mảng lệch màu. */
  var LIN = new Float32Array(256), GAM = new Uint8ClampedArray(4097);
  (function () { var i, x; for (i = 0; i < 256; i++) { x = i / 255; LIN[i] = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); } for (i = 0; i <= 4096; i++) { x = i / 4096; GAM[i] = 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055) + 0.5; } })();
  function gam(x) { return GAM[x <= 0 ? 0 : x >= 1 ? 4096 : (x * 4096 + 0.5) | 0]; }
  function setSkin(J, buf, fs) {                 // mặt nạ da từ mô hình (thô) → bám theo viền ảnh; bỏ mắt, mày, môi
    var w = J.w, h = J.h, n = w * h, i, raw = new Uint8Array(buf), p = new Float32Array(n), Y = luma(J.F); for (i = 0; i < n; i++) p[i] = raw[i] / 255;
    var a = down(p, w, h, 2), b = down(Y, w, h, 2), g = guided(b.p, a.p, a.w, a.h, Math.max(3, Math.round(fs * 0.025)), 0.0015), f = up(g, a.w, a.h, w, h);
    var hole = J.mk.stay ? gauss(Float32Array.from(J.mk.stay, function (v) { return v / 255; }), w, h, Math.max(1, fs * 0.008)) : null, x0 = w, y0 = h, x1 = -1, y1 = -1;
    J.skin = new Float32Array(n);
    for (i = 0; i < n; i++) { var s = step(0.42, 0.88, f[i]); if (hole) s *= 1 - hole[i]; if (s < 0.004) continue; J.skin[i] = s; var x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    J.sr = x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; J.wl = null; J.sfs = fs;
  }
  function skinLow(J) {                          // độ sáng nền của da (không có vân da), tính một lần
    var w = J.w, h = J.h, n = w * h, P = new Float32Array(n), d = J.fe, i, j;
    for (i = 0, j = 0; i < n; i++, j += 4) P[i] = Math.cbrt(0.2126 * LIN[d[j]] + 0.7152 * LIN[d[j + 1]] + 0.0722 * LIN[d[j + 2]]);
    var a = down(P, w, h, 2); return up(guided(a.p, a.p, a.w, a.h, Math.max(3, Math.round(J.sfs * 0.03)), 0.003), a.w, a.h, w, h);
  }
  function whiten(J, s, R) {                     // J.fe (đã chỉnh da) → J.ed trong khung R
    var w = J.w, fe = J.fe, ed = J.ed, x, y, i, j;
    for (y = R.y; y < R.y + R.h; y++) ed.set(fe.subarray((y * w + R.x) * 4, (y * w + R.x + R.w) * 4), (y * w + R.x) * 4);
    if (!s || !J.skin) return;
    if (!J.wl) J.wl = skinLow(J);
    for (y = R.y; y < R.y + R.h; y++) for (x = R.x; x < R.x + R.w; x++) {
      i = y * w + x; var m = J.skin[i] * s; if (m < 0.004) continue; j = i * 4;
      var r = LIN[fe[j]], g = LIN[fe[j + 1]], b = LIN[fe[j + 2]];
      var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      var L = 0.2104542553 * l + 0.7936177850 * M - 0.0040720468 * S, A = 1.9779984951 * l - 2.4285922050 * M + 0.4505937099 * S, B = 0.0259040371 * l + 0.7827717662 * M - 0.8086757660 * S;
      m *= step(-0.012, 0.012, A); if (m < 0.004) continue;                   // sát mép: điểm ảnh không có sắc da là nền, bỏ qua
      var lo = J.wl[i], red = step(0.055, 0.11, A);                          // chỗ rất đỏ (môi, má hồng đậm) giữ sắc
      L += 0.66 * lo * (1 - lo) * step(0.22, 0.68, lo) * m;
      A += (0.034 - A) * 0.36 * m * (1 - red * 0.8); B += (0.027 - B) * 0.6 * m * (1 - red * 0.5);
      l = L + 0.3963377774 * A + 0.2158037573 * B; M = L - 0.1055613458 * A - 0.0638541728 * B; S = L - 0.0894841775 * A - 1.2914855480 * B; l *= l * l; M *= M * M; S *= S * S;
      ed[j] = gam(4.0767416621 * l - 3.3077115913 * M + 0.2309699292 * S); ed[j + 1] = gam(-1.2684380046 * l + 2.6097574011 * M - 0.3413193965 * S); ed[j + 2] = gam(-0.0041960863 * l - 0.7034186147 * M + 1.7076147010 * S);
    }
  }

  /* ---------- 5. ảnh lưu ở độ phân giải gốc ----------
   * Phần chỉnh sửa làm trên ảnh 1600 px. Khi lưu: lấy kết quả đó phóng lên và cộng lại chi tiết chỉ có trong ảnh gốc
   * (ảnh gốc trừ ảnh thu nhỏ), nên lông mày, sợi tóc, vải áo nét đúng như ảnh chụp. Viền tóc giải lại theo màu trên ảnh gốc. */
  function full(J, q) {
    var W = q.ow, H = q.oh, hi = new Uint8ClampedArray(q.hi), o = new Uint8ClampedArray(W * H * 4), w = J.w, h = J.h, c = Math.cos(q.ang), s = Math.sin(q.ang), k = q.hp / H, col = q.col, keep = !!q.keep, bz = [0, 0, 0], sh = Math.max(0.2, 1 + 1.2 * (q.sharp || 0));
    var ed = J.gd || J.ed, src = J.src, S = J.S8, B = J.B8, al = J.a, e = [0, 0, 0], l = [0, 0, 0], f = [0, 0, 0], b = [0, 0, 0];
    function smp(A, st, i00, i10, i01, i11, a, bb, cc, d, out) { for (var z = 0; z < 3; z++) out[z] = A[i00 * st + z] * a + A[i10 * st + z] * bb + A[i01 * st + z] * cc + A[i11 * st + z] * d; }
    for (var Y = 0, j = 0; Y < H; Y++) for (var X = 0; X < W; X++, j += 4) {
      var px = (X + 0.5 - W / 2) * k, py = (Y + 0.5 - H / 2) * k, x = q.cx + px * c - py * s - 0.5, y = q.cy + px * s + py * c - 0.5;
      o[j + 3] = 255;
      if (keep) { bz[0] = hi[j]; bz[1] = hi[j + 1]; bz[2] = hi[j + 2]; } else { bz[0] = col[0]; bz[1] = col[1]; bz[2] = col[2]; }   // phông gốc: lấy đúng điểm ảnh gốc
      if (x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5) { o[j] = bz[0]; o[j + 1] = bz[1]; o[j + 2] = bz[2]; continue; }
      x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001);
      var xi = x | 0, yi = y | 0, dx = x - xi, dy = y - yi, i00 = yi * w + xi, i10 = i00 + 1, i01 = i00 + w, i11 = i01 + 1, wa = (1 - dx) * (1 - dy), wb = dx * (1 - dy), wc = (1 - dx) * dy, wd = dx * dy;
      var a = al[i00] * wa + al[i10] * wb + al[i01] * wc + al[i11] * wd;
      if (a < 0.004) { o[j] = bz[0]; o[j + 1] = bz[1]; o[j + 2] = bz[2]; continue; }
      smp(ed, 4, i00, i10, i01, i11, wa, wb, wc, wd, e); smp(src, 4, i00, i10, i01, i11, wa, wb, wc, wd, l);
      var z, at = 1;
      if (a < 0.985) {
        smp(S, 3, i00, i10, i01, i11, wa, wb, wc, wd, f); smp(B, 3, i00, i10, i01, i11, wa, wb, wc, wd, b);
        var n2 = 0, d = 0; for (z = 0; z < 3; z++) { var t = f[z] - b[z]; n2 += t * t; d += (hi[j + z] - b[z]) * t; }
        var cf = step(45, 95, Math.sqrt(n2)); if (cf > 0) a += clamp(clamp(d / Math.max(n2, 1), 0, 1) - a, -0.35, 0.35) * cf * step(1.05, 1.5, 1 / k) * Math.min(1, 6 * a * (1 - a));
      }
      if (J.att) at = 1 - J.att[yi * w + xi];
      at *= step(0.8, 0.98, a);
      var yl = l[0] * 0.3 + l[1] * 0.59 + l[2] * 0.11, ye = e[0] * 0.3 + e[1] * 0.59 + e[2] * 0.11, gn = at * sh * clamp((ye + 4) / (yl + 4), 0.6, 1.6);
      for (z = 0; z < 3; z++) o[j + z] = clamp(e[z] + (hi[j + z] - l[z]) * gn, 0, 255) * a + bz[z] * (1 - a) + 0.5;
    }
    return o;
  }

  function rgbaOf(P, a, n) {
    var o = new Uint8ClampedArray(n * 4);
    for (var i = 0, j = 0; i < n; i++, j += 4) { o[j] = P[0][i] * 255 + 0.5; o[j + 1] = P[1][i] * 255 + 0.5; o[j + 2] = P[2][i] * 255 + 0.5; o[j + 3] = a ? a[i] * 255 + 0.5 : 255; }
    return o;
  }
  function pack(P, n) { var o = new Uint8ClampedArray(n * 3); for (var i = 0, j = 0; i < n; i++, j += 3) { o[j] = P[0][i] * 255 + 0.5; o[j + 1] = P[1][i] * 255 + 0.5; o[j + 2] = P[2][i] * 255 + 0.5; } return o; }

  /* ---------- 4b. bút tô vùng, tẩy, chỉnh màu ----------
   * Nét vẽ: {r (bán kính, điểm ảnh ảnh làm việc), soft 0..1, str 0..1, m: 'e' tẩy | 'r' khôi phục, p: [[x, y], ...]}. */
  function strokeCover(st, R, out) {                 // độ phủ lớn nhất của nét trong khung R (R.x, R.y, R.w, R.h)
    var r = st.r, hard = 1 - (st.soft == null ? 0.5 : st.soft), p = st.p, sp = Math.max(0.8, r * 0.22), i, t, n;
    function stamp(cx, cy) {
      var x0 = Math.max(R.x, Math.floor(cx - r)), x1 = Math.min(R.x + R.w - 1, Math.ceil(cx + r)), y0 = Math.max(R.y, Math.floor(cy - r)), y1 = Math.min(R.y + R.h - 1, Math.ceil(cy + r));
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        var d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r; if (d >= 1) continue;
        var f = d <= hard ? 1 : step(0, 1, (1 - d) / Math.max(1e-3, 1 - hard)), k = (y - R.y) * R.w + x - R.x;
        if (f > out[k]) out[k] = f;
      }
    }
    stamp(p[0][0], p[0][1]);
    for (i = 1; i < p.length; i++) {
      var dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dy); n = Math.ceil(L / sp);
      for (t = 1; t <= n; t++) stamp(p[i - 1][0] + dx * t / n, p[i - 1][1] + dy * t / n);
    }
  }
  function sBox(s, w, h) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    s.p.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
    x0 = Math.max(0, Math.floor(x0 - s.r - 1)); y0 = Math.max(0, Math.floor(y0 - s.r - 1)); x1 = Math.min(w, Math.ceil(x1 + s.r + 1)); y1 = Math.min(h, Math.ceil(y1 + s.r + 1));
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }
  function rectU(a, b) { if (!a) return b; if (!b) return a; var x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
  // Tẩy / khôi phục: tính lại độ trong suốt từ kết quả tách nền ban đầu (a0) theo danh sách nét; trả về vùng đã đổi
  function applyErase(J, strokes) {
    var w = J.w, h = J.h, bb = null, a = J.a, a0 = J.a0, x, y, i;
    strokes.forEach(function (s) { bb = rectU(bb, sBox(s, w, h)); });
    var ub = rectU(bb, J.eb); J.eb = bb;
    if (!ub) return null;
    for (y = ub.y; y < ub.y + ub.h; y++) for (x = ub.x; x < ub.x + ub.w; x++) a[y * w + x] = a0[y * w + x];
    strokes.forEach(function (s) {
      var R = sBox(s, w, h); if (!R) return;
      var cov = new Float32Array(R.w * R.h), str = s.str == null ? 1 : s.str; strokeCover(s, R, cov);
      for (y = 0; y < R.h; y++) for (x = 0; x < R.w; x++) {
        var c = cov[y * R.w + x] * str; if (!c) continue;
        i = (R.y + y) * w + R.x + x; a[i] = s.m === 'r' ? a[i] + (a0[i] - a[i]) * c : a[i] * (1 - c);
      }
    });
    var ed = J.ed, fe = J.fe, gd = J.gd;
    if (ed) for (y = ub.y; y < ub.y + ub.h; y++) for (x = ub.x; x < ub.x + ub.w; x++) {
      i = y * w + x; ed[i * 4 + 3] = a[i] * 255 + 0.5; fe[i * 4 + 3] = ed[i * 4 + 3]; if (gd) gd[i * 4 + 3] = ed[i * 4 + 3];
      (J.fxs || []).forEach(function (f) { var F = f.R; if (x >= F.x && y >= F.y && x < F.x + F.w && y < F.y + F.h) f.al[(y - F.y) * F.w + x - F.x] = a[i]; });
    }
    return ub;
  }
  /* Chỉnh màu g = {e: phơi sáng, t: nhiệt độ, v: rực rỡ, s: độ nét, c: tương phản}, mỗi giá trị -1..1 → J.gd trong khung đã đổi.
   *  - Phơi sáng, tương phản: đường cong trên độ sáng, không cháy vùng sáng, không bệt vùng tối; màu đi theo độ sáng nên không đổi sắc.
   *  - Nhiệt độ: đổi màu mà giữ nguyên độ sáng.  - Rực rỡ: màu nhạt tăng nhiều, màu đã đậm và màu da tăng ít.
   *  - Độ nét: chi tiết nhỏ + độ trong (chi tiết lớn), bỏ qua nhiễu, chặn viền sáng. Âm: làm mềm.
   *  - Màu vượt ngưỡng thì giảm độ đậm cho vừa, không cắt cụt từng kênh. */
  function gradeOn(g) { return !!(g && (g.e || g.t || g.v || g.s || g.c)); }
  function toneLUT(g) {
    var o = new Float32Array(1025), gn = Math.pow(2, (g.e || 0) * 1.5), c = g.c || 0, p = 0.46, q = c > 0 ? 1 + c * 0.62 : 1 + c * 0.42, i;
    for (i = 0; i <= 1024; i++) { var v = Math.min(1, i / 1020); v = v * gn / (1 + (gn - 1) * v); if (c) v = v < p ? p * Math.pow(v / p, q) : 1 - (1 - p) * Math.pow((1 - v) / (1 - p), q); o[i] = v * 255; }
    return o;
  }
  function details(J, X, Y, W, H) {              // chi tiết nhỏ (a) và chi tiết lớn (b) của một khung; cả ảnh thì giữ lại cho lần kéo sau
    var w = J.w, h = J.h, whole = W === w && H === h; if (whole && J.det) return J.det;
    var m = 34, X0 = Math.max(0, X - m), Y0 = Math.max(0, Y - m), EW = Math.min(w, X + W + m) - X0, EH = Math.min(h, Y + H + m) - Y0, L = new Float32Array(EW * EH), x, y, i, ed = J.ed;
    for (y = 0; y < EH; y++) for (x = 0; x < EW; x++) { i = ((Y0 + y) * w + X0 + x) * 4; L[y * EW + x] = 0.299 * ed[i] + 0.587 * ed[i + 1] + 0.114 * ed[i + 2]; }
    var a = box(box(L, EW, EH, 1), EW, EH, 1), b = box(box(L, EW, EH, 16), EW, EH, 16);
    for (i = 0; i < L.length; i++) { b[i] = clamp(a[i] - b[i], -45, 45); a[i] = L[i] - a[i]; }
    var o = { a: a, b: b, x: X0, y: Y0, w: EW }; if (whole) J.det = o; return o;
  }
  function gradeInto(J, g, X, Y, W, H) {
    var w = J.w, ed = J.ed, gd = J.gd, t = g.t || 0, v = g.v || 0, sh = g.s || 0, T = g.e || g.c ? toneLUT(g) : null, D = sh ? details(J, X, Y, W, H) : null, x, y, i;
    var rg = 1 + 0.2 * t, bg = 1 - 0.24 * t, gg = 1 + 0.02 * t;
    for (y = Y; y < Y + H; y++) for (x = X; x < X + W; x++) {
      i = (y * w + x) * 4; var r = ed[i], gr = ed[i + 1], b = ed[i + 2], l = 0.299 * r + 0.587 * gr + 0.114 * b, l1 = T ? T[(l * 4) | 0] : l, k;
      if (D) {
        k = (y - D.y) * D.w + x - D.x; var d = D.a[k], ad = d < 0 ? -d : d;
        if (sh > 0) l1 += sh * (clamp(d * 1.9 * step(0.8, 3.2, ad), -26, 26) + D.b[k] * 0.3 * (l < 128 ? l / 128 : (255 - l) / 127 * 0.8 + 0.2)); else l1 += sh * d * 0.95;
        l1 = l1 < 0 ? 0 : l1 > 255 ? 255 : l1;
      }
      if (l1 !== l) { k = l1 / (l > 6 ? l : 6); k = k > 1.7 ? 1.7 : k; if (k > 1) k = 1 + (k - 1) * 0.8; r = l1 + (r - l) * k; gr = l1 + (gr - l) * k; b = l1 + (b - l) * k; }
      if (t) { r *= rg; gr *= gg; b *= bg; k = l1 - (0.299 * r + 0.587 * gr + 0.114 * b); r += k; gr += k; b += k; }
      var mx = r > gr ? (r > b ? r : b) : gr > b ? gr : b, mn = r < gr ? (r < b ? r : b) : gr < b ? gr : b;
      if (v) {
        if (v > 0) { var c = mx > 1 ? (mx - mn) / mx : 0; k = 1 + v * 1.15 * (1 - c) * (r > gr && gr >= b ? 1 - 0.6 * step(0.12, 0.3, (gr - b) / (r - b + 1)) * (1 - step(0.72, 0.95, (gr - b) / (r - b + 1))) : 1); } else k = 1 + v;
        r = l1 + (r - l1) * k; gr = l1 + (gr - l1) * k; b = l1 + (b - l1) * k; mx = l1 + (mx - l1) * k; mn = l1 + (mn - l1) * k;
      }
      k = 1; if (mx > 255) k = (255 - l1) / (mx - l1); if (mn < 0) k = Math.min(k, l1 / (l1 - mn));
      if (k < 1) { r = l1 + (r - l1) * k; gr = l1 + (gr - l1) * k; b = l1 + (b - l1) * k; }
      gd[i] = r; gd[i + 1] = gr; gd[i + 2] = b; gd[i + 3] = ed[i + 3];
    }
  }
  // ảnh ra (đã chỉnh màu) của một khung; không chỉnh màu thì là bản gốc của J.ed
  function outRect(J, g, X, Y, W, H) {
    var w = J.w, o = new Uint8ClampedArray(W * H * 4), ed = J.ed, y;
    if (!gradeOn(g)) { J.gd = null; for (y = 0; y < H; y++) o.set(ed.subarray(((Y + y) * w + X) * 4, ((Y + y) * w + X + W) * 4), y * W * 4); return o; }
    if (!J.gd) { J.gd = new Uint8ClampedArray(ed.length); gradeInto(J, g, 0, 0, w, J.h); } else gradeInto(J, g, X, Y, W, H);
    var gd = J.gd; for (y = 0; y < H; y++) o.set(gd.subarray(((Y + y) * w + X) * 4, ((Y + y) * w + X + W) * 4), y * W * 4);
    return o;
  }

  var PX = { box: box, gauss: gauss, guided: guided, refine: refine, beautify: beautify, planes: planes, rgbaOf: rgbaOf };

  /* ---------- Worker: giữ kết quả tách nền của ảnh đang sửa để đổi mức làm đẹp cho nhanh ---------- */
  var jobs = {};
  // Chỉnh từng khuôn mặt (J.fxs), rồi Trắng da. Trả về khung đã đổi. Hai mặt gần nhau: điểm ảnh thuộc về mặt gần hơn.
  function owners(J) {
    if (J.fxs.length < 2) return;
    J.fxs.forEach(function (f, a) {
      var R = f.R, o = f.own = new Uint8Array(R.w * R.h), near = J.fxs.filter(function (g, b) { return b !== a && g.R.x < R.x + R.w && R.x < g.R.x + g.R.w && g.R.y < R.y + R.h && R.y < g.R.y + g.R.h; });
      for (var i = 0; i < o.length; i++) { var x = R.x + i % R.w, y = R.y + ((i / R.w) | 0), d = Math.hypot(x - f.c[0], y - f.c[1]) / f.fs; o[i] = near.some(function (g) { return Math.hypot(x - g.c[0], y - g.c[1]) / g.fs < d; }) ? 0 : 1; }
    });
  }
  function fix(J, f, taps, paint) {
    var ch = null, fk = JSON.stringify([f.smooth, f.spot, f.shine, f.teeth, taps, paint || null]);
    if (J.fk !== fk) {
      J.fk = fk; J.att = J.att || new Float32Array(J.w * J.h);
      J.fxs.forEach(function (fx) {
        var R = fx.R, mine = taps.filter(function (p) { return p[0] >= R.x && p[1] >= R.y && p[0] < R.x + R.w && p[1] < R.y + R.h; }), key = f.spot + '|' + JSON.stringify(mine), pk = JSON.stringify(paint || null), x, y, i, j;
        if (!fx.lay || fx.key !== key) { fx.lay = layers(fx, mine, f.spot); fx.key = key; }
        if (fx.pk !== pk) { fx.pk = pk; fx.pm = null; if (paint && paint.shine) { fx.pm = { shine: new Float32Array(R.w * R.h) }; paint.shine.forEach(function (s) { strokeCover(s, R, fx.pm.shine); }); } }   // mặt nạ vùng đã tô: tính lại khi nét vẽ đổi
        if (fx.pm && f.shine && fx.pm.of !== fx.lay) { fx.pm.of = fx.lay; fx.pm.ref = around(fx.lay, fx, fx.pm.shine, fx.fs * 0.07); }
        var r = applyFix(fx, fx.lay, f, fx.pm);
        for (y = 0; y < R.h; y++) for (x = 0; x < R.w; x++) {
          i = y * R.w + x; if (fx.own && !fx.own[i]) continue; j = (y + R.y) * J.w + x + R.x; J.att[j] = r.att[i]; j *= 4; i *= 4;
          J.fe[j] = r.rgba[i]; J.fe[j + 1] = r.rgba[i + 1]; J.fe[j + 2] = r.rgba[i + 2]; J.fe[j + 3] = r.rgba[i + 3];
        }
        ch = rectU(ch, R);
      });
    }
    var wh = J.skin ? f.white || 0 : 0; if (wh !== J.wh) { J.wh = wh; ch = rectU(ch, J.sr); }
    if (ch) { whiten(J, wh, ch); J.det = null; }
    return ch;
  }
  function run(q) {
    if (q.op === 'cut') {
      var n = q.w * q.h, I = planes(new Uint8ClampedArray(q.rgba), n), r;
      if (q.plain) { var one = new Float32Array(n); one.fill(1); r = { F: I, a: one, B: I, S: I }; }      // ảnh thường: không tách người, giữ nguyên mọi điểm ảnh
      else r = refine(I, new Float32Array(q.a0), q.w, q.h);
      var bm = [0, 0, 0], c = 0;
      for (var i = 0; i < n; i += 5) if (r.a[i] < 0.01) { bm[0] += r.B[0][i]; bm[1] += r.B[1][i]; bm[2] += r.B[2][i]; c++; }
      jobs = {}; jobs[q.job] = { w: q.w, h: q.h, F: r.F, a: r.a, a0: r.a.slice(), B: r.B, src: new Uint8ClampedArray(q.rgba), S8: pack(r.S, n), B8: pack(r.B, n) };
      var al = new Uint8ClampedArray(n); for (i = 0; i < n; i++) al[i] = r.a[i] * 255 + 0.5;
      return { alpha: al.buffer, wall: c ? bm.map(function (v) { return Math.round(v / c * 255); }) : [235, 235, 235] };
    }
    var J = jobs[q.job]; if (!J) throw new Error('job');
    var nn = J.w * J.h;
    if (q.op === 'beauty') {                      // đũa thần, rồi áp lại các thanh chỉnh da
      if (q.masks) { J.mk = {}; for (var mn in q.masks) J.mk[mn] = new Uint8Array(q.masks[mn]); }
      if (!J.mk) J.mk = { oval: new Uint8Array(nn), eyes: new Uint8Array(nn) };   // ảnh không có mặt: không có vùng da
      if (q.erase) applyErase(J, q.erase);                                    // nét tẩy đã có (mở lại ảnh, đổi mức làm đẹp)
      var Fb = q.s > 0 ? beautify(J.F, J.a, J.B, J.mk.oval, J.mk.eyes, J.w, J.h, q.fs, q.s) : J.F;
      J.fe = rgbaOf(Fb, J.a, nn); J.ed = J.fe.slice(); J.att = null; J.gd = null; J.det = null; J.fk = ''; J.wh = 0; J.wl = null;
      J.fxs = (q.faces || []).map(function (f) { var x = faceBase(Fb, J.a, J.mk, J.w, J.h, f.fs, f.roi); x.c = f.c; return x; }); owners(J);
      if (q.fix) fix(J, q.fix, q.taps, q.paint);
      return { rgba: outRect(J, q.grade, 0, 0, J.w, J.h).buffer };
    }
    if (q.op === 'skin') { setSkin(J, q.skin, q.fs); return {}; }
    if (q.op === 'fix') { var R = fix(J, q.fix, q.taps, q.paint); return R ? { x: R.x, y: R.y, w: R.w, h: R.h, rgba: outRect(J, q.grade, R.x, R.y, R.w, R.h).buffer } : { w: 0 }; }
    if (q.op === 'grade') return { rgba: outRect(J, q.grade, 0, 0, J.w, J.h).buffer };
    if (q.op === 'erase') {
      var ub = applyErase(J, q.erase || []);
      if (!ub) return { x: 0, y: 0, w: 0, h: 0, rgba: new ArrayBuffer(0) };
      return { x: ub.x, y: ub.y, w: ub.w, h: ub.h, rgba: outRect(J, q.grade, ub.x, ub.y, ub.w, ub.h).buffer };
    }
    if (q.op === 'full') return { rgba: full(J, q).buffer };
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
