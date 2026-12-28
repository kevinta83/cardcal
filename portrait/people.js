/* MeishiDesk — tìm người trong ảnh và nắn dáng (Thon mặt, Thon eo hông), vùng da cho Trắng da.
 * Mọi thứ chạy trên máy, dùng chung bộ MediaPipe (Apache-2.0) ở lib/portrait-1/:
 *  - blaze_face_short_range: tìm mặt. Quét cả ảnh rồi quét từng ô nhỏ chồng lên nhau, nên ảnh tập thể vẫn tìm được mặt rất nhỏ.
 *  - face_landmarker: 478 điểm trên từng mặt (chạy trên ảnh cắt quanh mặt đó).
 *  - selfie_multiclass_256x256: tách da, tóc, quần áo, nền → vùng da và mép eo, hông.
 *  - pose_landmarker_lite: vai, hông, gối, tay của từng người.
 * Nắn dáng: mỗi mặt / thân là một trường dịch chuyển mượt (nguồn = đích + d), cộng lại rồi lấy mẫu ảnh theo trường đó. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, DIR = new URL('lib/portrait-1/', document.baseURI).href;
  var FS = { wasmLoaderPath: DIR + 'vision_wasm_internal.js', wasmBinaryPath: DIR + 'vision_wasm_internal.wasm' }, mod = {};
  function load(k) {
    if (!mod[k]) mod[k] = import(DIR + 'vision_bundle.mjs').then(function (m) {
      var b = function (f) { return { modelAssetPath: DIR + f, delegate: 'CPU' }; };
      if (k === 'det') return m.FaceDetector.createFromOptions(FS, { baseOptions: b('blaze_face_short_range.tflite'), runningMode: 'IMAGE', minDetectionConfidence: 0.55 });
      if (k === 'lm') return m.FaceLandmarker.createFromOptions(FS, { baseOptions: b('face_landmarker.task'), runningMode: 'IMAGE', numFaces: 1 });
      if (k === 'seg') return m.ImageSegmenter.createFromOptions(FS, { baseOptions: b('selfie_multiclass_256x256.tflite'), runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true });
      return m.PoseLandmarker.createFromOptions(FS, { baseOptions: b('pose_landmarker_lite.task'), runningMode: 'IMAGE', numPoses: k === 'pose' ? 1 : 4 });
    }).catch(function (e) { mod[k] = null; throw e; });
    return mod[k];
  }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rest() { return new Promise(function (r) { setTimeout(r, 0); }); }      // nhường cho giao diện vẽ giữa các bước nặng
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function step(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function each(list, fn) { return list.reduce(function (p, x, i) { return p.then(function (o) { return Promise.resolve(fn(x, i)).then(function (r) { if (r) o.push(r); return i % 3 === 2 ? rest().then(function () { return o; }) : o; }); }); }, Promise.resolve([])); }

  /* ---------- khuôn mặt ---------- */
  function boxes(det, c) {
    var W = c.width, H = c.height, S = Math.min(W, H), T = [[0, 0, W, H]], B = [], q = cv(256, 256), g = q.getContext('2d', { willReadFrequently: true });
    [1, 2, 3].forEach(function (d) {
      var s = S / d, nx = Math.max(1, Math.ceil((W - s) / (s * 0.6)) + 1), ny = Math.max(1, Math.ceil((H - s) / (s * 0.6)) + 1);
      for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++) T.push([nx > 1 ? (W - s) * x / (nx - 1) : 0, ny > 1 ? (H - s) * y / (ny - 1) : 0, s, s]);
    });
    g.imageSmoothingQuality = 'high';
    T.forEach(function (t) {
      var m = Math.max(t[2], t[3]), k = m / 256; g.fillStyle = '#777'; g.fillRect(0, 0, 256, 256); g.drawImage(c, t[0], t[1], t[2], t[3], 0, 0, t[2] / k, t[3] / k);
      det.detect(q).detections.forEach(function (d) { var b = d.boundingBox; B.push([b.originX * k + t[0], b.originY * k + t[1], b.width * k, b.height * k, d.categories[0].score]); });
    });
    B.sort(function (a, b) { return b[4] - a[4]; });
    return B.reduce(function (K, b) {
      if (!K.some(function (k) { var ix = Math.max(0, Math.min(k[0] + k[2], b[0] + b[2]) - Math.max(k[0], b[0])), iy = Math.max(0, Math.min(k[1] + k[3], b[1] + b[3]) - Math.max(k[1], b[1])); return ix * iy > 0.3 * Math.min(k[2] * k[3], b[2] * b[3]); })) K.push(b);
      return K;
    }, []);
  }
  // [{lm: 478 điểm theo ảnh c, fw: bề ngang mặt}] từ trái sang phải
  function faces(c) {
    return Promise.all([load('det'), load('lm')]).then(function (m) {
      return each(boxes(m[0], c).slice(0, 40), function (b) {
        var s = Math.max(b[2], b[3]) * 2, x0 = b[0] + b[2] / 2 - s / 2, y0 = b[1] + b[3] / 2 - s * 0.55, n = Math.round(clamp(s, 256, 640)), q = cv(n, n), g = q.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#777'; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; g.drawImage(c, -x0 * n / s, -y0 * n / s, c.width * n / s, c.height * n / s);
        var r = m[1].detect(q), L = r && r.faceLandmarks && r.faceLandmarks[0]; if (!L) return null;
        var lm = L.map(function (p) { return [p.x * s + x0, p.y * s + y0]; }), fw = dist(lm[234], lm[454]); return fw < 12 ? null : { lm: lm, fw: fw, c: [(lm[234][0] + lm[454][0]) / 2, (lm[10][1] + lm[152][1]) / 2] };
      });
    }).then(function (a) {
      a = a.filter(function (f, i) { return !a.some(function (g, j) { return j < i && dist(f.c, g.c) < 0.5 * Math.max(f.fw, g.fw); }); });
      return a.sort(function (x, y) { return x.c[0] - y.c[0]; });
    });
  }

  /* ---------- da và người ---------- */
  // chạy mô hình trên một khung của ảnh → {skin, body} 256×256 (0..1)
  function segment(sg, c, R) {
    var q = cv(256, 256), g = q.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#777'; g.fillRect(0, 0, 256, 256); g.imageSmoothingQuality = 'high';
    g.drawImage(c, -R.x * 256 / R.w, -R.y * 256 / R.h, c.width * 256 / R.w, c.height * 256 / R.h);
    var r = sg.segment(q), M = r.confidenceMasks.map(function (m) { return m.getAsFloat32Array(); }), sk = new Float32Array(65536), bo = new Float32Array(65536);
    for (var i = 0; i < 65536; i++) { sk[i] = Math.min(1, M[2][i] + M[3][i]); bo[i] = 1 - M[0][i]; }
    r.close(); return { skin: sk, body: bo };
  }
  function at(m, R, x, y) {                      // lấy mẫu song tuyến mặt nạ 256×256 của khung R tại điểm ảnh
    var u = clamp((x - R.x) * 256 / R.w - 0.5, 0, 254.99), v = clamp((y - R.y) * 256 / R.h - 0.5, 0, 254.99), a = u | 0, b = v | 0, i = b * 256 + a; u -= a; v -= b;
    return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + 256] * (1 - u) + m[i + 257] * u) * v;
  }
  // vùng da của cả ảnh: một lần cho toàn ảnh, thêm một lần quanh từng người nhỏ
  function skin(c, fs) {
    var W = c.width, H = c.height, out = new Uint8Array(W * H);
    return load('seg').then(function (sg) {
      var Rs = [{ x: 0, y: 0, w: W, h: H }];
      fs.forEach(function (f) { if (f.fw < W * 0.2) Rs.push({ x: f.c[0] - f.fw * 3, y: f.c[1] - f.fw * 1.8, w: f.fw * 6, h: f.fw * 8, sub: true }); });
      return each(Rs, function (R) {
        var m = segment(sg, c, R).skin, x0 = Math.max(0, Math.ceil(R.x)), y0 = Math.max(0, Math.ceil(R.y)), x1 = Math.min(W, Math.floor(R.x + R.w)), y1 = Math.min(H, Math.floor(R.y + R.h)), fd = R.sub ? R.w * 0.12 : 0;
        for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
          var v = at(m, R, x + 0.5, y + 0.5); if (v < 0.05) continue;
          if (fd) v *= Math.min(1, (x - R.x) / fd, (R.x + R.w - x) / fd, (R.y + R.h - y) / fd);
          v = v * 255 | 0; if (v > out[y * W + x]) out[y * W + x] = v;
        }
      });
    }).then(function () { return out; });
  }

  /* ---------- thân người ---------- */
  function lerpKeys(K, t) { if (t <= K[0][0]) return K[0][1]; for (var i = 1; i < K.length; i++) if (t < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * step(K[i - 1][0], K[i][0], t); return K[K.length - 1][1]; }
  function table(a, t0, t1, t) { var u = clamp((t - t0) / (t1 - t0), 0, 1) * (a.length - 1), i = Math.min(a.length - 2, u | 0); u -= i; return a[i] * (1 - u) + a[i + 1] * u; }
  function smooth(a, n) { for (var k = 0; k < n; k++) a = a.map(function (v, i) { return (a[Math.max(0, i - 1)] + v * 2 + a[Math.min(a.length - 1, i + 1)]) / 4; }); return a; }
  function body(P, sg, c) {                      // P: điểm khớp theo ảnh → khung thân, có mép eo hông
    var A = P[11], B = P[12], C = P[23], D = P[24], mid = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }, sh = mid(A, B), hp = mid(C, D), L = dist(sh, hp);
    if (C[2] < 0.45 || D[2] < 0.45 || L < 24 || hp[1] > c.height + L * 0.1) return null;
    var u = [(hp[0] - sh[0]) / L, (hp[1] - sh[1]) / L], n = [-u[1], u[0]], jw = Math.abs((C[0] - D[0]) * n[0] + (C[1] - D[1]) * n[1]) / 2, sw = Math.abs((A[0] - B[0]) * n[0] + (A[1] - B[1]) * n[1]) / 2;
    var R = { x: sh[0] - L * 1.3, y: sh[1] - L * 0.6, w: L * 2.6, h: L * 2.6 }, m = segment(sg, c, R).body, N = 29, l = [], r = [];
    var st = function (p) { return [((p[0] - sh[0]) * u[0] + (p[1] - sh[1]) * u[1]) / L, (p[0] - sh[0]) * n[0] + (p[1] - sh[1]) * n[1]]; };
    var arms = [[11, 13], [13, 15], [12, 14], [14, 16]].map(function (e) { return [st(P[e[0]]), st(P[e[1]])]; });
    for (var i = 0; i < N; i++) {
      var t = 0.2 + 1.4 * i / (N - 1), e = t < 0.68 ? 0.45 * sw + 0.75 * jw : 0.12 * sw + 1.35 * jw; e = Math.max(e, 0.24 * L);
      [-1, 1].forEach(function (s) {
        var lim = Math.max(e * 1.45, 0.34 * L), w = 0;
        arms.forEach(function (a) { var p = a[0], q = a[1]; if ((p[0] - t) * (q[0] - t) > 0 || Math.abs(p[0] - q[0]) < 1e-3) return; var o = (p[1] + (q[1] - p[1]) * (t - p[0]) / (q[0] - p[0])) * s; if (o > e * 0.8) lim = Math.min(lim, Math.max(e * 0.8, o - 0.09 * L)); });   // không ôm cả cánh tay vào eo
        for (w = 0; w < lim; w += L * 0.012) { if (at(m, R, sh[0] + u[0] * L * t + n[0] * w * s, sh[1] + u[1] * L * t + n[1] * w * s) < 0.5) break; }
        (s < 0 ? l : r).push(clamp(w, e * 0.62, lim));
      });
    }
    return { kind: 'body', o: sh, u: u, n: n, H: L, t0: 0.2, t1: 1.6, l: smooth(l, 5), r: smooth(r, 5), c: [(sh[0] + hp[0]) / 2, (sh[1] + hp[1]) / 2], box: L * 1.1 };
  }
  function bodies(c, fs) {
    return Promise.all([load('pose'), load('poses'), load('seg')]).then(function (m) {
      var out = [], pts = function (l, R, k) { return l.map(function (p) { return [p.x * k + R.x, p.y * k + R.y, p.visibility == null ? 1 : p.visibility]; }); };
      var add = function (P) { var b = body(P, m[2], c); if (b && !out.some(function (o) { return dist(o.c, b.c) < 0.45 * Math.max(o.H, b.H); })) out.push(b); };
      return each(fs, function (f) {                                            // quanh từng khuôn mặt
        var s = f.fw * 9, R = { x: f.c[0] - s / 2, y: f.c[1] - f.fw * 1.6 }, n = Math.round(clamp(s, 256, 512)), q = cv(n, n), g = q.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#777'; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; g.drawImage(c, -R.x * n / s, -R.y * n / s, c.width * n / s, c.height * n / s);
        var l = m[0].detect(q).landmarks[0]; if (!l) return; var P = pts(l, R, s); if (dist(P[0], f.c) < f.fw * 0.9) add(P);
      }).then(function () {                                                     // người quay lưng, không thấy mặt
        m[1].detect(c).landmarks.forEach(function (l) { add(l.map(function (p) { return [p.x * c.width, p.y * c.height, p.visibility == null ? 1 : p.visibility]; })); });
        return out.sort(function (a, b) { return a.c[0] - b.c[0]; });
      });
    });
  }

  /* ---------- trường nắn ---------- */
  var RSIDE = [251, 389, 356, 454, 323, 361, 288, 397, 365, 379], LSIDE = [21, 162, 127, 234, 93, 132, 58, 172, 136, 150];
  function faceShape(f) {
    var lm = f.lm, e = [(lm[33][0] + lm[263][0]) / 2, (lm[33][1] + lm[263][1]) / 2], ch = lm[152], H = dist(e, ch), u = [(ch[0] - e[0]) / H, (ch[1] - e[1]) / H], n = [-u[1], u[0]];
    var st = function (i) { var p = lm[i]; return [((p[0] - e[0]) * u[0] + (p[1] - e[1]) * u[1]) / H, Math.abs((p[0] - e[0]) * n[0] + (p[1] - e[1]) * n[1])]; };
    var prof = function (ids) { var P = ids.map(st), o = [], i, k; for (i = 0; i < 24; i++) { var t = Math.min(0.72, -0.5 + 2 * i / 23), v = P[0][1]; for (k = 1; k < P.length; k++) if (t >= P[k - 1][0]) v = t >= P[k][0] ? P[k][1] : P[k - 1][1] + (P[k][1] - P[k - 1][1]) * (t - P[k - 1][0]) / Math.max(1e-3, P[k][0] - P[k - 1][0]); o.push(Math.max(v, f.fw * 0.2)); } return smooth(o, 3); };
    var a = prof(LSIDE), b = prof(RSIDE), s = (lm[234][0] - e[0]) * n[0] + (lm[234][1] - e[1]) * n[1];
    return { kind: 'face', o: e, u: u, n: n, H: H, t0: -0.5, t1: 1.5, l: s < 0 ? a : b, r: s < 0 ? b : a, c: f.c, box: f.fw * 0.75, lm: lm };
  }
  var G = { face: [[-0.75, 0], [0, 0.45], [0.35, 0.9], [0.68, 1], [1, 0.7], [1.45, 0]], vline: [[0.25, 0], [0.6, 0.55], [0.85, 1], [1.02, 0.95], [1.3, 0]], body: [[0.1, 0], [0.42, 0.65], [0.68, 1], [0.95, 0.85], [1.2, 0.45], [1.6, 0]] };
  var AMP = { face: 0.21, vline: 0.26, body: 0.19 }, POW = { face: 1.7, vline: 1.25, body: 1.15 }, FAR = { face: 2.1, body: 2.2 };
  function halfW(b, t, s) { return table(s < 0 ? b.l : b.r, b.t0, b.t1, t); }
  // Người đứng sát nhau: vùng ảnh hưởng dừng trước người bên cạnh
  function reach(b, all) {
    var o = [FAR[b.kind], FAR[b.kind]];
    all.forEach(function (q) {
      if (q === b) return; var dx = q.c[0] - b.c[0], dy = q.c[1] - b.c[1], s = dx * b.n[0] + dy * b.n[1], a = Math.abs(dx * b.u[0] + dy * b.u[1]); if (a > (b.box + q.box) * 0.9) return;
      var i = s < 0 ? 0 : 1, my = halfW(b, 0.6, s), his = halfW(q, 0.6, -s); o[i] = Math.min(o[i], Math.max(1.4, (Math.abs(s) - his * 0.9) / my));
    });
    return o;
  }
  // list: [{b: khung mặt/thân, v: 0..1}] → trường dịch chuyển; null nếu không nắn gì
  function field(list, all) {
    var I = list.filter(function (x) { return x.v > 0; }).map(function (x) {
      var b = x.b, k = x.m || b.kind, R = reach(b, all.filter(function (q) { return q.kind === b.kind; })),      // m: 'vline' = chỉ nửa dưới mặt và cằm
        K = G[k], hi = K[K.length - 1][0], lo = K[0][0], mw = Math.max(Math.max.apply(null, b.l) * R[0], Math.max.apply(null, b.r) * R[1]), P = [];
      [lo, hi].forEach(function (t) { [-mw, mw].forEach(function (s) { P.push([b.o[0] + b.u[0] * b.H * t + b.n[0] * s, b.o[1] + b.u[1] * b.H * t + b.n[1] * s]); }); });
      var xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; }), mn = Math.min, mx = Math.max;
      return { b: b, k: k, a: AMP[k] * x.v, p: POW[k], R: R, K: K, lo: lo, hi: hi, x0: mn.apply(null, xs), y0: mn.apply(null, ys), x1: mx.apply(null, xs), y1: mx.apply(null, ys) };
    });
    if (!I.length) return null;
    function d(x, y, o) {                                                       // dịch chuyển tại (x, y): điểm nguồn = (x, y) + o
      o[0] = o[1] = 0;
      for (var i = 0; i < I.length; i++) {
        var q = I[i]; if (x < q.x0 || y < q.y0 || x > q.x1 || y > q.y1) continue;
        var b = q.b, dx = x - b.o[0], dy = y - b.o[1], t = (dx * b.u[0] + dy * b.u[1]) / b.H; if (t <= q.lo || t >= q.hi) continue;
        var s = dx * b.n[0] + dy * b.n[1], w = halfW(b, t, s), r = Math.abs(s) / w, R = q.R[s < 0 ? 0 : 1]; if (r >= R) continue;
        var g = lerpKeys(q.K, t), m = r < 1 ? Math.pow(r, q.p) : 1 - step(1, R, r), k = q.a * g * m * w * (s < 0 ? -1 : 1);
        o[0] += b.n[0] * k; o[1] += b.n[1] * k;
      }
      return o;
    }
    var B = I.reduce(function (a, q) { return [Math.min(a[0], q.x0), Math.min(a[1], q.y0), Math.max(a[2], q.x1), Math.max(a[3], q.y1)]; }, [1e9, 1e9, -1e9, -1e9]);
    return { d: d, items: I, box: B, key: I.map(function (q) { return q.k + q.b.c + q.a; }).join() };
  }
  // điểm trên ảnh gốc → chỗ hiện ra sau khi nắn, và ngược lại
  function toOut(f, p) { if (!f) return p; var o = [0, 0], q = [p[0], p[1]]; for (var i = 0; i < 4; i++) { f.d(q[0], q[1], o); q = [p[0] - o[0], p[1] - o[1]]; } return q; }
  function toSrc(f, p) { if (!f) return p; var o = f.d(p[0], p[1], [0, 0]); return [p[0] + o[0], p[1] + o[1]]; }
  /* Nắn ngay trên canvas. M = {k: điểm canvas trên một điểm ảnh, cx, cy: tâm khung trong ảnh, ang}; không có M thì canvas = ảnh.
   * Trường tính trên lưới thưa rồi nội suy; ảnh lấy mẫu bậc ba (fine) khi lưu, song tuyến khi xem. */
  function warp(cvs, f, M, fine) {
    if (!f) return; var W = cvs.width, H = cvs.height, g = cvs.getContext('2d', { willReadFrequently: true }), k = M ? M.k : 1, co = M ? Math.cos(M.ang) : 1, si = M ? Math.sin(M.ang) : 0;
    var fwd = function (x, y) { if (!M) return [x, y]; var a = x - M.cx, b = y - M.cy; return [(a * co + b * si) * k + W / 2, (-a * si + b * co) * k + H / 2]; };
    var boxOf = function (q) { var P = [fwd(q.x0, q.y0), fwd(q.x1, q.y0), fwd(q.x0, q.y1), fwd(q.x1, q.y1)], xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; }); return [Math.max(0, Math.floor(Math.min.apply(null, xs))), Math.max(0, Math.floor(Math.min.apply(null, ys))), Math.min(W, Math.ceil(Math.max.apply(null, xs))), Math.min(H, Math.ceil(Math.max.apply(null, ys)))]; };
    var U = [];                                                                  // các khung chồng nhau thì gộp lại
    f.items.map(boxOf).forEach(function (b) { for (var i = 0; i < U.length; i++) { var a = U[i]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) { b = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; U.splice(i, 1); i = -1; } } U.push(b); });
    U.forEach(function (b) {
      var w = b[2] - b[0], h = b[3] - b[1]; if (w < 2 || h < 2) return;
      var src = g.getImageData(b[0], b[1], w, h), s = src.data, out = new ImageData(w, h), o = out.data, q = Math.max(4, Math.round(6 * k)), gw = Math.ceil(w / q) + 2, gh = Math.ceil(h / q) + 2, DX = new Float32Array(gw * gh), DY = new Float32Array(gw * gh), v = [0, 0], x, y, i, j;
      for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) {
        var X = b[0] + x * q + 0.5, Y = b[1] + y * q + 0.5; if (M) { var a = (X - W / 2) / k, c = (Y - H / 2) / k; X = M.cx + a * co - c * si; Y = M.cy + a * si + c * co; }
        f.d(X, Y, v); DX[y * gw + x] = (v[0] * co + v[1] * si) * k; DY[y * gw + x] = (-v[0] * si + v[1] * co) * k;
      }
      o.set(s);
      for (y = 0; y < h; y++) {
        var gy = y / q, y0 = gy | 0, fy = gy - y0;
        for (x = 0; x < w; x++) {
          var gx = x / q, x0 = gx | 0, fx = gx - x0; i = y0 * gw + x0; var A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
          var dx = DX[i] * A + DX[i + 1] * B + DX[i + gw] * C + DX[i + gw + 1] * D, dy = DY[i] * A + DY[i + 1] * B + DY[i + gw] * C + DY[i + gw + 1] * D; if (dx * dx + dy * dy < 0.0009) continue;
          var sx = clamp(x + dx, 0, w - 1.001), sy = clamp(y + dy, 0, h - 1.001), ix = sx | 0, iy = sy | 0, z; sx -= ix; sy -= iy; j = (y * w + x) * 4; i = (iy * w + ix) * 4;
          if (fine && ix > 0 && iy > 0 && ix < w - 2 && iy < h - 2) {
            var a0 = sx * (-0.5 + sx * (1 - 0.5 * sx)), a1 = 1 + sx * sx * (1.5 * sx - 2.5), a2 = sx * (0.5 + sx * (2 - 1.5 * sx)), a3 = sx * sx * (0.5 * sx - 0.5), b0 = sy * (-0.5 + sy * (1 - 0.5 * sy)), b1 = 1 + sy * sy * (1.5 * sy - 2.5), b2 = sy * (0.5 + sy * (2 - 1.5 * sy)), b3 = sy * sy * (0.5 * sy - 0.5), r1 = w * 4;
            for (z = 0; z < 4; z++) {
              var n = i + z, m0 = n - r1, m2 = n + r1, m3 = m2 + r1;
              o[j + z] = b0 * (s[m0 - 4] * a0 + s[m0] * a1 + s[m0 + 4] * a2 + s[m0 + 8] * a3) + b1 * (s[n - 4] * a0 + s[n] * a1 + s[n + 4] * a2 + s[n + 8] * a3) + b2 * (s[m2 - 4] * a0 + s[m2] * a1 + s[m2 + 4] * a2 + s[m2 + 8] * a3) + b3 * (s[m3 - 4] * a0 + s[m3] * a1 + s[m3 + 4] * a2 + s[m3 + 8] * a3) + 0.5;
            }
          } else { A = (1 - sx) * (1 - sy); B = sx * (1 - sy); C = (1 - sx) * sy; D = sx * sy; for (z = 0; z < 4; z++) o[j + z] = s[i + z] * A + s[i + 4 + z] * B + s[i + w * 4 + z] * C + s[i + w * 4 + 4 + z] * D + 0.5; }
        }
      }
      g.putImageData(out, b[0], b[1]);
    });
  }
  // hai đường cong hai bên (má hoặc eo hông), theo ảnh gốc
  function curves(b, jaw) {                      // jaw: V-line, đường cong ôm hàm và cằm
    if (b.lm) return (jaw ? [[58, 172, 136, 150, 149, 176], [288, 397, 365, 379, 378, 400]] : [[234, 93, 132, 58, 172, 136, 150], [454, 323, 361, 288, 397, 365, 379]]).map(function (ids) { return ids.map(function (i) { var p = b.lm[i], x = p[0] - b.o[0], y = p[1] - b.o[1], s = x * b.n[0] + y * b.n[1]; return [p[0] + b.n[0] * s * 0.05, p[1] + b.n[1] * s * 0.05]; }); });
    return [-1, 1].map(function (s) { var o = []; for (var i = 0; i <= 10; i++) { var t = 0.36 + 0.8 * i / 10, w = halfW(b, t, s) * s * 1.02; o.push([b.o[0] + b.u[0] * b.H * t + b.n[0] * w, b.o[1] + b.u[1] * b.H * t + b.n[1] * w]); } return o; });
  }
  SH.people = { faces: faces, skin: skin, bodies: bodies, faceShape: faceShape, field: field, toOut: toOut, toSrc: toSrc, warp: warp, curves: curves, load: load };
})();
