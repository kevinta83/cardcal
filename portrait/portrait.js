/* MeishiDesk — ảnh chân dung (ảnh thẻ, ảnh hộ chiếu).
 * Chụp (camera trước/sau) hoặc chọn 1 ảnh từ Album → tách người khỏi tường → làm đẹp → đổi nền → cắt đúng cỡ.
 * Mọi thứ chạy ngay trên điện thoại, ảnh không gửi đi đâu.
 *  - MODNet (Apache-2.0): mặt nạ người. Chạy bằng onnxruntime-web có sẵn ở lib/vision-1/.
 *  - MediaPipe Face Landmarker (Apache-2.0): 478 điểm trên mặt → đỉnh đầu, cằm, mắt, vùng da để cắt đúng chuẩn.
 *  - portrait/pixels.js: làm lại viền tóc theo màu tường, làm đẹp (chạy nền trong Worker).
 *  - portrait/people.js: tìm mọi khuôn mặt, dáng người, vùng da; nắn Thon mặt, Thon eo hông.
 * Tệp mô hình ở lib/portrait-1/ (~31 MB, thêm ~22 MB khi dùng Trắng da, Thon eo hông; tải lần đầu rồi sw.js lưu lại). */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var DIR = new URL('lib/portrait-1/', document.baseURI).href, ORT = new URL('lib/vision-1/', document.baseURI).href;
  var WORK = 1600, FULL = 4096;                               // cạnh dài ảnh làm việc / ảnh gốc giữ lại để lưu

  /* ---------- cỡ ảnh (mm). head = đỉnh đầu → cằm; top = mép trên → đỉnh đầu; eye = mắt cách mép dưới ----------
   * Hộ chiếu VN: TT 69/2026/TT-BCA (mẫu TK01): 4×6, nền trắng, nhìn thẳng, lộ 2 tai, không kính, ≥300 dpi. Không quy định cỡ đầu.
   * Hộ chiếu Nhật (外務省): 45×35, đầu 34±2 mm, trên 4±2, dưới cằm 7±2, nền trắng (xanh nhạt vẫn nhận).
   * Visa Nhật (Lãnh sự quán Nhật tại Đà Nẵng): 4,5×3,5. Visa Mỹ: 2×2 inch, đầu 25–35 mm, mắt cách đáy 28–35 mm, nền trắng.
   * strict: nơi nhận không chấp nhận ảnh chỉnh mặt (外務省: làm trắng da, xóa nốt ruồi, nếp nhăn là không hợp lệ;
   * travel.state.gov: không được chỉnh làm đổi diện mạo) → chọn cỡ này thì tắt hết làm đẹp, người dùng vẫn tự bật lại được.
   * Ảnh hồ sơ 2×3, 3×4, 4×6: không có chuẩn chung, dùng cỡ đầu ~60% chiều cao như tiệm ảnh. */
  var SPECS = [
    { id: '3x4', l: '3×4', w: 30, h: 40, head: [21, 26], t: 23.5, top: 4 },
    { id: '4x6', l: '4×6', w: 40, h: 60, head: [31, 38], t: 34, top: 6 },
    { id: '2x3', l: '2×3', w: 20, h: 30, head: [16, 19], t: 17.5, top: 3 },
    { id: 'vnpp', l: T('Hộ chiếu VN', 'VN passport', 'ベトナム パスポート'), sub: '4×6', w: 40, h: 60, head: [31, 38], t: 34, top: 6, bg: 'white' },
    { id: 'jppp', l: T('Hộ chiếu Nhật', 'JP passport', '日本 パスポート'), sub: '3,5×4,5', w: 35, h: 45, head: [32, 36], t: 34, top: 4, bg: 'white', strict: true },
    { id: 'jpvisa', l: T('Visa Nhật', 'JP visa', '日本 ビザ'), sub: '3,5×4,5', w: 35, h: 45, head: [32, 36], t: 34, top: 4, bg: 'white', strict: true },
    { id: 'usvisa', l: T('Visa Mỹ', 'US visa', '米国 ビザ'), sub: '5×5', w: 51, h: 51, head: [25, 35], t: 31, eye: 31, bg: 'white', strict: true },
    { id: 'icao', l: 'Schengen', sub: '3,5×4,5', w: 35, h: 45, head: [32, 36], t: 34, top: 4, bg: 'white' }
  ];
  var COLORS = [
    { id: 'white', l: T('Trắng', 'White', '白'), c: [255, 255, 255] },
    { id: 'blue', l: T('Xanh da trời', 'Sky blue', '青'), c: [62, 139, 232] },
    { id: 'lblue', l: T('Xanh nhạt', 'Light blue', '水色'), c: [196, 222, 246] },
    { id: 'grey', l: T('Xám', 'Gray', 'グレー'), c: [218, 221, 226] },
    { id: 'cream', l: T('Kem', 'Cream', 'クリーム'), c: [242, 234, 220] }
  ];
  var DPI = 300;

  /* ---------- nạp mô hình ---------- */
  var ortP = null, faceP = null, segP = null;
  function script(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { s.remove(); rej(new Error('load ' + src)); }; document.head.appendChild(s); }); }
  function loadOrt() {
    if (!ortP) ortP = (window.ort ? Promise.resolve() : script(ORT + 'ort.wasm.min.js')).then(function () { var o = window.ort; o.env.wasm.numThreads = 1; o.env.wasm.wasmPaths = ORT; return o; }).catch(function (e) { ortP = null; throw e; });
    return ortP;
  }
  function loadSeg() {
    if (!segP) segP = loadOrt().then(function (o) {
      return fetch(DIR + 'modnet_f16.onnx').then(function (r) { if (!r.ok) throw new Error('modnet ' + r.status); return r.arrayBuffer(); })
        .then(function (b) { return o.InferenceSession.create(new Uint8Array(b)); });
    }).catch(function (e) { segP = null; throw e; });
    return segP;
  }
  function loadFace() {
    if (!faceP) faceP = SH.people.load('lm').catch(function (e) { faceP = null; throw e; });
    return faceP;
  }
  function preload() { loadSeg().catch(function () { }); loadFace().catch(function () { }); }

  /* ---------- Worker ---------- */
  var wk = null, wkN = 0, wkWait = {};
  function worker(msg, tr) {
    if (!wk) {
      try { wk = new Worker(window.__ASSET ? window.__ASSET('portrait/pixels.js') : 'portrait/pixels.js'); } catch (e) { wk = false; }
      if (wk) wk.onmessage = function (e) { var f = wkWait[e.data.id]; if (!f) return; delete wkWait[e.data.id]; if (e.data.err) f[1](new Error(e.data.err)); else f[0](e.data.r); };
    }
    if (!wk) return new Promise(function (res) { res(SH.portraitPx.run(msg)); });   // máy không có Worker: chạy trong trang
    msg.id = ++wkN;
    return new Promise(function (res, rej) { wkWait[msg.id] = [res, rej]; wk.postMessage(msg, tr || []); });
  }

  /* ---------- xử lý một ảnh ---------- */
  function cv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function fit(src, max) {
    var w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height, k = Math.min(1, max / Math.max(w, h)), s = src, cw = w, ch = h;
    if (k === 1 && src.getContext) return src;
    while (cw * k < cw * 0.5) { var hc = cv(cw / 2, ch / 2); hc.getContext('2d').drawImage(s, 0, 0, hc.width, hc.height); s = hc; cw = hc.width; ch = hc.height; k = Math.min(1, max / Math.max(cw, ch)); }
    var o = cv(cw * k, ch * k), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, o.width, o.height); return o;
  }
  function matte(sess, c) {
    var w = c.width, h = c.height, r = 512 / Math.max(w, h), W = Math.max(32, Math.round(w * r / 32) * 32), H = Math.max(32, Math.round(h * r / 32) * 32);
    var s = cv(W, H), g = s.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H);
    var d = g.getImageData(0, 0, W, H).data, n = W * H, x = new Float32Array(3 * n);
    for (var i = 0; i < n; i++) for (var k = 0; k < 3; k++) x[k * n + i] = d[i * 4 + k] / 127.5 - 1;
    var feed = {}; feed[sess.inputNames[0]] = new window.ort.Tensor('float32', x, [1, 3, H, W]);
    return sess.run(feed).then(function (out) {
      var a = out[sess.outputNames[0]].data, m = cv(W, H), mg = m.getContext('2d'), id = mg.createImageData(W, H);
      for (var i = 0; i < n; i++) { var v = Math.max(0, Math.min(255, a[i] * 255)); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
      mg.putImageData(id, 0, 0);
      var big = cv(w, h), bg = big.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(m, 0, 0, w, h);   // phóng to mượt
      var bd = bg.getImageData(0, 0, w, h).data, o = new Float32Array(w * h);
      for (i = 0; i < w * h; i++) o[i] = bd[i * 4] / 255;
      return o;
    });
  }
  // các vùng trên mặt (chỉ số điểm MediaPipe)
  var OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  var EYES = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]];
  var BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
  var LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
  function poly(g, pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill(); }
  function hull(P) {
    P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var cr = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [], i;
    for (i = 0; i < P.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], P[i]) <= 0) lo.pop(); lo.push(P[i]); }
    for (i = P.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], P[i]) <= 0) up.pop(); up.push(P[i]); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  var MOUTH = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191], NOSE = [48, 64, 98, 97, 2, 326, 327, 294, 278];
  function masks(faces, w, h) {                                // mặt nạ chung của mọi khuôn mặt trong ảnh
    var c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true }), pick = function (lm, ix) { return ix.map(function (i) { return lm[i]; }); };
    function mask(fn) {
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#fff'; faces.forEach(function (f) { g.globalCompositeOperation = 'source-over'; fn(f.lm); });
      var d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (var i = 0; i < o.length; i++) o[i] = d[i * 4 + 3]; return o.buffer;
    }
    var hulls = function (lm) { return EYES.concat(BROWS, [LIPS]).map(function (e) { return hull(pick(lm, e)); }); };
    return {
      oval: mask(function (lm) { poly(g, pick(lm, OVAL)); g.globalCompositeOperation = 'destination-out'; hulls(lm).forEach(function (e) { poly(g, e); }); }),
      hole: mask(function (lm) { hulls(lm).forEach(function (e) { poly(g, e); }); }),
      stay: mask(function (lm) { EYES.forEach(function (e) { poly(g, hull(pick(lm, e))); }); g.fillStyle = 'rgba(255,255,255,.5)'; poly(g, hull(pick(lm, LIPS))); g.fillStyle = '#fff'; }),   // Trắng da: chừa mắt, môi chỉ sáng theo một nửa
      eyes: mask(function (lm) { g.lineWidth = Math.max(1.5, dist(lm[33], lm[133]) * 0.25); EYES.forEach(function (e) { poly(g, hull(pick(lm, e))); g.stroke(); }); }),
      teeth: mask(function (lm) { poly(g, pick(lm, MOUTH)); }),
      nose: mask(function (lm) { poly(g, hull(pick(lm, NOSE))); })
    };
  }
  // số liệu chung của ảnh có mặt người: mặt chính (to nhất), vùng xử lý quanh từng mặt
  function setFaces(st, faces) {
    var w = st.w, h = st.h, lo = Math.min, hi = Math.max, main = faces.reduce(function (a, f) { return !a || f.fw > a.fw ? f : a; }, null);
    st.faces = faces; st.fxs = faces.map(function (f) {
      var xs = f.lm.map(function (p) { return p[0]; }), ys = f.lm.map(function (p) { return p[1]; }), fs = f.fw;
      var x0 = hi(0, Math.floor(lo.apply(null, xs) - fs * 0.3)), x1 = lo(w, Math.ceil(hi.apply(null, xs) + fs * 0.3)), y0 = hi(0, Math.floor(lo.apply(null, ys) - fs * 0.35)), y1 = lo(h, Math.ceil(hi.apply(null, ys) + fs * 0.8));   // mặt và cổ
      return { fs: fs, c: f.c, roi: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
    }).filter(function (f) { return f.roi.w > 8 && f.roi.h > 8; });
    st.fs = lo(w, h) * 0.3; if (!main) return;
    var lm = st.lm = main.lm; st.fs = main.fw; st.masks = masks(faces, w, h);
    st.smile = faces.some(function (f) { return dist(f.lm[13], f.lm[14]) > f.fw * 0.03; });      // có hở răng mới hiện nút Trắng răng
    st.mid = [(lm[234][0] + lm[454][0]) / 2, (lm[234][1] + lm[454][1]) / 2]; st.chin = lm[152]; st.eyeC = [(lm[33][0] + lm[263][0]) / 2, (lm[33][1] + lm[263][1]) / 2];
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  /* Ảnh vào → st (trạng thái chỉnh sửa). onStep(i) báo tiến độ cho vòng chờ. */
  // lần lượt từng ảnh (một mô hình không chạy hai ảnh cùng lúc); ảnh đã bị thay (gone) thì bỏ qua
  var jobN = 0, line = Promise.resolve();
  // Ảnh thường (không phải ảnh thẻ): giữ cả bức ảnh, không tách người. Tìm mọi khuôn mặt trong ảnh, kể cả ảnh tập thể.
  function processFree(src) { var p = line.then(function () { return free1(src); }); line = p.catch(function () { }); return p; }
  function free1(src) {
    var big = fit(src, FULL), c = fit(big, WORK), w = c.width, h = c.height, st = { src: c, big: big, w: w, h: h, job: ++jobN, free: true };
    return SH.people.faces(c).catch(function (e) { if (window.console) console.warn(e); return []; }).then(function (fs) {
      setFaces(st, fs);
      var rgba = c.getContext('2d').getImageData(0, 0, w, h).data.buffer;
      return worker({ op: 'cut', plain: true, job: st.job, w: w, h: h, rgba: rgba }, [rgba]);
    }).then(function (r) { st.alpha = new Uint8Array(r.alpha); st.wall = r.wall; return st; });
  }
  function process(src, gone) { var p = line.then(function () { if (gone && gone()) throw new Error('stale'); return process1(src); }); line = p.catch(function () { }); return p; }
  function process1(src) {
    var big = fit(src, FULL), c = fit(big, WORK), w = c.width, h = c.height, st = { src: c, big: big, w: w, h: h, job: ++jobN };
    return Promise.all([loadSeg(), loadFace()]).then(function (m) {
      var r = m[1].detect(c), L = r && r.faceLandmarks && r.faceLandmarks[0];
      if (!L) { var e = new Error('noface'); e.noface = true; throw e; }
      st.lm = L.map(function (p) { return [p.x * w, p.y * h]; });
      return matte(m[0], c);
    }).then(function (a0) {
      var rgba = c.getContext('2d').getImageData(0, 0, w, h).data.buffer;
      return worker({ op: 'cut', job: st.job, w: w, h: h, rgba: rgba, a0: a0.buffer }, [rgba, a0.buffer]);
    }).then(function (r) {
      st.alpha = new Uint8Array(r.alpha); st.wall = r.wall;
      setFaces(st, [{ lm: st.lm, fw: dist(st.lm[234], st.lm[454]), c: [(st.lm[234][0] + st.lm[454][0]) / 2, (st.lm[10][1] + st.lm[152][1]) / 2] }]);
      face(st); return st;
    });
  }
  // đỉnh đầu (theo tóc), cằm, tâm, góc nghiêng
  function face(st) {
    var lm = st.lm, w = st.w, a = st.alpha, eL = lm[33], eR = lm[263];
    st.roll = Math.atan2(eR[1] - eL[1], eR[0] - eL[0]);
    var x0 = Math.max(0, Math.round(Math.min(lm[234][0], lm[454][0]))), x1 = Math.min(w - 1, Math.round(Math.max(lm[234][0], lm[454][0]))), need = Math.max(3, (x1 - x0) * 0.06);
    var crown = -1;
    for (var y = 0; y < lm[10][1] && crown < 0; y++) { var n = 0; for (var x = x0; x <= x1; x++) if (a[y * w + x] > 128) n++; if (n >= need) crown = y; }
    st.cutTop = crown <= 1;                                    // tóc chạm mép trên ảnh: đỉnh đầu ước lượng
    if (crown <= 1) crown = lm[10][1] - (lm[152][1] - lm[10][1]) * 0.28;
    st.crown = [(lm[10][0]), crown]; st.chin = lm[152]; st.mid = [(lm[234][0] + lm[454][0]) / 2, (lm[234][1] + lm[454][1]) / 2];
    st.eyeC = [(eL[0] + eR[0]) / 2, (eL[1] + eR[1]) / 2];
  }
  // khung cắt tự động theo cỡ ảnh. Khung: tâm (cx, cy) trong ảnh, cao hp px, quay ang
  function rot(p, o, an) { var c = Math.cos(an), s = Math.sin(an), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * c - y * s, o[1] + x * s + y * c]; }
  function headPx(st, ang) {                                   // chiều cao đầu theo phương thẳng đứng của khung
    var o = st.mid, cr = rot(st.crown, o, -ang), ch = rot(st.chin, o, -ang), e = rot(st.eyeC, o, -ang);
    return { top: cr[1], bot: ch[1], eye: e[1], x: (rot(st.lm[234], o, -ang)[0] + rot(st.lm[454], o, -ang)[0]) / 2 };
  }
  function autoFrame(st, sp, ang) {
    var H = headPx(st, ang), hp = (H.bot - H.top) * sp.h / sp.t, k = hp / sp.h, cyU;
    if (sp.eye) cyU = H.eye - (sp.h / 2 - sp.eye) * k; else cyU = H.top - sp.top * k + hp / 2;
    var c = rot([H.x, cyU], st.mid, ang);
    return { cx: c[0], cy: c[1], hp: hp, ang: ang };
  }
  function headMm(st, sp, f) { var H = headPx(st, f.ang); return (H.bot - H.top) / f.hp * sp.h; }

  /* ---------- vẽ ---------- */
  function fgCanvas(st, rgba) {
    var c = cv(st.w, st.h), g = c.getContext('2d', { willReadFrequently: true }), id = g.createImageData(st.w, st.h); id.data.set(new Uint8ClampedArray(rgba)); g.putImageData(id, 0, 0); return c;
  }
  // ảnh theo khung lên canvas đích (ow×oh), nền màu col
  function render(st, f, sp, ctx, ow, oh, col, orig, keep) {
    ctx.save(); ctx.fillStyle = 'rgb(' + col.join(',') + ')'; ctx.fillRect(0, 0, ow, oh);
    var k = oh / f.hp; ctx.translate(ow / 2, oh / 2); ctx.scale(k, k); ctx.rotate(-f.ang); ctx.translate(-f.cx, -f.cy);
    ctx.imageSmoothingQuality = 'high'; if (keep && !orig) ctx.drawImage(st.srcW || st.src, 0, 0);                     // giữ phông gốc: ảnh gốc làm nền, người đã chỉnh vẽ lên trên
    ctx.drawImage(orig ? st.src : st.fg, 0, 0);
    ctx.restore();
  }
  function frameOk(st, f, sp) {                                // khung còn nằm trong ảnh ở phía dưới (vai không bị hụt)
    var wf = f.hp * sp.w / sp.h, pts = [[-wf / 2, f.hp / 2], [wf / 2, f.hp / 2]].map(function (p) { return rot([f.cx + p[0], f.cy + p[1]], [f.cx, f.cy], f.ang); });
    return pts.every(function (p) { return p[1] <= st.h + 2; });
  }

  /* ---------- màn hình ---------- */
  var IC = {
    wand: '<path d="m4 20 10-10M14 4v3M18 6l-2 2M20 10h-3M15 10l-1-1"/><path d="M6 4l.6 1.4L8 6l-1.4.6L6 8l-.6-1.4L4 6l1.4-.6z"/>',
    bg: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 17c-2.8 0-4.5-1.3-4.5-3 0-1 .6-1.6 1.4-2a3 3 0 1 1 6.2 0c.8.4 1.4 1 1.4 2 0 1.7-1.7 3-4.5 3z"/>',
    size: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2"/>',
    right: '<path d="M21 12a9 9 0 1 1-3-6.700L21 8"/><path d="M21 3v5h-5"/>', left: '<path d="M3 12a9 9 0 1 0 3-6.700L3 8"/><path d="M3 3v5h5"/>',
    crop: '<path d="M6 2v14h14"/><path d="M18 22V8H4"/>',
    orig: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/><path d="m6 14 3-3 3 3"/>',
    face: '<circle cx="12" cy="12" r="9"/><path d="M8.500 10v.01M15.500 10v.01M8.500 14.500c1 1.200 2.200 1.800 3.500 1.800s2.500-.6 3.500-1.800"/>',
    smooth: '<path d="M12 3c3.500 4.200 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.800 5.500-10z"/><path d="M9.500 13.500a2.500 2.500 0 0 0 2 2.300"/>',
    spot: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.200"/><path d="M12 5.500v1.500M12 17v1.500M5.500 12H7M17 12h1.500"/>',
    shine: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400M4 4l16 16"/>',
    white: '<circle cx="11" cy="13" r="7.500"/><path d="M8.300 12.200v.01M13.700 12.200v.01M8.500 15.800c1.500 1.300 3.500 1.300 5 0"/><path d="M19.500 2.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z"/>',
    slim: '<path d="M7 4.500C6 9 6.500 15.500 12 20.500c5.500-5 6-11.500 5-16"/><path d="M1.500 12h3.200M3 10.300 4.700 12 3 13.700M22.500 12h-3.200M21 10.300 19.300 12l1.700 1.700"/>',
    waist: '<path d="M7.500 3c.3 3.500 2 5.500 2 8.500S6.500 16 6 21M16.500 3c-.3 3.500-2 5.500-2 8.500s3 4.500 3.500 9.500"/><path d="M1.500 11.500h4M4 10l1.500 1.500L4 13M22.500 11.500h-4M20 10l-1.500 1.500L20 13"/>',
    vline: '<path d="M5 4c-.6 6 .8 10.500 7 16.500C18.200 14.500 19.600 10 19 4"/><path d="M2 18.500l3.600-2.600M5.800 19.300 5.600 15.900 2.300 15.500M22 18.500l-3.600-2.600M18.200 19.300l.2-3.400 3.300-.4"/>',
    notes: '<path d="M12 20h9"/><path d="M16.500 3.500a2.120 2.120 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    teeth: '<path d="M3 9c3-2 6-2.500 9-1 3-1.500 6-1 9 1-1.500 6-4.500 9-9 9S4.500 15 3 9z"/><path d="M5 11.500h14M9 11.500v4.700M12 11.500V18M15 11.500v4.700"/>',
    reset: '<path d="M4.300 9.200A8.300 8.300 0 1 1 3.700 12"/><path d="M4 4.200v5h5"/><circle cx="12" cy="12" r="1.900" fill="currentColor" stroke="none"/>',
    disk: '<path d="M15.200 3H5.500A2.500 2.500 0 0 0 3 5.500v13A2.500 2.500 0 0 0 5.500 21h13a2.500 2.500 0 0 0 2.500-2.500V8.800a2 2 0 0 0-.6-1.400l-3.800-3.800a2 2 0 0 0-1.400-.6z"/><path d="M7.500 3v4.500a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3.100M17 21v-6.500a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1V21"/>',
    auto: '<path d="M12 3.500 5.500 20M12 3.500 18.500 20M7.800 14.500h8.400"/>', brush: '<path d="M20.500 3.500c-4 1-8.500 5-10.500 9l2 2c4-2 8-6.500 8.500-11z"/><path d="M9 13.500c-2.500 0-3.500 1.500-3.700 3.300-.1 1.200-.8 2.200-2.300 2.700 2 1.500 7.800 1.500 8-3.500"/>',
    seen: '<path d="M2 12c2.700-4.500 6-6.700 10-6.700s7.300 2.200 10 6.700c-2.700 4.500-6 6.700-10 6.700S4.700 16.500 2 12z"/><circle cx="12" cy="12" r="3"/>',
    erase: '<path d="m7 21-4.300-4.300c-1-1-1-2.500 0-3.400l9.600-9.600c1-1 2.500-1 3.400 0l5.600 5.600c1 1 1 2.500 0 3.400L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
    color: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    cut: '<path d="M12 3a4 4 0 0 0-4 4v3a4 4 0 0 0 8 0V7a4 4 0 0 0-4-4z"/><path d="M5 21c.5-4 3.400-6 7-6s6.500 2 7 6"/><path d="M3 3 21 21"/>',
    undo: '<path d="M8.500 4.500 4 9l4.500 4.500"/><path d="M4 9h10.200a5.600 5.600 0 0 1 0 11.200H9"/>',
    back: '<path d="m15 18-6-6 6-6"/>', flip: '<path d="M20 7h-3l-2-3H9L7 7H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1z"/><path d="M15 12.5a3 3 0 0 0-5.2-2M9 13.5a3 3 0 0 0 5.2 2"/><path d="M9.5 9v1.7h1.7M14.5 17v-1.7h-1.7"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', ok: '<path d="M20 6 9 17l-5-5"/>'
  };
  var svg = function (k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; };
  var ov = null, stream = null, facing = 'user';
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; }
  function stopCam() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
  function close() { stopCam(); if (ov) { ov.remove(); ov = null; } document.body.style.overflow = ''; document.removeEventListener('sh:rotate', relay); }
  var relay = function () { if (ov && ov._lay) ov._lay(); };
  function shell(cls) {
    if (!ov) { ov = el('<div class="sc-ov dc-ov pt-ov"></div>'); document.body.appendChild(ov); document.body.style.overflow = 'hidden'; document.addEventListener('sh:rotate', relay); }
    ov.className = 'sc-ov dc-ov pt-ov ' + (cls || ''); ov._lay = null; return ov;
  }
  function modes() {
    return '<div class="dc-modes pt-modes"><button data-m="card">' + T('Danh thiếp', 'Cards', '名刺') + '</button><button data-m="doc">' + T('PDF tài liệu', 'Documents', '書類') + '</button><button class="on" data-m="pt">' + T('Chân dung', 'ID photo', '証明写真') + '</button></div>';
  }
  function wireModes(root) {
    root.querySelectorAll('.pt-modes [data-m]').forEach(function (b) {
      b.onclick = function () { var m = b.getAttribute('data-m'); if (m === 'pt') return; close(); if (m === 'doc') SH.docscan.open(); else if (SH.scan) SH.scan.open(); };
    });
  }

  /* 1. Camera. Ba cách mở:
   *  open()              từ nút Camera chính: có dãy Danh thiếp, PDF tài liệu, Chân dung; chụp xong vào chỉnh ngay
   *  open({home: true})  nút Ảnh chân dung trong Chỉnh ảnh: Thư viện ảnh, nút chụp, Xong; chưa ưng thì chụp lại, bấm Xong lấy tấm mới nhất
   *  open({photo: true, take: fn})  nút Chụp ảnh trong Chỉnh ảnh: như trên, chụp nhiều tấm, bấm Xong đưa hết cho take([File]) */
  var camO = {};
  function open(opt) {
    var C = camO = opt && !opt.type ? opt : {}, free = !!C.photo, own = free || C.home, shots = []; preload();
    if (SH.noCam) return album();
    if (C.face) facing = C.face; else facing = C.face = free ? 'environment' : 'user';
    var o = shell('dark' + (own ? ' pt-own' : ''));
    var flipB = function (cls, t) { return '<button class="' + cls + '" data-a="flip" aria-label="' + T('Đổi camera trước, sau', 'Switch camera', 'カメラを切り替え') + '">' + svg('flip') + t + '</button>'; };
    o.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">✕</button><b>' + (free ? T('Chụp ảnh', 'Take photo', '写真を撮る') : T('Ảnh chân dung', 'ID photo', '証明写真')) + '</b>' + (own ? flipB('pt-flip', '') : '<span></span>') + '</div>' +
      '<div class="sc-bd"><div class="sc-cam pt-cam"><video playsinline muted autoplay></video>' +
      (free ? '' : '<svg class="pt-guide" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid meet"><ellipse cx="150" cy="138" rx="66" ry="86"/><path d="M118 214c2 18 2 30-6 38-14 12-60 18-84 34-18 12-24 40-26 114M182 214c-2 18-2 30 6 38 14 12 60 18 84 34 18 12 24 40 26 114"/></svg>') +
      '<div class="sc-flash"></div></div></div>' +
      '<div class="sc-ft">' + (SH.docscan && !own ? modes() : '') +
      '<div class="sc-camrow"><button class="sc-ghost" data-a="lib">' + svg('img') + T('Thư viện ảnh', 'Photos', '写真') + '</button>' +
      '<button class="sc-shut" data-a="shut" aria-label="' + T('Chụp', 'Take photo', '撮影') + '"><i></i></button>' +
      (own ? '<button class="sc-ghost pt-done" data-a="done">' + svg('ok') + '<span>' + T('Xong', 'Done', '完了') + '</span></button>' : flipB('sc-ghost', T('Đổi', 'Flip', '切替'))) + '</div></div>';
    o.querySelector('.sc-x').onclick = close; wireModes(o);
    var v = o.querySelector('video');
    var ask = 0;
    function cam() {
      stopCam(); v.classList.toggle('mir', facing === 'user'); var me = ++ask;
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return;
      navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 4032 }, height: { ideal: 3024 } } }).then(function (s) {
        if (!ov || !ov.contains(v) || me !== ask) return s.getTracks().forEach(function (t) { t.stop(); });   // đã đóng, đổi chế độ hoặc đổi camera: tắt ngay
        stream = s; v.srcObject = s; var p = v.play(); if (p && p.catch) p.catch(function () { });
      }).catch(function () { });
    }
    cam();
    o.querySelector('[data-a=flip]').onclick = function () { facing = C.face = facing === 'user' ? 'environment' : 'user'; cam(); };
    o.querySelector('[data-a=lib]').onclick = function () { album(); };
    o.querySelector('[data-a=shut]').onclick = function () {
      if (!v.videoWidth) return;
      var c = cv(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0);   // ảnh thật không lật gương
      var fl = o.querySelector('.sc-flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
      if (!own) { stopCam(); return prep(c); }
      if (free) shots.push(shot(c, shots.length)); else shots = [c];
      var d = o.querySelector('.pt-done'), t = fit(c, 160); d.classList.add('on'); d.querySelectorAll('canvas,em').forEach(function (x) { x.remove(); }); d.insertBefore(t, d.firstChild); if (shots.length > 1) d.insertAdjacentHTML('beforeend', '<em>' + shots.length + '</em>');
    };
    var dn = o.querySelector('[data-a=done]');
    if (dn) dn.onclick = function () {
      if (!shots.length) return close(); stopCam(); if (!free) return prep(shots[0]);
      dn.disabled = true; Promise.all(shots).then(function (fs) { close(); C.take(fs); }, function () { dn.disabled = false; });
    };
  }
  function shot(c, i) { return new Promise(function (res, rej) { c.toBlob(function (b) { var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; }; if (b) res(new File([b], T('anh', 'photo', '写真') + '-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()) + (i ? '-' + (i + 1) : '') + '.jpg', { type: 'image/jpeg' })); else rej(new Error('jpeg')); }, 'image/jpeg', 0.95); }); }
  function album() {
    var i = document.createElement('input'), C = camO; i.type = 'file'; i.accept = 'image/*'; i.multiple = !!C.photo; i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () {
      var fs = [].slice.call(i.files || []), f = fs[0]; i.remove(); if (!f) return; if (C.photo) { close(); return C.take(fs); }
      var u = URL.createObjectURL(f), img = new Image();
      img.onload = function () { URL.revokeObjectURL(u); stopCam(); prep(img); };
      img.onerror = function () { URL.revokeObjectURL(u); SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません')); };
      img.src = u;
    };
    SH.files.source(i);
  }

  /* 1b. Vừa có ảnh: tự dựng đứng và nắn thẳng theo hai mắt, người dùng xoay thêm nếu muốn.
   * Trong lúc xem, máy đã tách nền sẵn nên bấm Tiếp tục là vào chỉnh được ngay. */
  function turn(c, q) { q = (q % 4 + 4) % 4; if (!q) return c; var o = cv(q % 2 ? c.height : c.width, q % 2 ? c.width : c.height), g = o.getContext('2d'); g.translate(o.width / 2, o.height / 2); g.rotate(q * Math.PI / 2); g.drawImage(c, -c.width / 2, -c.height / 2); return o; }
  function bgSeg(keep, cls) {                                  // chọn: xóa phông hoặc giữ phông gốc
    return '<div class="pt-seg ' + (cls || '') + '"><button data-k="cut"' + (keep ? '' : ' class="on"') + '>' + svg('cut') + T('Xóa phông', 'Remove background', '背景を削除') + '</button><button data-k="keep"' + (keep ? ' class="on"' : '') + '>' + svg('img') + T('Giữ phông gốc', 'Keep background', '背景を残す') + '</button></div>';
  }
  function level(r) { return Math.max(-0.14, Math.min(0.14, r)); }
  function rollOf(lk, c) { var r = lk.detect(c), L = r && r.faceLandmarks && r.faceLandmarks[0]; return L ? Math.atan2((L[263].y - L[33].y) * c.height, (L[263].x - L[33].x) * c.width) : null; }
  function prep(src, back) {
    var o = shell('pt-ed pt-pre'), pic = fit(src, FULL), P = { tilt: back ? back.tilt : 0, roll: 0, face: false, n: 0, job: null, keep: !!pref().keep };
    o.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b>' + T('Ảnh chân dung', 'ID photo', '証明写真') + '</b><span></span></div>' +
      '<div class="pt-stage"><canvas class="pt-cv"></canvas><button class="pt-deg" aria-label="' + T('Về 0°', 'Reset to 0°', '0°に戻す') + '"></button><div class="dc-busy"><i class="pt-spin"></i></div></div>' +
      '<div class="pt-bot"><div class="pt-panel on">' + bgSeg(P.keep, 'pt-bgs') + '<div class="pt-rt"><button data-r="-1" aria-label="' + T('Xoay trái', 'Rotate left', '左に回転') + '">' + svg('left') + '</button><div class="pt-slr pt-rel"><input type="range" class="pt-sl-mid" min="-12" max="12" step="0.1" value="0"><i class="pt-tk g"></i><i class="pt-tk" hidden></i></div><button data-r="1" aria-label="' + T('Xoay phải', 'Rotate right', '右に回転') + '">' + svg('right') + '</button></div></div>' +
      '<button class="btn3d pt-save" data-a="next" disabled>' + T('Tiếp tục', 'Continue', '次へ') + '</button></div>';
    var cvs = o.querySelector('.pt-cv'), stage = o.querySelector('.pt-stage'), busy = o.querySelector('.dc-busy'), next = o.querySelector('[data-a=next]'), sl = o.querySelector('input'), deg = o.querySelector('.pt-deg'), tks = o.querySelectorAll('.pt-tk'), alive = function () { return ov && o.contains(cvs); };
    o.querySelector('.sc-x').onclick = function () { if (SH.noCam) close(); else open(camO); };
    function lay() {
      var d = window.devicePixelRatio || 1, W = stage.clientWidth, H = stage.clientHeight, a = -(level(P.roll) + P.tilt * Math.PI / 180), g;
      cvs.width = Math.round(W * d); cvs.height = Math.round(H * d); cvs.style.width = W + 'px'; cvs.style.height = H + 'px'; g = cvs.getContext('2d');
      var w = pic.width, h = pic.height, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), k = Math.min((W - 24) / w, (H - 24) / h) * d;
      g.translate(cvs.width / 2, cvs.height / 2);
      g.beginPath(); g.rect(-w * k / 2, -h * k / 2, w * k, h * k); g.clip();             // xoay trong khung cố định, phóng vừa đủ để không hở góc
      var z = Math.max((w * c + h * s) / w, (w * s + h * c) / h); g.rotate(a); g.scale(k * z, k * z); g.imageSmoothingQuality = 'high'; g.drawImage(pic, -w / 2, -h / 2);
      if (P.tilting) { g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = d; for (var i = 1; i < 6; i++) { g.beginPath(); g.moveTo(cvs.width * i / 6, 0); g.lineTo(cvs.width * i / 6, cvs.height); g.moveTo(0, cvs.height * i / 6); g.lineTo(cvs.width, cvs.height * i / 6); g.stroke(); } }
    }
    // Thanh xoay = tổng góc xoay (độ). 0° là ảnh gốc; chấm xanh ở giữa là 0°, chấm xám là góc app tự nắn thẳng theo hai mắt. Thanh hít vào hai chấm này.
    function autoD() { return level(P.roll) * 180 / Math.PI; }
    function fmtD(v) { return (v > 0.04 ? '+' : v < -0.04 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', SH.lang() === 'vi' ? ',' : '.') + '°'; }
    function mark(v) {
      var a = autoD(), zero = Math.abs(v) < 0.05, isAuto = Math.abs(a) > 0.6 && Math.abs(v - a) < 0.05;
      deg.textContent = zero ? '0° · ' + T('Gốc', 'Original', '元の向き') : isAuto ? fmtD(v) + ' · ' + T('Tự thẳng', 'Auto level', '自動補正') : fmtD(v);
      deg.classList.toggle('ok', zero || isAuto);
      tks[1].hidden = Math.abs(a) <= 0.6; tks[1].style.left = 'calc(20px + (100% - 40px) * ' + ((a + 12) / 24) + ')'; tks[0].style.left = 'calc(20px + (100% - 40px) * 0.5)';
    }
    function sync() { var v = autoD() + P.tilt; sl.value = v; mark(+sl.value); }
    o._lay = lay; lay(); sync();
    if (window.ResizeObserver) new ResizeObserver(function () { if (alive()) lay(); }).observe(stage);
    function look(auto) {                                      // tìm mặt; ảnh nằm ngang hoặc ngược thì tự dựng đứng
      var me = ++P.n; next.disabled = true; busy.hidden = false;
      var stale = function () { return me !== P.n || !alive(); };
      loadFace().then(function (lk) {
        if (stale()) return;
        var small = fit(pic, 1024), r = null, q = 0;
        for (var i = 0; i < (auto ? 4 : 1) && r === null; i++) { q = [0, 1, 3, 2][i]; r = rollOf(lk, turn(small, q)); }
        if (auto && r !== null) { var m = Math.round(r / (Math.PI / 2)); q -= m; r -= m * Math.PI / 2; if (q % 4) pic = turn(pic, q); }
        busy.hidden = true; P.face = r !== null && Math.abs(r) < 0.8; P.roll = P.face ? r : 0; sync(); lay();
        if (!P.face) return SH.toast(r === null ? T('Không thấy khuôn mặt trong ảnh', 'No face found in this photo', '顔が見つかりません') : T('Xoay cho khuôn mặt đứng thẳng', 'Turn the photo so the face is upright', '顔がまっすぐになるように回転してください'), 3000);
        P.job = process(pic, function () { return !P.used && stale(); }); P.job.catch(function () { }); next.disabled = false;
      }).catch(function (e) { if (stale()) return; busy.hidden = true; if (window.console) console.warn(e); SH.toast(T('Chưa tải được bộ xử lý ảnh, kiểm tra mạng rồi thử lại', 'Couldn’t load the photo tools. Check your connection and try again.', '画像処理を読み込めません。通信環境を確認してもう一度お試しください'), 3500); });
    }
    o.querySelectorAll('[data-r]').forEach(function (b) { b.onclick = function () { pic = turn(pic, +b.getAttribute('data-r')); P.roll = 0; P.tilt = 0; sync(); lay(); look(false); }; });
    sl.oninput = function () {
      var a = autoD(), v = +sl.value;
      if (Math.abs(v) < 0.5) v = 0; else if (Math.abs(a) > 0.6 && Math.abs(v - a) < 0.5) v = a;      // hít về 0° (gốc) hoặc góc tự thẳng
      sl.value = v; P.tilt = v - a; P.tilting = true; mark(v); lay();
    };
    deg.onclick = function () { P.tilt = -autoD(); sync(); lay(); };                                    // chạm số độ: về 0° (ảnh gốc)
    o.querySelectorAll('.pt-bgs [data-k]').forEach(function (b) { b.onclick = function () { P.keep = b.getAttribute('data-k') === 'keep'; o.querySelectorAll('.pt-bgs [data-k]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    sl.onchange = function () { P.tilting = false; lay(); };
    next.onclick = function () { P.used = true; var q = pref(); q.keep = P.keep; savePref(q); edit(pic, P.job, P.tilt); };
    look(!back);
  }

  /* 2. Màn chỉnh: ảnh lớn trong khung cỡ ảnh, thanh công cụ dưới */
  var PREF = 'saleshub.portrait';
  function pref() { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch (e) { return {}; } }
  function savePref(p) { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch (e) { } }
  // Chỉnh lại một ảnh trong thư mục: ảnh gốc + đúng các mức đã chọn; lưu ra thành ảnh mới, ảnh cũ giữ nguyên
  function reopen(img, rec) { edit(fit(img, FULL), null, 0, rec); }
  function edit(src, job, tilt, rec, free) {
    var fr = free; free = !!free;                                // free: chỉnh ảnh thường từ Kho ảnh (không khung cỡ ảnh thẻ, không đổi nền)
    var sid = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), oid = rec ? rec.oid : sid, kept = !!rec;
    var o = shell('pt-ed'), p = pref();
    var S = { spec: SPECS.filter(function (s) { return s.id === p.spec; })[0] || SPECS[0], col: p.col || [255, 255, 255], colId: p.colId || 'white', hue: p.hue == null ? 210 : p.hue, tone: p.tone == null ? 55 : p.tone, beau: p.beau == null ? 60 : p.beau, tilt: tilt || 0, tool: '', orig: false, fk: 'smooth', off: null, keep: !!p.keep, er: [], em: 'e', bsz: 40, bso: 50, bst: 100, sel: { f: -1, b: -1 } };
    zero(S);
    if (free) { S.spec = { id: 'free', free: true, w: 3, h: 1 }; S.keep = true; S.tilt = 0; S.crop = { cl: 0, cr: 0, ct: 0, cb: 0 }; S.rot = 0; }
    if (S.spec.bg) S.keep = false;
    if (S.spec.strict) { S.off = kit(S); S.beau = 0; zero(S); }
    if (rec) { var rs = JSON.parse(JSON.stringify(rec.set)); ['col', 'colId', 'hue', 'tone', 'beau', 'tilt', 'fix', 'taps', 'off'].forEach(function (k) { S[k] = rs[k]; }); ['keep', 'er', 'paint', 'pa', 'gr', 'sl'].forEach(function (k) { if (rs[k] !== undefined) S[k] = rs[k]; }); old(S); if (S.off) old(S.off); S.spec = SPECS.filter(function (s) { return s.id === rec.spec; })[0] || SPECS[0]; }
    o.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b>' + (free ? T('Chỉnh ảnh', 'Edit photo', '写真を編集') : T('Ảnh chân dung', 'ID photo', '証明写真')) + '</b><div class="pt-hr"><button class="pt-reset" aria-label="' + T('Khôi phục ảnh ban đầu', 'Restore original', '元の写真に戻す') + '">' + svg('reset') + '</button><button class="pt-undo" disabled aria-label="' + T('Hoàn tác', 'Undo', '元に戻す') + '">' + svg('undo') + '</button><button class="pt-sv1" data-a="save" disabled aria-label="' + T('Lưu ảnh', 'Save photo', '保存') + '">' + svg('disk') + '</button></div></div>' +
      '<div class="pt-stage"><canvas class="pt-cv"></canvas><div class="pt-ring" hidden></div><div class="pt-bz" hidden><i></i><input type="range" min="0" max="100" value="40" aria-label="' + T('Cỡ bút', 'Brush size', 'ブラシのサイズ') + '"><i></i></div><button class="pt-eye" hidden aria-label="' + T('Hiện vùng đã tô', 'Show painted area', '塗った範囲を表示') + '">' + svg('seen') + '</button><div class="pt-mm"></div><div class="dc-busy"><i class="pt-spin"></i></div></div>' +
      '<div class="pt-bot"><div class="pt-panel"></div>' +
      '<div class="dv-dock pt-dock"><div class="dv-tools">' +
      [['wand', T('Đũa thần', 'Auto', '自動補正')], ['crop', T('Cắt & xoay', 'Crop & rotate', '切り抜き')], ['face', T('Làm đẹp', 'Beauty', '美顔')], ['color', T('Màu', 'Color', '色')], ['notes', T('Ghi chú', 'Annotate', '注釈')], ['erase', T('Tẩy', 'Erase', '消しゴム')], ['bg', T('Nền', 'Background', '背景')], ['size', T('Cỡ ảnh', 'Size', 'サイズ')], ['orig', T('Ảnh gốc', 'Original', '元画像')]]
        .filter(function (t) { return free ? ['wand', 'crop', 'face', 'color', 'notes', 'orig'].indexOf(t[0]) >= 0 : t[0] !== 'crop' && t[0] !== 'notes'; })
        .map(function (t) { return '<button data-t="' + t[0] + '"><i>' + svg(t[0]) + '</i>' + t[1] + '</button>'; }).join('') +
      '</div></div></div>';
    o.querySelector('.sc-x').onclick = function () { if (rec || free) close(); else prep(src, { tilt: S.tilt }); };
    o.querySelector('.pt-reset').onclick = function () {                      // làm lại từ đầu: bỏ hết chỉnh sửa, giữ phông và cỡ ảnh đang chọn
      if (!st) return;
      var m = SH.sheet('<h3 class="pt-rh">' + T('Làm lại từ đầu?', 'Start over?', '最初からやり直しますか？') + '</h3><p class="pt-rp">' + (free ? T('Xóa hết làm đẹp, thon gọn, chỉnh màu, ghi chú và cắt xoay.', 'Clears retouching, color changes, notes, crop and rotation.', '補正・色・メモ・切り抜きをすべて消します。') : T('Xóa hết làm đẹp, thon gọn, vùng tô, vùng tẩy và chỉnh màu. Phông và cỡ ảnh giữ nguyên.', 'Clears retouching, painted areas, erased areas and color changes. Background and size stay.', '補正・塗った範囲・消した範囲・色の調整をすべて消します。背景とサイズはそのままです。')) + '</p><button class="btn3d pt-go" data-a="ok">' + T('Làm lại từ đầu', 'Start over', '最初からやり直す') + '</button><button class="pt-no" data-a="no">' + T('Giữ nguyên', 'Keep editing', '編集を続ける') + '</button>');
      m.querySelector('[data-a=no]').onclick = function () { m.close(); };
      m.querySelector('[data-a=ok]').onclick = function () {
        m.close();
        zero(S); S.er = [];
        S.beau = S.spec.strict ? 0 : 60; if (S.off) { S.off = kit(S); S.off.beau = 60; }
        if (free) { S.crop = { cl: 0, cr: 0, ct: 0, cb: 0 }; S.rot = 0; }
        S.orig = false; S.tool = ''; if (nt) nt.leave(); refit(); V = free ? whole() : null; keep(); tools(); lay(); commit(); beauty();
      };
    };
    var cvs = o.querySelector('.pt-cv'), stage = o.querySelector('.pt-stage'), busy = o.querySelector('.dc-busy'), mm = o.querySelector('.pt-mm'), panel = o.querySelector('.pt-panel'), ring = o.querySelector('.pt-ring'), bz = o.querySelector('.pt-bz'), eyeB = o.querySelector('.pt-eye');
    var st = null, F = null, beauSeq = 0;
    function lay() {
      if (!st) return;
      var dpr = window.devicePixelRatio || 1, W = stage.clientWidth, H = stage.clientHeight, sp = S.spec;
      var fh = Math.min(H - 24, (W - 40) * sp.h / sp.w), fw = fh * sp.w / sp.h;
      cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr); cvs.style.width = W + 'px'; cvs.style.height = H + 'px';
      S.box = { x: (W - fw) / 2, y: (H - fh) / 2, w: fw, h: fh };
      if (V) { if (V.fit) V = whole(); else if (V.face) faceView(); else if (V.H && V.H !== H) V.hp *= H / V.H; V.H = H; }     // khung công cụ cao thấp khác nhau: giữ nguyên độ phóng
      draw();
    }
    o._lay = lay;
    function col() { if (free) return [20, 14, 18]; return S.colId === 'custom' ? hsl(S.hue, S.tone) : S.colId === 'wall' ? wallCol() : S.col; }
    function wallCol() { var c = st.wall, m = Math.max(c[0], c[1], c[2]), k = Math.min(1.25, 245 / Math.max(m, 1)); return c.map(function (v) { return Math.min(255, Math.round(v * k)); }); }
    // đang chỉnh da: phóng to khuôn mặt, không khung cắt; đóng công cụ thì về lại khung cũ
    // V: khung nhìn phóng to được. fit = vừa cả ảnh, face = tự canh vào mặt (người dùng chưa đụng vào)
    var V = null, Vk = null, seenFace = false, ver = 0, painting = false, flash = 0, drag = false;
    function whole() { var W = stage.clientWidth, H = stage.clientHeight; return { cx: F.cx, cy: F.cy, hp: F.hp * H / (S.box ? S.box.h : H - 24), ang: F.ang, fit: true, H: H }; }
    function fitHp() { return F.hp * stage.clientHeight / S.box.h; }
    function tidy() {                                                            // không cho ảnh trôi mất, thu nhỏ hết cỡ thì về vừa khung
      if (!V) return; V.fit = V.face = false; V.H = stage.clientHeight; var fh = fitHp(); if (free && V.hp >= fh * 0.995) { V = whole(); return; }
      var d = rot([V.cx, V.cy], [F.cx, F.cy], -V.ang), hw = free ? F.hp * S.spec.w / S.spec.h / 2 : st.w, hh = free ? F.hp / 2 : st.h, z = V.hp / 2, zw = z * stage.clientWidth / stage.clientHeight, lx = Math.max(0, hw - zw * 0.7), ly = Math.max(0, hh - z * 0.7);
      V.cx = Math.max(F.cx - lx, Math.min(F.cx + lx, d[0])); V.cy = Math.max(F.cy - ly, Math.min(F.cy + ly, d[1])); d = rot([V.cx, V.cy], [F.cx, F.cy], V.ang); V.cx = d[0]; V.cy = d[1];
    }
    function faceView() { var c = st.eyeC, b = st.chin, W = stage.clientWidth, H = stage.clientHeight; V = { cx: (st.mid[0] + c[0]) / 2, cy: (c[1] * 0.5 + b[1] * 0.5) - st.fs * 0.12, hp: Math.max(st.fs * 1.95, st.fs * 1.4 * H / W), ang: F.ang, face: true, H: H };
      if (free) { var d = rot([V.cx, V.cy], [F.cx, F.cy], -V.ang), zh = V.hp / 2, zw = zh * W / H, lx = Math.max(0, F.hp * S.spec.w / S.spec.h / 2 - zw), ly = Math.max(0, F.hp / 2 - zh); d = rot([Math.max(F.cx - lx, Math.min(F.cx + lx, d[0])), Math.max(F.cy - ly, Math.min(F.cy + ly, d[1]))], [F.cx, F.cy], V.ang); V.cx = d[0]; V.cy = d[1]; }   // không để hở nền tối khi ảnh còn đủ
    }
    function slimMode() { return S.tool === 'face' && (S.fk === 'slim' || S.fk === 'vline' || S.fk === 'waist'); }
    function side() { return S.fk === 'waist' ? 'b' : 'f'; }                   // chọn trên mặt (f) hay trên thân (b)
    function lvl() { return S.sl[S.fk === 'waist' ? 'b' : S.fk === 'vline' ? 'v' : 'f']; }      // mức của công cụ đang mở, theo từng người
    // Ghi chú trên ảnh (portrait/notes.js): mọi nét nằm ở S.nt
    function noteMode() { return S.tool === 'notes'; }
    var nt = free && SH.photoNotes ? SH.photoNotes.attach({ S: S, stage: stage, panel: panel, view: function () { return V; }, size: function () { return Math.max(st.w, st.h); }, on: noteMode, draw: function () { draw(); }, commit: function () { commit(); }, lay: function () { lay(); } }) : null;
    function notesOn(g, W, H, v) { if (free && S.nt.length && !S.orig) SH.photoNotes.paint(g, S.nt, W, H, v, { key: sid + ver, M: Math.max(st.w, st.h), draw: function (x) { x.drawImage(st.fg, 0, 0); } }); }
    function paintMode() { return S.tool === 'face' && S.fk === 'shine' && S.pa.shine; }
    function eraseMode() { return S.tool === 'erase'; }
    function brushMode() { return !!V && (paintMode() || eraseMode()); }
    // hình học của khung nhìn đang phóng to: ảnh ↔ màn hình (toạ độ trong .pt-stage)
    function s2i(x, y) { var r = stage.getBoundingClientRect(), k = r.height / V.hp; return SH.people.toSrc(st.wf, rot([V.cx + (x - r.left - r.width / 2) / k, V.cy + (y - r.top - r.height / 2) / k], [V.cx, V.cy], V.ang)); }
    function i2s(q) { var W = stage.clientWidth, H = stage.clientHeight, k = H / V.hp, d = rot(SH.people.toOut(st.wf, q), [V.cx, V.cy], -V.ang); return [(d[0] - V.cx) * k + W / 2, (d[1] - V.cy) * k + H / 2, k]; }
    function strokesOn(g) {                                                      // vùng đã tô hiện màu đỏ mờ
      var list = S.paint[S.fk]; if (!list.length) return;
      g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,64,64,.38)';
      list.forEach(function (s) { var a = s.p.map(i2s); g.lineWidth = s.r * 2 * a[0][2]; g.beginPath(); g.moveTo(a[0][0], a[0][1]); if (a.length === 1) g.lineTo(a[0][0] + 0.01, a[0][1]); a.forEach(function (c) { g.lineTo(c[0], c[1]); }); g.stroke(); });
      g.restore();
    }
    function curvesOn(g) {                                                       // hai đường cong bên má hoặc eo: trắng, đang chọn thì vàng
      var L = st.shapes && st.shapes[side()]; if (!L) return;
      g.save(); g.lineCap = g.lineJoin = 'round'; g.globalAlpha = drag ? 0.5 : 1;
      L.forEach(function (b, i) {
        var on = S.sel[side()] === i, k = stage.clientHeight / V.hp, lw = Math.max(1.6, Math.min(3.6, b.box * k * 0.032)) * (on ? 1.25 : 1);
        SH.people.curves(b, S.fk === 'vline').forEach(function (c) {
          c = c.map(i2s); g.beginPath(); g.moveTo(c[0][0], c[0][1]); for (var j = 1; j < c.length - 1; j++) g.quadraticCurveTo(c[j][0], c[j][1], (c[j][0] + c[j + 1][0]) / 2, (c[j][1] + c[j + 1][1]) / 2); g.lineTo(c[c.length - 1][0], c[c.length - 1][1]);
          g.lineWidth = lw + 2; g.strokeStyle = 'rgba(20,14,18,.35)'; g.stroke(); g.lineWidth = lw; g.strokeStyle = on ? '#FFC21A' : '#fff'; g.stroke();
        });
      });
      g.restore();
    }
    function cropRect(b) { var C = S.crop; return { l: b.x + b.w * C.cl, r: b.x + b.w * (1 - C.cr), t: b.y + b.h * C.ct, b: b.y + b.h * (1 - C.cb) }; }
    function cropOverlay(g, b) {
      var q = cropRect(b), w = q.r - q.l, h = q.b - q.t;
      g.fillStyle = 'rgba(20,14,18,.62)'; g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.rect(q.l, q.t, w, h); g.fill('evenodd');
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.35)';
      for (var i = 1; i < 3; i++) { g.beginPath(); g.moveTo(q.l + w * i / 3, q.t); g.lineTo(q.l + w * i / 3, q.b); g.moveTo(q.l, q.t + h * i / 3); g.lineTo(q.r, q.t + h * i / 3); g.stroke(); }
      g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.strokeRect(q.l, q.t, w, h);
      g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#fff';
      var L = Math.min(22, w / 4, h / 4), mx = (q.l + q.r) / 2, my = (q.t + q.b) / 2;
      [[q.l, q.t, 1, 1], [q.r, q.t, -1, 1], [q.l, q.b, 1, -1], [q.r, q.b, -1, -1]].forEach(function (c) { g.beginPath(); g.moveTo(c[0] + c[2] * L, c[1]); g.lineTo(c[0], c[1]); g.lineTo(c[0], c[1] + c[3] * L); g.stroke(); });
      var E = Math.min(14, w / 6, h / 6);                                 // thanh kéo ở giữa bốn cạnh
      g.beginPath(); g.moveTo(mx - E, q.t); g.lineTo(mx + E, q.t); g.moveTo(mx - E, q.b); g.lineTo(mx + E, q.b); g.moveTo(q.l, my - E); g.lineTo(q.l, my + E); g.moveTo(q.r, my - E); g.lineTo(q.r, my + E); g.stroke(); g.lineCap = 'butt';
    }
    function draw() {
      if (!st || !st.fg) return;
      if (V) {
        var gv = cvs.getContext('2d'), dv = window.devicePixelRatio || 1; gv.setTransform(dv, 0, 0, dv, 0, 0);
        var VW = cvs.width / dv, VH = cvs.height / dv; gv.clearRect(0, 0, VW, VH); gv.save();
        if (free) {                                                              // ảnh đã cắt: chỉ hiện phần giữ lại
          var kv = VH / V.hp, hw = F.hp * S.spec.w / S.spec.h / 2, hh = F.hp / 2; gv.beginPath();
          [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(function (q, i) { var d = rot(rot([F.cx + q[0], F.cy + q[1]], [F.cx, F.cy], F.ang), [V.cx, V.cy], -V.ang), x = (d[0] - V.cx) * kv + VW / 2, y = (d[1] - V.cy) * kv + VH / 2; if (i) gv.lineTo(x, y); else gv.moveTo(x, y); }); gv.closePath(); gv.clip();
        }
        render(st, V, S.spec, gv, VW, VH, col(), S.orig, S.keep); notesOn(gv, VW, VH, V); gv.restore(); if (noteMode() && !S.orig) nt.overlay(gv); mm.className = 'pt-mm'; mm.innerHTML = '';
        if (paintMode() && !S.orig && (cur || painting || flash || (S.eye && !drag))) strokesOn(gv);
        if (slimMode() && !S.orig) curvesOn(gv);
        return;
      }
      var g = cvs.getContext('2d'), dpr = window.devicePixelRatio || 1, b = S.box, W = cvs.width / dpr, H = cvs.height / dpr, sp = S.spec;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (sp.free) {                                                   // ảnh thường: cả bức ảnh trong khung, không vạch chuẩn
        g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); g.translate(b.x, b.y); render(st, F, sp, g, b.w, b.h, col(), S.orig, false); notesOn(g, b.w, b.h, F); g.restore();
        if (cropMode()) cropOverlay(g, b);
        mm.className = 'pt-mm'; mm.innerHTML = ''; return;
      }
      // ngoài khung: ảnh mờ tối để còn thấy vị trí
      var big = { cx: F.cx, cy: F.cy, hp: F.hp * H / b.h, ang: F.ang };
      g.save(); g.translate(b.x + b.w / 2 - W / 2, b.y + b.h / 2 - H / 2); render(st, big, sp, g, W, H, col(), S.orig, S.keep); g.restore();
      g.fillStyle = 'rgba(28,20,24,.62)'; g.fillRect(0, 0, W, H);
      g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); g.translate(b.x, b.y); render(st, F, sp, g, b.w, b.h, col(), S.orig, S.keep); g.restore();
      g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
      // vạch chuẩn: đỉnh đầu, cằm (vùng cho phép), trục giữa
      var k = b.h / sp.h, hm = headMm(st, sp, F), ok = hm >= sp.head[0] - 0.05 && hm <= sp.head[1] + 0.05, fine = ok && frameOk(st, F, sp);
      var topMm = sp.eye ? null : sp.top, y1 = b.y + (topMm != null ? topMm : sp.h - sp.eye - sp.t * 0.47) * k;
      g.setLineDash([6, 5]); g.lineWidth = 1.4; g.strokeStyle = fine ? 'rgba(46,204,113,.95)' : 'rgba(255,201,60,.95)';
      [y1, y1 + sp.t * k].forEach(function (y) { g.beginPath(); g.moveTo(b.x + b.w * 0.18, y); g.lineTo(b.x + b.w * 0.82, y); g.stroke(); });
      g.beginPath(); g.moveTo(b.x + b.w / 2, b.y + 4); g.lineTo(b.x + b.w / 2, b.y + b.h - 4); g.globalAlpha = 0.45; g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
      g.lineWidth = 3; g.strokeStyle = fine ? '#2ECC71' : '#FFC93C';
      [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]].forEach(function (c) { g.beginPath(); g.moveTo(c[0] + c[2] * 22, c[1]); g.lineTo(c[0], c[1]); g.lineTo(c[0], c[1] + c[3] * 22); g.stroke(); });
      mm.className = 'pt-mm ' + (fine ? 'ok' : 'warn');
      mm.innerHTML = (fine ? svg('ok') : '') + (sp.sub || sp.l) + ' · ' + T('đầu', 'head', '顔') + ' ' + hm.toFixed(1).replace('.', ',') + ' mm';
    }
    // thẳng đầu theo hai mắt; nếu xoay làm khung hụt ra ngoài ảnh ở phía dưới thì xoay ít lại
    function cropMode() { return free && S.tool === 'crop'; }
    // vùng cắt tính trên ảnh đã xoay thẳng quanh tâm ảnh (giống Ảnh của iPhone): khung cắt đứng yên, ảnh xoay bên dưới
    function cropped() {
      var C = S.crop, W = st.w, H = st.h, cw = W * (1 - C.cl - C.cr), ch = H * (1 - C.ct - C.cb), an = S.rot * Math.PI / 180, c = Math.cos(an), sn = Math.sin(an);
      var ox = W * C.cl + cw / 2 - W / 2, oy = H * C.ct + ch / 2 - H / 2;
      return { w: cw, h: ch, F: { cx: W / 2 + ox * c - oy * sn, cy: H / 2 + ox * sn + oy * c, hp: ch, ang: an } };
    }
    function refit() {
      if (free) {                                                      // ảnh thường: khung = vùng cắt, xoay quanh tâm vùng cắt
        var cc = cropped(), an = S.rot * Math.PI / 180;
        if (cropMode()) { S.spec.w = st.w; S.spec.h = st.h; F = { cx: st.w / 2, cy: st.h / 2, hp: st.h, ang: an }; }   // đang cắt: thấy cả ảnh đã xoay, khung cắt nằm trên đó
        else { S.spec.w = cc.w; S.spec.h = cc.h; F = cc.F; }
        return;
      }
      var t = S.tilt * Math.PI / 180, r = level(st.roll);
      F = autoFrame(st, S.spec, r + t);
      if (!frameOk(st, F, S.spec) && r) { var f2 = autoFrame(st, S.spec, r * 0.4 + t); if (frameOk(st, f2, S.spec)) F = f2; else { f2 = autoFrame(st, S.spec, t); if (frameOk(st, f2, S.spec)) F = f2; } }
    }
    if (window.ResizeObserver) new ResizeObserver(function () { if (st && st.fg) lay(); }).observe(stage);
    // Chạm: khung ảnh (chưa phóng to) kéo bằng 1 ngón để canh vị trí. Khi đã phóng to: 1 ngón không kéo ảnh nữa,
    // chụm 2 ngón để phóng to, 2 ngón cùng di chuyển để dời ảnh. Bút/tẩy: 1 ngón là vẽ.
    var pts = {}, tap = null, cur = null, erBusy = false, erNext = false;
    function ringAt(x, y) {
      if (!brushMode()) { ring.hidden = true; return; }
      var r = stage.getBoundingClientRect(), d = brushPx() * 2; ring.hidden = false; ring.style.width = ring.style.height = d + 'px'; ring.style.left = (x - r.left - d / 2) + 'px'; ring.style.top = (y - r.top - d / 2) + 'px';
    }
    function brushPx() { return 8 + S.bsz * 0.7; }                              // bán kính đầu bút trên màn hình
    function viewMid() { var r = stage.getBoundingClientRect(); return V ? [r.left + r.width / 2, r.top + r.height / 2] : [r.left + S.box.x + S.box.w / 2, r.top + S.box.y + S.box.h / 2]; }
    function startStroke(x, y) {
      var q = s2i(x, y), k = stage.clientHeight / V.hp, e = eraseMode();
      cur = { r: brushPx() / k, p: [q] };
      if (e) { cur.m = S.em; cur.soft = S.bso / 100; cur.str = S.bst / 100; S.er.push(cur); } else { cur.soft = 0.35; S.paint.shine.push(cur); if (!S.fix.shine) { S.fix.shine = 60; tools(); } }
      strokeDone();
    }
    function strokeDone() { if (eraseMode()) reerase(); else if (paintMode()) { draw(); refix(); } undoBtn(); }
    function blink() { clearTimeout(flash); flash = setTimeout(function () { flash = 0; if (st) draw(); }, 650); draw(); }   // tô xong: vùng tô hiện thêm một chút rồi ẩn để thấy kết quả
    var cdrag = null;                                                            // đang kéo cạnh khung cắt: {l,r,t,b} cạnh nào được kéo
    function cropHit(e) {
      var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, q = cropRect(S.box), T2 = 30, h = { l: 0, r: 0, t: 0, b: 0 };
      var inX = x > q.l - T2 && x < q.r + T2, inY = y > q.t - T2 && y < q.b + T2;
      if (inY && Math.abs(x - q.l) < T2) h.l = 1; if (inY && Math.abs(x - q.r) < T2) h.r = 1; if (inX && Math.abs(y - q.t) < T2) h.t = 1; if (inX && Math.abs(y - q.b) < T2) h.b = 1;
      if (h.l && h.r) { if (Math.abs(x - q.l) < Math.abs(x - q.r)) h.r = 0; else h.l = 0; }
      if (h.t && h.b) { if (Math.abs(y - q.t) < Math.abs(y - q.b)) h.b = 0; else h.t = 0; }
      return h.l || h.r || h.t || h.b ? h : null;
    }
    function cropDrag(e) {
      var C = S.crop, b = S.box, r = stage.getBoundingClientRect(), fx = (e.clientX - r.left - b.x) / b.w, fy = (e.clientY - r.top - b.y) / b.h, mn = 0.1;
      if (cdrag.l) C.cl = Math.max(0, Math.min(1 - C.cr - mn, fx));
      if (cdrag.r) C.cr = Math.max(0, Math.min(1 - C.cl - mn, 1 - fx));
      if (cdrag.t) C.ct = Math.max(0, Math.min(1 - C.cb - mn, fy));
      if (cdrag.b) C.cb = Math.max(0, Math.min(1 - C.ct - mn, 1 - fy));
      draw();
    }
    stage.addEventListener('pointerdown', function (e) {
      if (!st) return; try { stage.setPointerCapture(e.pointerId); } catch (x) { }
      if (cropMode()) { cdrag = cropHit(e); if (cdrag) { cropDrag(e); return; } }
      pts[e.pointerId] = [e.clientX, e.clientY];
      var n = Object.keys(pts).length; tap = n === 1 ? [e.clientX, e.clientY] : null;
      if (noteMode()) { if (S.orig) return; if (n === 1 && !(e.pointerType === 'mouse' && e.button)) nt.down(e); else nt.cancel(); return; }
      if (n === 2 && cur) { var L = eraseMode() ? S.er : S.paint.shine; if (L[L.length - 1] === cur && cur.p.length < 3) { L.pop(); strokeDone(); } cur = null; }   // ngón thứ hai chạm vào: bỏ nét vừa chớm
      else if (n === 1 && brushMode() && !(e.pointerType === 'mouse' && e.button)) { startStroke(e.clientX, e.clientY); ringAt(e.clientX, e.clientY); }
    });
    stage.addEventListener('pointermove', function (e) {
      if (cdrag) return cropDrag(e);
      if (!st || !pts[e.pointerId]) { if (brushMode() && e.pointerType === 'mouse') ringAt(e.clientX, e.clientY); return; }
      var ids = Object.keys(pts), prev = pts[e.pointerId];
      if (noteMode() && ids.length === 1) { pts[e.pointerId] = [e.clientX, e.clientY]; return nt.move(e); }         // Ghi chú: 1 ngón vẽ hoặc kéo hình, 2 ngón phóng to và dời ảnh
      if (cur && ids.length === 1) {
        ringAt(e.clientX, e.clientY); var q = s2i(e.clientX, e.clientY), l = cur.p[cur.p.length - 1];
        if (dist(q, l) > cur.r * 0.18) { cur.p.push(q); if (eraseMode()) reerase(); else draw(); }
        pts[e.pointerId] = [e.clientX, e.clientY]; return;
      }
      if (tap && dist(tap, [e.clientX, e.clientY]) < 8) return; tap = null;
      if (free && !V) { pts[e.pointerId] = [e.clientX, e.clientY]; return; }          // đang cắt ảnh
      var A = V || F, k = (V ? stage.clientHeight : S.box.h) / A.hp, c = Math.cos(A.ang), s = Math.sin(A.ang);
      if (ids.length === 1) {
        if (V && (V.fit && free || e.pointerType !== 'mouse' && (S.tool === 'face' || S.tool === 'erase'))) { pts[e.pointerId] = [e.clientX, e.clientY]; return; }   // Làm đẹp, Tẩy: 1 ngón không dời ảnh; công cụ khác thì kéo bình thường khi đã phóng to
        var dx = (e.clientX - prev[0]) / k, dy = (e.clientY - prev[1]) / k;
        A.cx -= dx * c - dy * s; A.cy -= dx * s + dy * c;
      } else if (ids.length === 2) {
        var oth = pts[ids[0] == e.pointerId ? ids[1] : ids[0]], nw = [e.clientX, e.clientY], d0 = dist(prev, oth), d1 = dist(nw, oth);
        var m0 = [(prev[0] + oth[0]) / 2, (prev[1] + oth[1]) / 2], m1 = [(nw[0] + oth[0]) / 2, (nw[1] + oth[1]) / 2], vm = viewMid();
        var px = (m0[0] - vm[0]) / k, py = (m0[1] - vm[1]) / k, Px = A.cx + px * c - py * s, Py = A.cy + px * s + py * c;     // điểm ảnh đang nằm dưới hai ngón
        if (d0 > 10 && d1 > 10) A.hp = Math.max(V ? Math.min(st.fs * 0.3, fitHp() / 4) : st.fs * 1.2, Math.min(V && free ? fitHp() : st.h * 3, A.hp * d0 / d1));
        var k2 = (V ? stage.clientHeight : S.box.h) / A.hp, qx = (m1[0] - vm[0]) / k2, qy = (m1[1] - vm[1]) / k2;           // hai ngón ở chỗ mới: dời ảnh theo
        A.cx = Px - (qx * c - qy * s); A.cy = Py - (qx * s + qy * c);
      }
      if (V) tidy();
      pts[e.pointerId] = [e.clientX, e.clientY]; draw();
    });
    stage.addEventListener('pointerup', function (e) {              // chạm vào nốt mụn để xóa riêng nốt đó
      if (!tap || !V || S.orig || noteMode()) return;
      if (slimMode()) { pick(e.clientX, e.clientY); return; }
      if (S.tool !== 'face' || S.fk !== 'spot') {                                // chạm hai lần: phóng to chỗ đó, chạm hai lần nữa thì về cả ảnh
        var now = Date.now(), dbl = !brushMode() && dtap && now - dtap[2] < 320 && dist(dtap, tap) < 30; dtap = dbl ? null : [tap[0], tap[1], now];
        if (dbl) { if (V.fit || V.hp > fitHp() * 0.95) zoomAt(e.clientX, e.clientY, 1 / 2.6); else { if (free) V = whole(); else eraseView(); draw(); } }
        return;
      }
      var r = stage.getBoundingClientRect(), k = r.height / V.hp, q = s2i(e.clientX, e.clientY), at = st.fxs.filter(function (f) { return q[0] >= f.roi.x && q[1] >= f.roi.y && q[0] < f.roi.x + f.roi.w && q[1] < f.roi.y + f.roi.h; })[0];
      if (!at) return;
      S.taps.push([q[0], q[1], Math.max(2, Math.min(at.fs * 0.03, 16 / k))]); refix(); undoBtn();
    });
    var dtap = null;
    function eraseView() { V = whole(); }
    function zoomAt(x, y, z) {
      var r = stage.getBoundingClientRect(), k = r.height / V.hp, d = rot([(x - r.left - r.width / 2) / k, (y - r.top - r.height / 2) / k], [0, 0], V.ang), hp = Math.max(Math.min(st.fs * 0.3, fitHp() / 4), Math.min(free ? fitHp() : st.h * 3, V.hp * z)), m = 1 - hp / V.hp;
      V.cx += d[0] * m; V.cy += d[1] * m; V.hp = hp; tidy(); draw();
    }
    stage.addEventListener('wheel', function (e) { if (!st || !V) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004)); if (brushMode()) ringAt(e.clientX, e.clientY); }, { passive: false });
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // Thon mặt, Thon eo hông: chạm vào một người để chọn
    function pick(x, y) {
      var L = st.shapes && st.shapes[side()], q = s2i(x, y), best = -1, bd = 1; if (!L) return;
      L.forEach(function (b, i) { var d = dist(b.c, q) / b.box; if (d < bd) { bd = d; best = i; } });
      if (best < 0 || best === S.sel[side()]) return; S.sel[side()] = best; tools(); draw();
    }
    function shapes(k) {                                                         // tìm mặt / dáng người, chỉ một lần cho mỗi ảnh
      st.shapes = st.shapes || { f: st.faces.map(SH.people.faceShape), b: null };
      if (k === 'f' || st.shapes.b) return Promise.resolve(st.shapes[k]);
      if (!st.bodP) { busy.hidden = false; st.bodP = SH.people.bodies(st.src, st.faces).then(function (b) { st.shapes.b = b; busy.hidden = true; return b; }, function (e) { st.bodP = null; busy.hidden = true; throw e; }); }
      return st.bodP;
    }
    function nearFace() { if (V && V.fit && !seenFace && st.faces.length === 1) { seenFace = true; faceView(); } }      // mở Làm đẹp lần đầu: tự lại gần mặt; sau đó giữ đúng độ phóng người dùng để
    function enter() {                                                           // vừa chọn một công cụ trong Làm đẹp
      if (S.fk === 'white') skinOn();
      if (!slimMode()) { nearFace(); return; }
      var k = side();
      shapes(k).then(function (L) {
        if (!ov || !slimMode() || side() !== k) return;
        if (!L.length) return SH.toast(k === 'f' ? T('Không thấy khuôn mặt trong ảnh', 'No face found in this photo', '顔が見つかりません') : T('Không phát hiện được hình dạng cơ thể người trong ảnh', 'No body shape was found in this photo', '写真から体の形を検出できませんでした'), 3000);
        if (S.sel[k] < 0 && L.length === 1) S.sel[k] = 0;
        if (k === 'f') nearFace(); else if (V && V.face) V = whole();
        if (L.length > 1 && S.sel[k] < 0) SH.toast(k === 'f' ? T('Chạm vào khuôn mặt cần chỉnh', 'Tap a face to adjust', '調整する顔をタップ') : T('Chạm vào người cần thon', 'Tap a person to slim', '細くする人をタップ'), 2200);
        tools(); lay();
      }).catch(netFail);
    }
    function netFail(e) { if (window.console) console.warn(e); SH.toast(T('Chưa tải được bộ xử lý ảnh, kiểm tra mạng rồi thử lại', 'Couldn’t load the photo tools. Check your connection and try again.', '画像処理を読み込めません。通信環境を確認してもう一度お試しください'), 3500); }
    function skinOn() {                                                          // vùng da cho Trắng da
      if (!st.skinP) { busy.hidden = false; st.skinP = SH.people.skin(st.src, st.faces).then(function (a) { return worker({ op: 'skin', job: st.job, skin: a.buffer, fs: st.fs }, [a.buffer]); }).then(function () { busy.hidden = true; if (S.fix.white) refix(); }, function (e) { st.skinP = null; busy.hidden = true; netFail(e); }); }
      return st.skinP;
    }
    // ảnh hiện ra = ảnh đã chỉnh (st.raw) + nắn dáng
    function field() {
      var a = [], sh = st.shapes; if (!sh) return null;
      ['f', 'b'].forEach(function (k) { (sh[k] || []).forEach(function (b, i) { if (S.sl[k][i]) a.push({ b: b, v: S.sl[k][i] / 100 }); if (k === 'f' && S.sl.v[i]) a.push({ b: b, v: S.sl.v[i] / 100, m: 'vline' }); }); });
      return a.length ? SH.people.field(a, sh.f.concat(sh.b || [])) : null;
    }
    function present() {
      if (!st || !st.raw) return; ver++; var f = st.wf = field();
      if (!f) { st.fg = st.raw; st.srcW = null; return draw(); }
      var c = st.wc || (st.wc = cv(st.w, st.h)), g = c.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, st.w, st.h); g.drawImage(st.raw, 0, 0); SH.people.warp(c, f); st.fg = c;
      if (S.keep && !free) { var b = cv(st.w, st.h); b.getContext('2d', { willReadFrequently: true }).drawImage(st.src, 0, 0); SH.people.warp(b, f); st.srcW = b; } else st.srcW = null;
      draw();
    }
    bz.querySelector('input').oninput = function () { S.bsz = +this.value; painting = true; var r = stage.getBoundingClientRect(); ringAt(r.left + r.width / 2, r.top + r.height / 2); draw(); };
    bz.querySelector('input').onchange = function () { painting = false; ring.hidden = true; draw(); };
    eyeB.onclick = function () { S.eye = !S.eye; eyeB.classList.toggle('on', S.eye); draw(); };
    [bz, eyeB].forEach(function (b) { ['pointerdown', 'pointermove', 'pointerup', 'wheel'].forEach(function (k) { b.addEventListener(k, function (e) { e.stopPropagation(); }); }); });
    ['pointerup', 'pointercancel'].forEach(function (k) { stage.addEventListener(k, function (e) { if (cdrag) { cdrag = null; commit(); return; } delete pts[e.pointerId]; if (noteMode()) { tap = null; if (k === 'pointerup') nt.up(e); else nt.cancel(); return; } tap = null; if (!Object.keys(pts).length) { var was = cur; cur = null; commit(); if (was && paintMode()) { refix(); blink(); } if (e.pointerType !== 'mouse') ring.hidden = true; } }); });
    stage.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') ring.hidden = true; });

    o.querySelectorAll('.dv-tools [data-t]').forEach(function (b) {
      b.onclick = function () {
        if (!st) return;
        var t = b.getAttribute('data-t');
        if (t === 'orig') { S.orig = !S.orig; b.classList.toggle('on', S.orig); return draw(); }
        if (noteMode()) nt.leave();
        S.tool = S.tool === t ? '' : t; ring.hidden = true;
        if (free) {                                                              // ảnh thường: đổi công cụ nào cũng giữ nguyên chỗ đang phóng to; cắt xoay xong mà khung đổi thì về cả ảnh
          var ck = JSON.stringify([S.crop, S.rot]); refit();
          if (cropMode()) { if (V) Vk = { v: V, k: ck }; V = null; } else if (!V) { lay(); V = Vk && Vk.k === ck ? Vk.v : whole(); }
        }
        else if (S.tool === 'face') { if (!V) faceView(); } else if (S.tool === 'erase' || S.tool === 'color') { if (!V || V.face && S.tool === 'erase') eraseView(); } else V = null;
        tools(); lay(); if (S.tool === 'face') { enter(); lay(); }
      };
    });
    function tools() {
      o.querySelectorAll('.dv-tools [data-t]').forEach(function (b) { var t = b.getAttribute('data-t'); b.classList.toggle('on', t === 'orig' ? S.orig : t === S.tool); });
      var t = S.tool, h = ''; panel.classList.toggle('pt-note', t === 'notes');
      if (t === 'notes') { bz.hidden = eyeB.hidden = true; panel.className = 'pt-panel on pt-note'; return nt.ui(); }
      if (t === 'wand') h = slider('beau', 0, 100, S.beau, 'pt-sl-red');
      if (t === 'face') {
        var sm = slimMode(), kd = side(), no = sm && S.sel[kd] < 0, v = sm ? (no ? 0 : lvl()[S.sel[kd]] || 0) : S.fix[S.fk];
        h = '<div class="pt-fx">' + fixes().map(function (f) { return '<button data-f="' + f[0] + '" class="' + (S.fk === f[0] ? 'on' : '') + (isSet(f[0]) ? ' set' : '') + '"><i>' + svg(f[0]) + '</i>' + f[1] + '</button>'; }).join('') + '</div>' +
          '<div class="pt-fr">' + (S.fk === 'shine' ? '<div class="pt-md" data-m="pa"><button data-v="0"' + (S.pa.shine ? '' : ' class="on"') + ' aria-label="' + T('Tự động cả khuôn mặt', 'Auto, whole face', '自動（顔全体）') + '">' + T('Tự động', 'Auto', '自動') + '</button><button data-v="1"' + (S.pa.shine ? ' class="on"' : '') + ' aria-label="' + T('Tô vùng', 'Paint area', '範囲を塗る') + '">' + svg('brush') + '</button></div>' : '') +
          '<div class="pt-slr' + (no ? ' off' : '') + '"><input type="range" class="pt-sl-red" data-k="' + (sm ? 'sl' : 'fix') + '" min="0" max="100" value="' + v + '"' + (no ? ' disabled' : '') + '></div><b class="pt-val">' + v + '</b></div>';
      }
      bz.hidden = !paintMode(); bz.querySelector('input').value = S.bsz; eyeB.hidden = !paintMode() || !S.paint.shine.length; eyeB.classList.toggle('on', !!S.eye);
      if (t === 'crop') h = colRow(T('Xoay', 'Rotate', '回転'), 'rot', Math.round(S.rot), -45, 45, 'pt-sl-rot');
      if (t === 'color') h = colRow(T('Phơi sáng', 'Exposure', '露出'), 'ge', Math.round((S.gr.e || 0) * 100), -100, 100, 'pt-sl-e') + colRow(T('Nhiệt độ màu', 'Warmth', '色温度'), 'gt', Math.round(S.gr.t * 100), -100, 100, 'pt-sl-t') + colRow(T('Độ nét', 'Sharpness', 'シャープ'), 'gs', Math.round(S.gr.s * 100), -100, 100, 'pt-sl-s') + colRow(T('Rực rỡ', 'Vibrance', '鮮やかさ'), 'gv', Math.round(S.gr.v * 100), -100, 100, 'pt-sl-v') + colRow(T('Tương phản', 'Contrast', 'コントラスト'), 'gc', Math.round((S.gr.c || 0) * 100), -100, 100, 'pt-sl-c');
      if (t === 'erase') h = modeSeg('em', S.em === 'r', T('Tẩy', 'Erase', '消す'), T('Khôi phục vùng tẩy', 'Restore', '元に戻す')) + brushRow(T('Cỡ tẩy', 'Size', 'サイズ'), 'bsz', S.bsz) + brushRow(T('Độ mềm', 'Softness', 'ぼかし'), 'bso', S.bso) + brushRow(T('Độ đậm', 'Strength', '強さ'), 'bst', S.bst, '<button class="pt-un" aria-label="' + T('Hoàn tác', 'Undo', '元に戻す') + '">' + svg('undo') + '</button>');
      if (t === 'bg') h = bgSeg(S.keep, 'pt-bgs') + (S.keep ? '' : '<div class="pt-sw">' + COLORS.map(function (c) { return sw(c.id, c.c, c.l); }).join('') + sw('wall', wallCol(), T('Màu tường', 'Wall', '壁の色')) + sw('custom', null, T('Tùy chọn', 'Custom', 'カスタム')) + '</div>' +
        (S.colId === 'custom' ? slider('hue', 0, 360, S.hue, 'pt-sl-hue') + slider('tone', 0, 100, S.tone, 'pt-sl-tone') : '')) ;
      if (t === 'size') h = '<div class="pt-sizes">' + SPECS.map(function (s) {
        return '<button data-s="' + s.id + '"' + (s === S.spec ? ' class="on"' : '') + '><i style="aspect-ratio:' + s.w + '/' + s.h + '"></i><b>' + s.l + '</b>' + (s.sub ? '<small>' + s.sub + '</small>' : '<small>cm</small>') + '</button>';
      }).join('') + '</div>';
      var fx0 = panel.querySelector('.pt-fx'), sl0 = fx0 ? fx0.scrollLeft : 0; panel.innerHTML = h; fx0 = panel.querySelector('.pt-fx');
      if (fx0) { fx0.scrollLeft = sl0; var on0 = fx0.querySelector('.on'); if (on0) { var a0 = on0.offsetLeft - fx0.offsetLeft; if (a0 < fx0.scrollLeft + 30) fx0.scrollLeft = a0 - 50; else if (a0 + on0.offsetWidth > fx0.scrollLeft + fx0.clientWidth - 30) fx0.scrollLeft = a0 + on0.offsetWidth - fx0.clientWidth + 50; } }   // công cụ đang chọn luôn nằm trong tầm nhìn
      panel.classList.toggle('on', !!h); panel.classList.toggle('pt-col', t === 'color' || t === 'crop'); panel.classList.toggle('pt-rot1', t === 'crop'); panel.classList.toggle('pt-face', t === 'face');   // Màu: khung giữ đủ 4 dòng, không đổi chiều cao
      panel.querySelectorAll('.pt-bgs [data-k]').forEach(function (b) {
        b.onclick = function () {
          var kp = b.getAttribute('data-k') === 'keep';
          if (kp && S.spec.bg) return SH.toast(T('Cỡ này bắt buộc nền trắng', 'This size needs a white background', 'この規格は白背景が必要です'), 2500);
          S.keep = kp; keep(); tools(); draw();
        };
      });
      panel.querySelectorAll('[data-m] button').forEach(function (b) {
        b.onclick = function () {
          var m = b.parentNode.getAttribute('data-m'), on2 = b.getAttribute('data-v') === '1';
          if (m === 'pa') { S.pa.shine = on2; tools(); draw(); refix(); commit(); } else { S.em = on2 ? 'r' : 'e'; tools(); }
        };
      });
      var pu = panel.querySelector('.pt-un');
      if (t === 'erase' && pu) { pu.disabled = !S.er.length; pu.onclick = function () { S.er.pop(); reerase(); pu.disabled = !S.er.length; }; }
      panel.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { S.fk = b.getAttribute('data-f'); tools(); enter(); lay(); }; });
      panel.querySelectorAll('[data-c]').forEach(function (b) {
        b.onclick = function () { var id = b.getAttribute('data-c'); S.colId = id; var c = COLORS.filter(function (x) { return x.id === id; })[0]; if (c) S.col = c.c; keep(); tools(); draw(); };
      });
      panel.querySelectorAll('[data-s]').forEach(function (b) {
        b.onclick = function () {
          S.spec = SPECS.filter(function (x) { return x.id === b.getAttribute('data-s'); })[0];
          strict();
          if (S.spec.bg && S.colId !== 'white') { S.colId = 'white'; S.col = [255, 255, 255]; }
          keep(); refit(); tools(); lay();
        };
      });
      panel.querySelectorAll('input[type=range]').forEach(function (r) {
        var k = r.getAttribute('data-k'), paint = function () { if (k === 'tone') r.style.setProperty('--tc', 'linear-gradient(90deg,' + rgb(hsl(S.hue, 0)) + ',' + rgb(hsl(S.hue, 50)) + ',' + rgb(hsl(S.hue, 100)) + ')'); };
        paint();
        r.oninput = function () {
          if (k === 'rot') {
            var cv2 = +r.value; if (Math.abs(cv2) <= 2) { cv2 = 0; r.value = 0; } S.rot = cv2;
            var cvl = panel.querySelector('[data-for=' + k + ']'); if (cvl) cvl.textContent = r.value;
            refit(); lay(); return;
          }
          if (k === 'bsz' || k === 'bso' || k === 'bst') { S[k] = +r.value; var rr = stage.getBoundingClientRect(); ringAt(rr.left + rr.width / 2, rr.top + rr.height / 2); return; }
          if (k === 'ge' || k === 'gt' || k === 'gs' || k === 'gv' || k === 'gc') { if (Math.abs(+r.value) <= 4) r.value = 0; S.gr[k.charAt(1)] = +r.value / 100; var vl = panel.querySelector('[data-for=' + k + ']'); if (vl) vl.textContent = r.value; return regrade(); }
          if (k === 'fix' || k === 'sl') {
            drag = true; panel.querySelector('.pt-val').textContent = r.value;
            if (k === 'sl') { lvl()[S.sel[side()]] = +r.value; undoBtn(); if (!slQ) { slQ = true; requestAnimationFrame(function () { slQ = false; if (ov) present(); }); } return; }
            S.fix[S.fk] = +r.value; undoBtn(); if (S.fk === 'white' && !st.skinP) skinOn(); if (paintMode()) draw(); return refix();
          }
          S[k] = +r.value;
          if (k === 'hue') { var tn = panel.querySelector('[data-k=tone]'); if (tn) tn.style.setProperty('--tc', 'linear-gradient(90deg,' + rgb(hsl(S.hue, 0)) + ',' + rgb(hsl(S.hue, 50)) + ',' + rgb(hsl(S.hue, 100)) + ')'); var cu = panel.querySelector('[data-c=custom] i'); if (cu) cu.style.background = rgb(hsl(S.hue, S.tone)); }
          if (k === 'tone') { var cu2 = panel.querySelector('[data-c=custom] i'); if (cu2) cu2.style.background = rgb(hsl(S.hue, S.tone)); }
          if (k === 'beau') return;
          draw();
        };
        r.onchange = function () { commit(); if (drag) { drag = false; draw(); } if (k === 'fix' || k === 'sl' || k === 'bsz' || k === 'bso' || k === 'bst' || k.charAt(0) === 'g' && k.length === 2) { ring.hidden = true; return; } keep(); if (k === 'beau') beauty(); };
      });
    }
    function modeSeg(k, on2, a, b) { return '<div class="pt-seg" data-m="' + k + '"><button data-v="0"' + (on2 ? '' : ' class="on"') + '>' + a + '</button><button data-v="1"' + (on2 ? ' class="on"' : '') + '>' + b + '</button></div>'; }
    function brushRow(l, k, v, extra) { return '<div class="pt-bs"><b>' + l + '</b>' + slider(k, 0, 100, v, 'pt-sl-red') + (extra || '') + '</div>'; }
    function colRow(l, k, v, mn, mx, cls) { return '<div class="pt-bs"><b>' + l + '</b>' + slider(k, mn, mx, v, cls) + '<b class="pt-val" data-for="' + k + '">' + v + '</b></div>'; }
    function sw(id, c, l) {
      var on = S.colId === id, bgc = id === 'custom' ? (on ? rgb(hsl(S.hue, S.tone)) : 'conic-gradient(#f44,#fd4,#4d6,#4cf,#46f,#c4f,#f44)') : rgb(c);
      return '<button data-c="' + id + '"' + (on ? ' class="on"' : '') + '><i style="background:' + bgc + '"></i>' + l + '</button>';
    }
    function slider(k, min, max, v, cls, step) { return '<div class="pt-slr"><input type="range" class="' + cls + '" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" value="' + v + '"></div>'; }
    function keep() { if (free) return; var q = pref(); q.spec = S.spec.id; q.colId = S.colId; q.col = S.col; q.hue = S.hue; q.tone = S.tone; q.keep = S.keep; if (!S.off) q.beau = S.beau; savePref(q); }
    var slQ = false;
    function fixes() { return FIX.filter(function (f) { return f[0] === 'teeth' ? st.smile : f[0] === 'white' || f[0] === 'waist' || st.faces.length; }); }   // ảnh không có mặt: chỉ còn Trắng da, Thon eo hông
    function isSet(k) {
      if (k === 'slim' || k === 'vline' || k === 'waist') { var o = S.sl[k === 'slim' ? 'f' : k === 'vline' ? 'v' : 'b']; return Object.keys(o).some(function (i) { return o[i] > 0; }); }
      return S.fix[k] > 0 || (k === 'spot' && S.taps.length > 0);
    }
    function undoBtn() {
      var b = panel.querySelector('.pt-un'), c = panel.querySelector('.pt-fx .on'); if (b) b.disabled = !S.er.length; if (c) c.classList.toggle('set', isSet(S.fk)); eyeB.hidden = !paintMode() || !S.paint.shine.length;
    }
    // cỡ ảnh không cho chỉnh mặt: tắt làm đẹp; chọn lại cỡ thường thì trả lại các mức đã chỉnh
    function strict() {
      if (S.spec.bg && S.keep) { S.keep = false; SH.toast(T('Cỡ này bắt buộc nền trắng: đã xóa phông', 'This size needs a white background: background removed', 'この規格は白背景のため背景を削除しました'), 3000); }
      if (!!S.spec.strict === !!S.off) return;
      if (S.spec.strict) { S.off = kit(S); S.beau = 0; zero(S); SH.toast(T('Cỡ này không nhận ảnh chỉnh mặt: đã tắt làm đẹp', 'This size does not accept retouched faces: retouching is off', 'この規格は顔の修正不可のため補正をオフにしました'), 3500); }
      else { Object.assign(S, S.off); S.off = null; }
      beauty();
    }
    function paintArg() { return S.pa.shine ? { shine: S.paint.shine } : {}; }
    // tẩy: luôn gửi danh sách nét mới nhất, máy chưa kịp thì bỏ các lần ở giữa
    function reerase() {
      if (erBusy) { erNext = true; return; } erBusy = true;
      worker({ op: 'erase', job: st.job, erase: S.er, grade: S.gr }).then(function (r) {
        if (ov && st.fg && r.w) { st.raw.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.rgba), r.w, r.h), r.x, r.y); present(); }
      }).catch(function (e) { if (window.console) console.warn(e); }).then(function () { erBusy = false; if (erNext) { erNext = false; reerase(); } });
    }
    // chỉnh màu: toàn ảnh, cũng chỉ làm mức mới nhất
    var grBusy = false, grNext = false;
    function regrade() {
      if (grBusy) { grNext = true; return; } grBusy = true; var my = beauSeq;
      worker({ op: 'grade', job: st.job, grade: S.gr }).then(function (r) { if (my === beauSeq && ov && st.fg) { st.raw = fgCanvas(st, r.rgba); present(); } })
        .catch(function (e) { if (window.console) console.warn(e); }).then(function () { grBusy = false; if (grNext) { grNext = false; regrade(); } });
    }
    function fixArg() { var o = {}; for (var k in S.fix) o[k] = S.fix[k] / 100; return o; }
    // kéo thanh: luôn xử lý mức mới nhất, bỏ các mức ở giữa nếu máy chưa kịp
    var fixBusy = false, fixNext = false;
    function refix() {
      if (fixBusy) { fixNext = true; return; } fixBusy = true; var my = beauSeq;
      worker({ op: 'fix', job: st.job, fix: fixArg(), taps: S.taps.slice(), paint: paintArg(), grade: S.gr }).then(function (r) {
        if (my === beauSeq && ov && st.raw && r.w) { st.raw.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.rgba), r.w, r.h), r.x, r.y); present(); }
      }).catch(function (e) { if (window.console) console.warn(e); }).then(function () { fixBusy = false; if (fixNext) { fixNext = false; refix(); } });
    }
    // Hoàn tác: nhớ từng bước chỉnh (làm đẹp, tô, tẩy, tô mụn, chỉnh màu); bấm Hoàn tác là lùi một bước
    var hist = [], last = null;
    function snap() { return JSON.stringify({ f: S.fix, t: S.taps, p: S.paint, pa: S.pa, e: S.er, g: S.gr, b: S.beau, c: S.crop, r: S.rot, sl: S.sl, nt: S.nt }); }
    function commit() { if (!st) return; var now = snap(); if (last === null) { last = now; return; } if (now !== last) { hist.push(last); if (hist.length > 200) hist.shift(); last = now; } undoState(); }
    function undoState() { var u = o.querySelector('.pt-undo'); if (u) u.disabled = !hist.length; }
    function undo() {
      if (!st || !hist.length) return;
      var was = JSON.stringify([S.beau, S.er]), pv = JSON.parse(last || '{}'), v = JSON.parse(hist.pop()), same = JSON.stringify(Object.assign({}, pv, { nt: 0 })) === JSON.stringify(Object.assign({}, v, { nt: 0 })); last = JSON.stringify(v);
      S.nt = v.nt || []; if (nt) nt.reset(); if (same) { draw(); return undoState(); }                     // chỉ đổi ghi chú: không phải tính lại ảnh
      S.fix = v.f; S.taps = v.t; S.paint = v.p; S.pa = v.pa; S.er = v.e; S.gr = v.g; S.beau = v.b; S.sl = v.sl; if (free) { S.crop = v.c || S.crop; S.rot = v.r || 0; }
      refit(); tools(); keep(); lay(); if (busy.hidden && JSON.stringify([v.b, v.e]) === was) { refix(); regrade(); present(); } else beauty(); undoState();
    }
    o.querySelector('.pt-undo').onclick = undo;
    document.addEventListener('keydown', function key(e) { if (!ov || !o.contains(cvs)) return document.removeEventListener('keydown', key); if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !document.querySelector('.sh-ov')) { e.preventDefault(); undo(); } else if ((e.key === 'Delete' || e.key === 'Backspace') && noteMode() && !/^(INPUT|TEXTAREA)$/.test((e.target.tagName || '')) && nt.del()) e.preventDefault(); });
    keyboard();
    function keyboard() {                                                        // đang gõ chữ: chừa chỗ cho bàn phím iPhone, ảnh thu lại phía trên
      var v = window.visualViewport; if (!v || !nt) return;
      function go() { if (!ov || !o.contains(cvs)) { v.removeEventListener('resize', go); v.removeEventListener('scroll', go); return; } var g = window.innerHeight - v.height - v.offsetTop, on = g > 60 && noteMode(); o.classList.toggle('pt-kb', on); o.style.paddingBottom = on ? g + 'px' : ''; o.style.boxSizing = on ? 'border-box' : ''; }
      v.addEventListener('resize', go); v.addEventListener('scroll', go);
    }
    function beauty() {
      var my = ++beauSeq; busy.hidden = false;
      var pr = worker({ op: 'beauty', job: st.job, s: S.beau / 100, fs: st.fs, faces: st.fxs, masks: st.sent ? null : st.masks, fix: fixArg(), taps: S.taps.slice(), paint: paintArg(), grade: S.gr, erase: S.er }).then(function (r) {
        if (my !== beauSeq || !ov) return;
        st.raw = fgCanvas(st, r.rgba); busy.hidden = true; if (!S.box) lay(); present(); if (S.fix.white) skinOn();
      }); st.sent = true; return pr;
    }
    busy.hidden = false;
    (job || (free ? processFree(src) : process(src))).then(function (s) {
      if (!ov || !o.contains(cvs)) return;
      st = s; if (free) { S.spec.w = st.w / st.h; S.spec.h = 1; } refit(); if (free) { lay(); V = whole(); } if (rec && rec.set.F) F = Object.assign({}, rec.set.F); return ((Object.keys(S.sl.b).length ? shapes('b') : shapes('f')).catch(netFail)).then(beauty).then(function () { last = snap(); undoState(); lay(); o.querySelector('[data-a=save]').disabled = false; });
    }).catch(function (e) {
      busy.hidden = true;
      SH.toast(e && e.noface ? T('Không thấy khuôn mặt trong ảnh', 'No face found in this photo', '顔が見つかりません') : T('Chưa tải được bộ xử lý ảnh, kiểm tra mạng rồi thử lại', 'Couldn’t load the photo tools. Check your connection and try again.', '画像処理を読み込めません。通信環境を確認してもう一度お試しください'), 3500);
      if (e && !e.noface && window.console) console.warn(e);
    });
    o.querySelector('[data-a=save]').onclick = function () { if (!st) return;
      if (free) { var cs = cropped(); return saveSheet(st, cs.F, Object.assign({}, S.spec, { w: cs.w, h: cs.h }), col(), { keep: true, sharp: S.gr.s, warp: st.wf, notes: S.nt, big: Math.max(st.w, st.h), free: true, name: fr && fr.name }, function (c, b, f) { return SH.photoEdit.add([f], fr && fr.folder); }); }   // ảnh mới vào Kho ảnh, ảnh cũ giữ nguyên
      var set = JSON.parse(JSON.stringify({ col: S.col, colId: S.colId, hue: S.hue, tone: S.tone, beau: S.beau, tilt: S.tilt, fix: S.fix, taps: S.taps, off: S.off, F: F, keep: S.keep, er: S.er, paint: S.paint, pa: S.pa, gr: S.gr, sl: S.sl })), sp = S.spec;
      saveSheet(st, F, sp, col(), { keep: S.keep, sharp: S.gr.s, warp: st.wf }, function (c, b) {              // ảnh vừa tạo → thư mục Ảnh chân dung; cùng lần chỉnh, cùng cỡ thì thay ảnh trước
        return Promise.all([b.arrayBuffer(), kept ? null : new Promise(function (res, rej) { fit(src, FULL).toBlob(function (x) { if (x) res(x.arrayBuffer()); else rej(new Error('jpeg')); }, 'image/jpeg', 0.93); })]).then(function (r) {
          return SH.portraits.save({ id: sid + '-' + sp.id, oid: oid, name: rec && rec.name || '', created: Date.now(), spec: sp.id, w: c.width, h: c.height, size: b.size, thumb: fit(c, 420).toDataURL('image/jpeg', 0.82), set: set }, r[0], r[1]);
        }).then(function () { kept = true; });
      });
    };
  }
  var FIX = [['smooth', T('Mịn da', 'Smooth', '美肌')], ['white', T('Trắng da', 'Whiten', '美白')], ['spot', T('Xóa mụn', 'Blemish', 'ニキビ消し')], ['shine', T('Bóng nhờn', 'De-shine', 'テカリ除去')], ['slim', T('Thon mặt', 'Slim face', '小顔')], ['vline', 'V-line'], ['waist', T('Eo hông', 'Waist', 'くびれ')], ['teeth', T('Trắng răng', 'Teeth', '歯の白さ')]];
  // mọi mức chỉnh về 0 (S.sl: mức thon theo thứ tự từng mặt f, từng người b)
  function zero(S) { S.fix = { smooth: 0, white: 0, spot: 0, shine: 0, teeth: 0 }; S.taps = []; S.gr = { e: 0, t: 0, v: 0, s: 0, c: 0 }; S.paint = { shine: [] }; S.pa = { shine: false }; S.sl = { f: {}, v: {}, b: {} }; S.nt = []; }
  function kit(S) { return { beau: S.beau, fix: S.fix, taps: S.taps, gr: S.gr, paint: S.paint, pa: S.pa, sl: S.sl }; }
  // ảnh lưu từ bản cũ: Sáng da cũ thành Trắng da; Đều màu, Quầng mắt đã bỏ
  function old(S) { var f = S.fix || {}, z = {}; zero(z); Object.keys(z.fix).forEach(function (k) { z.fix[k] = f[k] || 0; }); if (f.light && !f.white) z.fix.white = f.light; S.fix = z.fix; S.sl = Object.assign(z.sl, S.sl); S.paint = { shine: S.paint && S.paint.shine || [] }; S.pa = { shine: !!(S.pa && S.pa.shine) }; }
  function rgb(c) { return 'rgb(' + c.join(',') + ')'; }
  function hsl(h, t) {                                         // t 0..100: nhạt → đậm
    var l = 0.96 - t / 100 * 0.62, s = 0.72, a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }

  /* 3. Lưu: một ảnh lớn nhất có thể = đúng số điểm ảnh gốc nằm trong khung, tỉ lệ theo cỡ đã chọn.
   * Ghi sẵn dpi để khi in 100% ra đúng số cm. Ảnh gốc quá nhỏ thì không thấp hơn 300 dpi. */
  function fullPhoto(st, f, sp, col, opt) {
    var k = st.big.height / st.h, oh = opt && opt.free ? f.hp * k : Math.max(f.hp * k, sp.h / 25.4 * DPI), ow = oh * sp.w / sp.h, z = Math.min(1, FULL / Math.max(oh, ow)); oh = Math.round(oh * z); ow = Math.round(ow * z);
    var c = cv(ow, oh), g = c.getContext('2d', { willReadFrequently: true }), q = oh / f.hp;
    g.fillStyle = rgb(col); g.fillRect(0, 0, ow, oh);
    g.save(); g.translate(ow / 2, oh / 2); g.scale(q / k, q / k); g.rotate(-f.ang); g.translate(-f.cx * k, -f.cy * k); g.imageSmoothingQuality = 'high'; g.drawImage(st.big, 0, 0); g.restore();
    var hi = g.getImageData(0, 0, ow, oh).data.buffer;
    return worker({ op: 'full', job: st.job, hi: hi, ow: ow, oh: oh, cx: f.cx, cy: f.cy, hp: f.hp, ang: f.ang, col: col, keep: !!(opt && opt.keep), sharp: opt && opt.sharp || 0 }, [hi]).then(function (r) {
      g.putImageData(new ImageData(new Uint8ClampedArray(r.rgba), ow, oh), 0, 0);
      if (opt && opt.warp) SH.people.warp(c, opt.warp, { k: q, cx: f.cx, cy: f.cy, ang: f.ang }, true);
      if (opt && opt.notes && opt.notes.length) {                               // ghi chú vẽ lại ở đúng độ nét của ảnh lưu
        var bl = opt.notes.some(function (x) { return x.t === 'blur'; }), c0 = bl ? cv(ow, oh) : null; if (bl) c0.getContext('2d').drawImage(c, 0, 0);
        SH.photoNotes.paint(g, opt.notes, ow, oh, f, { key: 'luu' + Date.now(), M: opt.big, draw: function (x) { x.translate(f.cx, f.cy); x.rotate(f.ang); x.scale(1 / q, 1 / q); x.drawImage(c0, -ow / 2, -oh / 2); } });
      }
      return c;
    });
  }
  function jpeg(c, dpi) {
    dpi = Math.max(72, Math.min(65535, Math.round(dpi)));
    return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res(b); else rej(new Error('jpeg')); }, 'image/jpeg', 0.96); }).then(function (b) {
      return b.arrayBuffer().then(function (ab) {
        var u = new Uint8Array(ab);
        if (u[2] === 0xFF && u[3] === 0xE0 && u[6] === 0x4A && u[7] === 0x46) { u[13] = 1; u[14] = u[16] = dpi >> 8; u[15] = u[17] = dpi & 255; }
        return new Blob([u], { type: 'image/jpeg' });
      });
    });
  }
  function saveSheet(st, f, sp, col, opt, store) {
    var m = SH.sheet('<div class="pt-one"><i class="pt-spin"></i></div><p class="pt-inf"></p><p class="pt-kept"></p><button class="btn3d pt-go" data-a="go" disabled>' + svg('share') + T('Chia sẻ / Lưu vào Ảnh', 'Share / Save to Photos', '共有・写真に保存') + '</button>'), go = m.querySelector('[data-a=go]'), file = null;
    m.classList.add('pt-sv');
    fullPhoto(st, { cx: f.cx, cy: f.cy, hp: f.hp, ang: f.ang }, sp, col, opt).then(function (c) {
      return jpeg(c, opt && opt.free ? 72 : c.height / (sp.h / 25.4)).then(function (b) {
        file = new File([b], opt && opt.free ? String(opt.name || T('anh', 'photo', '写真')).replace(/\.[^.]+$/, '') + '-' + T('chinh-sua', 'edited', '編集') + '.jpg' : T('anh-chan-dung', 'id-photo', '証明写真') + '-' + new Date().toISOString().slice(0, 10) + '.jpg', { type: 'image/jpeg' });
        var t = fit(c, 900); m.querySelector('.pt-one').innerHTML = ''; m.querySelector('.pt-one').appendChild(t);
        m.querySelector('.pt-inf').textContent = c.width + ' × ' + c.height + ' px · ' + (b.size / 1048576).toFixed(1).replace('.', SH.lang() === 'vi' ? ',' : '.') + ' MB'; go.disabled = false; m._blob = b;
        store(c, b, file).then(function () { m.querySelector('.pt-kept').innerHTML = svg('ok') + (opt && opt.free ? T('Đã lưu vào Kho ảnh', 'Saved in Files as a new photo', 'ファイルに新しい写真として保存しました') : T('Đã lưu trong mục Ảnh chân dung', 'Saved in ID photos', '「証明写真」に保存しました')); })
          .catch(function (e) { if (window.console) console.warn(e); SH.toast(T('Máy hết chỗ nên chưa giữ ảnh trong app, hãy bấm Chia sẻ để lưu', 'Couldn’t keep the photo in the app, use Share to save it', 'アプリに保存できませんでした。共有から保存してください'), 4000); });
      });
    }).catch(function (e) { if (window.console) console.warn(e); m.close(); SH.toast(T('Chưa tạo được ảnh, bấm Lưu lần nữa', 'Couldn’t create the photo, tap Save again', '画像を作成できませんでした。もう一度お試しください')); });
    go.onclick = function () {
      if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return SH.chat.save(file, file.name);
      navigator.share({ files: [file] }).then(function () { m.close(); }, function () { });
    };
  }

  SH.portrait = { _full: fullPhoto, open: open, prep: prep, edit: edit, editPhoto: function (img, o) { edit(img, null, 0, null, o || {}); }, reopen: reopen, pick: album, preload: preload, process: process, autoFrame: autoFrame, headMm: headMm, SPECS: SPECS };
})();
