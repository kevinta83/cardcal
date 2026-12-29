/* MeishiDesk — quét danh thiếp.
 * Camera trong app chụp liên tiếp nhiều ảnh (mặt trước, mặt sau, nhiều thẻ), app tự tìm 4 góc thẻ,
 * nắn thẳng, chỉnh ảnh; Gemini đọc chữ và tự chia ảnh thành từng thẻ. Gemini lỗi thì đọc bằng máy (Tesseract).
 * Ảnh chỉ gửi tới Gemini bằng khóa của người dùng. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var esc = function (s) { return SH.esc(s); };
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var LG = ['en', 'ja', 'vi'];
  var MAXSHOTS = 10;
  var root = null, shots = [], stream = null, queue = null;

  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  var relay = null; // màn đang mở tự tính kích thước: gọi lại khi xoay máy
  document.addEventListener('sh:rotate', function () { if (root && relay) relay(); });
  function stopCam() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
  function close() { stopCam(); quickStop(); if (root) { root.remove(); root = null; } shots = []; queue = null; prefilled = false; document.body.style.overflow = ''; }
  function page(title, body, foot, back, cls) {
    if (!root) { root = el('<div class="sc-ov"></div>'); document.body.appendChild(root);
      ['selectstart', 'contextmenu'].forEach(function (k) { root.addEventListener(k, function (e) { if (!/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) e.preventDefault(); }); }); // giữ ngón tay trên màn: không bôi đen/hiện menu Copy của iOS
      document.body.style.overflow = 'hidden'; }
    relay = null;
    root.className = 'sc-ov' + (cls ? ' ' + cls : '');
    root.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + (back ? '‹' : '✕') + '</button><b>' + esc(title) + '</b><span></span></div><div class="sc-bd">' + body + '</div>' + (foot ? '<div class="sc-ft">' + foot + '</div>' : '');
    root.querySelector('.sc-x').onclick = back || close;
    return root;
  }
  function scaled(img, w, h) {
    var k = Math.min(1, 2000 / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  function addShot(c) { var sh = { src: c, adj: { c: 0, b: 0, s: 0 }, beau: 1, enh: true, brk: true, seq: ++seqN }; sortEnd = Date.now() + 8000; shots.push(sh); look(sh); ocrShot(sh); return sh; }
  /* Tìm 4 góc và hướng thẻ, lần lượt từng ảnh. Trong lúc chờ, sh.pend khác null và màn hình hiện ảnh gốc.
   * Mô hình chưa tải xong (lần đầu, mạng chậm) thì dùng cách dò mép và đọc thử như trước. */
  var lookQ = Promise.resolve(), LOOK_WAIT = 5000;
  function look(sh) {
    var until = Date.now() + LOOK_WAIT, left = function () { return Math.max(1, until - Date.now()); };
    var mine = sh.pend = lookQ = lookQ.then(function () {
      if (sh.pend !== mine || shots.indexOf(sh) < 0) return;
      return SH.vision.corners(sh.src, left()).then(function (ext) {
        if (sh.pend !== mine) return;
        var pts = detect(sh.src, false, ext), w = warp(sh.src, pts || fullPts(sh.src));
        return SH.vision.turn(w || sh.src, left()).then(function (t) {
          if (sh.pend !== mine) return;                    // người dùng đã tự chỉnh góc trong lúc chờ
          sh.pts = pts; sh.auto = !!pts; sh.turn = t; sh.flat = finishFlat(sh, w || sh.src);
        });
      });
    }).catch(function () { }).then(function () { if (sh.pend === mine) { sh.pend = null; redraw(); } });
  }
  function fullPts(c) { return [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]]; }

  /* ---------- 1a. chọn ảnh có sẵn (chọn được nhiều ảnh) hoặc camera hệ thống ---------- */
  function pick(camera, done) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    if (camera) i.setAttribute('capture', 'environment'); else i.multiple = true;
    i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () {
      var fs = Array.prototype.slice.call(i.files || []).slice(0, MAXSHOTS); i.remove(); if (!fs.length) return;
      var out = [], n = 0;
      fs.forEach(function (f, idx) {
        var u = URL.createObjectURL(f), img = new Image();
        img.onload = function () { out[idx] = scaled(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(u); fin(); };
        img.onerror = function () { URL.revokeObjectURL(u); SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません')); fin(); };
        img.src = u;
      });
      function fin() { if (++n === fs.length) done(out.filter(Boolean)); }
    };
    if (camera) i.click(); else SH.files.source(i);
  }
  function fromLibrary() { pick(false, function (cs) { cs.forEach(addShot); review(); }); }
  function fromSystemCamera() { pick(true, function (cs) { cs.forEach(addShot); review(); }); }

  /* ---------- 1b. camera trong app: chụp liên tiếp, viền xanh khi thấy thẻ ---------- */
  function start() { close(); SH.vision.preload(); quickWorker().catch(function () { }); camera(); }   // nạp sẵn bộ đọc nhanh trong lúc chụp hoặc chọn ảnh
  function camera() {
    if (SH.noCam) return fromLibrary();
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return fallbackStart();
    page(SH.t('scan'),
      '<div class="sc-cam"><video playsinline muted autoplay></video><canvas class="sc-ovl"></canvas><div class="sc-flash"></div><div class="sc-chips"></div>' +
      '<p class="sc-tip">' + T('Chụp liên tiếp: mặt trước, mặt sau, thẻ khác… App tự chia thành từng thẻ.', 'Shoot one after another: front, back, other cards… The app sorts them into cards.', '表・裏・別の名刺を続けて撮影できます。自動で名刺ごとに分けます。') + '</p></div>',
      (SH.docscan ? '<div class="dc-modes"><button class="on">' + T('Danh thiếp', 'Cards', '名刺') + '</button><button data-a="doc">' + T('PDF tài liệu', 'Documents', '書類') + '</button>' + (SH.portrait ? '<button data-a="pt">' + T('Chân dung', 'ID photo', '証明写真') + '</button>' : '') + '</div>' : '') +
      '<div class="sc-camrow"><button class="sc-ghost" data-a="lib"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/></svg>' + T('Thư viện ảnh', 'Photos', '写真') + '</button>' +
      '<button class="sc-shut" data-a="shut" aria-label="' + T('Chụp', 'Take photo', '撮影') + '"><i></i></button>' +
      '<button class="sc-ghost sc-done" data-a="done" disabled><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg><span class="sc-stack"></span>' + '<span>' + T('Xong', 'Done', '完了') + ' <b>0</b></span></button></div>',
      function () { if (shots.length) review(); else close(); }, 'dark');
    var v = root.querySelector('video'), ov = root.querySelector('.sc-ovl'), wrap = root.querySelector('.sc-cam');
    var shut = root.querySelector('[data-a=shut]'), done = root.querySelector('[data-a=done]');
    var mine = root, timer = 0, small = document.createElement('canvas');
    function count() {
      chips();
      done.disabled = !shots.length; done.querySelector('b').textContent = shots.length;
      var st = done.querySelector('.sc-stack'); st.innerHTML = '';
      var last = shots[shots.length - 1]; if (!last) return;
      var t = document.createElement('canvas'); t.width = 60; t.height = Math.round(60 * last.src.height / last.src.width);
      t.getContext('2d').drawImage(last.src, 0, 0, t.width, t.height); st.appendChild(t);
    }
    count();
    root.querySelector('[data-a=lib]').onclick = function () { stopCam(); clearInterval(timer); fromLibrary(); };
    var toDoc = root.querySelector('[data-a=doc]');
    if (toDoc) toDoc.onclick = function () { if (shots.length) return SH.toast(T('Duyệt xong các thẻ đã chụp trước', 'Finish the cards you shot first', '撮影済みの名刺を先に確認してください')); clearInterval(timer); close(); SH.docscan.open(); };
    var toPt = root.querySelector('[data-a=pt]');
    if (toPt) toPt.onclick = function () { if (shots.length) return SH.toast(T('Duyệt xong các thẻ đã chụp trước', 'Finish the cards you shot first', '撮影済みの名刺を先に確認してください')); clearInterval(timer); close(); SH.portrait.open(); };
    done.onclick = function () { clearInterval(timer); review(); };
    function attach(s) { v.srcObject = s; var pr = v.play(); if (pr && pr.catch) pr.catch(function () { }); timer = setInterval(live, 300); }
    if (stream && stream.active) attach(stream); // đã mở camera trong đợt này: hiện ngay, không xin lại
    else navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } }).then(function (s) {
      stream = s;
      if (root === mine && root.contains(v)) attach(s);
      else s.getTracks().forEach(function (t) { t.stop(); }), stream = null;
    }).catch(function (err) {
      clearInterval(timer);
      if (root === mine) fallbackStart(err && err.name ? err.name : 'unknown');
    });
    function box() {
      var W = wrap.clientWidth, H = wrap.clientHeight, vw = v.videoWidth, vh = v.videoHeight;
      var k = Math.min(W / vw, H / vh); return { k: k, x: (W - vw * k) / 2, y: (H - vh * k) / 2, W: W, H: H };
    }
    var liveBusy = false;
    function live() {
      if (!root || !root.contains(v)) return clearInterval(timer);
      if (!v.videoWidth) return;
      var b = box(), dpr = window.devicePixelRatio || 1;
      if (ov.width !== Math.round(b.W * dpr) || ov.height !== Math.round(b.H * dpr)) { ov.width = Math.round(b.W * dpr); ov.height = Math.round(b.H * dpr); ov.style.width = b.W + 'px'; ov.style.height = b.H + 'px'; }
      var g = ov.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var q = Math.min(1, 200 / Math.max(v.videoWidth, v.videoHeight));
      small.width = Math.round(v.videoWidth * q); small.height = Math.round(v.videoHeight * q);
      small.getContext('2d').drawImage(v, 0, 0, small.width, small.height);
      if (liveBusy) return; liveBusy = true;
      (SH.vision.cornersReady ? SH.vision.corners(small) : Promise.resolve(null)).then(function (ext) {
        liveBusy = false; g.clearRect(0, 0, b.W, b.H);
        var p = detect(small, true, ext); if (p) outline(g, b, q, p);
      });
    }
    function outline(g, b, q, p) {
      g.beginPath(); p.forEach(function (pt, n) { var x = b.x + pt[0] / q * b.k, y = b.y + pt[1] / q * b.k; if (n) g.lineTo(x, y); else g.moveTo(x, y); });
      g.closePath(); g.fillStyle = 'rgba(46,204,113,.15)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#2ECC71'; g.stroke();
    }
    shut.onclick = function () {
      if (!v.videoWidth) return;
      if (shots.length >= MAXSHOTS) return SH.toast(T('Tối đa ' + MAXSHOTS + ' ảnh mỗi lần', 'Up to ' + MAXSHOTS + ' photos at a time', '一度に' + MAXSHOTS + '枚まで'));
      addShot(scaled(v, v.videoWidth, v.videoHeight));
      var f = root.querySelector('.sc-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
      if (navigator.vibrate) navigator.vibrate(30);
      count();
    };
  }
  // Máy không mở được camera trong app: dùng camera hệ thống (mỗi lần 1 ảnh) hoặc thư viện (chọn nhiều ảnh)
  // Lý do máy không mở được camera: quyền bị tắt, máy không có camera, hay camera đang bị app khác giữ (thử lại được)
  function fallbackStart(denied) {
    var perm = denied === true || /NotAllowed|Security|PermissionDenied/.test(String(denied || '')), noCam = /NotFound|Overconstrained/.test(String(denied || '')), retry = !!denied && !perm && !noCam;
    page(SH.t('scan'), (SH.docscan ? '<div class="dc-modes"><button class="on">' + T('Danh thiếp', 'Cards', '名刺') + '</button><button data-a="doc">' + T('PDF tài liệu', 'Documents', '書類') + '</button>' + (SH.portrait ? '<button data-a="pt">' + T('Chân dung', 'ID photo', '証明写真') + '</button>' : '') + '</div>' : '') + '<div class="sc-start"><div class="sc-big">📇</div><p>' +
      (perm ? T('Chưa mở được camera trong app. Anh/chị có thể cho phép Camera trong Cài đặt iPhone, hoặc dùng các nút dưới.', 'Couldn’t open the camera inside the app. Allow Camera in iPhone Settings, or use the buttons below.', 'アプリ内カメラを開けません。設定でカメラを許可するか、下のボタンを使ってください。')
        : noCam ? T('Máy này không tìm thấy camera. Anh/chị dùng các nút dưới.', 'No camera found on this device. Use the buttons below.', 'この端末でカメラが見つかりません。下のボタンを使ってください。')
        : denied ? T('Camera đang bị app khác giữ. Đóng hẳn app rồi mở lại, hoặc bấm Mở lại camera.', 'The camera is held by another app. Close this app fully and reopen it, or tap Reopen camera.', 'カメラが他のアプリで使われています。アプリを完全に閉じて開き直すか、「カメラを再開」を押してください。')
        : T('Đặt thẻ trên nền tối, chụp đủ 4 góc.', 'Put the card on a dark surface and capture all 4 corners.', '暗い面に名刺を置いて四隅を撮影してください。')) + '</p></div>',
      '<button class="btnp" data-a="cam">📷 ' + T('Chụp danh thiếp', 'Take photo', '撮影する') + '</button>' + (retry ? '<button class="sc-ghost" data-a="retry">' + T('Mở lại camera', 'Reopen camera', 'カメラを再開') + '</button>' : '') + '<button class="sc-ghost" data-a="lib"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/></svg>' + T('Chọn nhiều ảnh có sẵn', 'Choose photos', '写真を選ぶ') + '</button><button class="sc-ghost" data-a="manual">⌨️ ' + T('Nhập tay', 'Type manually', '手入力') + '</button>',
      function () { if (shots.length) review(); else close(); });
    var toPt2 = root.querySelector('[data-a=pt]');
    if (toPt2) toPt2.onclick = function () { if (shots.length) return SH.toast(T('Duyệt xong các thẻ đã chụp trước', 'Finish the cards you shot first', '撮影済みの名刺を先に確認してください')); close(); SH.portrait.open(); };
    var toDoc2 = root.querySelector('[data-a=doc]');
    if (toDoc2) toDoc2.onclick = function () { if (shots.length) return SH.toast(T('Duyệt xong các thẻ đã chụp trước', 'Finish the cards you shot first', '撮影済みの名刺を先に確認してください')); close(); SH.docscan.open(); };
    var rt = root.querySelector('[data-a=retry]'); if (rt) rt.onclick = function () { stopCam(); camera(); };
    root.querySelector('[data-a=cam]').onclick = fromSystemCamera;
    root.querySelector('[data-a=lib]').onclick = fromLibrary;
    root.querySelector('[data-a=manual]').onclick = function () { form(blank(), null, false, true); };
  }

  /* ---------- 2. tự tìm 4 góc thẻ ----------
   * Thu nhỏ ảnh, tạo nhiều phương án tứ giác (tách theo màu khác nền, theo độ trắng, và theo đường biên),
   * chấm điểm từng phương án bằng việc 4 cạnh có nằm đúng trên đường biên thật hay không,
   * rồi nắn từng cạnh của phương án tốt nhất cho khít mép thẻ. Không chắc chắn thì trả null.
   * ext: khung do mô hình khoanh (có thể null), được xét như một phương án. */
  function detect(src, fast, ext) {
    var M = fast ? 200 : 420, q = Math.min(1, M / Math.max(src.width, src.height));
    var w = Math.max(16, Math.round(src.width * q)), h = Math.max(16, Math.round(src.height * q)), N = w * h, i, x, y;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
    var d = g.getImageData(0, 0, w, h).data;
    // 3 kênh: độ sáng, đỏ-lục, vàng-lam (nền gỗ ngả vàng, thẻ thường trung tính), làm mờ nhẹ để bớt vân nền
    function blur(a) {
      var t = new Float32Array(N), o = new Float32Array(N), x, y, k;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { k = y * w + x; t[k] = (a[x ? k - 1 : k] + 2 * a[k] + a[x < w - 1 ? k + 1 : k]) / 4; }
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { k = y * w + x; o[k] = (t[y ? k - w : k] + 2 * t[k] + t[y < h - 1 ? k + w : k]) / 4; }
      return o;
    }
    var Y = new Float32Array(N), U = new Float32Array(N), V = new Float32Array(N);
    for (i = 0; i < N; i++) { var R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2]; Y[i] = (R + G + B) / 3; U[i] = R - G; V[i] = (R + G) / 2 - B; }
    Y = blur(blur(Y)); U = blur(blur(U)); V = blur(blur(V));
    // đường biên: biến thiên mạnh nhất trong 3 kênh
    var GX = new Float32Array(N), GY = new Float32Array(N), GM = new Float32Array(N);
    [[Y, 1], [U, 1.6], [V, 1.6]].forEach(function (ch) {
      var a = ch[0], s = ch[1];
      for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
        var k = y * w + x;
        var gx = (a[k - w + 1] + 2 * a[k + 1] + a[k + w + 1] - a[k - w - 1] - 2 * a[k - 1] - a[k + w - 1]) * s / 4;
        var gy = (a[k + w - 1] + 2 * a[k + w] + a[k + w + 1] - a[k - w - 1] - 2 * a[k - w] - a[k - w + 1]) * s / 4;
        var m = Math.abs(gx) + Math.abs(gy);
        if (m > GM[k]) { GM[k] = m; GX[k] = gx; GY[k] = gy; }
      }
    });
    var sorted = Float32Array.from(GM).sort(), gMed = sorted[N >> 1];
    var edgeT = Math.max(8, Math.min(40, gMed * 2.2 + 4));

    var cands = [], hint = ext && order(ext.map(function (e) { return [e[0] * q, e[1] * q]; }));
    if (hint) cands.push({ p: hint, fill: 1 });
    function morph(a, keep) {
      var o = new Uint8Array(N);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var cnt = 0;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var yy = y + dy, xx = x + dx; if (yy >= 0 && yy < h && xx >= 0 && xx < w && a[yy * w + xx]) cnt++; }
        o[y * w + x] = keep ? (cnt === 9 ? 1 : 0) : (cnt ? 1 : 0);
      }
      return o;
    }
    // từ một mặt nạ "có thể là thẻ": lấy 2 vùng lớn nhất, bao lồi -> tứ giác
    function fromMask(m) {
      m = morph(morph(m, true), false);
      var lab = new Int32Array(N), stack = new Int32Array(N), comps = [], L = 0;
      for (var i = 0; i < N; i++) {
        if (!m[i] || lab[i]) continue;
        L++; var sp = 0, area = 0; stack[sp++] = i; lab[i] = L;
        while (sp) {
          var k = stack[--sp]; area++; var kx = k % w;
          if (kx > 0 && m[k - 1] && !lab[k - 1]) { lab[k - 1] = L; stack[sp++] = k - 1; }
          if (kx < w - 1 && m[k + 1] && !lab[k + 1]) { lab[k + 1] = L; stack[sp++] = k + 1; }
          if (k >= w && m[k - w] && !lab[k - w]) { lab[k - w] = L; stack[sp++] = k - w; }
          if (k < N - w && m[k + w] && !lab[k + w]) { lab[k + w] = L; stack[sp++] = k + w; }
        }
        if (area > N * 0.06 && area < N * 0.985) comps.push([area, L]);
      }
      comps.sort(function (a, b) { return b[0] - a[0]; });
      comps.slice(0, 2).forEach(function (cp) {
        var pts = [];
        for (var y = 0; y < h; y++) {
          var lo = -1, hi = -1;
          for (var x = 0; x < w; x++) if (lab[y * w + x] === cp[1]) { if (lo < 0) lo = x; hi = x; }
          if (lo >= 0) { pts.push([lo, y]); pts.push([hi + 1, y + 1]); pts.push([lo, y + 1]); pts.push([hi + 1, y]); }
        }
        var hull = convexHull(pts); if (hull.length < 4) return;
        var hullA = polyArea(hull);
        if (hull.length > 32) { var st = hull.length / 32, hs = []; for (var j = 0; j < 32; j++) hs.push(hull[Math.floor(j * st)]); hull = hs; }
        var quad = maxQuad(hull); if (!quad) return;
        var qa = polyArea(quad);
        if (qa < hullA * 0.72 || cp[0] < qa * 0.5) return;
        cands.push({ p: order(quad), fill: Math.min(1, cp[0] / qa) });
      });
    }
    function otsu(v) {
      var hist = new Uint32Array(256), mx = 0, i;
      for (i = 0; i < N; i++) if (v[i] > mx) mx = v[i];
      var k = 255 / (mx || 1);
      for (i = 0; i < N; i++) hist[Math.max(0, v[i] * k | 0)]++;
      var sum = 0, sumB = 0, wB = 0, best = 0, thr = 0;
      for (i = 0; i < 256; i++) sum += i * hist[i];
      for (i = 0; i < 256; i++) {
        wB += hist[i]; if (!wB) continue; var wF = N - wB; if (!wF) break;
        sumB += i * hist[i]; var mB = sumB / wB, mF = (sum - sumB) / wF, bv = wB * wF * (mB - mF) * (mB - mF);
        if (bv > best) { best = bv; thr = i; }
      }
      return thr / k;
    }
    function threshold(v, factors) {
      var t = otsu(v);
      factors.forEach(function (f) { var m = new Uint8Array(N); for (var i = 0; i < N; i++) m[i] = v[i] > t * f ? 1 : 0; fromMask(m); });
    }
    // (a) khác màu nền (nền = trung vị viền ảnh)
    var ring = [];
    for (x = 0; x < w; x++) ring.push(x, w + x, (h - 1) * w + x, (h - 2) * w + x);
    for (y = 2; y < h - 2; y++) ring.push(y * w, y * w + 1, y * w + w - 1, y * w + w - 2);
    function med(a) { var v = ring.map(function (k) { return a[k]; }).sort(function (m, n) { return m - n; }); return v[v.length >> 1]; }
    var bY = med(Y), bU = med(U), bV = med(V), dist = new Float32Array(N), white = new Float32Array(N);
    for (i = 0; i < N; i++) {
      dist[i] = Math.abs(Y[i] - bY) + 1.6 * (Math.abs(U[i] - bU) + Math.abs(V[i] - bV));
      white[i] = Math.max(0, Y[i] - 1.5 * (Math.abs(U[i]) + Math.abs(V[i])) + 128);
    }
    threshold(dist, fast ? [1] : [0.7, 1, 1.4]);
    // (b) vùng trắng/trung tính
    threshold(white, fast ? [1] : [0.9, 1, 1.12]);
    // (c) vùng bị đường biên bao kín: loang từ viền ảnh, dừng ở đường biên; phần không loang tới là thẻ
    (fast ? [1] : [0.6, 1, 1.7]).forEach(function (f) {
      var t = edgeT * f, wall = new Uint8Array(N), i;
      for (i = 0; i < N; i++) wall[i] = GM[i] > t ? 1 : 0;
      wall = morph(wall, false);
      var out = new Uint8Array(N), st = new Int32Array(N), sp = 0;
      ring.forEach(function (k) { if (!wall[k] && !out[k]) { out[k] = 1; st[sp++] = k; } });
      while (sp) {
        var k = st[--sp], kx = k % w, nb = [kx > 0 ? k - 1 : -1, kx < w - 1 ? k + 1 : -1, k - w, k + w];
        for (var j = 0; j < 4; j++) { var n = nb[j]; if (n >= 0 && n < N && !out[n] && !wall[n]) { out[n] = 1; st[sp++] = n; } }
      }
      var m = new Uint8Array(N); for (i = 0; i < N; i++) m[i] = out[i] ? 0 : 1;
      fromMask(m);
    });

    // hai bên cạnh (cách r điểm) phải khác màu: mép thẻ thật đổi màu, vạch kẻ trong thẻ thì không
    function step(px, py, nx, ny, r) {
      var ix = Math.round(px + nx * r), iy = Math.round(py + ny * r), ox = Math.round(px - nx * r), oy = Math.round(py - ny * r);
      if (ix < 0 || iy < 0 || ix >= w || iy >= h || ox < 0 || oy < 0 || ox >= w || oy >= h) return true;
      var a = iy * w + ix, b = oy * w + ox;
      return Math.abs(Y[a] - Y[b]) + 1.6 * (Math.abs(U[a] - U[b]) + Math.abs(V[a] - V[b])) >= 9;
    }
    // tỉ lệ điểm trên một cạnh có đường biên chạy dọc đúng theo cạnh đó
    function support(a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, hit = 0, n = 40, onBorder = 0;
      for (var s = 0; s < n; s++) {
        var t = 0.04 + 0.92 * s / (n - 1), px = a[0] + dx * t, py = a[1] + dy * t;
        if (px < 3 || py < 3 || px > w - 4 || py > h - 4) { onBorder++; continue; }
        if (!step(px, py, nx, ny, 6) || !step(px, py, nx, ny, 14)) continue;
        for (var o = -3; o <= 3; o++) {
          var k = (Math.round(py + ny * o) * w + Math.round(px + nx * o));
          if (GM[k] > edgeT * 0.7 && Math.abs(GX[k] * nx + GY[k] * ny) > 0.82 * Math.hypot(GX[k], GY[k])) { hit++; break; }
        }
      }
      // cạnh nằm sát mép ảnh (thẻ chụp tràn khung): tính điểm trung bình, không thưởng
      return (hit + onBorder * 0.45) / n;
    }
    function shapeOk(p) {
      for (var i = 0; i < 4; i++) {
        var p0 = p[(i + 3) % 4], p1 = p[i], p2 = p[(i + 1) % 4];
        var ax = p0[0] - p1[0], ay = p0[1] - p1[1], bx = p2[0] - p1[0], by = p2[1] - p1[1];
        if (Math.abs((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1)) > 0.65) return false;
      }
      var L = function (a, b) { return Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]); };
      var A = (L(0, 1) + L(3, 2)) / 2, Bh = (L(0, 3) + L(1, 2)) / 2, r = Math.max(A, Bh) / (Math.min(A, Bh) || 1);
      return r < 2.7;   // danh thiếp ~1,65; chừa chỗ cho phối cảnh
    }
    // cạnh nằm sát mép ảnh (thẻ chụp tràn ra ngoài khung): không có đường biên để chấm
    function onFrame(a, b) {
      var mx = w * 0.04, my = h * 0.04;
      return (a[0] < mx && b[0] < mx) || (a[0] > w - mx && b[0] > w - mx) || (a[1] < my && b[1] < my) || (a[1] > h - my && b[1] > h - my);
    }
    // chỉ chấm các cạnh nằm trong ảnh; cần ít nhất 2 cạnh thật
    function score(cd) {
      var p = cd.p; if (!shapeOk(p)) return -1;
      var area = polyArea(p) / N;
      if (area < 0.06 || area > 0.97) return -1;
      var s = [];
      for (var i = 0; i < 4; i++) { var v = support(p[i], p[(i + 1) % 4]); if (v >= 0.5 || !onFrame(p[i], p[(i + 1) % 4])) s.push(v); }
      if (s.length < 2) return -1;
      cd.mean = s.reduce(function (a, b) { return a + b; }, 0) / s.length; cd.min = Math.min.apply(null, s);
      cd.ok = s.length === 4 ? cd.mean >= 0.55 && cd.min >= 0.2 : cd.mean >= 0.62 && cd.min >= (s.length === 3 ? 0.3 : 0.55);
      return (0.6 * cd.mean + 0.4 * cd.min) * (0.55 + 0.45 * cd.fill) * Math.pow(area, 0.22) * Math.pow(0.9, 4 - s.length);
    }
    // nắn mỗi cạnh theo đường biên mạnh gần đó (khớp đường thẳng, bỏ điểm lạc), rồi lấy giao điểm 2 cạnh kề
    function fit(a, b, range) {
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, pts = [];
      for (var s = 0; s < 48; s++) {
        var t = 0.05 + 0.9 * s / 47, px = a[0] + dx * t, py = a[1] + dy * t, best = 0, bo = 0;
        for (var o = -range; o <= range; o++) {
          var X = Math.round(px + nx * o), Yy = Math.round(py + ny * o); if (X < 1 || Yy < 1 || X > w - 2 || Yy > h - 2) continue;
          var k = Yy * w + X, al = Math.abs(GX[k] * nx + GY[k] * ny);
          if (al < 0.8 * Math.hypot(GX[k], GY[k])) continue;
          var v = al * (1 - 0.35 * Math.abs(o) / (range + 1));
          if (v > best) { best = v; bo = o; }
        }
        if (best > edgeT * 0.6) pts.push([px + nx * bo, py + ny * bo]);
      }
      if (pts.length < 14) return [a, b];
      var bestIn = [];
      for (var i = 0; i < pts.length; i += 2) for (var j = i + 8; j < pts.length; j += 3) {
        var ux = pts[j][0] - pts[i][0], uy = pts[j][1] - pts[i][1], l = Math.hypot(ux, uy); if (l < len * 0.2) continue;
        var inl = pts.filter(function (p) { return Math.abs((p[0] - pts[i][0]) * uy - (p[1] - pts[i][1]) * ux) / l < 1.4; });
        if (inl.length > bestIn.length) bestIn = inl;
      }
      if (bestIn.length < 12) return [a, b];
      var mx = 0, my = 0, sxx = 0, sxy = 0, syy = 0;
      bestIn.forEach(function (p) { mx += p[0]; my += p[1]; }); mx /= bestIn.length; my /= bestIn.length;
      bestIn.forEach(function (p) { var u = p[0] - mx, v = p[1] - my; sxx += u * u; sxy += u * v; syy += v * v; });
      var th = Math.atan2(2 * sxy, sxx - syy) / 2;
      return [[mx, my], [mx + Math.cos(th), my + Math.sin(th)]];
    }
    function meet(l1, l2) {
      var x1 = l1[0][0], y1 = l1[0][1], x2 = l1[1][0], y2 = l1[1][1], x3 = l2[0][0], y3 = l2[0][1], x4 = l2[1][0], y4 = l2[1][1];
      var den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (Math.abs(den) < 1e-6) return null;
      var a = x1 * y2 - y1 * x2, b = x3 * y4 - y3 * x4;
      return [(a * (x3 - x4) - (x1 - x2) * b) / den, (a * (y3 - y4) - (y1 - y2) * b) / den];
    }
    function refine(p, range) {
      var lines = [0, 1, 2, 3].map(function (i) { return fit(p[i], p[(i + 1) % 4], range); });
      return p.map(function (old, i) {
        var m = meet(lines[(i + 3) % 4], lines[i]);
        return m && Math.hypot(m[0] - old[0], m[1] - old[1]) < range * 2.5 ? m : old;
      });
    }
    cands.forEach(function (cd) { cd.s = score(cd); });
    cands.sort(function (a, b) { return b.s - a.s; });
    var best = null;
    cands.slice(0, fast ? 2 : 6).forEach(function (cd) {
      if (cd.s < 0) return;
      var r = { p: refine(refine(cd.p, fast ? 4 : 9), fast ? 2 : 4), fill: cd.fill }; r.s = score(r);
      [r, cd].forEach(function (o) { if (o.s > 0 && o.ok && (!best || o.s > best.s)) best = o; });
    });
    if (!best) {
      // nền rối, không khung nào khớp mép: tin khung của mô hình, trừ khi thẻ gần kín ảnh (cắt theo sẽ mất chữ ở rìa)
      var ha = hint ? polyArea(hint) / N : 0;
      if (!hint || !shapeOk(hint) || ha < 0.06 || ha > 0.75) return null;
      best = { p: hint };
    }
var out = order(best.p.map(function (p) { return [p[0] / q, p[1] / q]; }));
    if (!fast) out = snap(src, out);
    return out.map(function (p) { return [Math.max(0, Math.min(src.width, p[0])), Math.max(0, Math.min(src.height, p[1]))]; });
  }
  /* Bước cuối: dò lại từng mép trên ảnh nét gốc để góc nằm đúng điểm giao của 2 mép.
   * Dọc mỗi cạnh lấy nhiều điểm, đo độ khác màu hai bên tại từng vị trí trong một dải hẹp quanh cạnh,
   * chọn đường thẳng có tổng độ khác màu lớn nhất, chỉnh lẻ điểm ảnh, rồi lấy giao điểm hai cạnh kề. */
  function snap(src, pts) {
    var W = src.width, H = src.height, D = src.getContext('2d').getImageData(0, 0, W, H).data;
    var R = Math.max(8, Math.round(Math.max(W, H) * 0.018)), B = 4, NS = 64, CAP = 60, L = 2 * R + 1;
    var cx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4, cy = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
    function side(a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 40) return null;
      var tx = dx / len, ty = dy / len, nx = -ty, ny = tx, C = [], T = [], s, o, k;
      if ((a[0] + dx / 2 - cx) * nx + (a[1] + dy / 2 - cy) * ny < 0) { nx = -nx; ny = -ny; }     // pháp tuyến hướng ra ngoài thẻ
      var M = L + 2 * B, pr = new Float32Array(M * 3);
      for (s = 0; s < NS; s++) {
        var t = 0.05 + 0.9 * s / (NS - 1), px = a[0] + dx * t, py = a[1] + dy * t, ok = true;
        for (o = 0; o < M; o++) {
          var r0 = 0, g0 = 0, b0 = 0;
          for (k = -2; k <= 2; k++) {                       // lấy trung bình dọc cạnh cho bớt nhiễu
            var x = Math.round(px + nx * (o - R - B) + tx * k * 1.5), y = Math.round(py + ny * (o - R - B) + ty * k * 1.5);
            if (x < 0 || y < 0 || x >= W || y >= H) { ok = false; break; }
            var j = (y * W + x) * 4; r0 += D[j]; g0 += D[j + 1]; b0 += D[j + 2];
          }
          if (!ok) break;
          pr[o * 3] = r0 / 5; pr[o * 3 + 1] = g0 / 5; pr[o * 3 + 2] = b0 / 5;
        }
        if (!ok) continue;
        var row = new Float32Array(L);
        for (o = 0; o < L; o++) {
          var d = 0;
          for (var c = 0; c < 3; c++) { var p = 0, q = 0; for (k = 0; k < B; k++) { p += pr[(o + k) * 3 + c]; q += pr[(o + B + 1 + k) * 3 + c]; } d += Math.abs(p - q) / B; }
          row[o] = d / 1.5;
        }
        C.push(row); T.push((t - 0.05) / 0.9);
      }
      var n = C.length; if (n < NS * 0.5) return null;
      var best = -1, o1 = R, o2 = R;
      for (var u = 0; u < L; u++) for (var v = 0; v < L; v++) {
        if (Math.abs(u - v) > R * 1.2) continue;
        var sum = 0; for (s = 0; s < n; s++) sum += Math.min(CAP, C[s][Math.round(u + (v - u) * T[s])]);
        sum *= 1 + 0.0015 * (u + v - 2 * R) / 2;            // ngang nhau thì lấy mép ngoài (thẻ có dải màu sát mép)
        if (sum > best) { best = sum; o1 = u; o2 = v; }
      }
      if (best / n < 9) return null;
      // chỉnh lẻ điểm ảnh: trọng tâm đỉnh quanh đường vừa chọn, khớp bình phương tối thiểu, bỏ điểm lệch
      var P = [];
      for (s = 0; s < n; s++) {
        var m = Math.round(o1 + (o2 - o1) * T[s]), w = 0, z = 0;
        for (o = Math.max(0, m - 4); o <= Math.min(L - 1, m + 4); o++) { var e = C[s][o] * C[s][o]; w += e; z += e * o; }
        if (w > 0 && C[s][Math.max(0, Math.min(L - 1, m))] > 6) P.push([T[s], z / w]);
      }
      if (P.length < NS * 0.35) return null;
      var A = o1, K = o2 - o1;
      for (var it = 0; it < 3; it++) {
        var Q = P.filter(function (e) { return Math.abs(e[1] - A - K * e[0]) < (it ? 1.5 : 3); }); if (Q.length < 12) break;
        var st = 0, so = 0, stt = 0, sto = 0; Q.forEach(function (e) { st += e[0]; so += e[1]; stt += e[0] * e[0]; sto += e[0] * e[1]; });
        var den = Q.length * stt - st * st; if (Math.abs(den) < 1e-6) break;
        K = (Q.length * sto - st * so) / den; A = (so - K * st) / Q.length;
      }
      var at = function (f) { var t = 0.05 + 0.9 * f, off = A + K * f - R; return [a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]; };
      return [at(0), at(1)];
    }
    var ln = [0, 1, 2, 3].map(function (i) { return side(pts[i], pts[(i + 1) % 4]) || [pts[i], pts[(i + 1) % 4]]; });
    return pts.map(function (old, i) {
      var l = ln[(i + 3) % 4], m = ln[i], x1 = l[0][0], y1 = l[0][1], x2 = l[1][0], y2 = l[1][1], x3 = m[0][0], y3 = m[0][1], x4 = m[1][0], y4 = m[1][1];
      var den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (Math.abs(den) < 1e-6) return old;
      var e = x1 * y2 - y1 * x2, f = x3 * y4 - y3 * x4, p = [(e * (x3 - x4) - (x1 - x2) * f) / den, (e * (y3 - y4) - (y1 - y2) * f) / den];
      return Math.hypot(p[0] - old[0], p[1] - old[1]) < R * 2.5 ? p : old;
    });
  }
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  function convexHull(p) {
    p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    if (p.length < 3) return p;
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    lo.pop(); up.pop(); return lo.concat(up);
  }
  function polyArea(p) { var a = 0; for (var i = 0; i < p.length; i++) { var j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return Math.abs(a) / 2; }
  function maxQuad(h) {
    var n = h.length, best = -1, r = null;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) for (var c = b + 1; c < n; c++) for (var d = c + 1; d < n; d++) {
      var ar = Math.abs(cross(h[a], h[b], h[c])) + Math.abs(cross(h[a], h[c], h[d]));
      if (ar > best) { best = ar; r = [h[a], h[b], h[c], h[d]]; }
    }
    return r;
  }
  // sắp 4 điểm: trên-trái, trên-phải, dưới-phải, dưới-trái
  function order(p) {
    var cx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, cy = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
    p = p.slice().sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); });
    var s = 0; for (var i = 1; i < 4; i++) if (p[i][0] + p[i][1] < p[s][0] + p[s][1]) s = i;
    return p.slice(s).concat(p.slice(0, s));
  }
  function defaultPts(src) { var mx = src.width * .08, my = src.height * .2; return [[mx, my], [src.width - mx, my], [src.width - mx, src.height - my], [mx, src.height - my]]; }

  /* ---------- 3. xem lại các ảnh đã chụp ---------- */
  // Ảnh sau khi nắn: tự xoay nếu người dùng chưa xoay tay, rồi áp các lần xoay nhanh (quarter)
  function finishFlat(sh, w) {
    if (sh.turn) for (var t = 0; t < sh.turn.k; t++) w = rot90(w);
    else w = uprightFlat(w);
    for (var k = 0; k < (sh.quarter || 0) % 4; k++) w = rot90(w);
    return w;
  }
  function flatOf(sh) { if (sh.pend && !sh.flat) return sh.src; if (!sh.flat) sh.flat = finishFlat(sh, warp(sh.src, sh.pts || fullPts(sh.src))); return sh.flat; }
  // Thu nhỏ ảnh (để xem nhanh và gửi Gemini nhanh hơn)
  function shrink(c, max) {
    var k = Math.min(1, max / Math.max(c.width, c.height)); if (k >= 1) return c;
    var o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k);
    o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o;
  }
  // Xoay thẻ sao cho dòng chữ nằm ngang đúng hướng đọc (chữ dọc trong ảnh chụp ngang thì xoay lại)
  function textScore(c) {
    var s = shrink(c, 160), w = s.width, h = s.height, d = s.getContext('2d').getImageData(0, 0, w, h).data, g = [], i, sum = 0;
    for (i = 0; i < w * h; i++) { var v = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; g.push(v); sum += v; }
    var t = sum / (w * h), rows = [], cols = [], x, y;
    for (y = 0; y < h; y++) rows.push(0); for (x = 0; x < w; x++) cols.push(0);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (g[y * w + x] < t) { rows[y]++; cols[x]++; }
    function vr(a) { var m = 0, v = 0, i2; for (i2 = 0; i2 < a.length; i2++) m += a[i2]; m /= a.length; for (i2 = 0; i2 < a.length; i2++) v += (a[i2] - m) * (a[i2] - m); return v / a.length / (m + 1); }
    return { rows: vr(rows), cols: vr(cols) };
  }
  function rot90(c) {
    var o = document.createElement('canvas'); o.width = c.height; o.height = c.width;
    var g = o.getContext('2d'); g.translate(o.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); return o;
  }
  function uprightFlat(f) {
    if (!f) return f;
    var sc = textScore(f);
    return sc.rows >= sc.cols ? f : rot90(f);
  }
  /* ---------- Tự xếp hai mặt vào một thẻ, không dùng AI ----------
   * Mặc định mỗi ảnh một thẻ (brk = ảnh mở đầu một thẻ). Đọc nhanh số điện thoại và email trên máy:
   * trùng di động hoặc email riêng là cùng một thẻ. Số bàn, email chung (info@…) thì đồng nghiệp cũng in giống nhau,
   * nên chỉ gộp khi hai ảnh liền nhau và không có tên, email, di động trái nhau. */
  var seqN = 0, held = false, late = false, quickP = null, quickQ = Promise.resolve();
  var SHARED = /^(info|sales?|contact|office|admin|hr|support|hello|mail|service|marketing|inquiry|enquiry|company|general)\d*@/;
  function normTel(t) {
    var d = t.replace(/\(0\)/g, '').replace(/\D/g, '').replace(/^00/, '');
    return /^8[14]\d{9,10}$/.test(d) ? '0' + d.slice(2) : d;
  }
  function keysOf(text) {
    var k = { mob: [], tel: [], em: [], shared: [] };
    function add(a, v) { if (a.indexOf(v) < 0) a.push(v); }
    String(text || '').normalize('NFKC').split('\n').forEach(function (ln) {
      (ln.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []).forEach(function (e) {
        e = e.toLowerCase();
        // chữ máy hay đọc lẫn nhau được coi là một: l/i/1, o/0, rn/m
        add(SHARED.test(e) ? k.shared : k.em, e.replace(/rn/g, 'm').replace(/[il]/g, '1').replace(/o/g, '0'));
      });
      var re = /\+?\d[\d ().\-‐‑–]{6,}\d/g, m;
      while ((m = re.exec(ln))) {
        if (/(fax|f\s*[:.]|ファックス|ファクス|tax|mst|税|registration|thuế)[^\d+]*$/i.test(ln.slice(Math.max(0, m.index - 24), m.index))) continue;
        var d = normTel(m[0]);
        if (!/^0\d{8,10}$/.test(d)) continue;
        add(/^0([35789]\d{8}|[789]0\d{8})$/.test(d) ? k.mob : k.tel, d);
      }
    });
    return k;
  }
  function shotKeys(sh) {
    var f = flatOf(sh), q = sh.quickFor === f ? sh.quick : '', t = hasText(sh) ? sh.text : '';
    if (sh.kFor !== f || sh.kLen !== q.length + t.length) { sh.k = keysOf(q + '\n' + t); sh.kFor = f; sh.kLen = q.length + t.length; }
    return sh.k;
  }
  function samePair(a, b) {
    var x = shotKeys(a), y = shotKeys(b);
    if (share(x.mob, y.mob) || share(x.em, y.em)) return true;
    if (Math.abs(a.seq - b.seq) !== 1 || !hasText(a) || !hasText(b)) return false;
    if ((x.mob.length && y.mob.length) || (x.em.length && y.em.length)) return false;
    // mặt sau chỉ có logo hoặc khẩu hiệu: rất ít chữ, không có số nào
    if ((x.mob.length || x.tel.length || x.em.length) && b.seq > a.seq && !/\d{3}|@/.test(b.text) && b.text.replace(/[^\p{L}\p{N}]/gu, '').length < 40) return true;
    var n = parseText(a.text).name, m = parseText(b.text).name;
    if (LG.some(function (l) { return n[l] && m[l] && SH.norm(n[l]) !== SH.norm(m[l]); })) return false;
    return share(x.tel, y.tel) || share(x.shared, y.shared);
  }
  function autoGroup() {
    if (held) { late = true; return false; }
    late = false;
    var gs = shotGroups().map(function (g) { return g.map(function (i) { return shots[i]; }); }), hit = false;
    function man(g) { return g.some(function (x) { return x.man; }); }
    for (var i = 0; i < gs.length; i++) for (var j = i + 1; j < gs.length; j++) {
      if (man(gs[i]) && man(gs[j])) continue;      // người dùng đã tự tách hoặc kéo thì giữ nguyên
      if (!gs[i].some(function (a) { return gs[j].some(function (b) { return a.seq < b.seq ? samePair(a, b) : samePair(b, a); }); })) continue;
      gs[i] = gs[i].concat(gs[j]); gs.splice(j, 1); hit = true; j = i;
    }
    if (!hit) return false;
    shots = [];
    gs.forEach(function (g) { g.forEach(function (x, n) { x.brk = !n; shots.push(x); }); });
    return true;
  }
  // Còn ảnh chưa đủ thông tin để xếp: chưa đọc nhanh xong, hoặc đứng riêng, không có di động/email và chưa đọc đầy đủ
  function unsorted() {
    return shotGroups().reduce(function (n, g) {
      return n + g.filter(function (i) {
        var sh = shots[i]; if (hasText(sh) || sh.man) return false;
        if (sh.quickFor !== flatOf(sh)) return true;
        var k = shotKeys(sh); return shots.length > 1 && g.length < 2 && !k.mob.length && !k.em.length;
      }).length;
    }, 0);
  }
  var sortEnd = 0, sortT = 0;
  // Đồng hồ chờ trong lúc xếp thẻ, tối đa 8 giây; quá thì hiện ảnh và xếp tiếp ngầm
  function sortWait() {
    clearTimeout(sortT);
    var gs = root && root.querySelector('.sc-gs'); if (!gs) return;
    var n = unsorted(), left = sortEnd - Date.now(), w = root.querySelector('.sc-wait');
    if (!n || left <= 0) { if (w) w.remove(); return; }
    if (!w) { w = el('<div class="sc-wait"><div class="sc-spin"></div><b></b></div>'); root.appendChild(w); }
    w.querySelector('b').textContent = T('Đang xếp thẻ… ', 'Sorting cards… ', '名刺を整理中… ') + (shots.length - n) + '/' + shots.length;
    sortT = setTimeout(sortWait, left + 20);
  }
  // Tên khách trên nhãn thẻ: ưu tiên tên chữ Latin, không có thì tiếng Việt rồi tiếng Nhật
  function cardLabel(gi, g) {
    var nm = { en: '', vi: '', ja: '' };
    g.forEach(function (i) {
      var sh = shots[i], full = hasText(sh), t = full ? sh.text : sh.quickFor === sh.flat ? sh.quick : ''; if (!t) return;
      var n = parseText(t).name; LG.forEach(function (l) { if (!nm[l] && n[l] && (full || l === 'en')) nm[l] = n[l]; });
    });
    var v = nm.en || nm.vi || nm.ja;
    if (v && v === v.toUpperCase()) v = v.toLowerCase().replace(/(^|[\s.\-'])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
    return T('Thẻ ', 'Card ', '名刺 ') + (gi + 1) + (v ? ' (' + v + ')' : '');
  }
  function labels() {
    var ls = root ? root.querySelectorAll('.sc-gs .sc-glab') : []; if (!ls.length) return;
    shotGroups().forEach(function (g, gi) { if (ls[gi]) ls[gi].textContent = cardLabel(gi, g); });
  }
  function regroup() {
    if (!shots.length) return;
    if (!autoGroup()) { if (!held) labels(); return sortWait(); }
    chips();
    var sc = root && root.querySelector('.sc-gs') && root.querySelector('.sc-bd'); if (!sc) return;
    var st = sc.scrollTop; sliderFor = null; review(); sc = root.querySelector('.sc-bd'); if (sc) sc.scrollTop = st;
  }
  // Lượt đọc nhanh: chỉ bộ chữ Latin, chạy song song với lượt đọc đầy đủ, đủ để lấy số và email
  function quickWorker() {
    if (!quickP) quickP = loadTess().then(function (Ts) { return Ts.createWorker(['eng'], 1); }).catch(function (e) { quickP = null; throw e; });
    return quickP;
  }
  function quickRead(sh) {
    var f = flatOf(sh);
    quickQ = quickQ.catch(function () { }).then(function () {
      if (shots.indexOf(sh) < 0 || sh.flat !== f || hasText(sh)) return null;
      return quickWorker().then(function (w) {
        return w.recognize(shrink(f, 1600)).then(function (r) {
          if (sh.flat !== f) return;
          // người dùng đã tự xoay thì giữ nguyên ý người dùng
          var first = { f: f, r: r, s: readScore(r) };
          return (sh.quarter || (sh.turn && sh.turn.sure) || first.s >= GOOD_READ ? Promise.resolve(first) : bestTurn(w, sh, f, first)).then(function (b) {
            if (sh.flat !== f) return;
            var turned = b.f !== f;
            if (turned) sh.flat = f = b.f;
            sh.quick = (b.r && b.r.data && b.r.data.text) || ''; sh.quickFor = f; regroup();
            if (turned) redraw();
          });
        });
      });
    }).catch(function () { if (sh.flat === f) { sh.quick = ''; sh.quickFor = f; regroup(); } });
  }
  /* Xoay theo hướng chữ: đọc thử thẻ, đọc ra ít chữ rõ thì thử quay 180°, 90°, 270° và giữ hướng đọc được nhiều chữ rõ nhất.
   * Chữ lộn ngược hay nằm dọc đọc ra độ tin cậy rất thấp nên phân biệt được rõ. */
  var GOOD_READ = 45;
  function readScore(r) {
    var n = 0;
    ((r && r.data && r.data.words) || []).forEach(function (w) {
      var t = String(w.text || '').replace(/[^A-Za-z0-9\u00C0-\u1EF9]/g, '');
      if (w.confidence >= 70 && t.length >= 3) n += t.length;
    });
    return n;
  }
  function bestTurn(w, sh, f, first) {
    var best = first, turns = [2, 1, 3];
    function next() {
      var k = turns.shift();
      if (!k || sh.flat !== f || best.s >= GOOD_READ) return Promise.resolve(best.f !== f && (best.s < 10 || best.s < first.s * 1.5) ? first : best);
      var c = f; for (var i = 0; i < k; i++) c = rot90(c);
      return w.recognize(shrink(c, 1100)).then(function (r) { var s = readScore(r); if (s > best.s) best = { f: c, r: r, s: s }; return next(); });
    }
    return next();
  }
  // Vẽ lại màn xem ảnh (nếu đang mở) sau khi một ảnh được tự xoay
  function redraw() {
    if (held) return;
    var sc = root && root.querySelector('.sc-gs') && root.querySelector('.sc-bd'); if (!sc) return;
    var st = sc.scrollTop; sliderFor = null; review(); sc = root.querySelector('.sc-bd'); if (sc) sc.scrollTop = st;
  }
  function quickStop() { var q = quickP; quickP = null; if (q) quickQ.catch(function () { }).then(function () { return q; }).then(function (w) { return w.terminate(); }).catch(function () { }); }
  // Các nhóm ảnh, mỗi nhóm một thẻ: [[0,1],[2],[3,4]]
  function shotGroups() {
    var out = [], cur = [];
    shots.forEach(function (sh, i) { if (sh.brk && cur.length) { out.push(cur); cur = []; } cur.push(i); });
    if (cur.length) out.push(cur);
    return out;
  }
  var suppressClick = false;
  // Kéo gộp ảnh: giữ ~0,25 s rồi kéo sang một thẻ khác để gộp vào thẻ đó
  function moveShot(x, t) {
    var groups = shotGroups(), tg = groups[t];
    if (!tg || tg.indexOf(x) >= 0) return review();
    var L = Math.max.apply(null, tg), sh = shots[x];
    groups.forEach(function (g) { if (g.indexOf(x) >= 0) g.forEach(function (i) { shots[i].man = true; }); });
    // ảnh đang đứng đầu thẻ: ảnh sau nó thành đầu thẻ mới
    if (sh.brk && x + 1 < shots.length) shots[x + 1].brk = true;
    shots.splice(x, 1);
    var L2 = L > x ? L - 1 : L;
    sh.brk = false;                                  // ảnh được kéo nối vào cuối thẻ đích
    shots.splice(L2 + 1, 0, sh);
    review();
  }
  // Chạm ảnh: xem thành phẩm đã chỉnh góc và màu, phóng to
  function preview(n) {
    var sh = shots[n], f = flatOf(sh);
    if (!f) return corners(n);
    var ov = el('<div class="sc-lightbox"><button class="sc-prev-x" aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button><canvas></canvas><button class="sc-prev-c"><svg viewBox="0 0 24 24" fill="none" stroke="#DA251D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V6a2 2 0 0 1 2-2h3"/><path d="M15 4h3a2 2 0 0 1 2 2v3"/><path d="M20 15v3a2 2 0 0 1-2 2h-3"/><path d="M9 20H6a2 2 0 0 1-2-2v-3"/></svg>' + T('Chỉnh 4 góc', 'Edit corners', '四隅を調整') + '</button></div>');
    document.body.appendChild(ov);
    var c = ov.querySelector('canvas'), e = pretty(shrink(f, 1000), sh);
    c.width = e.width; c.height = e.height; c.getContext('2d').drawImage(e, 0, 0);
    ov.querySelector('.sc-prev-c').onclick = function () { ov.remove(); corners(n); };
    ov.querySelector('.sc-prev-x').onclick = function () { ov.remove(); };
    ov.onclick = function (ev) { if (ev.target === ov) ov.remove(); };
  }
  // Kéo ảnh vào ô "Tách thành thẻ mới" (chỉ hiện lúc đang kéo): ảnh thành một thẻ riêng, đứng ngay sau thẻ cũ
  function splitShot(x) {
    var g = shotGroups().filter(function (q) { return q.indexOf(x) >= 0; })[0], sh = shots[x], L = g[g.length - 1];
    g.forEach(function (i) { shots[i].man = true; });
    if (sh.brk && g.length > 1) shots[x + 1].brk = true;
    shots.splice(x, 1); sh.brk = true; shots.splice(L, 0, sh);
    review();
  }
  function startDrag(e, n, cellEl) {
    var sx = e.clientX, sy = e.clientY, drag = false, ghost = null, over = null, timer = null, nw = null;
    function tm(ev) { if (drag) ev.preventDefault(); }
    held = true;
    function cleanup() {
      clearTimeout(timer); held = false; if (late) setTimeout(regroup, 0);
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      document.removeEventListener('touchmove', tm);
    }
    function mv(ev) {
      if (!drag) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) cleanup(); return; }
      ev.preventDefault();
      ghost.style.left = (ev.clientX - 45) + 'px'; ghost.style.top = (ev.clientY - 30) + 'px';
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      var g = el && el.closest ? el.closest('.sc-grp,.sc-new') : null;
      if (over && over !== g) over.classList.remove('sc-drop');
      if (g) g.classList.add('sc-drop');
      over = g;
    }
    function up() {
      var was = drag, target = over;
      cleanup();
      if (!was) return;
      suppressClick = true; setTimeout(function () { suppressClick = false; }, 400);
      if (ghost) ghost.remove();
      cellEl.classList.remove('sc-src');
      if (over) over.classList.remove('sc-drop');
      if (nw) nw.remove();
      if (target && target === nw) splitShot(n); else if (target && target.dataset.gi !== undefined) moveShot(n, +target.dataset.gi); else review();
    }
    timer = setTimeout(function () {
      drag = true;
      cellEl.classList.add('sc-src');
      var cv = cellEl.querySelector('canvas'), c2 = document.createElement('canvas');
      c2.width = cv.width; c2.height = cv.height; c2.getContext('2d').drawImage(cv, 0, 0);
      ghost = document.createElement('div'); ghost.className = 'sc-ghost-drag'; ghost.appendChild(c2);
      document.body.appendChild(ghost);
      if (cellEl.closest('.sc-grp').classList.contains('wide')) {
        nw = el('<div class="sc-new">＋ ' + T('Tách thành thẻ mới', 'Split into a new card', '別の名刺に分ける') + '</div>'); root.appendChild(nw);
      }
    }, 250);
    document.addEventListener('pointermove', mv, { passive: false });
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    document.addEventListener('touchmove', tm, { passive: false });
  }
  var sliderFor = null;
  var ENH_STEP = function (k) { return k === 0 ? { c: 0, b: 0, s: 0 } : { c: 12 * Math.pow(2, k), b: 8 * Math.pow(1.2, k), s: 0 }; };
  function sliderHtml(sh) {
    var rows = [['c', T('Tương phản', 'Contrast', 'コントラスト')], ['b', T('Độ sáng', 'Brightness', '明るさ')], ['s', T('Màu', 'Color', '彩度')]];
    return '<div class="sc-sl">' + rows.map(function (x) {
      return '<label><span>' + x[1] + '</span><input type="range" min="-40" max="60" step="1" data-sl="' + x[0] + '" value="' + Math.round(sh.adj[x[0]] || 0) + '"></label>';
    }).join('') + '</div>';
  }
  function review() {
    if (!shots.length) return start();
    var cell = function (sh, n) {
      return '<div class="sc-cell" data-n="' + n + '"><div class="sc-img"><canvas></canvas><span class="sc-no">#' + (n + 1) + '</span>' +
        '<span class="sc-auto' + (sh.auto ? '' : ' man') + '">' + (sh.auto ? 'Auto' : 'Manual') + '</span>' + (sliderFor === n ? sliderHtml(sh) : '') + '</div>' +
        '<div class="sc-tools">' + '<button class="sc-t sc-rot" data-rot="' + n + '" aria-label="' + T('Xoay', 'Rotate', '回転') + '"><svg viewBox="0 0 24 24"><defs><linearGradient id="gA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF9A85"/><stop offset="1" stop-color="#D8281E"/></linearGradient></defs><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none" stroke="#7A7A7A" stroke-width="3.6" stroke-linecap="round" transform="translate(.4 .6)" opacity=".5"/><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none" stroke="url(#gA)" stroke-width="3.2" stroke-linecap="round"/><polyline points="20.6 3.5 20.6 7.6 16.5 7.6" fill="none" stroke="#C81E16" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '<button class="sc-t' + (sh.enh ? ' on' : '') + '" data-enh="' + n + '" aria-label="' + T('Làm đẹp ảnh', 'Enhance photo', '画像を補正') + '"><svg viewBox="0 0 24 24"><defs><linearGradient id="gS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE4FF"/><stop offset="1" stop-color="#6EC1FF"/></linearGradient><linearGradient id="gG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE27A"/><stop offset="1" stop-color="#FF9F0A"/></linearGradient></defs><rect x="2.5" y="5" width="17" height="14" rx="2.4" fill="url(#gS)" stroke="#2B7DE9" stroke-width="1.4"/><circle cx="8" cy="10" r="1.7" fill="#fff"/><path d="M3.5 17.5l4.6-4.6 3.4 3.4 2.6-2.6 5 5" fill="none" stroke="#2B7DE9" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M19.2 0.5L20.6 4.6L24.4 6L20.6 7.4L19.2 11.5L17.8 7.4L14 6L17.8 4.6Z" fill="url(#gG)" stroke="#E08600" stroke-width=".6" stroke-linejoin="round"/></svg></button>' +
        '<button class="sc-t" data-del="' + n + '" aria-label="' + T('Xóa ảnh', 'Delete photo', '写真を削除') + '"><svg viewBox="0 0 24 24"><defs><linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF6B57"/><stop offset="1" stop-color="#DA251D"/></linearGradient></defs><circle cx="12.5" cy="12.8" r="9" fill="#8E120C"/><circle cx="12" cy="12" r="9" fill="url(#gR)"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg></button></div></div>';
    };
    page((SH.noCam ? T('Ảnh danh thiếp', 'Card photos', '名刺画像') : T('Ảnh đã chụp', 'Photos', '撮影した写真')) + ' (' + shots.length + ')',
      '<div class="sc-gs">' + shotGroups().map(function (g, gi) {
        return '<div class="sc-grp' + (g.length > 1 ? ' wide' : '') + '" data-gi="' + gi + '"><div class="sc-glab" data-c="' + T(g.length + ' ảnh', g.length + (g.length > 1 ? ' photos' : ' photo'), g.length + '枚') + '">' + esc(cardLabel(gi, g)) + '</div><div class="sc-grid">' + g.map(function (i) { return cell(shots[i], i); }).join('') + '</div></div>';
      }).join('') + '</div>' +
      '<div class="sc-bar2"><button class="sc-b2 sec" data-a="more">＋ ' + (SH.noCam ? T('Thêm ảnh', 'Add photos', '画像を追加') : T('Chụp thêm', 'Add more', '追加撮影')) + '</button><button class="sc-b2 pri" data-a="read">' + T('Tạo danh thiếp', 'Create card', '名刺を作成') + '</button></div>',
      '', function () { close(); });
    root.querySelectorAll('.sc-cell').forEach(function (cellEl) {
      var n = +cellEl.dataset.n, sh = shots[n], t = cellEl.querySelector('canvas'), f = flatOf(sh);
      if (f) {
        var sm = shrink(f, 360), e = pretty(sm, sh);
        t.width = e.width; t.height = e.height; t.getContext('2d').drawImage(e, 0, 0);
      }
      var imgEl = cellEl.querySelector('.sc-img');
      imgEl.onclick = function () { if (suppressClick) return; preview(n); };
      var autoEl = cellEl.querySelector('.sc-auto');
      autoEl.onclick = function (ev) { ev.stopPropagation(); if (suppressClick) return; corners(n); };
      imgEl.addEventListener('pointerdown', function (e) { startDrag(e, n, cellEl); });
    });
    root.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var n = +b.dataset.del; if (shots[n].brk && shots[n + 1]) shots[n + 1].brk = true; shots.splice(n, 1); review(); }; });
    /* Vẽ lại danh sách nhưng giữ nút vừa bấm đúng chỗ cũ trên màn hình (ảnh đổi chiều cao thì không bị trượt) */
    function keepPos(sel, fn) {
      var sc = root.querySelector('.sc-bd'), btn = root.querySelector(sel);
      var st = sc ? sc.scrollTop : 0, top = btn ? btn.getBoundingClientRect().top : 0;
      fn(); review();
      var sc2 = root.querySelector('.sc-bd'), b2 = root.querySelector(sel);
      if (sc2) { sc2.scrollTop = st; if (b2) sc2.scrollTop += b2.getBoundingClientRect().top - top; }
    }
    root.querySelectorAll('[data-rot]').forEach(function (b) { b.onclick = function () { keepPos('[data-rot="' + b.dataset.rot + '"]', function () { var sh = shots[+b.dataset.rot]; sh.quarter = ((sh.quarter || 0) + 1) % 4; sh.flat = null; ocrShot(sh); }); }; });
    root.querySelectorAll('[data-enh]').forEach(function (b) {
      var timer = null, long = false;
      b.onpointerdown = function () { long = false; timer = setTimeout(function () { long = true; sliderFor = +b.dataset.enh; keepPos('[data-enh="' + b.dataset.enh + '"]', function () {}); }, 450); };
      b.onpointerup = b.onpointerleave = b.onpointercancel = function () { clearTimeout(timer); };
      b.onclick = function () {
        if (long) { long = false; return; }
        keepPos('[data-enh="' + b.dataset.enh + '"]', function () {
          var sh = shots[+b.dataset.enh], k = ((sh.beau || 0) + 1) % 3;
          sh.beau = k; sh.enh = k > 0; sh.adj = ENH_STEP(0);
        });
      };
    });
    root.querySelectorAll('.sc-sl').forEach(function (box) {
      box.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      box.addEventListener('click', function (e) { e.stopPropagation(); });
      var cellEl = box.closest('.sc-cell'), n = +cellEl.dataset.n, sh = shots[n];
      box.querySelectorAll('input[data-sl]').forEach(function (r) {
        r.oninput = function () {
          sh.adj[r.dataset.sl] = +r.value; sh.enh = true;
          var f = flatOf(sh); if (!f) return;
          var t = cellEl.querySelector('canvas'), e = pretty(shrink(f, 360), sh);
          t.width = e.width; t.height = e.height; t.getContext('2d').drawImage(e, 0, 0);
        };
      });
    });
    root.querySelector('.sc-bd').addEventListener('pointerdown', function (e) {
      if (sliderFor == null || e.target.closest('.sc-sl') || e.target.closest('[data-enh]')) return;
      sliderFor = null; var o = root.querySelector('.sc-sl'); if (o) o.remove();
    });
    root.querySelector('[data-a=more]').onclick = camera;
    root.querySelector('[data-a=read]').onclick = read;
    background(); sortWait();
  }

  /* ---------- 4. chỉnh 4 góc ---------- */
  function corners(n) {
    var S = shots[n], src = S.src;
    var pts = (S.pts || defaultPts(src)).map(function (p) { return p.slice(); });
    var IC = {
      done: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
      rot: '<svg viewBox="0 0 24 24" fill="none" stroke="#DA251D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/></svg>',
      full: '<svg viewBox="0 0 24 24" fill="none" stroke="#DA251D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/></svg>',
      auto: '<svg viewBox="0 0 24 24" fill="none" stroke="#DA251D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V6a2 2 0 0 1 2-2h3"/><path d="M15 4h3a2 2 0 0 1 2 2v3"/><path d="M20 15v3a2 2 0 0 1-2 2h-3"/><path d="M9 20H6a2 2 0 0 1-2-2v-3"/><circle cx="12" cy="12" r="2.2"/></svg>',
      adj: '<svg viewBox="0 0 24 24" fill="none" stroke="#DA251D" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h9M18 6h2"/><circle cx="15.5" cy="6" r="2"/><path d="M4 12h3M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h10M18 18h2"/><circle cx="16" cy="18" r="2"/></svg>'
    };
    var bt = function (a, label, pri) { return '<button class="sc-b' + (pri ? ' pri' : '') + '" data-a="' + a + '"><span class="sc-ic">' + IC[a] + '</span><span class="sc-lb">' + label + '</span></button>'; };
    var foot = '<div class="sc-bar">' + bt('adj', T('Chỉnh ảnh', 'Adjust', '調整')) + bt('done', T('Xong', 'Done', '完了'), true) + '</div>';
    page(T('Kéo 4 góc cho khớp thẻ', 'Drag the 4 corners', '四隅を合わせる'),
      '<div class="sc-stage"><canvas class="sc-src"></canvas><canvas class="sc-ovl"></canvas>' + [0, 1, 2, 3].map(function (m) { return '<i class="sc-h" data-n="' + m + '"></i>'; }).join('') + '<canvas class="sc-loupe" width="220" height="220" hidden></canvas></div>',
      foot,
      review, 'dark');
    var stage = root.querySelector('.sc-stage'), cv = root.querySelector('.sc-src'), ov = root.querySelector('.sc-ovl'), hs = root.querySelectorAll('.sc-h'), loupe = root.querySelector('.sc-loupe');
    var SW, SHh, k, w, h, ox, oy, og = ov.getContext('2d');
    cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
    function lay() {
      var dpr = window.devicePixelRatio || 1;
      SW = stage.clientWidth; SHh = stage.clientHeight;
      k = Math.min((SW - 36) / src.width, (SHh - 36) / src.height);
      w = src.width * k; h = src.height * k; ox = (SW - w) / 2; oy = (SHh - h) / 2;
      cv.style.cssText = 'left:' + ox + 'px;top:' + oy + 'px;width:' + w + 'px;height:' + h + 'px';
      ov.width = Math.round(SW * dpr); ov.height = Math.round(SHh * dpr); ov.style.width = SW + 'px'; ov.style.height = SHh + 'px';
      og.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    function draw() {
      og.clearRect(0, 0, SW, SHh);
      og.beginPath(); og.rect(ox, oy, w, h);
      pts.forEach(function (p, m) { var x = ox + p[0] * k, y = oy + p[1] * k; if (m) og.lineTo(x, y); else og.moveTo(x, y); });
      og.closePath(); og.fillStyle = 'rgba(0,0,0,.45)'; og.fill('evenodd');
      og.beginPath(); pts.forEach(function (p, m) { var x = ox + p[0] * k, y = oy + p[1] * k; if (m) og.lineTo(x, y); else og.moveTo(x, y); });
      og.closePath(); og.lineWidth = 3; og.strokeStyle = '#FFD54F'; og.stroke();
      hs.forEach(function (d, m) { d.style.left = (ox + pts[m][0] * k) + 'px'; d.style.top = (oy + pts[m][1] * k) + 'px'; });
    }
    lay(); relay = lay;
    hs.forEach(function (d) {
      var m = +d.dataset.n;
      d.addEventListener('pointerdown', function (e) {
        e.preventDefault(); try { d.setPointerCapture(e.pointerId); } catch (er) { } loupe.hidden = false;
        var sx = e.clientX, sy = e.clientY, p0 = pts[m].slice();
        function mv(ev) {
          var x = Math.max(0, Math.min(src.width, p0[0] + (ev.clientX - sx) / k)), y = Math.max(0, Math.min(src.height, p0[1] + (ev.clientY - sy) / k));
          pts[m] = [x, y]; draw();
          var g = loupe.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 220, 220);
          g.drawImage(src, x - 40 / k, y - 40 / k, 80 / k, 80 / k, 0, 0, 220, 220);
          g.strokeStyle = '#FFD54F'; g.lineWidth = 3; g.beginPath(); g.moveTo(110, 70); g.lineTo(110, 150); g.moveTo(70, 110); g.lineTo(150, 110); g.stroke();
          loupe.classList.toggle('r', m === 0 || m === 3);
        }
        function up() { loupe.hidden = true; d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up); }
        d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
        mv(e);
      });
    });
    function commit(next) {
      var f = warp(src, pts);
      if (!f) return SH.toast(T('4 góc chưa hợp lệ, kéo lại giúp', 'Invalid corners, please adjust', '四隅を調整してください'));
      S.pend = null; S.pts = pts; S.auto = false; S.flat = finishFlat(S, f); next();
    }
    root.querySelector('[data-a=done]').onclick = function () { commit(review); };
    root.querySelector('[data-a=adj]').onclick = function () { commit(function () { adjust(n); }); };
  }

  /* Nắn phối cảnh: tìm ma trận đưa hình chữ nhật đích về tứ giác trên ảnh gốc rồi nội suy từng điểm */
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
  function warp(src, p) {
    var d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var W = (d(p[0], p[1]) + d(p[3], p[2])) / 2, H = (d(p[0], p[3]) + d(p[1], p[2])) / 2;
    if (W < 40 || H < 40) return null;
    var k = Math.min(1, 1300 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    var dst = [[0, 0], [W, 0], [W, H], [0, H]], A = [], B = [];
    for (var i = 0; i < 4; i++) {
      var x = dst[i][0], y = dst[i][1], X = p[i][0], Y = p[i][1];
      A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); B.push(X);
      A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); B.push(Y);
    }
    var h = solve(A, B); if (!h) return null;
    var sw = src.width, sh = src.height, s = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    var out = document.createElement('canvas'); out.width = W; out.height = H;
    var g = out.getContext('2d'), im = g.createImageData(W, H), o = im.data, q = 0;
    for (var v = 0; v < H; v++) for (var u = 0; u < W; u++, q += 4) {
      var z = h[6] * u + h[7] * v + 1, fx = (h[0] * u + h[1] * v + h[2]) / z, fy = (h[3] * u + h[4] * v + h[5]) / z;
      fx = fx < 0 ? 0 : fx > sw - 1.001 ? sw - 1.001 : fx; fy = fy < 0 ? 0 : fy > sh - 1.001 ? sh - 1.001 : fy;
      var x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, a = (y0 * sw + x0) * 4, b2 = a + sw * 4;
      for (var c = 0; c < 3; c++) o[q + c] = (s[a + c] * (1 - ax) + s[a + 4 + c] * ax) * (1 - ay) + (s[b2 + c] * (1 - ax) + s[b2 + 4 + c] * ax) * ay;
      o[q + 3] = 255;
    }
    g.putImageData(im, 0, 0); return out;
  }
  // Áp tương phản / sáng / màu trực tiếp lên điểm ảnh (Safari không hỗ trợ ctx.filter)
  function enhance(flat, adj) {
    var c = document.createElement('canvas'); c.width = flat.width; c.height = flat.height;
    var g = c.getContext('2d'); g.drawImage(flat, 0, 0);
    if (!adj || (!adj.c && !adj.b && !adj.s)) return c;
    var im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    var ct = 1 + adj.c / 100, br = 1 + adj.b / 100, sa = 1 + adj.s / 100;
    for (var i = 0; i < d.length; i += 4) {
      var r = (d[i] * br - 128) * ct + 128, gg = (d[i + 1] * br - 128) * ct + 128, b = (d[i + 2] * br - 128) * ct + 128;
      var l = .2126 * r + .7152 * gg + .0722 * b;
      d[i] = l + (r - l) * sa; d[i + 1] = l + (gg - l) * sa; d[i + 2] = l + (b - l) * sa;
    }
    g.putImageData(im, 0, 0); return c;
  }

  /* Làm đẹp như bản quét tài liệu (dùng chung beautify của doc/doc.js). beau: 1 tự động (mặc định), 2 nét hơn, 0 ảnh gốc.
   * Thẻ nền tối hoặc nền màu đậm: làm đẹp kiểu giấy trắng sẽ làm bạc màu, nên giữ nguyên (mức 2 chỉ tăng nhẹ tương phản). */
  function paleCard(c) {
    var t = document.createElement('canvas'); t.width = 48; t.height = 32;
    var g = t.getContext('2d'); g.drawImage(c, 0, 0, 48, 32);
    var d = g.getImageData(0, 0, 48, 32).data, light = 0;
    for (var i = 0; i < d.length; i += 4) { var mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx > 130 && mx - mn < 60) light++; }
    return light > 48 * 32 * 0.6;
  }
  function pretty(c, sh, keep) {
    var lv = sh.beau || 0, x = SH.docscan && SH.docscan._in;
    if (!lv) return enhance(c, sh.adj);
    if (keep && sh.bz && sh.bz.src === c && sh.bz.lv === lv) return enhance(sh.bz.out, sh.adj);
    var out = c;
    try {
      if (x && paleCard(c)) out = x.beautify(c, 'auto', 0, { sharp: lv === 2 ? 1 : 0.5, card: true });
      else if (lv === 2) out = enhance(c, ENH_STEP(1));
    } catch (e) { out = c; }
    if (keep) sh.bz = { src: c, lv: lv, out: out };
    return enhance(out, sh.adj);
  }

  /* ---------- 5. chỉnh màu một ảnh ---------- */
  function adjust(n) {
    var S = shots[n];
    var sl = [['c', '◐', T('Tương phản', 'Contrast', 'コントラスト')], ['b', '☀️', T('Phơi sáng', 'Brightness', '明るさ')], ['s', '🎨', T('Màu sắc', 'Color', '彩度')]];
    page(T('Chỉnh ảnh', 'Adjust', '画像調整'),
      '<div class="sc-prev"></div>' +
      '<div class="sc-sl">' + sl.map(function (x) { return '<label><span>' + x[1] + ' ' + x[2] + '</span><input type="range" min="-40" max="60" data-k="' + x[0] + '" value="' + S.adj[x[0]] + '"></label>'; }).join('') + '</div>',
      '<button class="btnp" data-a="next">✓ ' + T('Xong', 'Done', '完了') + '</button>',
      function () { corners(n); });
    var prev = root.querySelector('.sc-prev'), cv = document.createElement('canvas');
    cv.width = S.flat.width; cv.height = S.flat.height; cv.getContext('2d').drawImage(S.flat, 0, 0); prev.appendChild(cv);
    function css() { var a = S.adj; cv.style.filter = 'brightness(' + (1 + a.b / 100) + ') contrast(' + (1 + a.c / 100) + ') saturate(' + (1 + a.s / 100) + ')'; }
    css();
    root.querySelectorAll('input[type=range]').forEach(function (r) { r.oninput = function () { S.adj[r.dataset.k] = +r.value; css(); }; });
    root.querySelector('[data-a=next]').onclick = review;
  }

  /* ---------- 6. đọc chữ: Gemini (tự thử lại khi quá tải), lỗi thì đọc bằng máy ---------- */
  function toBlob(c) { return new Promise(function (res) { c.toBlob(res, 'image/jpeg', .86); }); }
  var FIELDS = '{"lines":["every printed text line, verbatim"],"name":{"en":"","ja":"","vi":""},"kana":"","title":{"en":"","ja":"","vi":""},"cert":{"en":"","ja":"","vi":""},"company":{"en":"","ja":"","vi":""},' +
    '"addresses":[{"label":"","en":"","ja":"","vi":"","tel":""}],"phones":[""],"emails":[""],"tax":"","website":""}';
  var RULES = 'Rules: put each text exactly as printed into the field of its own language (Japanese into ja, Vietnamese with diacritics into vi, English or romanized into en). ' +
    'First fill lines with every line of text exactly as printed, in its original script; then fill the other fields using ONLY text that is in lines. ' +
    'NEVER translate or transliterate, and never copy the same text into two languages; leave a language empty ("") if the card does not print it. A card printed only in Japanese has empty en fields. One entry per distinct office in addresses, label = office name if printed (e.g. head office, Hanoi office). ' +
    'A card may be printed on two sides in different languages (for example Japanese on the front and Vietnamese or English on the back): fill EVERY language that is printed on ANY photo of the card, each from the side where it is printed. A name, title or company printed in katakana (also the name of a non-Japanese person, e.g. チャン カン リー) goes into the ja field, even when the Vietnamese or English spelling is printed on the other side. ' +
    'kana = the katakana reading of the Japanese name, family name first. Use the printed furigana if there is one; otherwise, if the card also prints the name in romaji, derive the reading from the kanji together with that romaji, restoring long vowels (佐藤 + Sato = サトウ, 松村 + Matsumura = マツムラ). Leave it empty when neither is printed. ' +
    'title = the block with the person\'s department(s) and job position in the company (e.g. Director, 営業本部 / 営業部 / 部長, Giám đốc). Keep EVERY printed line of that block, from top to bottom in the printed order, separated by \\n; never reorder the lines, never merge them into one line. cert = professional licences, qualifications and academic degrees (e.g. First-Class Architect, 一級建築士, 技術士, PMP, MBA, Ph.D.); never put these in title, even when they are printed closer to the name than the position. ' +
    'In addresses, tel = the landline printed with that office; do not repeat it in phones. Mobile number first in phones; do not include fax. tax = tax code if printed. website = web address if printed.';
  // Quy tắc cho AI (xem channel_private/ai-reading-rules.md): AI chỉ CHÉP chữ in trên ảnh, không gán ô, không dịch, không sửa.
  // Mọi việc còn lại (tách tên, chức danh, văn phòng, số, email, ghép dòng, ngôn ngữ) do thuật toán của app làm.
  function prompt(n) {
    return 'You get ' + n + ' photo(s) of business cards, numbered 1 to ' + n + '. Your ONLY job is to copy the printed text. ' +
      'Return ONLY this JSON, one entry per photo in order: {"photos":[{"n":1,"lines":["line 1 exactly as printed","line 2 exactly as printed"]}]}. ' +
      'Rules: (1) each item of lines is one printed line, copied character for character in its original script, with its original spelling and accents; ' +
      '(2) never translate, transliterate, romanize, correct, add or remove accents, reorder, merge or split lines; ' +
      '(3) do not decide which field any text belongs to: no names, titles, companies, addresses, phones, emails, tax codes, labels; ' +
      '(4) if a Japanese or Chinese character is hard to read, write your best reading of that character only; ' +
      '(5) if blocks of text are printed side by side, copy the left block from top to bottom first, then the block to its right; a line never runs across two blocks; a label and the value on the same row (Tel : +84 ...) are one line; ' +
      '(6) do not invent text that is not visible; (7) output nothing except the JSON.';
  }
  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  // Mã quốc gia của danh thiếp theo địa chỉ: Trung Quốc 86, Hàn Quốc 82, Đức 49, Nhật 81, Việt Nam 84
  var COUNTRY = [
    ['86', /china|中国|prc\b|beijing|shanghai|shenzhen|guangzhou|hangzhou|nanjing|chengdu|wuhan|tianjin|北京|上海|深圳|广州|杭州|南京|成都|武汉|天津|trung quốc/i],
    ['82', /korea|hàn quốc|대한민국|seoul|busan|incheon|서울|부산|인천|한국/i],
    ['49', /germany|deutschland|(?:nước|chlb) đức|,\s*đức\s*$|berlin|munich|münchen|hamburg|frankfurt|düsseldorf|stuttgart|köln|cologne/i],
    ['81', /japan|日本|tokyo|osaka|kyoto|yokohama|nagoya|[都道府県市区町村]/i],
    ['84', /vietnam|viet nam|việt nam|hanoi|hà nội|ho chi minh|hồ chí minh|da nang|đà nẵng|hcm|tp\.?\s?hcm|quận|phường|tỉnh|thành phố/i]
  ];
  function countryOf(addrs) {
    for (var i = 0; i < (addrs || []).length; i++) {
      var a = addrs[i] || {}, s = [a.ja, a.en, a.vi].join(' '), k;
      for (k = 0; k < COUNTRY.length; k++) if (COUNTRY[k][1].test(s)) return COUNTRY[k][0];
      if (JA.test(a.ja || '')) return '81';
      if (str(a.vi)) return '84';
    }
    return '';
  }
  // Số điện thoại: có mã thì giữ (+86, 0086, 86…); không có mã thì thêm mã của quốc gia trên địa chỉ thẻ.
  // Số trong nước luôn bắt đầu bằng 0 (hoặc không có số 0 đầu với Trung Quốc), nên "81/82/84/86/49" đứng đầu là mã quốc gia.
  // Ba ô số: Nhật (+81), Việt Nam (+84), Khác (mã + số). Số không có mã trong ô Nhật/Việt lấy mã của ô đó.
  function phoneWith(code, s) {
    s = str(s); if (!s || /^\+/.test(s)) return s;
    if (/^00\d/.test(s)) return '+' + s.slice(2).trim();
    return '+' + code + ' ' + s.replace(/^\(?0\)?[\s.-]*/, '');
  }
  // Tách danh sách số thành 3 ô cố định; số thừa (nếu có) nằm sau, giữ nguyên
  function phoneSlots(c) {
    var P = { jp: '', vn: '', oc: '', on: '' }, rest = [];
    (c.phones || []).forEach(function (p) {
      var s = str(p);
      if (/^\+81/.test(s) && !P.jp) P.jp = s;
      else if (/^\+84/.test(s) && !P.vn) P.vn = s;
      else if (/^\+\d/.test(s) && !P.oc) { var m = s.match(/^\+(\d{1,3})\s*(.*)$/); P.oc = m[1]; P.on = m[2]; }
      else if (s) rest.push(s);
    });
    c.phones = [P.jp, P.vn, P.oc ? '+' + P.oc + ' ' + P.on : (P.on || '')].concat(rest);
    return P;
  }
  // Chữ tiếng Việt (có dấu) nằm ở ô EN thì chuyển sang ô VI khi ô VI còn trống
  function fixVi(c) {
    ['name', 'title', 'company'].forEach(function (k) { var o = c[k]; if (o && o.en && VI.test(o.en) && !o.vi) { o.vi = o.en; o.en = ''; } });
    (c.addresses || []).forEach(function (a) { if (a && a.en && !a.vi && latLang(a.en) === 'vi') { a.vi = a.en; a.en = ''; } });
  }
  // Số văn phòng (024/028, +84 24, +84 28, 8424, 8428) chuyển vào ô tel của địa chỉ tương ứng
  function moveOffice(c) {
    if (!Array.isArray(c.phones) || !Array.isArray(c.addresses)) return;
    var hasJa = c.addresses.some(function (a) { return a && a.ja; });
    c.phones = c.phones.filter(function (s) {
      var d = String(s || '').replace(/\D/g, ''), r;
      if (/^84(24|28)/.test(d)) r = d.slice(2, 4);
      else if (!hasJa && /^0(24|28)/.test(d)) r = d.slice(1, 3);
      else return true;
      var want = r === '24' ? /ha ?noi|hà ?nội/i : /hcm|ho ?chi ?minh|hồ ?chí ?minh|sai ?gon|sài ?gòn|tp\.? ?hcm/i;
      var txt = function (x) { return [x.label, x.en, x.vi, x.ja].join(' '); };
      var a = c.addresses.filter(function (x) { return x && want.test(txt(x)); })[0] || c.addresses.filter(function (x) { return x && !x.tel; })[0];
      if (c.addresses.some(function (x) { return x && x.tel && digits(x.tel) === digits(d); })) return false; // đã nằm ở một văn phòng
      if (!a || a.tel) return true;
      a.tel = fmtTel(s, '84');
      return false;
    });
  }
  // Số văn phòng: thống nhất cách viết "+84 24 3525 1540"; số khác giữ nguyên, chỉ thêm mã quốc gia khi thiếu
  function fmtTel(s, code) {
    s = str(s); var d = s.replace(/\D/g, '').replace(/^840/, '84'), m = d.match(/^(?:84|0)(24|28)(\d{4})(\d{4})$/);
    if (/[^\d\s+().-]/.test(s)) return s;
    if (m && (code === '84' || /^84/.test(d))) return '+84 ' + m[1] + ' ' + m[2] + ' ' + m[3];
    if (/^(81|82|84|86|49)\d{9,}$/.test(d) && !/^\+/.test(s)) return '+' + s;
    return code && /^\(?0/.test(s) ? phoneWith(code, s) : s;
  }
  // Hai số viết liền nhau ("090 943 1110 - 090 261 1100") thì tách ra: số mới bắt đầu bằng 0 hoặc + sau khi số trước đã đủ 9 chữ số
  function splitNums(x) {
    var parts = String(x || '').split(/(\s*[\/;|,、・]\s*|\s*[-–—]\s*|\s+)/), out = [], cur = '', n = 0;
    for (var i = 0; i < parts.length; i += 2) {
      var t = parts[i], sep = i ? parts[i - 1] : '';
      if (!t) continue;
      if (n >= 9 && (/[\/;|,、・]/.test(sep) || /^\(?(\+|0)/.test(t)) && t.replace(/\D/g, '').length + (parts.slice(i + 1).join('').replace(/\D/g, '').length) >= 8) { out.push(cur); cur = ''; n = 0; sep = ''; }
      cur += (cur ? sep : '') + t; n += t.replace(/\D/g, '').length;
    }
    if (cur) out.push(cur);
    return out;
  }
  function applyPhones(c) {
    if (Array.isArray(c.phones)) c.phones = c.phones.reduce(function (a, p) { var s = fixCc(str(p)); return a.concat(s && !/^\+/.test(s) ? splitNums(s) : [s || p]); }, []);
    fixLang(c); fixVi(c);
    (c.addresses || []).forEach(function (a) { if (a && a.tel) a.tel = fmtTel(fixCc(a.tel), countryOf([a]) || countryOf(c.addresses)); });
    if (!Array.isArray(c.phones)) return c;
    var code = countryOf(c.addresses);
    c.phones = c.phones.map(function (p) {
      var s = str(p);
      if (!s || /^\+/.test(s)) return s;
      if (!/\d/.test(s)) return s;
      if (/^\d/.test(s) && /^(81|82|84|86|49)\D?\d/.test(s)) return '+' + s;
      if (/^00\d/.test(s)) return phoneWith('', s);
      return code ? phoneWith(code, s) : s;
    });
    moveOffice(c);
    return c;
  }

  /* Chức danh và chứng chỉ là hai thứ khác nhau: "First-Class Architect 一級建築士" là chứng chỉ, "Director" mới là chức danh.
     splitCert chuyển chứng chỉ, học vị ra khỏi title; dùng cho cả kết quả AI lẫn kết quả đọc trên máy. */
  var LIC = /(?:(?:1st|2nd|first|second)[- ]?class\s+(?:(?:registered|licensed|qualified|kenchikushi)\s+)*(?:architect|kenchikushi|(?:[a-z]+\s+){0,3}engineer)(?:'s licen[sc]e)?|(?:構造設計|設備設計)?[一二12１２]級\s?建築士|木造建築士|[一二12１２]級\s?[\u3400-\u9fff]{1,8}施工管理技士|第[一二三]種\s?電気(?:主任技術者|工事士))/i;
  var CERT = /^(?:(?:registered|licensed|certified|chartered|professional)\s+(?:professional\s+)?(?:architect|engineer|accountant|surveyor)s?|certified\s.+|p\.?\s?eng?\.?|pmp|mba|ph\.?\s?d\.?|cpa|cfa|acca|[mf]rics|leed\b.*|(?:b|m)\.?(?:sc|eng|arch)\.?|技術士.*|監理技術者|電気(?:主任技術者|工事士)|エネルギー管理士|宅地建物取引士|中小企業診断士|.{0,6}(?:博士|修士)(?:\s?[(（].*[)）])?|(?:chứng chỉ|thạc sĩ|tiến sĩ|kiến trúc sư hạng|kỹ sư hạng)(?:\s.*)?)$/i;
  var PROF = /^(?:弁護士|税理士|公認会計士|弁理士|社会保険労務士|行政書士|司法書士)$/; // vừa là chứng chỉ vừa là nghề: chỉ tách khi thẻ còn chức danh khác
  function splitCert(c) {
    c.cert = ml(c.cert);
    var P = {}, other = false;
    LG.forEach(function (l) {
      P[l] = [];
      str(c.title && c.title[l]).split('\n').forEach(function (raw, n) {
        raw.replace(new RegExp(LIC.source, 'gi'), ' / $& / ').split(/\s*[/／,、，・·|;]\s*/).forEach(function (v) {
          v = v.trim(); if (v) P[l].push({ v: v, n: n, raw: raw.trim(), k: LIC.test(v) || CERT.test(v) ? 2 : PROF.test(v) ? 1 : 0 });
        });
      });
      if (P[l].some(function (x) { return !x.k; })) other = true;
    });
    LG.forEach(function (l) {
      var out = P[l].filter(function (x) { return x.k === 2 || (x.k === 1 && other); });
      if (!out.length) return; // không có chứng chỉ: giữ nguyên chức danh như in trên thẻ
      var rows = [];
      P[l].forEach(function (x) { (rows[x.n] = rows[x.n] || []).push(x); });
      c.title[l] = rows.map(function (r) {
        var keep = r.filter(function (x) { return out.indexOf(x) < 0; });
        return keep.length === r.length ? r[0].raw : keep.map(function (x) { return x.v; }).join(', ');
      }).filter(Boolean).join('\n');
      out.forEach(function (x) { if (SH.norm(c.cert[l]).indexOf(SH.norm(x.v)) < 0) c.cert[l] = c.cert[l] ? c.cert[l] + ', ' + x.v : x.v; });
    });
    return c;
  }
  function ml(v) { var o = {}; LG.forEach(function (l) { o[l] = str(v && v[l]); }); return o; }
  function blank() { return { name: ml(), kana: '', dept: ml(), title: ml(), cert: ml(), company: ml(), addresses: [{ label: '', en: '', ja: '', vi: '', tel: '' }], phones: [''], emails: [''], tax: '', website: '', note: '' }; }
  /* AI đôi khi vẫn chép một chữ vào 2 ngôn ngữ hoặc tự dịch dù đã cấm, nên app tự kiểm tra lại:
     fixLang = chữ nào về đúng ô ngôn ngữ đó, trùng thì bỏ; onlyPrinted = chữ không có trong các dòng in trên thẻ thì bỏ. */
  function same(a, b) { return SH.norm(a).replace(/\s+/g, '') === SH.norm(b).replace(/\s+/g, ''); }
  function langFields(c) { return [c.name, c.dept, c.title, c.cert, c.company].concat(c.addresses || []).filter(Boolean); }
  function fixLang(c) {
    langFields(c).forEach(function (o) {
      ['en', 'vi'].forEach(function (l) {
        if (!o[l] || !JA.test(o[l])) return;
        var h = halves(o[l]), both = o === c.name && /[a-z]{2}/i.test(h.lat); // "趙 宏碧 Annson Zhao": tên in 2 thứ tiếng trên một dòng
        if (!o.ja) o.ja = both ? h.ja : o[l];
        o[l] = both ? h.lat : '';
      });
      if (o.ja && !JA.test(o.ja)) { if (!o.en) o.en = o.ja; o.ja = ''; }   // ô JA mà không có chữ Nhật nào
      if (o.en && o.vi && same(o.en, o.vi)) { if (VI.test(o.vi)) o.en = ''; else o.vi = ''; }
    });
    return c;
  }
  function onlyPrinted(c, lines) {
    var txt = (Array.isArray(lines) ? lines : []).map(str).join('\n').replace(/\S*@\S*|\bwww\.\S*|https?:\S*/gi, ' ').normalize('NFKC').toLowerCase();
    if (txt.replace(/\s/g, '').length < 12) return c;                      // AI không trả các dòng in: không có gì để đối chiếu
    var words = {}, ja = txt.replace(/[^\u3040-\u30ff\u3400-\u9fff]/g, '');
    (txt.match(/[\p{L}\p{M}]+/gu) || []).forEach(function (w) { words[w] = 1; });
    function printed(v, l) {
      v = v.normalize('NFKC').toLowerCase(); var t, hit;
      if (l === 'ja') {
        v = v.replace(/[^\u3040-\u30ff\u3400-\u9fff]/g, ''); t = [];
        for (var i = 0; i < v.length - 1; i++) t.push(v.substr(i, 2));
        hit = t.filter(function (x) { return ja.indexOf(x) >= 0; }).length;
      } else {
        t = (v.match(/[\p{L}\p{M}]+/gu) || []).filter(function (x) { return x.length > 1; });
        hit = t.filter(function (x) { return words[x]; }).length;
      }
      return !t.length || hit / t.length >= 0.7;
    }
    langFields(c).forEach(function (o) {
      var bad = LG.filter(function (l) { return o[l] && !printed(o[l], l); });
      // cả ô chỉ có một ngôn ngữ thì giữ để anh xem lại, tránh mất chữ vì AI chép dòng bị sót
      if (bad.length < LG.filter(function (l) { return o[l]; }).length) bad.forEach(function (l) { o[l] = ''; });
    });
    return c;
  }
  // Dòng bộ phận, phòng ban: in ngay trên/dưới chức danh, thuộc cùng một khối với chức danh
  var DEPT = /(?:本部|事業部|部門|[\u3400-\u9fff]部|課|室|グループ|チーム|センター|支社|支店)$|\b(?:department|dept\.?|division|div\.|section|sector)(?:\s|$)|^(?:phòng|ban|bộ phận|khối)\s/i;
  /* Xếp chức danh theo đúng các dòng in trên thẻ: đúng thứ tự từ trên xuống, mỗi dòng in là một dòng, thêm dòng bộ phận liền kề bị sót */
  function orderTitle(c, lines) {
    var L = (Array.isArray(lines) ? lines : []).map(str);
    function key(v) { return v.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ''); }
    LG.forEach(function (l) {
      var want = key(c.title[l]), rest = want; if (!want) return;
      var R = L.map(function (x) { var h = halves(x); return JA.test(x) ? (l === 'ja' ? (h.lat && !/[a-z]{2}/i.test(h.lat) ? x : h.ja) : h.lat) : (l === 'ja' ? '' : x); });
      var hit = [];
      R.map(function (x, i) { return { i: i, k: key(x) }; }).filter(function (x) { return x.k.length > 1; })
        .sort(function (a, b) { return b.k.length - a.k.length || a.i - b.i; })      // dòng dài trước để dòng ngắn không ăn nhầm
        .forEach(function (x) { var at = rest.indexOf(x.k); if (at >= 0) { rest = rest.slice(0, at) + '\u0001' + rest.slice(at + x.k.length); hit.push(x.i); } });
      if (!hit.length || rest.replace(/\u0001/g, '').length) return;                  // không ghép được trọn vẹn thì giữ nguyên
      var first = Math.min.apply(null, hit), last = Math.max.apply(null, hit);
      function dept(i) { return R[i] && R[i].length < 60 && DEPT.test(R[i]) && !CO.test(L[i]) && !AD.test(L[i]) && hit.indexOf(i) < 0; }
      while (dept(first - 1)) hit.push(--first);
      while (dept(last + 1)) hit.push(++last);
      c.title[l] = hit.sort(function (a, b) { return a - b; }).map(function (i) { return R[i]; }).join('\n');
    });
    return c;
  }
  // Quy định: chữ in hoa toàn bộ từ thẻ -> chữ tiêu đề; các chữ viết tắt thông dụng giữ nguyên (xem channel memory display-rules)
  var KEEPCAP = /^(tnhh|sx|tm|jsc|ltd|hcm|hcmc|tp|p|vn|mst|sesv|kd|vp|co)$/i;
  function capWords(s) {
    if (!s || /\p{Ll}/u.test(s) || !/\p{Lu}{2}/u.test(s)) return s;
    return s.replace(/\p{L}+/gu, function (w) {
      if (KEEPCAP.test(w)) return w;
      var l = w.toLocaleLowerCase('vi'); return l.charAt(0).toLocaleUpperCase('vi') + l.slice(1);
    });
  }
  function caseFix(c) {
    ['name', 'dept', 'title', 'cert'].forEach(function (k) { if (c[k]) ['en', 'vi'].forEach(function (l) { c[k][l] = capWords(c[k][l]); }); });
    // Tên công ty luôn viết hoa toàn bộ (quy định Kevin 23/12)
    if (c.company) ['en', 'vi'].forEach(function (l) { c.company[l] = String(c.company[l] || '').toLocaleUpperCase('vi'); });
    (c.addresses || []).forEach(function (a) { if (a) { a.label = capWords(a.label); ['en', 'vi'].forEach(function (l) { a[l] = capWords(a[l]); }); } });
    return c;
  }
  /* Tách khối chức danh trên thẻ thành phòng ban (dept) và chức vụ (title). Dòng không chắc thì để nguyên ở chức vụ. */
  var POST = /(director|manager|engineer|architect|president|\bceo\b|\bcfo\b|\bcoo\b|chief|head of\b|officer|leader|specialist|executive|consultant|supervisor|coordinator|secretary|accountant|founder|assistant|representative|staff|giám đốc|trưởng|phó |kỹ sư|chuyên viên|nhân viên|kế toán|[部次課係室所店]長|取締役|主任|主査|担当|マネージャー|代表|リーダー)/i;
  /* Tách phòng ban khỏi chức vụ. Chức vụ chỉ tính khi là nguyên một từ: "Engineering Department" là phòng ban,
     "Engineer" mới là chức vụ. Một dòng có cả hai ("General Manager, Sales Department", "Manager of Sales Division") thì tách đôi. */
  var BOSS = 'director|manager|president|ceo|cfo|coo|chief(?: [a-z]+)? officer|head|leader|supervisor|founder|engineer|specialist|consultant|accountant|officer';
  var BOSSW = new RegExp('\\b(?:' + BOSS + ')\\b', 'i');
  var VIDEPT = /^(?:phòng|ban|bộ phận|khối)\s(?!(?:tổng )?giám đốc|lãnh đạo|điều hành)/i;
  function isDept(x, l) {
    x = x.trim();
    if (!DEPT.test(x)) return false;
    if (l === 'vi' && VIDEPT.test(x)) return true;
    return l === 'ja' ? !POST.test(x) : !BOSSW.test(x);
  }
  // Một đoạn chữ Latin -> { d: [phòng ban], p: [chức vụ] }
  function cutLine(line, l) {
    var out = { d: [], p: [] };
    if (isDept(line, l)) { out.d.push(line); return out; }
    if (l === 'ja') {
      var w = line.split(/\s*[\/／・]\s*|[\s\u3000]+/).filter(Boolean);
      var isD = function (x) { return isDept(x, l); };
      if (w.length > 1 && w.some(isD) && w.every(function (x) { return isD(x) || POST.test(x); })) {
        out.d.push(w.filter(isD).join(' ')); out.p.push(w.filter(function (x) { return !isD(x); }).join(' '));
      } else out.p.push(line);
      return out;
    }
    var parts = line.split(/\s*[\/|]\s*|\s*,\s*|\s+[-–—]\s+/).filter(Boolean), di = -1;
    for (var i = 0; i < parts.length; i++) if (isDept(parts[i], l)) { di = i; break; }
    if (parts.length > 1 && di >= 0) {
      // Chức vụ đứng trước; "Sales, Marketing & Planning Department" là một tên phòng ban có dấu phẩy
      var k = 0; while (k < di && (BOSSW.test(parts[k]) || POST.test(parts[k]))) k++;
      var rest = parts.slice(k), tail = rest.filter(function (x) { return BOSSW.test(x); });
      if (tail.length < rest.length) {
        out.p = parts.slice(0, k).concat(tail);
        out.d.push(rest.filter(function (x) { return !BOSSW.test(x); }).join(', '));
        if (out.p.length) return out;
      }
    }
    var m = line.match(new RegExp('^(.*?\\b(?:' + BOSS + ')\\b)(?:\\s+of(?:\\s+the)?|\\s*,|\\s*[\\/|])?\\s+(.+)$', 'i'));
    if (m && isDept(m[2], l) && !/^(?:department|dept\.?|division|div\.|section|sector)$/i.test(m[2])) { out.p = [m[1]]; out.d = [m[2]]; return out; }
    out.d = []; out.p = [line];
    return out;
  }
  function splitDept(c) {
    c.dept = ml(c.dept); c.title = ml(c.title);
    LG.forEach(function (l) {
      if (!c.title[l]) return;
      var D = [], P = [];
      c.title[l].split('\n').forEach(function (line) {
        if (!line.trim()) return;
        var r = cutLine(line.trim(), l);
        D = D.concat(r.d); P = P.concat(r.p.filter(Boolean));
      });
      if (!D.length) return;
      var had = str(c.dept[l]).split('\n').filter(Boolean);
      c.dept[l] = had.concat(D.filter(function (x) { return !had.some(function (y) { return SH.norm(y) === SH.norm(x); }); })).join('\n'); c.title[l] = P.join('\n');
    });
    return c;
  }
  // カナ: chỉ nhận hiragana, katakana; đổi hết về katakana
  // Số có mã nước viết kiểu "(84-9) 0465 7388" -> +84 90 465 7388; "(84-24) 3823 8247" -> +84 24 3823 8247
  function fixCc(v) {
    var m = String(v || '').trim().match(/^\(?\+?(84|81|82|86|49)\s*[-–]\s*(\d{1,3})\)?\s*([\d\s.-]+)$/);
    if (!m) return v;
    var d = m[2] + m[3].replace(/\D/g, '');
    if (m[1] === '84' && /^[35789]\d{8}$/.test(d)) return '+84 ' + d.slice(0, 2) + ' ' + d.slice(2, 5) + ' ' + d.slice(5);
    return '+' + m[1] + ' ' + m[2] + ' ' + m[3].trim().replace(/[.-]/g, ' ').replace(/\s+/g, ' ');
  }
  // Cùng một email/số điện thoại ghi ở cả hai mặt thẻ (máy có thể đọc lệch một ký tự) chỉ giữ một
  function dedupeList(list, isMail) {
    var out = [];
    list.forEach(function (v) {
      var a = isMail ? String(v).trim().toLowerCase().replace(/[.,;]+$/, '') : String(v).replace(/\D/g, '').replace(/^(84|0)/, '');
      if (!a) { out.push(v); return; }
      var dup = out.some(function (o) {
        var b = isMail ? String(o).trim().toLowerCase().replace(/[.,;]+$/, '') : String(o).replace(/\D/g, '').replace(/^(84|0)/, '');
        if (a === b) return true;
        if (!isMail || a.length !== b.length || a.length < 8) return false;
        var diff = 0; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
        return diff <= 1 && a.split('@')[1] && b.split('@')[1] && a.split('@')[1].length === b.split('@')[1].length;
      });
      if (!dup) out.push(v);
    });
    return out;
  }
  // Tên in bằng katakana (người nước ngoài trên thẻ Nhật, ví dụ チャン カン リー) AI hay đưa vào ô カナ: đưa về ô tên tiếng Nhật
  function promoteKana(c, lines) {
    if (c.name.ja || !c.kana || !(c.name.en || c.name.vi)) return c;
    var txt = (Array.isArray(lines) ? lines : []).map(str).join('\n').normalize('NFKC').replace(/[\s・]/g, ''), k = c.kana.normalize('NFKC').replace(/[\s・]/g, '');
    if (k && txt.indexOf(k) >= 0) c.name.ja = c.kana;
    return c;
  }
  // Chỗ AI để trống mà máy đã đọc được trên chính tấm ảnh: chữ Nhật (tên, chức danh) và tiếng Việt có dấu
  function fillGaps(c, loc) {
    ['name', 'title', 'company'].forEach(function (k) {
      if (!c[k] || !loc[k]) return;
      if (k !== 'company' && !c[k].ja && loc[k].ja) c[k].ja = loc[k].ja;
      if (!c[k].vi && loc[k].vi && VI.test(loc[k].vi)) c[k].vi = loc[k].vi;
    });
    if (!c.kana && loc.kana) c.kana = loc.kana;
    return fixLang(c);
  }
  function kanaOf(v) {
    v = str(v).normalize('NFKC').replace(/[\u3041-\u3096]/g, function (x) { return String.fromCharCode(x.charCodeAt(0) + 96); });
    return /^[\u30a0-\u30ff\s・]+$/.test(v) ? v : '';
  }
  function normalize(r) {
    r = r || {}; var c = blank();
    c.name = ml(r.name); c.title = ml(r.title); c.cert = ml(r.cert); c.company = ml(r.company);
    var a = (Array.isArray(r.addresses) ? r.addresses : []).map(function (x) { var o = ml(x); o.label = str(x && x.label); o.tel = str(x && x.tel); return o; }).filter(function (x) { return x.en || x.ja || x.vi || x.tel; });
    if (a.length) c.addresses = joinBroken(a);
    ['phones', 'emails'].forEach(function (k) { var l = (Array.isArray(r[k]) ? r[k] : []).map(str).filter(Boolean); if (k === 'phones') l = l.map(fixCc); if (l.length) c[k] = dedupeList(l, k === 'emails'); });
    c.tax = str(r.tax); c.website = str(r.website); c.kana = kanaOf(r.kana);
    promoteKana(c, r.lines);
    c = caseFix(applyPhones(splitDept(splitCert(orderTitle(onlyPrinted(fixLang(c), r.lines), r.lines)))));
    c.phones = dedupeList(c.phones, false);
    return c;
  }
  // Kết quả Gemini -> danh sách thẻ, mỗi thẻ kèm các ảnh của nó; ảnh nào AI bỏ sót thành thẻ riêng
  // Kết quả AI chỉ là các dòng chữ đã chép; app tự phân tích bằng parseText như khi đọc trên máy
  function aiLines(r) {
    var src = (r && r.photos) || (Array.isArray(r) ? r : []);
    return src.map(function (x) { return ((x && Array.isArray(x.lines)) ? x.lines : []).map(str).filter(Boolean).join('\n'); }).filter(Boolean).join('\n');
  }
  function aiCards(pl, r, fin) {
    var src = (r && r.photos) || (Array.isArray(r) ? r : []), map = {};
    src.forEach(function (x) { var n = parseInt(x && x.n, 10); if (n > 0) map[n] = ((x && Array.isArray(x.lines)) ? x.lines : []).map(str).filter(Boolean).join('\n'); });
    return pl.groups.filter(function (g) { return pl.gem.indexOf(g[0]) >= 0; }).map(function (g) {
      // Ảnh nào AI trả quá ít dòng thì dùng chữ đọc trên máy của ảnh đó
      var txt = g.map(function (i) { var a = map[pl.gem.indexOf(i) + 1]; return a && a.split('\n').length >= 2 ? weave(shots[i].segs, a.split('\n')) : (shots[i].text || ''); }).join('\n');
      return { c: parseText(txt), txt: txt, finals: g.map(function (i) { return fin[i]; }) };
    });
  }
  function groupCards(r, finals, texts) {
    texts = texts || [];
    function loc(ph) { var t = ph.map(function (v) { return texts[v] || ''; }).join('\n'); return t.trim() ? parseText(t) : null; }
    function mk(card, ph) { var c = normalize(card), l = loc(ph); return l ? fillGaps(c, l) : c; }
    if (finals.length === 1) return [{ c: mk(Array.isArray(r) ? r[0] : (r && r.cards ? (r.cards[0] || {}).card : r), [0]), finals: finals }];
    var list = Array.isArray(r) ? r : (r && r.cards) || [], used = {}, out = [];
    list.forEach(function (x) {
      var ph = (Array.isArray(x.photos) ? x.photos : []).map(function (v) { return parseInt(v, 10) - 1; })
        .filter(function (v, i, a) { return v >= 0 && v < finals.length && !used[v] && a.indexOf(v) === i; });
      if (!ph.length) return;
      ph.forEach(function (v) { used[v] = 1; });
      out.push({ c: mk(x.card || x, ph), finals: ph.map(function (v) { return finals[v]; }) });
    });
    finals.forEach(function (f, i) { if (!used[i]) out.push({ c: blank(), finals: [f] }); });
    return out;
  }
  var busy = 0;
  /* ---------- Đọc chữ trên máy (nền, ngay khi chụp) ---------- */
  var ocrP = null, dl = null, dlLangs = 0, CJK = /[\u3040-\u30fb\u3400-\u9fff]/g;
  function showDl(p) {
    if (!dl) {
      dl = document.createElement('div'); dl.className = 'sc-dl';
      dl.innerHTML = '<div class="sc-dl-t"><div class="sc-dl-ic">↓</div><div><b></b><small></small></div><em></em></div><div class="sc-dl-tr"><i></i></div>';
      document.body.appendChild(dl);
      dl.querySelector('b').textContent = T('Đang tải dữ liệu tiếng Nhật', 'Downloading Japanese data', '日本語データをダウンロード中');
      dl.querySelector('small').textContent = T('Chỉ lần đầu. Anh/chị vẫn quét thẻ được.', 'First time only. You can keep scanning.', '初回のみ。スキャンを続けられます。');
    }
    var v = Math.max(0, Math.min(100, Math.round(p)));
    dl.querySelector('em').textContent = v + '%'; dl.querySelector('i').style.width = v + '%';
  }
  function hideDl() { if (dl) { dl.remove(); dl = null; } }
  function ocrWorker() {
    if (ocrP) return ocrP;
    dlLangs = 0;
    ocrP = loadTess().then(function (Ts) {
      return Ts.createWorker(['eng', 'vie', 'jpn'], 1, { logger: function (m) {
        if (!m || !m.status) return;
        if (/loaded language/i.test(m.status)) { dlLangs++; showDl(dlLangs / 3 * 100); }
        else if (/loading language/i.test(m.status) && typeof m.progress === 'number') showDl((dlLangs + m.progress) / 3 * 100);
      } });
    }).then(function (w) { hideDl(); return w; }).catch(function (e) { hideDl(); ocrP = null; throw e; });
    return ocrP;
  }
  function finalOf(sh) { var out = pretty(flatOf(sh) || sh.src, sh, true); out.jaSide = !!sh.ja; return out; }
  function hasText(sh) { return sh.text != null && sh.textFor === flatOf(sh); }
  // Đọc chữ một ảnh: kết quả lưu trong ảnh; có chữ Nhật thì mới cần Gemini
  function recog(w, f) {
    var segs = null;
    function out(t) { return { text: t, segs: segs }; }
    return w.recognize(f).then(function (r) {
      var d = r && r.data, t = layoutText(d); segs = layoutSegs(d);
      // Chữ to đậm đứng riêng (thường là TÊN) đôi khi bị chế độ quét thường bỏ qua: chưa thấy tên thì quét lại kiểu "chữ rời rạc" và bù dòng còn thiếu
      if (d && d.lines && !any(parseText(t).name).length) {
        return w.setParameters({ tessedit_pageseg_mode: '11' }).then(function () { return w.recognize(f); }).then(function (r2) {
          return w.setParameters({ tessedit_pageseg_mode: '3' }).then(function () { var d2 = mergeLines(d, r2 && r2.data); segs = layoutSegs(d2); return out(layoutText(d2)); });
        }, function () { return out(t); });
      }
      return out(t);
    });
  }
  function ocrShot(sh) {
    if (sh.ocrBusy) return sh.ocrBusy;
    if (sh.pend) return sh.pend.then(function () { return ocrShot(sh); });
    var f = flatOf(sh), segs = null; quickRead(sh);
    // Mọi lượt đọc xếp hàng chung một worker, vì lượt 2 đổi chế độ quét trang
    sh.ocrBusy = ocrQ = ocrQ.catch(function () { }).then(function () { return quickQ; }).then(function () { f = flatOf(sh); return ocrWorker(); }).then(function (w) {
      return recog(w, f).then(function (r) { segs = r.segs; return r.text; });
    }).then(function (t) {
      sh.text = t; sh.segs = segs; sh.textFor = f; sh.ja = (t.match(CJK) || []).length >= 2; return t;
    }).catch(function () { return null; }).then(function (t) { sh.ocrBusy = null; chips(); regroup(); return t; });
    chips();
    return sh.ocrBusy;
  }
  // Thanh trạng thái trên màn chụp: mỗi thẻ đang ở trạng thái nào
  function chips() {
    var box = root && root.querySelector('.sc-chips'); if (!box) return;
    box.innerHTML = shotGroups().map(function (g, gi) {
      var label = T('Thẻ ' + (gi + 1) + ' · ' + g.length + ' ảnh', 'Card ' + (gi + 1) + ' · ' + g.length + (g.length === 1 ? ' photo' : ' photos'), '名刺 ' + (gi + 1) + ' · ' + g.length + '枚');
      if (g.every(function (i) { return hasText(shots[i]); })) return '<span class="chip ok">' + label + ' ✓</span>';
      if (g.some(function (i) { return shots[i].ocrBusy; })) return '<span class="chip rd"><i class="sc-sp"></i>' + label + ' · ' + T('đang đọc', 'reading', '読み取り中') + '</span>';
      return '<span class="chip wt">' + label + ' · ' + T('chờ đọc', 'waiting', '待機') + '</span>';
    }).join('');
  }
  function ensureText(sh) {
    if (hasText(sh)) return Promise.resolve();
    return ocrShot(sh).then(function () { return hasText(sh) || !sh.textFor ? null : ocrShot(sh); }); // ảnh vừa chỉnh góc/xoay trong lúc đọc thì đọc lại
  }
  // Chia ảnh thành thẻ đúng như màn xem ảnh đang hiện; thẻ nào có chữ Nhật thì cần Gemini
  function plan() {
    held = false; autoGroup();
    var groups = shotGroups();
    var gem = [], hint = [];
    groups.forEach(function (g) {
      if (!g.some(function (i) { return !hasText(shots[i]) || shots[i].ja; })) return;
      hint.push('[' + g.map(function (i) { return gem.push(i); }).join(',') + ']');
    });
    return { groups: groups, gem: gem, hint: gem.length > 1 ? hint.join(' ') : '' };
  }
  // Gọi Gemini một lần cho mỗi bộ ảnh; chạy ngầm khi đang xem ảnh, bấm "Tạo danh thiếp" thì dùng lại kết quả
  var gemC = null, gemT = 0, flatN = 0;
  function gemRead(pl) {
    var key = pl.gem.map(function (i) { var f = flatOf(shots[i]); return f._n || (f._n = ++flatN); }).join(',') + '|' + pl.hint;
    if (gemC && gemC.key === key) return gemC;
    var o = gemC = { key: key, onRetry: null };
    o.p = Promise.all(pl.gem.map(function (i) { return toBlob(shrink(finalOf(shots[i]), 1300)); }))
      .then(function (bs) { return SH.gemini(prompt(bs.length, pl.hint), bs, { onRetry: function (n) { if (o.onRetry) o.onRetry(n); }, fast: true, chunkPrompt: function (n) { return prompt(n, ''); } }); });
    o.p.catch(function () { if (gemC === o) gemC = null; });
    return o;
  }
  function background() {
    clearTimeout(gemT);
    gemT = setTimeout(function () {
      Promise.all(shots.map(ensureText)).then(function () {
        if (!root || !root.querySelector('.sc-grid') || !shots.length || !shots.every(hasText)) return;
        var pl = plan(); if (pl.gem.length) gemRead(pl);
      });
    }, 1200);
  }
  function read() {
    var job = ++busy; clearTimeout(gemT);
    page(T('Đang đọc thẻ…', 'Reading card…', '読み取り中…'), '<div class="sc-start"><div class="sc-spin"></div><p class="sc-msg">' + T('Đang đọc chữ trên máy…', 'Reading text on this device…', '端末で読み取り中…') + '</p></div>',
      '<button class="sc-ghost" data-a="skip">⌨️ ' + T('Không chờ, nhập tay', 'Skip, type manually', '手入力する') + '</button>', function () { busy++; review(); });
    root.querySelector('[data-a=skip]').onclick = function () { busy++; startQueue(shots.map(function (s) { return { c: blank(), finals: [finalOf(s)] }; })); };
    var msg = root.querySelector('.sc-msg');
    Promise.all(shots.map(ensureText)).then(function () {
      if (job !== busy || !root) return;
      var pl = plan(), fin = shots.map(finalOf);
      function local(g) { var t = g.map(function (i) { return shots[i].text || ''; }).join('\n'); return { c: parseText(t), txt: t, finals: g.map(function (i) { return fin[i]; }) }; }
      function isGem(g) { return pl.gem.indexOf(g[0]) >= 0; }
      function go(cards) {
        startQueue(cards.sort(function (a, b) { return fin.indexOf(a.finals[0]) - fin.indexOf(b.finals[0]); }));
      }
      if (!pl.gem.length) return go(pl.groups.map(local));
      if (msg) msg.textContent = T('Gemini đang đọc ' + pl.gem.length + ' ảnh…', 'Gemini is reading ' + pl.gem.length + (pl.gem.length === 1 ? ' photo…' : ' photos…'), 'Geminiが ' + pl.gem.length + ' 枚を読み取り中…');
      var o = gemRead(pl);
      o.onRetry = function (n) { if (job === busy && msg) msg.textContent = T('Gemini đang bận, đang thử lại lần ' + n + '…', 'Gemini is busy, retrying (' + n + ')…', 'Geminiが混み合っています。再試行中（' + n + '）…'); };
      o.p.then(function (r) { return aiCards(pl, r, fin); }).then(function (cards) {
        if (job === busy && root) go(pl.groups.filter(function (g) { return !isGem(g); }).map(local).concat(cards));
      }, function () {
        if (job !== busy || !root) return;
        SH.toast(T('Gemini chưa đọc được, dùng kết quả trên máy', 'Gemini couldn’t read it, using on-device text', 'Geminiで読み取れないため、端末の結果を使います'), 4000);
        go(pl.groups.map(local));
      });
    });
  }
  /* Đọc chữ trên máy bằng Tesseract (tải 1 lần, sau đó dùng cả khi không có AI) */
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', tessP = null;
  function loadTess() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tessP) tessP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = TESS; s.async = true;
      s.onload = function () { res(window.Tesseract); }; s.onerror = function () { tessP = null; rej(new Error(T('Không tải được bộ đọc chữ, kiểm tra mạng', 'Couldn’t load the text reader. Check your connection.', '文字認識を読み込めません。通信環境を確認してください'))); };
      document.head.appendChild(s);
    });
    return tessP;
  }
  var ocrQ = Promise.resolve();
  // Bù vào kết quả quét thường những dòng mà lượt quét "chữ rời rạc" thấy còn lượt thường bỏ sót, đặt đúng chỗ theo vị trí dọc
  function mergeLines(a, b) {
    var A = (a && a.lines) || [], B = (b && b.lines) || [];
    function toks(t) { return String(t || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(function (w) { return w.length > 1; }); }
    var seen = {}; // bỏ email khi so: tên người thường nằm trong email, đừng coi là đã đọc được tên
    A.forEach(function (l) { toks(String(l.text || '').replace(/\S+@\S+/g, ' ')).forEach(function (w) { seen[w] = 1; }); });
    var out = A.slice();
    B.forEach(function (l) {
      var w = toks(l.text), hit = w.filter(function (x) { return seen[x]; }).length;
      if (!w.length || str(l.text).replace(/[^\p{L}]/gu, '').length < 4 || hit >= w.length * 0.5 || !l.words || !l.bbox) return;
      var h = l.bbox.y1 - l.bbox.y0, at = out.findIndex(function (x) { return x.bbox && x.bbox.y0 >= l.bbox.y0 - h / 2; });
      out.splice(at < 0 ? out.length : at, 0, l); w.forEach(function (x) { seen[x] = 1; });
    });
    return { lines: out, text: out.map(function (l) { return l.text; }).join('\n') };
  }
  /* Ghép chữ máy đọc thành từng dòng theo vị trí trên thẻ: hai văn phòng in cạnh nhau (2 cột)
   * bị máy đọc dính vào một dòng, nên cắt ở khoảng trống lớn rồi đọc hết cột trái mới sang cột phải. */
  var LABEL = /^(tel(ephone)?|t[eo][l1k]|phone|hotline|fax|mobile|mob|cell(phone)?|hp|e-?mail|web(site)?|url|vat(\s*(code|no\.?))?|tax(\s*(code|id|no\.?))?|mst|mã số thuế|đt|đtdđ|điện thoại|di động|電話(番号)?|携帯(電話)?|ファックス|ファクス|メール|t|f|m|e|w)\s*[.:：]?$/i;
  var VALUE = /^[:：.\-–]+\s*([+(]?\s*\+?\d|$)|^[:：]|^[+(]?\s*\+?\d|^www\.|^https?:|@/i;
  function wordsOf(ln) { return (ln.words || []).filter(function (w) { return str(w.text); }); }
  // Vết bẩn (chỉ có dấu) và mẩu 1-3 ký tự máy gần như không chắc thì không dùng để tìm mép cột
  function solid(w) { var t = str(w.text); return /[\p{L}\p{N}:：&+(]/u.test(t) && !(w.confidence < 25 && t.length < 4); }
  function midOf(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a[a.length >> 1] || 0; }
  function lineOf(ws) {
    function b(k, f) { return f.apply(null, ws.map(function (w) { return w.bbox[k]; })); }
    var h = midOf(ws.map(function (w) { return w.bbox.y1 - w.bbox.y0; }));
    return { ws: ws, sw: ws.filter(solid), h: h, x0: b('x0', Math.min), x1: b('x1', Math.max), y: midOf(ws.map(function (w) { return (w.bbox.y0 + w.bbox.y1) / 2; })) };
  }
  /* Rãnh giữa hai cột: từ 3 dòng trở lên có chữ bắt đầu ở cùng một hoành độ mà bên trái cùng tầm đó có chữ khác, và suốt đoạn đó
     không chữ nào vắt ngang qua. Khoảng trống có thể hẹp (dòng dài nhất của cột trái gần chạm cột phải), hai cột có thể in lệch
     nhau nửa dòng, nên phải nhìn cả khối chứ không xét riêng từng dòng.
     "Tel      : +84…" cũng thẳng hàng như vậy nhưng bên trái chỉ là nhãn, không phải cột. */
  function gutter(ls) {
    var pts = [], best = null;
    ls.forEach(function (ln, r) {
      ln.sw.forEach(function (w, i) {
        var lf, x = w.bbox.x0;
        if (i) { if (x - ln.sw[i - 1].bbox.x1 < ln.h * 0.8) return; lf = ln.sw.slice(0, i).map(function (v) { return str(v.text); }).join(' '); }
        else {
          var side = ls.filter(function (o) { return o !== ln && Math.abs(o.y - ln.y) < ln.h * 1.1 && o.sw.length && o.sw[0].bbox.x0 < x - ln.h * 2 && o.sw.filter(function (v) { return v.bbox.x0 < x - ln.h * 0.7; }).every(function (v) { return v.bbox.x1 < x - ln.h * 0.4; }); })[0];
          if (!side) return;
          lf = side.sw.map(function (v) { return str(v.text); }).join(' ');
        }
        pts.push({ x: x, r: r, h: ln.h, lab: LABEL.test(lf) || lf.replace(/[^\p{L}\p{N}]/gu, '').length < 3 || /^[:：]/.test(str(w.text)) });
      });
    });
    pts.forEach(function (p) {
      // vắt ngang: một chữ đè lên mép, hoặc hai chữ sát nhau (cùng một câu) nằm hai bên mép
      function cut(r) { return ls[r].sw.some(function (w, i, a) { return w.bbox.x0 < p.x - p.h * 0.7 && (w.bbox.x1 > p.x + p.h * 0.3 || a[i + 1] && a[i + 1].bbox.x0 > p.x - p.h * 0.7 && a[i + 1].bbox.x0 - w.bbox.x1 < p.h * 0.6); }); }
      var a = p.r, b = p.r;
      while (a > 0 && !cut(a - 1)) a--;
      while (b + 1 < ls.length && !cut(b + 1)) b++;
      var same = pts.filter(function (q) { return Math.abs(q.x - p.x) < p.h * 0.6 && q.r >= a && q.r <= b; });
      if (same.filter(function (q) { return !q.lab; }).length < 3 || (best && best.n >= same.length)) return;
      // chỉ lấy từ dòng đầu tới dòng cuối có mép cột, nới thêm các dòng sát ngay trên và dưới
      var f = Math.min.apply(null, same.map(function (q) { return q.r; })), l = Math.max.apply(null, same.map(function (q) { return q.r; }));
      while (f > a && ls[f].y - ls[f - 1].y < p.h * 1.9) f--;
      while (l < b && ls[l + 1].y - ls[l].y < p.h * 1.9) l++;
      // cột thật thì bên trái cũng phải là một khối chữ: ít nhất 3 dòng không phải nhãn hay mẩu chữ của logo
      var body = ls.slice(f, l + 1).filter(function (ln) {
        var t = ln.sw.filter(function (w) { return w.bbox.x0 < p.x - p.h * 0.6; }).map(function (w) { return str(w.text); }).join(' ');
        return !LABEL.test(t) && t.replace(/[^\p{L}\p{N}]/gu, '').length >= 5;
      }).length;
      if (body < 3) return;
      best = { x: midOf(same.map(function (q) { return q.x; })) - p.h * 0.6, a: f, b: l, n: same.length };
    });
    return best;
  }
  // Trả về từng đoạn chữ theo thứ tự đọc (hết cột trái mới sang cột phải), kèm vị trí để biết những đoạn nào in ngang hàng nhau
  function layoutSegs(data) {
    var ls = ((data && data.lines) || []).map(wordsOf).filter(function (w) { return w.length; }).map(lineOf);
    return readBlock(ls, 0);
  }
  function readBlock(ls, deep) {
    var g = deep < 6 && ls.length > 2 ? gutter(ls) : null;
    if (!g) return readRows(ls);
    var L = [], R = [];
    ls.slice(g.a, g.b + 1).forEach(function (ln) {
      var x = ln.ws.filter(function (w) { return w.bbox.x0 < g.x; }), y = ln.ws.filter(function (w) { return w.bbox.x0 >= g.x; });
      if (x.length) L.push(lineOf(x)); if (y.length) R.push(lineOf(y));
    });
    return [ls.slice(0, g.a), L, R, ls.slice(g.b + 1)].reduce(function (o, k) { return k.length ? o.concat(readBlock(k, deep + 1)) : o; }, []);
  }
  function readRows(ls) {
    var out = [], cols = null;
    function flush() { if (cols) cols.forEach(function (k) { out = out.concat(k.t); }); cols = null; }
    function over(a, b) { return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.3 * Math.min(a.x1 - a.x0, b.x1 - b.x0); }
    ls.forEach(function (ln) {
      var h = ln.h, segs = [];
      ln.ws.forEach(function (w, i) {
        var g = segs[segs.length - 1], t = str(w.text), pv = i && str(ln.ws[i - 1].text), gap = g ? w.bbox.x0 - g.x1 : 0;
        if (g && (gap < h * 1.6 || (LABEL.test(g.t) && VALUE.test(t) && gap < h * 9))) {
          g.t += (JA.test(t) && JA.test(pv) && (t.length < 2 || pv.length < 2) ? '' : ' ') + t; g.x1 = Math.max(g.x1, w.bbox.x1);
        } else segs.push({ x0: w.bbox.x0, x1: w.bbox.x1, t: t, y: ln.y, h: h });
      });
      var hit = cols ? segs.map(function (g) { return cols.filter(function (k) { return over(g, k); }); }) : [];
      var fits = cols && hit.every(function (m, i) { return m.length === 1 && (!i || m[0] !== hit[i - 1][0]); });
      if (!fits) { flush(); if (segs.length === 1) { out.push(segs[0]); return; } cols = segs.map(function (g) { return { x0: g.x0, x1: g.x1, t: [] }; }); hit = cols.map(function (k) { return [k]; }); }
      segs.forEach(function (g, i) { var k = hit[i][0]; k.t.push(g); k.x0 = Math.min(k.x0, g.x0); k.x1 = Math.max(k.x1, g.x1); });
    });
    flush();
    return out;
  }
  function layoutText(data) {
    var lines = (data && data.lines) || [];
    if (!lines.length || !lines[0].words) return (data && data.text) || '';
    return layoutSegs(data).map(function (g) { return g.t; }).join('\n');
  }
  // Nhãn đứng riêng một dòng rồi mới tới số ("Tel", ": +84…"), hoặc cả cụm nhãn rồi cả cụm số: ghép lại từng cặp theo thứ tự
  function joinLabels(list) {
    var out = [], i = 0;
    while (i < list.length) {
      var n = 0, m = 0;
      while (i + n < list.length && LABEL.test(list[i + n])) n++;
      while (n && m < n && i + n + m < list.length && VALUE.test(list[i + n + m]) && !LABEL.test(list[i + n + m])) m++;
      if (n && m === n) { for (var k = 0; k < n; k++) out.push(list[i + k].replace(/\s*[.:：]$/, '') + ': ' + list[i + n + k].replace(/^[:：]\s*/, '')); i += 2 * n; }
      else out.push(list[i++]);
    }
    return out;
  }
  /* AI đọc chữ chính xác hơn nhưng không biết vị trí, nên hay đọc ngang qua hai cột. Máy biết vị trí nhưng đọc sai vài chữ.
     Ghép hai bên: thứ tự và cột theo máy, mặt chữ theo AI. Dòng AI dính hai cột thì cắt ở chỗ khớp nhất với từng đoạn của máy. */
  function gram(t) { var x = plain(t).replace(/[^\p{L}\p{N}]/gu, ''), o = {}, i; for (i = 0; i + 1 < x.length; i++) { var g = x.substr(i, 2); o[g] = (o[g] || 0) + 1; } return { o: o, n: Math.max(0, x.length - 1) }; }
  function alike(a, b) { var x = gram(a), y = gram(b), k, n = 0; if (!x.n || !y.n) return 0; for (k in x.o) n += Math.min(x.o[k], y.o[k] || 0); return 2 * n / (x.n + y.n); }
  function weave(segs, ai) {
    ai = joinLabels(ai);
    if (!segs || !segs.length || !ai.length) return ai.join('\n');
    var got = segs.map(function () { return []; }), head = [], last = -1;
    ai.forEach(function (t) {
      var best = null;
      segs.forEach(function (g, i) {
        var v = alike(t, g.t); if (got[i].length) v *= 0.8; // hai dòng giống hệt nhau thì mỗi dòng về một chỗ
        if (v > 0.5 && (!best || v > best.v)) best = { v: v, set: [i], parts: [t] };
      });
      var w = t.split(/\s+/);
      // Cắt dòng AI thành 2-4 phần cho những đoạn in ngang hàng nhau, từ trái sang phải
      function cut(set, parts, from) {
        var here = segs[set[set.length - 1]];
        segs.forEach(function (g, i) {
          if (set.length > 3 || g.x0 <= here.x1 - here.h || Math.abs(g.y - here.y) > here.h * 0.8) return;
          for (var c = from + 1; c < w.length; c++) {
            var L = w.slice(from, c).join(' '), x = alike(L, here.t); if (x < 0.4) continue;
            var R = w.slice(c).join(' '), y = alike(R, g.t), ps = parts.concat({ t: L, v: x }), all = ps.concat({ t: R, v: y });
            var v = all.reduce(function (n, k) { return n + k.v; }, 0) / all.length;
            if (y > 0.4 && (!best || v > best.v + 0.02)) best = { v: v, set: set.concat(i), parts: all.map(function (k) { return k.t; }) };
            cut(set.concat(i), ps, c);
          }
        });
      }
      if (w.length > 1 && w.length < 40 && (!best || best.v < 0.97)) segs.forEach(function (g, i) { cut([i], [], 0); });
      if (best) { best.set.forEach(function (i, k) { got[i].push(best.parts[k]); }); last = best.set[0]; }
      else if (last < 0) head.push(t); else got[last].push(t); // chữ máy không đọc được (thường là chữ Hán): đứng ngay sau dòng AI đọc trước nó
    });
    var digits = ai.join(' ').replace(/\D/g, '');
    return head.concat(segs.reduce(function (o, g, i) {
      if (got[i].length) return o.concat(got[i]);
      var d = g.t.replace(/\D/g, ''); return d.length >= 9 && digits.indexOf(d.slice(-8)) < 0 ? o.concat(g.t) : o; // AI bỏ sót số điện thoại
    }, [])).join('\n');
  }

  // Tách chữ thô thành các trường bằng quy tắc (không cần AI)
  var JA = /[\u3040-\u30ff\u3400-\u9fff]/, VI = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
  var CO = /(co\.?,?\s*ltd|company|corporation|corp\b|\binc\b|\bjsc\b|joint stock|limited|công ty|tập đoàn|株式会社|有限会社|合同会社|\(株\))/i;
  var TI = /(director|manager|engineer|architect|president|\bceo\b|\bcfo\b|\bcoo\b|chief|head of\b|officer|leader|specialist|executive|consultant|supervisor|coordinator|secretary|accountant|founder|assistant|\bsales\b|giám đốc|trưởng|phó |kỹ sư|chuyên viên|nhân viên|kế toán|社長|部長|次長|課長|係長|室長|所長|店長|取締役|主任|主査|担当|マネージャー|マネジャー|ディレクター|シニア|アソシエイト|スペシャリスト|コンサルタント|アナリスト|リーダー|チーフ|エグゼクティブ|プレジデント|アシスタント|オフィサー|代表|建築士)/i;
  var AD = /(\d.*(road|street|\bst\b|district|\bdist\b|province|city|ward|commune|park|vietnam|japan|đường|quận|huyện|phường|xã|tỉnh|tp\.?)|\b(room|floor|tower|building|plaza|industrial (park|zone))\b|\d.*[a-z]-(?:cho|machi|chome|ku|shi|gun|ken|fu)\b|tầng|tòa nhà|khu công nghiệp|〒|[都道府県市区町村].*\d|\d.*[都道府県市区町村])/i;
  var PLACE = /\b(district|dist|city|ward|province|commune|street|road|vietnam|viet nam|japan|hanoi|ha noi|ho chi minh|hcmc?|da nang|hai phong|tokyo|osaka)\b|quận|huyện|phường|thành phố|tỉnh|hà nội|hồ chí minh|việt nam|[都道府県市区町村]/i;
  var OFF = /\b(head|main|branch|representative|rep|registered|liaison|sales)\.?\s+[o0d]ff?ice\b|\b[o0d]f[fr]ice\b|\boffice\b|\bfactory\b|\bbranch\b|headquarters?|\bhq\b|trụ sở|chi nhánh|văn phòng|\bvp(đd|gd)?\b|nhà máy|(本社|本店|支店|支社|営業所|事務所|工場|オフィス)(?!長)/i;
  var ADL = /^(address|addr?|địa chỉ|đ\/?c|住所|所在地)\s*[.:：]\s*/i;
  var TEL = /^(tel(ephone)?|t[eo][l1k]|phone|hotline|đt|điện thoại|電話)\s*[.:：]?\s*(?=[^a-zA-Z]|[BO]\d)|^t(\s*[.:：]\s*|\s+)(?=[+(0]|\d{2,})/i, FAX = /^(fax|ファックス|f)\s*[.:：]?\s*(?=[+(\d])/i, MOB = /^(mobile|mob|cell(phone)?|handphone|hp|di động|đtdđ|携帯(電話)?|m)\s*[.:：]?\s*(?=[+(\d])/i;
  var NUM = /\(?\+?\d[\d ().-]{7,}\d/g;
  var HO = { nguyen: 'nguyễn', tran: 'trần', le: 'lê', pham: 'phạm', hoang: 'hoàng', huynh: 'huỳnh', vu: 'vũ', vo: 'võ', dang: 'đặng', bui: 'bùi', do: 'đỗ', ho: 'hồ', ngo: 'ngô', duong: 'dương', ly: 'lý', dinh: 'đinh', doan: 'đoàn', trinh: 'trịnh', ta: 'tạ', luong: 'lương' };
  function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  function langOf(s) { return JA.test(s) ? 'ja' : VI.test(s) ? 'vi' : 'en'; }
  // Địa chỉ: máy hay đọc nhầm vài dấu trong địa chỉ tiếng Anh, nên chỉ tính là tiếng Việt khi đủ nhiều từ có dấu
  // Từ chỉ địa chỉ tiếng Việt: máy đọc rơi dấu thì vẫn nhận ra là tiếng Việt
  var VIAD = /\b(duong|phuong|quan|huyen|tinh|toa nha|tang|kcn|thi xa|thanh pho|khu pho|dia chi)\b/g;
  function latLang(s) { if (VI.test(s) && (plain(s).match(VIAD) || []).length >= 2) return 'vi'; var w = s.split(/\s+/).filter(function (x) { return /[a-zà-ỹđ]{2}/i.test(x); }); return w.filter(function (x) { return VI.test(x); }).length > w.length * 0.25 ? 'vi' : 'en'; }
  function joinAddr(a, b) {
    if (!a) return b;
    if (JA.test(a) && JA.test(b)) return a + b;
    return a + (!/[,;:\-–(]$/.test(a) && (/\b(street|str?|road|rd|avenue|ave|boulevard|blvd|tower|building|bldg)\.?$/i.test(a) && /^[\p{Lu}\d]/u.test(b) || /\b(ward|district|city|province)\.?$/i.test(a) && /^\p{Lu}/u.test(b)) || !/[,;:\-–(]$/.test(a) && /^(\d|district|dist\b|ward|city|quận|huyện|phường|thành phố|tp|tỉnh|hanoi|hà nội|ho chi minh|hcm)/i.test(b) ? ', ' : ' ') + b;
  }
  /* Địa chỉ dài bị ngắt thành hai dòng: chia theo dấu phẩy rồi xếp bậc từng phần, từ nhỏ đến lớn:
     1 số nhà, tầng, tòa nhà < 2 đường < 3 phường, xã < 4 quận, huyện < 5 tỉnh, thành phố < 6 nước (0 = không rõ).
     Dòng dưới đi tiếp lên bậc cao hơn mà không có số nhà hay tên đường riêng thì là phần sau của cùng một địa chỉ. */
  function addrLevel(seg) {
    var p = plain(seg).replace(/[.\s]+$/, '').trim();
    if (!p) return -1;
    if (/\b(street|str?|road|rd|avenue|ave|boulevard|blvd|highway|lane|alley)$/.test(p) || /^(duong|pho|ngo|hem)\s/.test(p) || /\b(duong|pho)\s+\S/.test(p) && /^(so\s*)?\d/.test(p)) return 2;
    if (/\b(ward|commune)\b/.test(p)) return 3;
    if (/\b(district|dist)\b/.test(p)) return 4;
    if (/\b(floor|room|suite|unit|tower|building|bldg|plaza|lot|block|zone|park|tang|phong|toa nha|lo|khu|kcn|no|so)\b/.test(p) || /^\d/.test(p)) return 1;
    if (/^(phuong|xa|p\.?\s?\d)/.test(p)) return 3;
    if (/^(quan|huyen|q\.?\s?\d)/.test(p)) return 4;
    if (/^(viet ?nam|vn|s\.?r\.? viet ?nam|japan|singapore|thailand|korea|china)$/.test(p)) return 6;
    if (/\b(city|province|prefecture)\b/.test(p) || /^(thanh pho|tp\b|tinh\b)/.test(p) || /^(hanoi|ha noi|ho chi minh|hcmc?|tphcm|sai ?gon|da nang|hai phong|can tho|hue|tokyo|osaka)\b/.test(p)) return 5;
    return 0;
  }
  function addrLevels(s) { return String(s || '').split(/[,;]/).map(addrLevel).filter(function (v) { return v >= 0; }); }
  function addrContinues(a, b) {
    if (!a || !b || JA.test(a) || JA.test(b)) return false;
    var x = addrLevels(a), y = addrLevels(b), top = Math.max.apply(null, x), has = function (l, v) { return l.indexOf(v) >= 0; };
    if (!y.length || has(y, 1) || has(y, 2) || Math.max.apply(null, y) < 3) return false; // dòng dưới có số nhà, tên đường: là địa chỉ khác
    if (!has(x, 1) && !has(x, 2)) return false;
    // "…, Thu Duc City," rồi "Ho Chi Minh City"; "…, Bien Hoa City," rồi "Dong Nai Province": thành phố nằm trong tỉnh, thành phố lớn hơn
    if (top === 5 && y[0] === 5 && !strongKey(a) && !/\b(province|tinh)\b/.test(plain(a)) && (strongKey(b) || /\b(province|tinh)\b/.test(plain(b)))) return true;
    return y[0] > top || (y[0] === 0 && top < 3 && /,\s*$/.test(a)) || (y[0] === 0 && top < 3 && y.length > 1);
  }
  // Hai ô địa chỉ liền nhau thật ra là một địa chỉ bị ngắt dòng -> ghép lại (dùng cho cả kết quả AI)
  function joinBroken(list) {
    return list.reduce(function (out, b) {
      var a = out[out.length - 1], used = a && ['en', 'vi', 'ja'].filter(function (l) { return b[l]; });
      if (a && !b.label && used.length && !(a.tel && b.tel && a.tel !== b.tel) && used.every(function (l) { return addrContinues(a[l], b[l]); })) {
        used.forEach(function (l) { a[l] = joinAddr(a[l], b[l]).replace(/([^,;])\s*, /g, '$1, '); });
        a.tel = a.tel || b.tel;
      } else out.push(b);
      return out;
    }, []);
  }
  // Dòng lẫn chữ Nhật và chữ Latin (SHUHEI OKUDA 奥田 周平) -> tách hai phần
  function halves(s) {
    var m = s.match(/[\u3040-\u30ff\u3400-\u9fff][\u3040-\u30ff\u3400-\u9fff\s・]*/g) || [];
    return { ja: m.join(' ').trim(), lat: s.replace(/[\u3040-\u30ff\u3400-\u9fff・]+/g, ' ').replace(/\s+/g, ' ').trim() };
  }
  // Văn phòng: nhận biết theo nhãn (Hà Nội Office / Hanoi Office / Trụ sở / Add:) và tên tỉnh/thành trong địa chỉ
  var PLACE_P = /\b(district|dist|city|ward|province|commune|street|road|vietnam|japan|hanoi|ha noi|ho chi minh|hcm|hcmc|tphcm|da nang|hai phong|quan|huyen|phuong|thanh pho|tinh|tp|gia lam|tan binh|tokyo|osaka)\b/;
  var HEADL = /^(add|head office|head|tru so|hq|本社)$/;
  function okey(label, text) {
    var lab = plain(label || ''), all = plain(text || '') + ' ' + lab;
    if (/本社|本店/.test(label || '') || /\b(add|address|addr|head|main|hq|tru so)\b/.test(lab)) return 'head';
    if (/\b(hcm|hcmc|tphcm|ho chi minh|saigon|sai gon)\b/.test(all)) return 'hcm';
    if (/\b(ha noi|hanoi)\b/.test(all)) return 'hanoi';
    if (/\bha tinh\b/.test(all)) return 'tinh';
    return lab ? 'l:' + lab : '';
  }
  function strongKey(s) { var p = plain(s); return /\b(hanoi|ha noi)\b/.test(p) ? 'hanoi' : /\b(hcm|hcmc|tphcm|ho chi minh|saigon|sai gon)\b/.test(p) ? 'hcm' : ''; }
  function isAddr(s) { return AD.test(s) || PLACE_P.test(plain(s)) || OFF.test(s); }
  // Số chữ sai khác giữa hai chuỗi (nhãn bị gạch chân hay bị đọc sai một, hai dấu hoặc chữ cái)
  function editDist(a, b) {
    var p = [], i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { var d = p[0]; p[0] = i; for (j = 1; j <= b.length; j++) { var t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = t; } }
    return p[b.length];
  }
  function isAddrLabel(x) {
    var p = plain(x).replace(/[^a-z]+/g, ' ').trim();
    return /^(address|addr?|d ?c)$/.test(p) || /ch/.test(p) && p.split(' ').length === 2 && editDist(p, 'dia chi') <= 2;
  }
  // Dòng có cấu trúc địa chỉ (nhiều phần ngăn bằng dấu phẩy, có phường/quận/tỉnh) thì không được bỏ, kể cả khi nhãn đứng trước bị đọc sai
  function addrLike(s) {
    if (JA.test(s) || TI.test(s)) return false;
    var v = addrLevels(s).filter(function (n) { return n >= 1; });
    return /,/.test(s) && v.length >= 2 && v.some(function (n) { return n >= 3; });
  }
  /* Cùng một văn phòng in bằng hai thứ tiếng: nhãn dịch khác nhau nhưng tên riêng và con số giống nhau.
     Đổi từ chỉ loại địa danh về một cách viết, bỏ chúng đi, rồi so phần còn lại. */
  function addrKeys(t) {
    var p = ' ' + plain(t).replace(/[^a-z0-9]+/g, ' ') + ' ';
    p = p.replace(/ (tp hcm|tphcm|hcmc|ho chi minh|sai gon|saigon) /g, ' hcm ').replace(/ ha noi /g, ' hanoi ');
    var skip = {}; 'lot lo street str st duong road rd ward phuong district dist quan province tinh town tx thi xa city tp thanh pho floor tang building toa nha viet nam vietnam vn kcn khu industrial park zone sip no so'.split(' ').forEach(function (w) { skip[w] = 1; });
    var out = {};
    p.split(' ').forEach(function (w) { if (w && !skip[w]) out[w] = 1; });
    return Object.keys(out);
  }
  function pairOffices(list) {
    var pairs = [];
    list.forEach(function (a, i) {
      list.forEach(function (b, j) {
        if (!a.en || a.vi || !b.vi || b.en) return;
        var x = addrKeys(a.en), y = addrKeys(b.vi), n = x.filter(function (w) { return y.indexOf(w) >= 0; }).length, v = n / Math.max(1, Math.min(x.length, y.length));
        var ka = strongKey(a.label + ' ' + a.en), kb = strongKey(b.label + ' ' + b.vi);
        if (n >= 3 && v >= 0.5 && !(ka && kb && ka !== kb)) pairs.push({ i: i, j: j, v: v, n: n });
      });
    });
    var used = {}, gone = {};
    pairs.sort(function (p, q) { return q.v - p.v || q.n - p.n; }).forEach(function (p) {
      if (used[p.i] || used[p.j]) return;
      used[p.i] = used[p.j] = 1;
      var a = list[p.i], b = list[p.j], keep = Math.min(p.i, p.j), drop = Math.max(p.i, p.j);
      var m = { label: a.label || b.label, en: a.en, vi: b.vi, ja: a.ja || b.ja, tel: a.tel || b.tel };
      list[keep] = m; gone[drop] = 1;
    });
    return list.filter(function (_, i) { return !gone[i]; });
  }
  // Một địa chỉ ở Nhật in hai thứ tiếng (cùng mã bưu điện, hoặc cả thẻ chỉ có đúng một cặp): gộp làm một
  function pairJapan(list) {
    function zip(v) { var m = String(v || '').match(/(?:^|\D)(\d{3})-(\d{4})(?!\d)/); return m ? m[1] + m[2] : ''; }
    var ja = list.filter(function (a) { return a.ja && !a.en && !a.vi; }), en = list.filter(function (a) { return a.en && !a.ja && (zip(a.en) || /\bjapan\b/i.test(a.en)); });
    ja.forEach(function (j) {
      var z = zip(j.ja), hit = en.filter(function (e) { return !e.ja && z && zip(e.en) === z; })[0];
      if (!hit && ja.length === 1 && en.length === 1 && !(z && zip(en[0].en))) hit = en[0];
      if (!hit) return;
      hit.ja = j.ja; if (!hit.label) hit.label = j.label; if (!hit.tel) hit.tel = j.tel;
      list = list.filter(function (x) { return x !== j; });
    });
    return list;
  }
  // Gộp các văn phòng cùng một nơi (mặt Việt và mặt Anh) thành một nhóm
  function mergeOffices(list) {
    var out = [];
    list.forEach(function (a) {
      var k = okey(a.label, [a.en, a.vi, a.ja].join(' ')), hit = k && out.filter(function (b) { return okey(b.label, [b.en, b.vi, b.ja].join(' ')) === k; })[0];
      if (!hit) { out.push(a); return; }
      ['en', 'vi', 'ja'].forEach(function (l) { if (a[l] && a[l] !== hit[l]) hit[l] = hit[l] ? hit[l] + ' ' + a[l] : a[l]; });
      if (!hit.label) hit.label = a.label;
      if (!hit.tel) hit.tel = a.tel;
    });
    return out;
  }
  /* Mã bưu điện Nhật (〒144-0045) luôn là một phần của địa chỉ tiếng Nhật: chuẩn hóa dấu 〒 (máy hay đọc thành
     T, 干, F hoặc mất hẳn) rồi ghép vào dòng địa chỉ chữ Nhật đứng ngay sau, hoặc ngay trước nếu in bên dưới. */
  var ZIP = /^(〒|[干〶〠TＴFテ〤=+](?=\s?[0-9０-９]{3}\s?[-‐‑‒–—―ー－−一]))?\s?([0-9０-９]{3})\s?[-‐‑‒–—―ー－−一]\s?([0-9０-９]{4})(?![-‐－0-9０-９])/;
  var JADDR = /[都道府県市区郡町村丁]|番地/;
  function half(s) { return s.replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); }); }
  function joinZip(lines) {
    var out = [], i, m;
    function ja(x) { return x != null && JA.test(x) && JADDR.test(x) && !ZIP.test(x) && !TEL.test(x); }
    for (i = 0; i < lines.length; i++) {
      m = lines[i].match(ZIP);
      var rest = m ? lines[i].slice(m[0].length).trim() : '';
      // Số trần không có dấu 〒 chỉ được coi là mã bưu điện khi đứng cạnh địa chỉ Nhật; chữ Latin theo sau thì để nguyên
      if (!m || (rest && !JA.test(rest)) || !(m[1] || JA.test(rest) || ja(lines[i + 1]) || ja(out[out.length - 1]))) { out.push(lines[i]); continue; }
      var zip = '〒' + half(m[2]) + '-' + half(m[3]);
      if (rest) out.push(zip + ' ' + rest);
      else if (ja(lines[i + 1])) { out.push(zip + ' ' + lines[i + 1]); i++; }
      else if (ja(out[out.length - 1])) out[out.length - 1] = zip + ' ' + out[out.length - 1];
      else out.push(zip);
    }
    return out;
  }
  function parseText(t) {
    var c = blank(), raw = String(t || '');
    c.emails = dedupeList(raw.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [], true);
    var lines = raw.replace(/[ \t\u3000]+/g, ' ')
      .replace(/ (?=(tel|t[eo][lk]|phone|fax|mobile|cell|hotline|đt|điện thoại|di động|電話|携帯)\s*([.:：]|[+(]?\d))/gi, '\n')
      .replace(/ (?=(e-?mail|web(site)?|tax code|vat code|mst)\s*[.:：])/gi, '\n')
      .split(/\n+/).map(function (s) { return s.trim().replace(/^[\s|•·*_~"'‘’—–\-©®@%()\[\]]+/, '').replace(/^[A-Z] (?=[A-Z][a-z])/, '').replace(/^\d (?=(Add\b|[A-ZÀ-Ỹ]{2,}))/, ''); }).filter(function (s) { return s.length > 1 && /[\p{L}\p{N}]/u.test(s); });
    lines = joinZip(joinLabels(lines));
    for (var k = 1; k + 1 < lines.length; k++) {
      var pv = lines[k - 1], q = lines[k], nx = lines[k + 1];
      if (isAddr(pv) && !isAddr(q) && !/[\d,@]/.test(q) && !TI.test(nx) && !AD.test(nx) && !OFF.test(nx) && !/[:：]/.test(nx) && PLACE_P.test(plain(nx)) && !TEL.test(q) && !MOB.test(q)) { lines[k] = nx; lines[k + 1] = q; }
    }
    var offices = [], cur = null, mob = [], land = [], left = [], titles = [], prevAddr = false, orphans = [];
    function open(label) { cur = { label: label || '', ja: '', lat: '', tel: '', closed: false }; offices.push(cur); prevAddr = !!label; }
    function add(s) { s = s.replace(/(^|\s)(\p{L}{3,})\s+\2(?=\s|,|$)/giu, '$1$2'); var k = JA.test(s) ? 'ja' : 'lat'; cur[k] = joinAddr(cur[k], s); prevAddr = true; }
    function empty(o) { return !o.ja && !o.lat; }
    lines.forEach(function (s, i) {
      var was = prevAddr, m; prevAddr = false;
      if (/@/.test(s)) return;
      if ((m = s.match(/((?:tax|vat)\s*(code|id|no\.?)?|mst|mã số thuế)(?![a-zà-ỹ])[^\d]{0,4}([\d-]{9,14})/i))) { c.tax = m[3]; return; }
      if ((m = s.match(/(https?:\/\/)?www\.[\w-]+(\.[\w-]+)+(\/\S*)?/i)) && !AD.test(s)) { if (!c.website) c.website = m[0]; return; } // đuôi riêng của hãng: www.vn.sharp
      if ((m = s.match(/(https?:\/\/)?(www\.)?[\w-]+(\.[\w-]+)*\.(com|vn|jp|net|org|asia|info|biz)(\.[a-z]{2})?\b(\/\S*)?/i)) && !AD.test(s)) { if (!c.website) c.website = m[0]; return; }
      if (FAX.test(s)) return;
      var isMob = MOB.test(s), isTel = !isMob && TEL.test(s), body = s;
      if (isMob || isTel) body = s.replace(isMob ? MOB : TEL, '').replace(/B(?=\d)/g, '8').replace(/O(?=\d)/g, '0');
      var nums = (body.match(NUM) || []).reduce(function (a, x) { return a.concat(splitNums(x.trim())); }, []).filter(function (x) { var n = x.replace(/\D/g, '').length; return n >= 9 && n <= 14; });
      if (!nums.length && (isTel || isMob) && body.replace(/\D/g, '').length >= 8) nums = [body]; // có ký tự đọc nhầm: giữ nguyên để người dùng thấy và sửa
      if (nums.length && (isMob || isTel || body.replace(NUM, '').replace(/[^\p{L}]/gu, '').length < 4)) {
        nums.forEach(function (x) {
          if (!isMob && !isTel && !/^[+(0]/.test(x.trim()) && !/^(84|81)/.test(x.replace(/\D/g, '')) && !c.tax) { c.tax = x.replace(/\D/g, ''); return; }
          x = fixCc(x.trim()).replace(/^\(\+?(\d+)\)/, '+$1').replace(/^\((?=[^)]*$)/, '').replace(/^([^(]*)\)/, '$1');
          var d = x.replace(/\D/g, '');
          if (isMob || (/^(84|0)[35789]\d{8}$/.test(d) && !(cur && cur.ja && /^0/.test(d))) || /^(81|0)[789]0\d{8}$/.test(d)) mob.push(x);
          else if (cur && !empty(cur) && !cur.tel) { cur.tel = x; cur.closed = true; }
          else land.push(x);
        });
        return;
      }
      if ((m = s.match(/^add\s*[:：]?\s+(\d.*)$/i))) { open(latLang(m[1]) === 'en' ? 'Head office' : 'Trụ sở'); add(m[1]); return; }
      m = s.match(/^(.{2,45}?)\s*[:：]\s*(.*)$/);
      if (m && HEADL.test(plain(m[1]).trim())) { open(latLang(m[2] || '') === 'en' ? 'Head office' : 'Trụ sở'); if (m[2]) add(m[2]); return; }
      if (m && OFF.test(m[1]) && !CO.test(m[1])) { open(editDist(plain(m[1]).trim(), 'head office') <= 2 ? 'Head Office' : m[1]); if (m[2]) add(m[2]); return; }
      // "Địa Chỉ:" gạch chân hay bị đọc thành "Dia Chi:", "Bia Chỉ:"
      if (m && isAddrLabel(m[1]) && !ADL.test(s)) { if (!cur || !empty(cur)) open(''); if (m[2]) add(m[2]); else prevAddr = true; return; }
      if ((m = s.match(/^([^\s:：,]{2,4} ch[^\s:：,]{1,2})\s*[.:：]?\s+(.+)$/i)) && isAddrLabel(m[1]) && /,/.test(m[2])) { if (!cur || !empty(cur)) open(''); add(m[2]); return; }
      if ((m = s.match(/^(\S{0,12}(?:本社|本店|支店|支社|営業所|事務所|工場|オフィス))\s*[:：]?\s*(〒.+|\S*[都道府県市区].*\d.*)$/))) { open(m[1]); add(m[2]); return; }
      if (OFF.test(s) && s.length < 45 && !/\d/.test(s) && !CO.test(s) && !TI.test(s)) { open(s); return; }
      if (ADL.test(s)) { if (!cur || !empty(cur)) open(''); add(s.replace(ADL, '')); return; }
      if (CO.test(s) && !(was && AD.test(s))) {
        var l = langOf(s); if (!c.company[l]) c.company[l] = s; return;
      }
      var lk = strongKey(s), ck = cur && okey(cur.label, cur.lat + ' ' + cur.ja);
      // Dòng thành phố lạc cột thì chuyển về đúng văn phòng; "Hanoi Head Office" + "Hanoi City" là cùng một nơi
      var lo = orphans[orphans.length - 1];
      if (lo && lo.i === i - 1 && addrLevels(s).length && addrLevels(s).every(function (v) { return v >= 5; })) { lo.s = joinAddr(lo.s, s); lo.i = i; return; }
      if (lk && ck && lk !== ck && was && !AD.test(s) && strongKey(cur.label + ' ' + cur.lat) !== lk) { orphans.push({ k: lk, s: s, i: i, from: cur }); return; }
      if (AD.test(s) || addrLike(s) || (cur && was && !cur.closed && cur.ja && /(ビル|タワー|プラザ|[0-9０-９]\s?階|階$)/.test(s) && !TI.test(s)) || (cur && !cur.closed && was && (empty(cur) || PLACE.test(s) || PLACE_P.test(plain(s)) || (/,$/.test(cur.lat) && s.split(' ').length >= 2)) && !TI.test(s))) {
        var full = cur && !JA.test(s) && addrLevels(cur.lat).some(function (v) { return v >= 5; }), lv = addrLevels(s)[0];
        // Địa chỉ trên đã tới tỉnh/thành mà dòng này lại bắt đầu từ số nhà, tên đường: là địa chỉ thứ hai
        if (!cur || cur.closed || (/〒/.test(s) && cur.ja) || (full && (lv === 1 || lv === 2))) open('');
        add(s); return;
      }
      if (!/(銀行|証券|保険|商事|商会|工業|電機|製作所|ホールディングス)グループ$/.test(s.replace(/\s/g, '')) && (TI.test(JA.test(s) ? s.replace(/\s/g, '') : s) || DEPT.test(s) || LIC.test(s) || CERT.test(s) || PROF.test(s)) && s.length < 70) { titles.push(i); var h = halves(s); h.ja = h.ja.replace(/([\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])/g, '$1'); ['ja', 'lat'].forEach(function (k) { if (!h[k] || (k === 'lat' && !/[\p{L}]{3}/u.test(h[k]))) return; var g = k === 'ja' ? 'ja' : langOf(h[k]); c.title[g] = c.title[g] ? c.title[g] + '\n' + h[k] : h[k]; }); return; }
      left.push({ s: s, i: i });
    });
    // Tên người: 2-5 từ viết hoa chữ đầu; ưu tiên dòng sát chức danh, dòng in hoa, dòng khớp với email
    var user = plain((c.emails[0] || '').split('@')[0]), bestV = 1, bestE = 1, enAt = -1;
    left.forEach(function (x) {
      var h = halves(x.s), w = h.lat.split(' '), near = Math.min.apply(null, titles.map(function (k) { return Math.abs(k - x.i); }).concat(9)), pt = near === 1 ? 3 : near === 2 ? 1 : 0;
      if (h.ja && h.ja.length <= 9 && /^[\u3400-\u9fff]{1,4} ?[\u3040-\u30ff\u3400-\u9fff]{1,5}$/.test(h.ja) && !c.name.ja) c.name.ja = h.ja;
      // Tên người nước ngoài in bằng katakana (チャン カン リー): 2-4 cụm, không lẫn chữ Latin
      else if (!h.lat && !c.name.ja && /^[\u30a0-\u30ff]{1,8}([ \u3000・][\u30a0-\u30ff]{1,8}){1,3}$/.test(h.ja.replace(/\s+/g, ' ').trim()) && h.ja.length <= 22) c.name.ja = h.ja.replace(/\s+/g, ' ').trim();
      if (w.length < 2 || w.length > 5 || PLACE.test(h.lat) || !w.every(function (k) { return /^\p{Lu}[\p{L}.'’-]*$/u.test(k); })) return;
      if (h.lat === h.lat.toUpperCase()) pt += 2;
      if (VI.test(h.lat)) pt += HO[plain(w[0])] ? 2 : 1; // bắt đầu bằng họ người Việt: đủ để nhận là tên dù thẻ không có chức danh, email
      if (user && w.some(function (k) { return k.length > 1 && user.indexOf(plain(k)) >= 0; })) pt += 4;
      if (VI.test(h.lat) ? pt > bestV : pt > bestE) {
        if (VI.test(h.lat)) bestV = pt; else bestE = pt;
        if (VI.test(h.lat)) { var fam = HO[plain(w[0])]; if (fam) w[0] = w[0] === w[0].toUpperCase() ? fam.toUpperCase() : fam.charAt(0).toUpperCase() + fam.slice(1); c.name.vi = w.join(' '); }
        else { c.name.en = h.lat; enAt = x.i; }
      }
    });
    // OCR bỏ dấu ở dòng tên in hoa (TRẦN KHÁNH LY -> TRAN KHANH LY) nhưng ngay dưới là chức danh tiếng Việt có dấu và thẻ không có tên Việt nào khác: đó là tên Việt
    if (enAt >= 0 && !c.name.vi && HO[plain(c.name.en.split(' ')[0])] && VI.test(lines[enAt + 1] || '')) {
      var fw = c.name.en.toLowerCase().split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }), fm = HO[plain(fw[0])]; fw[0] = fm.charAt(0).toUpperCase() + fm.slice(1); c.name.vi = fw.join(' '); c.name.en = '';
    }
    orphans.forEach(function (o) {
      // Văn phòng ngay phía trên chưa có tỉnh/thành và không văn phòng nào khác đang thiếu đúng nơi này: là dòng tiếp theo của nó
      var wait = offices.some(function (x) { return x !== o.from && okey(x.label, x.lat + ' ' + x.ja) === o.k && strongKey(x.lat) !== o.k; });
      if (!wait && !strongKey(o.from.label) && addrContinues(o.from.lat, o.s)) { o.from.lat = joinAddr(o.from.lat, o.s); return; }
      var hit = offices.filter(function (x) { return okey(x.label, x.lat + ' ' + x.ja) === o.k; })[0] || offices.filter(function (x) { return strongKey(x.label + ' ' + x.lat) === o.k; })[0];
      if (hit) hit.lat = hit.lat ? hit.lat.replace(/[\s,]+$/, '') + ', ' + o.s : o.s;
      else offices.push({ label: '', ja: '', lat: o.s, tel: '', closed: false });
    });
    var ads = offices.filter(function (o) { return !empty(o) || o.tel; }).map(function (o) {
      var a = { label: o.label.replace(/[\s:：.]+$/, ''), en: '', ja: o.ja, vi: '', tel: o.tel }, x = o.lat.replace(/[\s.,]+$/, '').replace(/\b([CVX])ll\b/g, '$1II'); // CII, VII hay bị đọc thành Cll, Vll
      if (x) a[latLang(x)] = x;
      return a;
    });
    ads = pairJapan(pairOffices(mergeOffices(joinBroken(ads))));
    if (ads.length) c.addresses = ads;
    c.phones = mob.concat(land).filter(function (v, i, a) { return a.findIndex(function (w) { return w.replace(/\D/g, '') === v.replace(/\D/g, ''); }) === i; });
    if (c.tax) c.phones = c.phones.filter(function (v) { return v.replace(/\D/g, '') !== c.tax.replace(/\D/g, ''); }); // mã số thuế ở mặt kia bị đọc thành số điện thoại
    if (!c.phones.length) c.phones = [''];
    if (!c.emails.length) c.emails = [''];
    return caseFix(applyPhones(splitDept(splitCert(c))));
  }

  /* Nhiều thẻ: lần lượt xác nhận từng thẻ */
  function startQueue(list) { queue = { list: list, i: 0 }; keepImages(); showQueue(); }
  function showQueue() {
    var q = queue, it = q.list[q.i];
    keepState();
    form(it.c, it.finals, null);
  }
  function nextInQueue() {
    if (!queue) return false;
    queue.i++;
    if (queue.i < queue.list.length) { showQueue(); return true; }
    dropDraft();
    return false;
  }

  /* ---------- việc duyệt dở: cất trên máy để thoát ra vẫn làm tiếp được ----------
   * 'img' = ảnh của từng thẻ (ghi 1 lần), 'st' = chữ đã đọc/đã sửa và thẻ đang đứng. Thẻ đã bấm Lưu nằm trong danh bạ rồi. */
  function draftDb(mode, fn) {
    return new Promise(function (res, rej) {
      var q = indexedDB.open('sh-draft', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('f'); };
      q.onerror = function () { rej(q.error); };
      q.onsuccess = function () {
        var db = q.result, tx = db.transaction('f', mode), out = fn(tx.objectStore('f'));
        tx.oncomplete = function () { db.close(); res(out && out.result); };
        tx.onerror = tx.onabort = function () { db.close(); rej(tx.error); };
      };
    });
  }
  var draftQ = Promise.resolve(), keepT = null;
  function chain(f) { return draftQ = draftQ.then(f).catch(function () { }); }
  function keepImages() {
    var list = queue.list;
    chain(function () {
      return Promise.all(list.map(function (it) { return Promise.all((it.finals || []).map(toBlob)); }))
        .then(function (b) { return draftDb('readwrite', function (o) { o.put(b, 'img'); }); });
    });
  }
  /* Thẻ duyệt dở giữ cả chữ gốc trên ảnh (t) và các ô người dùng đã sửa (ed). Tăng PARSEVER mỗi khi cách xếp chữ vào ô
     thay đổi: mở lại thẻ dở thì xếp lại từ chữ gốc bằng cách mới, ô đã sửa tay giữ nguyên. */
  var PARSEVER = 3;
  function edKey(p) { return /^(name|dept|title|cert|company)\./.test(p) ? p : p.split('.')[0]; }
  function markEd(c, p) { var it = queue && queue.list[queue.i]; if (it && it.c === c) (it.ed = it.ed || {})[edKey(p)] = 1; }
  function reparse(c, txt, ed) {
    var n = parseText(txt);
    Object.keys(ed).forEach(function (k) {
      var q = k.split('.');
      if (q[1]) { n[q[0]] = ml(n[q[0]]); n[q[0]][q[1]] = c[q[0]] ? c[q[0]][q[1]] : ''; } else n[k] = c[k];
    });
    if (ed.phones) n.telKind = c.telKind;
    if (!any(n.company).length) n.company = c.company; // công ty có thể đã được đọc bù
    Object.keys(c).forEach(function (k) { if (!(k in n)) n[k] = c[k]; });
    return n;
  }
  // Thẻ dở từ bản cũ không có chữ gốc: đọc lại ảnh trên máy, chỉ bù phòng ban và chức vụ còn thiếu
  function readAgain(it) {
    var ts = [], p = Promise.resolve();
    it.finals.forEach(function (f) {
      p = p.then(function () { return ocrQ = ocrQ.catch(function () { }).then(ocrWorker).then(function (w) { return w.recognize(f); }).then(function (r) { ts.push(layoutText(r && r.data)); }); });
    });
    return p.then(function () { return fillPost(it.c, parseText(ts.join('\n')), it.ed || {}); });
  }
  function fillPost(c, n, ed) {
    var ch = false;
    function flat(v) { return SH.norm(v).replace(/[^\p{L}\p{N}]+/gu, ''); }
    LG.forEach(function (l) {
      if (ed['dept.' + l] || ed['title.' + l]) return;
      var old = [c.dept[l], c.title[l]].join('\n').split('\n').map(str).filter(Boolean), D = str(n.dept[l]).split('\n').filter(Boolean), P = str(n.title[l]).split('\n').filter(Boolean), all = D.concat(P).map(flat);
      if (all.length <= old.length || !old.every(function (x) { return all.indexOf(flat(x)) >= 0; })) return; // chỉ nhận khi bản đọc lại chứa đủ mọi dòng cũ
      function mine(x) { return old.filter(function (y) { return flat(y) === flat(x); })[0] || x; }
      c.dept[l] = D.map(mine).join('\n'); c.title[l] = P.map(mine).join('\n'); ch = true;
    });
    return ch;
  }
  function freshen(list, todo) {
    var it = todo.shift(); if (!queue || queue.list !== list || !it) return;
    (it.old && it.finals.length ? readAgain(it) : Promise.resolve(false)).then(function (ch) {
      it.old = false;
      if (ch && queue && queue.list === list) {
        keepState();
        if (fui.c === it.c && root) {
          var show = function () { if (fui.c !== it.c || !root || !root.querySelector('.sc-bd')) return; var y = root.querySelector('.sc-bd').scrollTop; form(it.c, it.finals, null); root.querySelector('.sc-bd').scrollTop = y; };
          var a = document.activeElement; // đang gõ dở thì đợi gõ xong mới vẽ lại
          if (moving || (a && a.dataset && a.dataset.p && root.contains(a))) { it.redraw = show; } else show();
        }
      }
    }).catch(function () { }).then(function () { freshen(list, todo); });
  }
  function keepState() {
    clearTimeout(keepT); if (!queue || queue.list.length < 1) return;
    var st = { i: queue.i, v: PARSEVER, cards: queue.list.map(function (it) { return it.c; }), src: queue.list.map(function (it) { return { t: it.txt || '', ed: it.ed || {} }; }) }, json = JSON.stringify(st);
    chain(function () { return draftDb('readwrite', function (o) { o.put(JSON.parse(json), 'st'); }); });
  }
  function keepSoon() { clearTimeout(keepT); keepT = setTimeout(keepState, 500); }
  function dropDraft() { clearTimeout(keepT); return chain(function () { return draftDb('readwrite', function (o) { o.clear(); }); }); }
  function draftInfo() {
    return draftQ.then(function () { return draftDb('readonly', function (o) { return o.get('st'); }); })
      .then(function (st) { return st && st.i < st.cards.length ? { left: st.cards.length - st.i, total: st.cards.length } : null; })
      .catch(function () { return null; });
  }
  function resumeDraft() {
    var st, imgs;
    return draftDb('readonly', function (o) { return o.get('st'); }).then(function (x) { st = x; return draftDb('readonly', function (o) { return o.get('img'); }); })
      .then(function (x) {
        imgs = x || [];
        if (!st || st.i >= st.cards.length) return;
        return Promise.all(st.cards.map(function (c, i) {
          if (i < st.i) return { c: c, finals: [] };
          var sr = (st.src && st.src[i]) || { t: '', ed: {} }, old = st.v !== PARSEVER, ed = sr.ed || {};
          if (old && sr.t) c = reparse(c, sr.t, ed);
          else if (old && !Object.keys(ed).length) splitDept(splitCert(fixLang(c))); // thẻ đọc từ bản cũ có thể còn chữ nằm sai ô
          return Promise.all((imgs[i] || []).map(function (b) {
            return createImageBitmap(b).then(function (bm) { var cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; cv.getContext('2d').drawImage(bm, 0, 0); return cv; });
          })).then(function (f) { return { c: c, finals: f, txt: sr.t, ed: ed, old: old && !sr.t }; });
        })).then(function (list) { queue = { list: list, i: st.i }; showQueue(); freshen(list, list.slice(st.i)); });
      }).catch(function () { SH.toast(T('Không mở lại được các thẻ đang duyệt dở', 'Couldn’t reopen the pending cards', '未確認の名刺を開けません'), 4000); });
  }
  window.addEventListener('pagehide', function () { if (queue) keepState(); });

  /* ---------- 5. xác nhận / sửa ---------- */
  var fui = { c: null, open: {}, full: false, hi: 0, x: 0, y: 0, z: 1 };
  var NEXT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var rereadTried = new WeakSet();
  function reread(c, finals, existing) {
    rereadTried.add(c);
    Promise.all(finals.map(function (f) { return toBlob(shrink(f, 1300)); }))
      .then(function (bs) { return SH.gemini(prompt(bs.length, ''), bs, { fast: true, chunkPrompt: function (n) { return prompt(n, ''); } }); })
      .then(function (r) {
        var got = parseText(aiLines(r));
        if (any(got.company).length && !any(c.company).length) { c.company = got.company; if (fui.c === c) form(c, finals, existing); }
      }).catch(function () { });
  }
  function form(c, finals, existing, manual) {
    if (fui.c !== c) fui = { c: c, open: {}, full: false, man: false, hi: 0, x: 0, y: 0, z: 1 };
    if (manual) { fui.man = true; }
    var man = fui.man, mine = man ? SH.lang() : 'en'; // nhập tay: hiện sẵn một ô theo ngôn ngữ app cho mỗi mục
    var full = fui.full, open = fui.open;
    applyPhones(c); c.cert = ml(c.cert); c.dept = ml(c.dept); if (SH.kana) c.kana = c.kana ? SH.kana.fixOrder(c.kana, c) : c.kanaAuto ? '' : SH.kana.fromName(c);
    if (!c.emails || !c.emails.length) c.emails = [''];
    if (!c.phones || !c.phones.length) c.phones = [''];
    if (!c.addresses || !c.addresses.length) c.addresses = blank().addresses;
    // Ô chữ tự cao theo nội dung để đọc đủ; ô số điện thoại giữ một dòng
    function inp(path, val, ph, type) {
      if (type !== 'tel') return '<textarea class="sc-in sc-au" rows="1" data-p="' + path + '" placeholder="' + esc(ph) + '" autocomplete="off"' + (type === 'email' || path === 'website' ? ' inputmode="' + (type || 'url') + '" autocapitalize="off" autocorrect="off" spellcheck="false"' : '') + '>' + esc(val) + '</textarea>';
      return '<input class="sc-in" data-p="' + path + '" type="' + (type || 'text') + '" placeholder="' + esc(ph) + '" value="' + esc(val) + '" autocomplete="off">';
    }
    // Các dòng ngôn ngữ: chỉ hiện dòng có dữ liệu; bấm nhãn để mở đủ dòng, bấm lại để thu gọn
    function rows(key, obj) {
      var isOpen = full || open[key];
      var blank = (man ? key !== 'cert' : key === 'name' || key === 'company') && !LG.some(function (l) { return str(obj[l]); }); // tên và công ty là trường quan trọng: chưa đọc được thì vẫn hiện ô trống để nhập
      return LG.filter(function (l) { return isOpen || str(obj[l]) || (blank && l === mine); }).map(function (l) {
        return '<div class="sc-r"><button class="sc-lg' + (isOpen ? ' on' : '') + '" data-tog="' + key + '">' + l.toUpperCase() + '</button>' + inp(key + '.' + l, obj[l] || '', '—') + '</div>' +
          (key === 'name' && l === 'ja' ? '<div class="sc-r"><span class="sc-tel">カナ</span>' + inp('kana', c.kana, 'ヤマダ タロウ') + '</div>' : '');
      }).join('');
    }
    function group(key, obj, title) {
      var h = rows(key, obj);
      return h ? '<div class="sc-g" data-g="' + key + '"><h4>' + esc(title) + '</h4>' + h + '</div>' : '';
    }
    var GT = groupTitles(), body = GKEYS.map(function (k) { return group(k, c[k], GT[k]); }).join('');
    var adr = c.addresses.map(function (a, i) {
      var k = 'addresses.' + i, has = a.label || a.tel || LG.some(function (l) { return str(a[l]); });
      if (!has && !full && !(man && !i)) return '';
      return '<div class="sc-addr" data-i="' + i + '">' + ((a.label || full) ? inp(k + '.label', a.label || '', T('Tên địa chỉ (vd: VP Hà Nội)', 'Label (e.g. Hanoi office)', '名称（例：ハノイ支店）')) : '') + rows(k, a) +
        ((a.tel || full) ? '<div class="sc-r"><span class="sc-tel">☎</span>' + inp(k + '.tel', a.tel || '', '+84 24 xxxx xxxx', 'tel') + '</div>' : '') + '</div>';
    }).join('');
    if (adr || full) body += '<div class="sc-g" data-g="addresses"><h4>' + T('Địa chỉ', 'Addresses', '住所') + '</h4>' + adr + (full ? '<button class="sc-add" data-add="addresses">＋ ' + T('Thêm địa chỉ', 'Add address', '住所を追加') + '</button>' : '') + '</div>';
    var pr = c.phones.map(function (p, i) { return { p: str(p), i: i }; }).filter(function (x) { return full || x.p || (man && !x.i); }).map(function (x) {
      var kd = SH.telKind(c, x.p);
      return '<div class="sc-r"><select class="sc-kind" data-kind="' + x.i + '" aria-label="' + T('Loại số', 'Number type', '番号の種類') + '">' + ['m', 'o'].map(function (k) { return '<option value="' + k + '"' + (k === kd ? ' selected' : '') + '>' + SH.telLabel(k) + '</option>'; }).join('') + '</select>' + inp('phones.' + x.i, c.phones[x.i] || '', '—', 'tel') + '</div>';
    }).join('');
    if (pr || full) body += '<div class="sc-g" data-g="phones"><h4>' + T('Điện thoại', 'Phone', '電話') + '</h4>' + pr + (full ? '<button class="sc-add" data-add="phones">＋ ' + T('Thêm số', 'Add number', '番号を追加') + '</button>' : '') + '</div>';
    var em = c.emails.map(function (p, i) { return { p: str(p), i: i }; }).filter(function (x) { return full || x.p || (man && !x.i); }).map(function (x) { return '<div class="sc-r">' + inp('emails.' + x.i, c.emails[x.i] || '', '—', 'email') + '</div>'; }).join('');
    if (em || full) body += '<div class="sc-g"><h4>' + T('Email', 'Email', 'メール') + '</h4>' + em + (full ? '<button class="sc-add" data-add="emails">＋ ' + T('Thêm email', 'Add email', 'メールを追加') + '</button>' : '') + '</div>';
    if (full || c.tax) body += '<div class="sc-g" data-g="tax"><h4>' + T('Mã số thuế', 'Tax code', '税コード') + '</h4><div class="sc-r">' + inp('tax', c.tax || '', '—') + '</div></div>';
    if (full || c.website) body += '<div class="sc-g"><h4>' + T('Website', 'Website', 'ウェブサイト') + '</h4>' + inp('website', c.website || '', '—') + '</div>';
    if (full || c.note) body += '<div class="sc-g"><h4>📝 ' + T('Ghi chú riêng', 'Private note', '自分用メモ') + '</h4><textarea class="sc-in" data-p="note" rows="3">' + esc(c.note || '') + '</textarea></div>';
    if (!existing) body += linkHTML(c);
    if (existing && after && (c.images || []).length) body = '<div class="rr-img"></div>' + body; // sửa từ màn Đọc lại thẻ: có ảnh thẻ để nhìn mà sửa
    body += '<div class="sc-more"><button class="sc-ghost" data-a="expand">' + (full ? '－ ' + T('Thu gọn', 'Collapse', '折りたたむ') : '＋ ' + T('Mở rộng thủ công', 'More fields', '項目を追加')) + '</button></div>';
    var multi = !existing && queue && queue.list.length > 1;
    var title = existing ? T('Sửa liên hệ', 'Edit contact', '連絡先を編集') : man ? T('Thêm liên hệ', 'New contact', '連絡先を追加') : multi ? T('Thẻ ' + (queue.i + 1) + '/' + queue.list.length, 'Card ' + (queue.i + 1) + '/' + queue.list.length, '名刺 ' + (queue.i + 1) + '/' + queue.list.length) : T('Thẻ mới', 'New card', '新しい名刺');
    page(title, body, (multi ? '<div class="sc-ftp"><button class="sc-ghost" data-a="later">' + T('Để lại, làm sau', 'Do later', 'あとで確認') + '</button><button class="sc-ghost" data-a="skipc">' + T('Bỏ qua thẻ này', 'Skip this card', 'スキップ') + '</button></div>' : '') + '<button class="btnp" data-a="save">✓ ' + T('Lưu', 'Save', '保存') + (multi && queue.i < queue.list.length - 1 ? T(' và sang thẻ tiếp', ' and next', 'して次へ') : '') + '</button>',
      existing ? backEdit : queue && (saved || queue.i || !shots.length) ? leave : (shots.length ? review : close));
    var bd = root.querySelector('.sc-bd');
    if (bd.querySelector('.rr-img')) rrPhotos(c);
    var lt = root.querySelector('[data-a=later]'); if (lt) lt.onclick = laterCard;
    var sk = root.querySelector('[data-a=skipc]'); if (sk) sk.onclick = function () { if (!nextInQueue()) done(); };
    if (finals && finals.length) { bd.insertAdjacentHTML('beforebegin', '<div class="sc-hw"><div class="sc-bl"></div><div class="sc-hf"><div class="sc-hero"></div></div></div>'); buildHero(finals); }
    function grow() { bd.querySelectorAll('.sc-au').forEach(fit); }
    relay = function () { if (finals && finals.length) { fui.x = fui.y = 0; fui.z = 1; buildHero(finals); } grow(); };
    grow(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(grow);
    bd.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.target.classList.contains('sc-au') && !/^(title|dept)\./.test(e.target.dataset.p)) { e.preventDefault(); e.target.blur(); } });
    bd.addEventListener('input', function (e) {
      var p = e.target.dataset.p; if (!p) return;
      if (e.target.classList.contains('sc-au')) { if (/\n/.test(e.target.value) && !/^(title|dept)\./.test(p)) e.target.value = e.target.value.replace(/\s*\n\s*/g, ' '); fit(e.target); }
      if (/^phones\./.test(p)) { // loại số đi theo số đang sửa; số mới gõ thì tự đoán lại khi chưa chọn tay
        var old = String(c.phones[p.slice(7)] || '').replace(/\D/g, ''), nw = e.target.value.replace(/\D/g, ''), sel = e.target.parentNode.querySelector('.sc-kind');
        if (c.telKind && c.telKind[old] && nw !== old) { c.telKind[nw] = c.telKind[old]; delete c.telKind[old]; }
        if (sel) sel.value = SH.telKind(c, e.target.value);
      }
      var parts = p.split('.'), o = c; for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = e.target.value; markEd(c, p);
      if (queue) keepSoon();
    });
    fieldDrag(bd, c, function (then) { form(c, finals, existing); then(root.querySelector('.sc-bd')); });
    bd.addEventListener('focusout', function () {
      setTimeout(function () { var it = queue && queue.list[queue.i], a = document.activeElement; if (it && it.c === c && it.redraw && !(a && a.dataset && a.dataset.p)) { var f = it.redraw; it.redraw = null; f(); } }, 60);
    });
    bd.addEventListener('change', function (e) {
      if (!e.target.classList.contains('sc-kind')) return;
      c.telKind = c.telKind || {}; c.telKind[String(c.phones[e.target.dataset.kind] || '').replace(/\D/g, '')] = e.target.value;
      if (queue) keepSoon();
    });
    bd.addEventListener('click', function (e) {
      var lk = e.target.closest('[data-lk],.sc-lk [data-ev]');
      if (lk) return linkClick(c, lk);
      var y = bd.scrollTop, a = e.target.closest('[data-add]'), t = e.target.closest('[data-tog]');
      if (a) { var k = a.dataset.add; c[k].push(k === 'addresses' ? { label: '', en: '', ja: '', vi: '', tel: '' } : ''); }
      else if (t) { open[t.dataset.tog] = !open[t.dataset.tog]; }
      else return;
      form(c, finals, existing); root.querySelector('.sc-bd').scrollTop = y;
    });
    root.querySelector('[data-a=expand]').onclick = function () { var y = bd.scrollTop; fui.full = !fui.full; form(c, finals, existing); root.querySelector('.sc-bd').scrollTop = y; };
    root.querySelector('[data-a=save]').onclick = function () { confirmSave(c, finals, existing); };
    // Không có tên công ty: báo ngay khi nhập, không cho lưu; thẻ mới được Gemini đọc lại một lần để tìm công ty
    var sv = root.querySelector('[data-a=save]'), cw = document.createElement('div');
    cw.className = 'sc-cowarn'; cw.hidden = true; cw.textContent = T('Chưa có tên công ty', 'Company name missing', '会社名がありません');
    bd.insertBefore(cw, bd.firstChild);
    function coCheck() {
      var has = Array.prototype.some.call(bd.querySelectorAll('[data-p^="company."]'), function (e) { return e.value.trim(); });
      cw.hidden = has; sv.disabled = !has; sv.style.opacity = has ? '' : '.4';
    }
    bd.addEventListener('input', function (e) { if (/^company\./.test(e.target.dataset.p || '')) coCheck(); });
    coCheck();
    if (!existing && finals && finals.length && !any(c.company).length && !rereadTried.has(c)) reread(c, finals, existing);
  }

  /* ---------- kéo cả ô sang ô khác khi chữ nằm sai mục ----------
   * Nhấn giữ một ô rồi kéo: các ô nhận được hiện ra (kể cả ô đang trống), thả vào ô nào thì chữ chuyển sang ô đó.
   * Phòng ban, chức vụ, chứng chỉ, địa chỉ, ghi chú đã có chữ thì nối thêm; ô chỉ có một giá trị (tên, công ty, số) thì đổi chỗ. */
  var GKEYS = ['name', 'dept', 'title', 'cert', 'company'], moving = false;
  function groupTitles() {
    return { name: T('Tên khách hàng', 'Name', '氏名'), dept: T('Phòng ban', 'Department', '部署'), title: T('Chức vụ', 'Position', '役職'), cert: T('Chứng chỉ', 'Qualification', '資格'), company: T('Công ty', 'Company', '会社'),
      addresses: T('Địa chỉ', 'Addresses', '住所'), phones: T('Điện thoại', 'Phone', '電話'), tax: T('Mã số thuế', 'Tax code', '税コード') };
  }
  function fKind(p) {
    return /^((name|dept|title|cert|company|addresses\.\d+)\.(en|ja|vi)|kana)$/.test(p) ? 'text' : /^(phones\.\d+|addresses\.\d+\.tel|tax)$/.test(p) ? 'num' : '';
  }
  function getP(c, p) { return p.split('.').reduce(function (o, k) { return o == null ? '' : o[k]; }, c) || ''; }
  function setP(c, p, v) {
    var q = p.split('.'), o = c;
    if (q[0] === 'addresses') while (c.addresses.length <= +q[1]) c.addresses.push({ label: '', en: '', ja: '', vi: '', tel: '' });
    for (var i = 0; i < q.length - 1; i++) o = o[q[i]];
    o[q[q.length - 1]] = v;
  }
  function moveField(c, from, to) {
    var a = str(getP(c, from)), b = str(getP(c, to)), k = to.split('.')[0], back = '';
    if (!a || from === to || !fKind(to) || fKind(from) !== fKind(to)) return false;
    var multi = /^(dept|title)$/.test(k);
    if (!multi) a = a.replace(/\s*\n\s*/g, k === 'addresses' || k === 'cert' ? ', ' : ' ');
    if (!b) b = a;
    else if (multi) b = b + '\n' + a;
    else if (k === 'cert') b = b + ', ' + a;
    else if (k === 'addresses' && !/\.tel$/.test(to)) b = b.replace(/[\s,]+$/, '') + ', ' + a;
    else { back = b; b = a; }
    setP(c, to, b); setP(c, from, back);
    if (from === 'kana' || to === 'kana') c.kanaAuto = true; // người dùng đã tự xếp: không tự điền đè lên
    markEd(c, from); markEd(c, to);
    return true;
  }
  function fieldDrag(bd, c, redraw) {
    var block = false;
    bd.addEventListener('click', function (e) {
      if (block) { block = false; e.stopImmediatePropagation(); e.preventDefault(); return; }
      // Trên màn cảm ứng, ô chưa mở nhận chạm qua cả dòng (để nhấn giữ không bật bôi đen chữ): chạm nhẹ thì mở ô để gõ
      var r = e.target.closest('.sc-r'); if (!r || e.target.closest('button,select,.sc-in')) return;
      var f = r.querySelector('.sc-in[data-p]'); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (x) { } }
    }, true);
    bd.addEventListener('contextmenu', function (e) { if (moving) e.preventDefault(); });
    bd.addEventListener('pointerdown', function (e) {
      block = false;
      var r = e.target.closest('.sc-r'), f = r && r.querySelector('.sc-in[data-p]');
      if (moving || !f || e.button || e.isPrimary === false || e.target.closest('select') || f === document.activeElement) return;
      var from = f.dataset.p, kind = fKind(from); if (!kind || !str(f.value)) return;
      var pid = e.pointerId, sx = e.clientX, sy = e.clientY, x = sx, y = sy, on = false, over = null, ghost = null, raf = 0;
      var timer = setTimeout(begin, 300);
      function begin() {
        on = moving = true; if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
        var s = window.getSelection && getSelection(); if (s) s.removeAllRanges();
        var top = r.getBoundingClientRect().top;
        slots(bd, c, from, kind); r.classList.add('sc-fsrc'); bd.classList.add('sc-moving');
        bd.scrollTop += r.getBoundingClientRect().top - top; // các ô trống vừa hiện ra không làm ô đang giữ chạy khỏi ngón tay
        ghost = document.createElement('div'); ghost.className = 'sc-fg'; ghost.textContent = f.value; ghost.style.width = f.offsetWidth + 'px';
        document.body.appendChild(ghost); place(); roll();
        if (navigator.vibrate) try { navigator.vibrate(12); } catch (z) { }
      }
      function place() {
        ghost.style.left = Math.max(6, Math.min(innerWidth - ghost.offsetWidth - 6, x - ghost.offsetWidth / 2)) + 'px'; ghost.style.top = (y - ghost.offsetHeight - 14) + 'px';
        var el = document.elementFromPoint(x, y), t = el && el.closest && el.closest('.sc-r'), q = t && bd.contains(t) && t.querySelector('[data-p],[data-slot]'), p = q && (q.dataset.p || q.dataset.slot);
        if (!p || p === from || fKind(p) !== kind) t = null;
        if (over !== t) { if (over) over.classList.remove('sc-drop'); if (t) t.classList.add('sc-drop'); over = t; }
      }
      function roll() {
        if (!on) return;
        var b = bd.getBoundingClientRect(), z = Math.min(30, b.height / 6), d = y < b.top + z ? y - b.top - z : y > b.bottom - z ? y - b.bottom + z : 0;
        if (d) { var was = bd.scrollTop; bd.scrollTop += Math.max(-12, Math.min(12, d / 3)); if (bd.scrollTop !== was) place(); }
        raf = requestAnimationFrame(roll);
      }
      function mv(ev) {
        if (ev.pointerId !== pid) return; x = ev.clientX; y = ev.clientY;
        if (!on) { if (Math.hypot(x - sx, y - sy) > 10) end(); return; }
        ev.preventDefault(); place();
      }
      function tm(ev) { if (on) ev.preventDefault(); }
      function end() {
        clearTimeout(timer); cancelAnimationFrame(raf);
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', no); document.removeEventListener('touchmove', tm);
      }
      function finish(to) {
        end(); if (!on) return; on = moving = false; ghost.remove();
        block = true; setTimeout(function () { block = false; }, 400);
        var keep = JSON.stringify(c), it = queue && queue.list[queue.i], ed = it && JSON.stringify(it.ed || {}), aim = to ? over.getBoundingClientRect().top : r.getBoundingClientRect().top, done = to && moveField(c, from, to);
        redraw(function (nb) {
          var n = nb.querySelector('[data-p="' + (done ? to : from) + '"]'), row = n && n.closest('.sc-r');
          if (row) nb.scrollTop += row.getBoundingClientRect().top - aim;
          if (!done) return;
          if (row) row.classList.add('sc-moved');
          if (queue) keepSoon();
          undoBar(function () {
            var o = JSON.parse(keep); Object.keys(c).forEach(function (k) { delete c[k]; }); Object.assign(c, o); if (it) it.ed = JSON.parse(ed);
            redraw(function (b2) { var m = b2.querySelector('[data-p="' + from + '"]'); if (m) m.scrollIntoView({ block: 'center' }); }); if (queue) keepSoon();
          });
        });
      }
      function up(ev) { if (ev.pointerId !== pid) return; var q = on && over && over.querySelector('[data-p],[data-slot]'); finish(q ? q.dataset.p || q.dataset.slot : ''); }
      function no(ev) { if (ev.pointerId === pid) finish(''); }
      document.addEventListener('pointermove', mv, { passive: false }); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', no); document.addEventListener('touchmove', tm, { passive: false });
    });
  }
  // Hiện thêm các ô trống có thể nhận chữ đang kéo
  function slots(bd, c, from, kind) {
    var q = from.split('.'), lang = kind === 'text' ? (q[q.length - 1] === 'kana' ? 'ja' : q[q.length - 1]) : '', GT = groupTitles(), order = GKEYS.concat('addresses', 'phones', 'tax');
    function grp(k) {
      var g = bd.querySelector('.sc-g[data-g="' + k + '"]'); if (g) return g;
      g = el('<div class="sc-g" data-g="' + k + '"><h4>' + esc(GT[k]) + '</h4></div>');
      var nx = null; for (var i = order.indexOf(k) + 1; i < order.length && !nx; i++) nx = bd.querySelector('.sc-g[data-g="' + order[i] + '"]');
      if (!nx) { var pv = null; for (i = order.indexOf(k) - 1; i >= 0 && !pv; i--) pv = bd.querySelector('.sc-g[data-g="' + order[i] + '"]'); nx = pv ? pv.nextSibling : bd.firstChild; }
      bd.insertBefore(g, nx); return g;
    }
    function slot(box, p, tag, before) { if (!bd.querySelector('[data-p="' + p + '"]')) box.insertBefore(el('<div class="sc-r"><span class="sc-tel">' + esc(tag) + '</span><div class="sc-in sc-slot" data-slot="' + p + '">—</div></div>'), before || null); }
    function langs(box, k, list) {
      list.forEach(function (l) {
        var nx = null; LG.slice(LG.indexOf(l) + 1).forEach(function (m) { var n = bd.querySelector('[data-p="' + k + '.' + m + '"]'); if (n && !nx) nx = n.closest('.sc-r'); });
        var tl = bd.querySelector('[data-p="' + k + '.tel"]'); slot(box, k + '.' + l, l.toUpperCase(), nx || (tl && tl.closest('.sc-r')));
      });
    }
    if (kind === 'text') {
      GKEYS.forEach(function (k) { langs(grp(k), k, k === q[0] ? LG : [lang]); });
      var ad = bd.querySelectorAll('.sc-addr');
      if (ad.length) ad.forEach(function (a) { langs(a, 'addresses.' + a.dataset.i, q[0] === 'addresses' && q[1] === a.dataset.i ? LG : [lang]); });
      else langs(grp('addresses'), 'addresses.0', [lang]);
    } else {
      var n = c.phones.findIndex(function (v) { return !str(v); });
      slot(grp('phones'), 'phones.' + (n < 0 ? c.phones.length : n), '☎'); slot(grp('tax'), 'tax', '#');
      bd.querySelectorAll('.sc-addr').forEach(function (a) { slot(a, 'addresses.' + a.dataset.i + '.tel', '☎'); });
    }
  }
  function undoBar(back) {
    document.querySelectorAll('.sc-undo').forEach(function (x) { x.remove(); });
    var b = el('<button type="button" class="sc-undo">↩ ' + T('Hoàn tác', 'Undo', '元に戻す') + '</button>'), ft = root.querySelector('.sc-ft'), host = root;
    b.style.bottom = (ft ? innerHeight - ft.getBoundingClientRect().top + 10 : 20) + 'px';
    root.appendChild(b); b.onclick = function () { b.remove(); if (root === host) back(); };
    setTimeout(function () { b.remove(); }, 6000);
  }

  /* Gắn thẻ vào sự kiện đã tạo: mặc định chưa gắn; bấm vòng tròn thì gợi ý sự kiện gần nhất, "Đổi" mở danh sách ngay bên dưới */
  var links = new Map();
  function linkInner(c) {
    var k = links.get(c), l = SH.meet.nearest(), e = k && k.on && SH.meet.find(k.id);
    var h = '<button type="button" class="lkh" data-lk="on" aria-pressed="' + !!e + '">' + T('Gắn vào sự kiện đã tạo', 'Link to an event', '予定に紐付ける') + '<span class="mt-ck' + (e ? ' on' : '') + '"></span></button>';
    if (!e) return h;
    function row(x, tail) { return SH.meet.dateBox(x.date) + '<span class="mt-tx"><b>' + esc(x.title) + '</b><small>' + esc([x.start, x.loc].filter(Boolean).join(' · ')) + '</small></span>' + tail; }
    h += k.list ? '<div class="mt-list">' + l.map(function (x) { return '<button type="button" class="mt-row" data-ev="' + esc(x.id) + '">' + row(x, '<span class="mt-ck' + (x === e ? ' on' : '') + '"></span>') + '</button>'; }).join('') + '</div>'
      : '<div class="mt-row">' + row(e, l.length > 1 ? '<button type="button" class="mt-sm" data-lk="list">' + T('Đổi', 'Change', '変更') + '</button>' : '') + '</div>';
    return h + '<button type="button" class="mt-row" data-lk="first" role="switch" aria-checked="' + !!k.first + '"><span class="mt-tx"><b>' + T('Lần gặp đầu', 'First meeting', '初回面談') + '</b></span><span class="mt-sw' + (k.first ? ' on' : '') + '"></span></button>';
  }
  function linkHTML(c) { return SH.meet.nearest().length ? '<div class="sc-lk">' + linkInner(c) + '</div>' : ''; }
  function linkClick(c, b) {
    var k = links.get(c) || { on: false, id: '', first: false, list: false }, a = b.dataset.lk;
    if (a === 'on') { k.on = !k.on; k.list = false; if (k.on && !k.id) k.id = SH.meet.nearest()[0].id; }
    else if (a === 'list') k.list = true;
    else if (a === 'first') k.first = !k.first;
    else { k.id = b.dataset.ev; k.list = false; }
    links.set(c, k); root.querySelector('.sc-lk').innerHTML = linkInner(c);
  }

  function fit(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }

  /* Khung ảnh bo góc, cỡ cố định. Hai ngón: phóng to/thu nhỏ tại chỗ chụm; một ngón: kéo; chạm đúp: phóng to chỗ chạm, chạm đúp lại để về cỡ đầu. */
  function buildHero(finals) {
    var h = root.querySelector('.sc-hero'); if (!h) return;
    var n = finals.length; if (fui.hi >= n) fui.hi = 0;
    var img = finals[fui.hi]; h.parentNode.parentNode.classList.toggle('tall', img.height > img.width); // đổi bố cục trước khi đo
    h.parentNode.querySelectorAll('.sc-mini,.sc-next').forEach(function (x) { x.remove(); }); var mv = null;
    h.parentNode.parentNode.classList.toggle('two', n > 1);
    if (img.height > img.width) mv = buildMini(h, img);
    var W = h.clientWidth || 360, F = h.clientHeight || 218;
    var k = img.width >= img.height ? Math.min(W / img.width, F / img.height) : W / img.width; // ảnh dọc: rộng hết khung, kéo để xem phần dưới
    var cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    cv.getContext('2d').drawImage(img, 0, 0);
    var g = h._ctx = { cv: cv, dw: img.width * k, dh: img.height * k, W: W, F: F, mv: mv };
    cv.style.width = g.dw + 'px'; cv.style.height = g.dh + 'px';
    h.innerHTML = ''; h.appendChild(cv);
    var bl = root.querySelector('.sc-bl'); // nền mờ lấy từ chính ảnh thẻ
    if (bl) { var t = document.createElement('canvas'); t.width = 48; t.height = Math.max(1, Math.round(48 * img.height / img.width)); t.getContext('2d').drawImage(img, 0, 0, t.width, t.height); bl.style.backgroundImage = 'url(' + t.toDataURL('image/jpeg', 0.7) + ')'; }
    paintHero(h);
    if (n > 1) {
      var nb = document.createElement('button'); nb.className = 'sc-next'; nb.setAttribute('aria-label', 'Next'); nb.innerHTML = NEXT_SVG;
      nb.onclick = function () { fui.hi = (fui.hi + 1) % n; fui.x = fui.y = 0; fui.z = 1; buildHero(finals); };
      h.parentNode.appendChild(nb);
      var pl = document.createElement('span'); pl.className = 'sc-pill'; pl.textContent = (fui.hi + 1) + ' / ' + n; h.appendChild(pl);
    }
    if (h._bound) return;
    h._bound = true;
    var pts = new Map(), tap = null, last = null, base = null;
    function at(e) { var r = h.getBoundingClientRect(); return { x: e.clientX - r.left - h.clientLeft, y: e.clientY - r.top - h.clientTop }; }
    function zoom(z, from, to) { // điểm ảnh nằm dưới "from" sẽ nằm dưới "to" sau khi đổi cỡ
      var b = base || fui; z = Math.max(1, Math.min(6, z));
      var px = (from.x - b.x) / b.z, py = (from.y - b.y) / b.z;
      fui.z = z; fui.x = to.x - px * z; fui.y = to.y - py * z; paintHero(h);
    }
    function start() {
      var a = Array.from(pts.values()); base = { x: fui.x, y: fui.y, z: fui.z };
      if (a.length > 1) { base.d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; base.m = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; }
      else base.m = a[0];
    }
    h.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.sc-next') || pts.size > 1) return;
      try { h.setPointerCapture(e.pointerId); } catch (x) {}
      pts.set(e.pointerId, at(e)); start();
      tap = pts.size === 1 ? { p: at(e), t: Date.now() } : null; if (!tap) last = null;
    });
    h.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, at(e));
      var a = Array.from(pts.values());
      if (a.length > 1) zoom(base.z * Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / base.d, base.m, { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 });
      else {
        if (tap && Math.hypot(a[0].x - tap.p.x, a[0].y - tap.p.y) > 12) tap = null;
        if (!tap) zoom(base.z, base.m, a[0]);
      }
    });
    function up(e) {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size) { start(); return; }
      base = null;
      var t = tap, now = Date.now(); tap = null;
      if (e.type !== 'pointerup' || !t || now - t.t > 350) { last = null; return; }
      if (last && now - last.t < 400 && Math.hypot(t.p.x - last.p.x, t.p.y - last.p.y) < 40) {
        last = null;
        if (fui.z > 1.05) { fui.z = 1; fui.x = fui.y = 0; paintHero(h); } else zoom(2.5, t.p, t.p);
      } else last = { p: t.p, t: now };
    }
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    // iOS: chặn trang tự phóng to khi chụm hai ngón trong khung
    ['gesturestart', 'touchmove'].forEach(function (k) { h.addEventListener(k, function (e) { e.preventDefault(); }, { passive: false }); });
  }
  function paintHero(h) {
    var g = h._ctx; if (!g) return;
    var w = g.dw * fui.z, t = g.dh * fui.z;
    fui.x = w <= g.W ? (g.W - w) / 2 : Math.max(g.W - w, Math.min(0, fui.x));
    fui.y = t <= g.F ? (g.F - t) / 2 : Math.max(g.F - t, Math.min(0, fui.y));
    g.cv.style.transform = 'translate(' + fui.x + 'px,' + fui.y + 'px) scale(' + fui.z + ')';
    var v = g.mv; // khung đỏ trên hình thu nhỏ = phần đang hiện trên ảnh to
    if (v) { v.style.left = (-fui.x / w * 100) + '%'; v.style.top = (-fui.y / t * 100) + '%'; v.style.width = Math.min(100, g.W / w * 100) + '%'; v.style.height = Math.min(100, g.F / t * 100) + '%'; }
  }
  /* Thẻ dọc: hình thẻ thu nhỏ; kéo (hoặc chạm) trên đó thì ảnh to chạy theo */
  function buildMini(h, img) {
    var m = el('<div class="sc-mini"><canvas></canvas><i></i></div>'), c = m.firstChild;
    c.width = 120; c.height = Math.round(120 * img.height / img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    m.style.aspectRatio = img.width + '/' + img.height;
    h.parentNode.appendChild(m);
    function go(e) {
      var r = m.getBoundingClientRect(), g = h._ctx;
      fui.x = g.W / 2 - (e.clientX - r.left) / r.width * g.dw * fui.z;
      fui.y = g.F / 2 - (e.clientY - r.top) / r.height * g.dh * fui.z;
      paintHero(h);
    }
    var on = false;
    m.addEventListener('pointerdown', function (e) { on = true; try { m.setPointerCapture(e.pointerId); } catch (x) {} go(e); });
    m.addEventListener('pointermove', function (e) { if (on) go(e); });
    ['pointerup', 'pointercancel'].forEach(function (k) { m.addEventListener(k, function () { on = false; }); });
    m.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    return m.lastChild;
  }

  function clean(c) {
    c.phones = c.phones.map(function (s) { return s.trim(); }).filter(Boolean);
    c.emails = c.emails.map(function (s) { return s.trim(); }).filter(Boolean);
    c.addresses = c.addresses.filter(function (a) { return a.en || a.ja || a.vi || a.tel; });
    c.kana = kanaOf(c.kana) || str(c.kana);
    applyPhones(c);
    // Chỉ giữ loại số người dùng đã đổi khác với phần tự đoán; so theo 9 số cuối vì mã quốc gia có thể vừa được thêm
    var K = c.telKind || {}, N = {}; delete c.telKind;
    c.phones.forEach(function (p) {
      var hit = Object.keys(K).filter(function (k) { return k && digits(k) === digits(p); })[0];
      if (hit && K[hit] !== SH.telKind({}, p)) N[p.replace(/\D/g, '')] = K[hit];
    });
    if (Object.keys(N).length) c.telKind = N;
    return c;
  }
  function any(o) { return LG.map(function (l) { return SH.norm(o && o[l]).replace(/\s+/g, ''); }).filter(Boolean); }
  function share(a, b) { return a.some(function (x) { return b.indexOf(x) >= 0; }); }
  function digits(s) { return String(s).replace(/\D/g, '').slice(-9); }
  var prefilled = false;
  function hostOf(u) { return String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[\/?#]/)[0]; }
  function companyMatch(c, x) {
    if (share(any(c.company), any(x.company))) return true;
    if (c.website && x.website && hostOf(c.website) === hostOf(x.website)) return true;
    if (c.tax && x.tax && String(c.tax).replace(/\D/g, '') === String(x.tax).replace(/\D/g, '')) return true;
    return false;
  }
  // Điền sẵn các ô công ty còn trống từ danh bạ cũ; không ghi đè ô đã có
  function prefillCompany(c, x) {
    LG.forEach(function (l) { if (!c.company[l] && x.company && x.company[l]) c.company[l] = x.company[l]; });
    if (!c.website && x.website) c.website = x.website;
    if (!c.tax && x.tax) c.tax = x.tax;
    return c;
  }
  function findDup(c) {
    var mails = c.emails.map(function (e) { return e.toLowerCase(); }), tels = c.phones.map(digits).filter(function (d) { return d.length >= 8; });
    return SH.contactStore.all().filter(function (x) {
      if (x.id === c.id) return false;
      var sameName = share(any(c.name), any(x.name));
      if ((x.emails || []).some(function (e) { return mails.indexOf(e.toLowerCase()) >= 0; })) return true;
      if (sameName && share(any(c.company), any(x.company))) return true;
      return sameName && (x.phones || []).some(function (p) { return tels.indexOf(digits(p)) >= 0; });
    })[0];
  }
  // Cập nhật liên hệ cũ: trường mới ghi đè, trường để trống giữ dữ liệu cũ
  function merge(old, c) {
    var m = splitDept(JSON.parse(JSON.stringify(old)));
    if (c.kana) m.kana = c.kana;
    if (c.telKind) m.telKind = Object.assign({}, m.telKind, c.telKind);
    ['name', 'dept', 'title', 'cert', 'company'].forEach(function (k) { m[k] = m[k] || {}; LG.forEach(function (l) { if (c[k] && c[k][l]) m[k][l] = c[k][l]; }); });
    ['phones', 'emails'].forEach(function (k) { m[k] = c[k].concat((old[k] || []).filter(function (v) { return c[k].indexOf(v) < 0; })); });
    m.addresses = c.addresses.concat((old.addresses || []).filter(function (a) { return !c.addresses.some(function (b) { return share(any(a), any(b)); }); }));
    ['tax', 'website'].forEach(function (k) { if (c[k]) m[k] = c[k]; });
    if (c.note) m.note = old.note ? old.note + '\n' + c.note : c.note;
    return m;
  }
  // Để lại: thẻ xuống cuối hàng. Các thẻ còn lại đều đã để lại thì về Danh bạ, thẻ vẫn nằm ở mục "chưa duyệt"
  function laterCard() {
    var q = queue, it = q.list[q.i], rest = q.list.slice(q.i + 1);
    it.later = true;
    if (rest.every(function (x) { return x.later; })) {
      var n = rest.length + 1;
      SH.toast(T('Còn ' + n + ' thẻ để lại, duyệt tiếp ở Danh bạ', n + ' card(s) left for later. Continue from Contacts.', n + '枚は「あとで」にしました。連絡先から続けられます。'), 4000);
      return leave();
    }
    q.list.splice(q.i, 1); q.list.push(it);
    keepImages(); showQueue();
  }
  var saving = false, saved = 0, after = null; // after: màn Đọc lại thẻ đang chờ người dùng sửa xong liên hệ
  function backEdit() { var f = after; after = null; if (f) f(''); else close(); }
  function done(id) {
    if (after) { var f = after; after = null; saved = 0; return f(id); }
    var many = queue && queue.list.length > 1, n = saved; saved = 0;
    if (n && SH.offerPin) setTimeout(SH.offerPin, 3000);
    close(); if (SH.show) SH.show('contacts');
    if (many) { if (n) SH.toast(T('Đã lưu ' + n + ' thẻ', n + ' cards saved', n + '枚保存しました')); }
    else if (id && SH.contacts) SH.contacts.open(id);
    if (SH.contacts && SH.contacts.refresh) SH.contacts.refresh();
  }
  function leave() {
    keepState(); saved = 0; close(); if (SH.show) SH.show('contacts');
    if (SH.contacts && SH.contacts.refresh) SH.contacts.refresh();
  }
  function write(c, finals, link) {
    if (saving) return; saving = true;
    if (!c.id) { c.id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); c.createdAt = Date.now(); }
    c.updatedAt = Date.now();
    if (finals && finals.length) c.readVer = READVER;
    var oldImgs = c.images || [];
    var p = Promise.resolve();
    if (finals && finals.length) {
      var stamp = Date.now().toString(36);
      // Mặt có tên tiếng Nhật được đặt lên đầu (ảnh đầu tiên hiện to ở màn chi tiết)
      finals = finals.slice().sort(function (a, b) { return (b.jaSide ? 1 : 0) - (a.jaSide ? 1 : 0); });
      p = Promise.all(finals.map(toBlob)).then(function (blobs) {
        var map = {}; c.images = blobs.map(function (b, i) { var k = 'img/' + c.id + '-' + stamp + '-' + i + '.jpg'; map[k] = b; return k; });
        return SH.cardFiles.put(map);
      });
    }
    p.then(function () {
      SH.contactStore.save(c);
      if (link && link.on) SH.meet.attach(link.id, c.id, link.first);
      if (finals && finals.length && oldImgs.length) SH.cardFiles.del(oldImgs).catch(function () { });
      saved++;
      SH.toast(T('Đã lưu vào danh bạ', 'Saved to contacts', '連絡先に保存しました'));
      if (nextInQueue()) return;
      done(c.id);
    }).catch(function () {
      SH.toast(T('Không lưu được, máy có thể đã đầy bộ nhớ', 'Save failed. Storage may be full.', '保存できません。容量不足の可能性があります'), 5000);
    }).then(function () { saving = false; });
  }
  function toastSkip() { SH.toast(T('Đã bỏ qua thẻ trùng, danh bạ không đổi', 'Duplicate skipped, contacts unchanged', '重複のためスキップしました（連絡先は変更なし）')); }
  function confirmSave(c, finals, existing) {
    var x = clean(JSON.parse(JSON.stringify(c)));
    if (!any(x.company).length) return SH.toast(T('Cần nhập tên công ty trước khi lưu', 'Enter the company name before saving', '保存前に会社名を入力してください'));
    var dup = existing ? null : findDup(x);
    if (!dup && !existing && !prefilled) {
      var cm = SH.contactStore.all().filter(function (y) { return y.id !== x.id && companyMatch(x, y); })[0];
      if (cm) {
        prefilled = true; prefillCompany(c, cm);
        SH.toast(T('Đã điền sẵn công ty từ danh bạ. Anh kiểm tra rồi bấm Lưu.', 'Company filled from contacts. Please check, then Save.', '会社情報を連絡先から入力しました。確認して保存してください。'), 4000);
        return form(c, finals, existing);
      }
    }
    var link = links.get(c);
    if (!dup) return write(x, finals, link);
    var f = function (o) { return o.en || o.vi || o.ja || ''; };
    var who = esc(SH.contactName(dup)), where = esc(f(dup.company));
    var s = SH.sheet('<div class="sc-dhd"><h2>⚠️ ' + T('Có thể trùng thông tin đã có', 'Possible duplicate of an existing card', '既存の名刺と重複している可能性があります') + '</h2><button class="sc-dx" data-close aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button></div>'
      + '<div class="sc-dwho"><div class="sc-dline"><b>' + who + '</b></div>' + (where ? '<div class="sc-dline"><span>' + where + '</span></div>' : '') + '</div>'
      + '<div class="sc-dact"><button class="sc-dskip" data-a="skip">' + T('Bỏ qua, không thêm thẻ này', 'Skip, do not add this card', 'この名刺を追加しない') + '</button>'
      + '<div class="sc-dpair"><button class="sc-ghost" data-a="up">' + T('Cập nhật card cũ', 'Update existing card', '既存の名刺を更新') + '</button><button class="sc-ghost" data-a="new">' + T('Lưu thành card mới', 'Save as new card', '新しい名刺として保存') + '</button></div></div>');
    s.querySelector('[data-a=up]').onclick = function () { s.close(); write(merge(dup, x), finals, link); };
    s.querySelector('[data-a=new]').onclick = function () { s.close(); write(x, finals, link); };
    s.querySelector('[data-a=skip]').onclick = function () { s.close(); toastSkip(); if (!nextInQueue()) done(); };
  }

  // Còn thẻ duyệt dở mà bấm quét mới: hỏi trước, vì quét mới sẽ thay chỗ các thẻ đang chờ
  function open() {
    var args = arguments;
    draftInfo().then(function (d) {
      if (!d) return start.apply(null, args);
      var s = SH.sheet('<h2>' + T('Còn ' + d.left + ' thẻ chưa duyệt', d.left + ' cards not reviewed yet', '未確認の名刺が' + d.left + '枚あります') + '</h2><div class="sc-ft in"><button class="btnp" data-a="go">' + T('Duyệt tiếp', 'Continue reviewing', '確認を続ける') + '</button><button class="sc-ghost" data-a="new">' + T('Bỏ, quét mới', 'Discard and scan new', '破棄して新規スキャン') + '</button></div>');
      s.querySelector('[data-a=go]').onclick = function () { s.close(); resumeDraft(); };
      s.querySelector('[data-a=new]').onclick = function () { s.close(); dropDraft(); start.apply(null, args); };
    });
  }

  /* ---------- Đọc lại thẻ đã lưu (mockup 55) ----------
   * Tăng READVER mỗi khi phần đọc thẻ thay đổi: app đọc lại ảnh thẻ đã lưu, chỉ BÁO chỗ khác, người dùng đồng ý mới sửa. */
  var READVER = 2, RKEY = 'saleshub.reread', rrBusy = false, rrHide = false, rrSkip = {};
  function rrState() {
    var st = SH.jget(RKEY, null);
    if (!st || st.ver !== READVER) st = { ver: READVER, done: {}, diff: {}, n: 0 };
    return st;
  }
  function rrPending(st) {
    return SH.contactStore.all().filter(function (c) { return c.images && c.images.length && (c.readVer || 1) < READVER && !st.done[c.id] && !rrSkip[c.id]; });
  }
  function loose(s) { return SH.norm(s).replace(/[^\p{L}\p{N}]+/gu, ''); }
  function near(a, b) { // khác tối đa 2 ký tự: coi là cùng một số hoặc email đọc hơi lệch
    if (Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 6) return false;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length] <= 2;
  }
  // Bản đọc lại chỉ đáng báo khi thêm hoặc sửa thật: bỏ qua bản mất dấu, bị cụt, hay lệch một hai ký tự do máy đọc
  function worse(nv, ov) {
    var a = loose(nv), b = loose(ov);
    if (!a || a === b || b.indexOf(a) >= 0) return true;
    var marks = function (s) { return (String(s).normalize('NFD').match(/[\u0300-\u036f]|đ/gi) || []).length; };
    return (marks(nv) < marks(ov) && near(a, b)) || (marks(nv) === marks(ov) && near(a, b) && a.length <= b.length);
  }
  function words(s) { return SH.norm(s).split(/[^\p{L}\p{N}]+/u).filter(function (w) { return w.length > 1; }); }
  function sameOffice(a, b) {
    var x = words(LG.map(function (l) { return a[l] || ''; }).join(' ')), y = words(LG.map(function (l) { return b[l] || ''; }).join(' '));
    if (!x.length || !y.length) return 0;
    return x.filter(function (w) { return y.indexOf(w) >= 0; }).length / Math.min(x.length, y.length);
  }
  function diffCard(old, got) {
    var out = [];
    ['name', 'title', 'dept', 'company'].forEach(function (k) {
      LG.forEach(function (l) {
        var nv = str(got[k] && got[k][l]), ov = str(old[k] && old[k][l]);
        if (!nv || (ov && worse(nv, ov))) return;
        // chữ đã nằm ở ngôn ngữ hoặc mục khác thì không báo lại
        var held = ['name', 'title', 'dept', 'cert', 'company'].some(function (f) { return LG.some(function (g) { return loose(old[f] && old[f][g]).indexOf(loose(nv)) >= 0; }); });
        if (!ov && held) return;
        out.push({ k: k, l: l, o: ov, n: nv });
      });
    });
    var mine = (old.addresses || []);
    (got.addresses || []).forEach(function (a) {
      var best = -1, score = 0.5;
      mine.forEach(function (b, i) { var v = sameOffice(a, b); if (v >= score) { score = v; best = i; } });
      LG.forEach(function (l) {
        var nv = str(a[l]); if (loose(nv).length < 8) return;
        if (mine.some(function (b) { return LG.some(function (g) { return loose(b[g]).indexOf(loose(nv)) >= 0; }); })) return;
        var ov = best >= 0 ? str(mine[best][l]) : '';
        if (ov && worse(nv, ov)) return;
        out.push({ k: 'addr', l: l, i: best, o: ov, n: nv, label: str(a.label), tel: str(a.tel) });
      });
    });
    var phones = (old.phones || []).concat(mine.map(function (b) { return b.tel; })).filter(Boolean);
    (got.phones || []).forEach(function (p) {
      var d = digits(p); if (d.length < 8 || phones.some(function (q) { return digits(q) === d; })) return;
      var i = (old.phones || []).findIndex(function (q) { return near(digits(q), d); });
      out.push({ k: 'phones', i: i, o: i >= 0 ? old.phones[i] : '', n: p });
    });
    (got.emails || []).forEach(function (m) {
      var x = String(m).toLowerCase(), list = old.emails || [];
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(x) || list.some(function (q) { return String(q).toLowerCase() === x; })) return;
      var i = list.findIndex(function (q) { return near(String(q).toLowerCase(), x); });
      out.push({ k: 'emails', i: i, o: i >= 0 ? list[i] : '', n: m });
    });
    ['website', 'tax'].forEach(function (k) {
      var nv = str(got[k]), ov = str(old[k]);
      if (nv && (!ov || !worse(nv, ov))) out.push({ k: k, o: ov, n: nv });
    });
    return out;
  }
  // Chỗ đã từ chối sửa thì ghi vào chính liên hệ (theo sang máy khác), các lần đọc lại sau không hỏi nữa
  var LISTS = { addr: 1, phones: 1, emails: 1 };
  function sameNew(k, a, b) {
    if (loose(a) === loose(b) || near(loose(a), loose(b))) return true;
    if (k !== 'addr') return false;
    var x = words(a), y = words(b); return !!x.length && !!y.length && x.filter(function (w) { return y.indexOf(w) >= 0; }).length / Math.min(x.length, y.length) >= 0.6;
  }
  function refused(c, it) {
    return (c.noRead || []).some(function (r) {
      if (r.k !== it.k || (r.l || '') !== (it.l || '')) return false;
      return sameNew(it.k, r.n, it.n) || (LISTS[it.k] ? !!it.o && loose(r.o) === loose(it.o) : loose(r.o) === loose(it.o));
    });
  }
  function refuse(c, items) {
    items = items.filter(function (it) { return !refused(c, it); }).map(function (it) { return { k: it.k, l: it.l || '', o: it.o || '', n: it.n }; });
    if (items.length) c.noRead = (c.noRead || []).concat(items).slice(-60);
    return c;
  }
  function savedImage(key) {
    return SH.cardFiles.get(key).then(function (b) { return b ? createImageBitmap(b).then(function (m) { return scaled(m, m.width, m.height); }) : null; });
  }
  // Đọc lại một thẻ đã lưu, giống hệt cách đọc khi quét: đọc trên máy, thẻ có chữ Nhật thì nhờ Gemini chép chữ
  function readSaved(c) {
    return Promise.all(c.images.map(savedImage)).then(function (cs) {
      cs = cs.filter(Boolean); if (!cs.length) return null;
      var q = ocrQ = ocrQ.catch(function () { }).then(function () { return quickQ; }).then(ocrWorker).then(function (w) {
        return cs.reduce(function (p, f) { return p.then(function (all) { return recog(w, f).then(function (r) { all.push(r); return all; }); }); }, Promise.resolve([]));
      });
      return q.then(function (rs) {
        var local = rs.map(function (r) { return r.text || ''; });
        if ((local.join('').match(CJK) || []).length < 2) return local.join('\n');
        return Promise.all(cs.map(function (f) { return toBlob(shrink(f, 1300)); }))
          .then(function (bs) { return SH.gemini(prompt(bs.length, ''), bs, { fast: true, chunkPrompt: function (n) { return prompt(n, ''); } }); })
          .then(function (r) {
            var src = (r && r.photos) || [], map = {};
            src.forEach(function (x) { var n = parseInt(x && x.n, 10); if (n > 0) map[n] = ((x && Array.isArray(x.lines)) ? x.lines : []).map(str).filter(Boolean); });
            return rs.map(function (x, i) { return map[i + 1] && map[i + 1].length >= 2 ? weave(x.segs, map[i + 1]) : x.text || ''; }).join('\n');
          }, function (e) {
            // Vài chữ Nhật lẻ thường là máy đọc nhầm: dùng kết quả trên máy. Thẻ tiếng Nhật thật thì chờ Gemini.
            if ((local.join('').match(CJK) || []).length < 8) return local.join('\n');
            throw e;
          });
      }).then(function (txt) { return txt.trim() ? clean(splitDept(splitCert(parseText(txt)))) : null; });
    });
  }
  function rrRun() {
    if (rrBusy || root || !SH.cardFiles || !SH.cardFiles.get || document.hidden) return;
    var st = rrState(), list = rrPending(st);
    if (!list.length) return;
    rrBusy = true;
    var c = list[0];
    readSaved(c).then(function (got) {
      var now = rrState(), cur = SH.contactStore.byId(c.id);
      now.done[c.id] = 1; now.n++;
      if (got && cur) { var d = diffCard(cur, got).filter(function (it) { return !refused(cur, it); }); if (d.length) now.diff[c.id] = d; }
      SH.jset(RKEY, now);
      rrBusy = false;
      if (!rrPending(now).length) rrRefresh();
      else setTimeout(rrRun, 800);
    }).catch(function () { rrBusy = false; rrSkip[c.id] = 1; setTimeout(rrRun, 800); rrBanner(); }); // mất mạng hoặc Gemini bận: bỏ qua thẻ này, lần mở app sau đọc lại
  }
  function rrList(st) { return Object.keys(st.diff).filter(function (id) { return SH.contactStore.byId(id); }); }
  var rrView = null;
  // Đọc xong hết: vẽ lại danh bạ để hiện nhãn trên từng dòng, trừ khi đang mở màn khác
  function rrRefresh() {
    if (!root && !document.querySelector('.sh-sheet') && rrView && rrView.isConnected && rrList(rrState()).length && SH.contacts) SH.contacts.render(rrView);
    else rrBanner();
  }
  function rrBanner(view) {
    if (view) rrView = view; else view = rrView;
    if (!view || !view.isConnected) return;
    var old = view.querySelector('.sc-rr'); if (old) old.remove();
    var st = rrState(), ids = rrList(st);
    if (!ids.length || rrHide || rrPending(st).length) return;
    var b = document.createElement('div'); b.className = 'sc-rr';
    b.innerHTML = '<b>' + T('Đã đọc lại ' + st.n + ' thẻ', st.n + ' cards re-read', st.n + '枚を再読み取りしました') + '</b><small>' + T(ids.length + ' thẻ có thông tin khác bản đang lưu', ids.length + ' differ from what is saved', ids.length + '枚に保存内容との違いがあります') + '</small>'
      + '<div><button class="btnp go">' + T('Xem ' + ids.length + ' thẻ', 'Review ' + ids.length, ids.length + '枚を確認') + '</button><button class="sc-ghost no">' + T('Để sau', 'Later', 'あとで') + '</button></div>';
    b.querySelector('.go').onclick = function () { rrReview(rrList(rrState()), 0); };
    b.querySelector('.no').onclick = function () { rrHide = true; b.remove(); };
    view.insertBefore(b, view.firstChild);
  }
  function rrDrop(id) { var st = rrState(); delete st.diff[id]; SH.jset(RKEY, st); }
  function rrDone() { close(); if (SH.contacts && rrView && rrView.isConnected) SH.contacts.render(rrView); }
  function rrLabel(it) {
    var lg = { en: T('tiếng Anh', 'English', '英語'), vi: T('tiếng Việt', 'Vietnamese', 'ベトナム語'), ja: T('tiếng Nhật', 'Japanese', '日本語') };
    var names = { name: T('Tên', 'Name', '氏名'), title: T('Chức danh', 'Job title', '役職'), dept: T('Bộ phận', 'Department', '部署'), company: T('Công ty', 'Company', '会社名'), addr: T('Địa chỉ', 'Address', '住所'), phones: T('Điện thoại', 'Phone', '電話番号'), emails: 'Email', website: 'Website', tax: T('Mã số thuế', 'Tax code', '税コード') };
    if (!it.l) return names[it.k];
    return T(names[it.k] + ' ' + lg[it.l], names[it.k] + ' (' + lg[it.l] + ')', names[it.k] + '（' + lg[it.l] + '）');
  }
  function rrPut(c, items) {
    items.forEach(function (it) {
      if (it.k === 'addr') {
        c.addresses = c.addresses || [];
        var a = it.i >= 0 ? c.addresses[it.i] : null;
        if (!a) { // nhiều ngôn ngữ của cùng một văn phòng mới thì vào chung một ô
          a = c.addresses.filter(function (x) { return x._rr && !x[it.l] && (x.label === it.label || x.tel === it.tel); })[0];
          if (!a) { a = { label: it.label, en: '', ja: '', vi: '', tel: it.tel, _rr: 1 }; c.addresses.push(a); }
        }
        a[it.l] = it.n;
      } else if (it.l) { c[it.k] = ml(c[it.k]); c[it.k][it.l] = it.n; }
      else if (it.k === 'phones' || it.k === 'emails') {
        c[it.k] = c[it.k] || [];
        if (it.i >= 0) c[it.k][it.i] = it.n; else c[it.k].push(it.n);
      } else c[it.k] = it.n;
    });
    (c.addresses || []).forEach(function (x) { delete x._rr; });
    c.addresses = (c.addresses || []).filter(function (x) { return x.en || x.ja || x.vi || x.tel; });
    return c;
  }
  function rrApply(c, items, no) {
    rrPut(c, items); refuse(c, no || []); c.updatedAt = Date.now(); c.readVer = READVER;
    SH.contactStore.save(c);
  }
  function rrPhotos(c) {
    var box = root.querySelector('.rr-img');
    (c.images || []).forEach(function (k) {
      SH.cardFiles.get(k).then(function (b) { if (!b) return; var m = document.createElement('img'), u = URL.createObjectURL(b); m.onload = function () { URL.revokeObjectURL(u); }; m.src = u; m.alt = ''; box.appendChild(m); }).catch(function () { });
    });
  }
  function rrReview(ids, i) {
    if (i >= ids.length) return rrDone();
    var c = SH.contactStore.byId(ids[i]), items = rrState().diff[ids[i]];
    if (!c || !items) return rrReview(ids, i + 1);
    var on = items.map(function (it) { return !it.o; });
    page(T('Thẻ ' + (i + 1) + '/' + ids.length, 'Card ' + (i + 1) + '/' + ids.length, '名刺 ' + (i + 1) + '/' + ids.length),
      '<div class="rr-who">' + esc(SH.contactName(c)) + '</div><div class="rr-img"></div>' + items.map(function (it, n) {
        return '<button class="rr-f" data-n="' + n + '" aria-pressed="' + on[n] + '"><i></i><span><b>' + esc(rrLabel(it)) + ' <em>' + (it.o ? T('Khác', 'Different', '相違') : T('Đang thiếu', 'Missing', '未入力')) + '</em></b>'
          + '<span class="rr-old"><u>' + T('Đang lưu', 'Saved', '保存中') + '</u>' + (it.o ? esc(it.o) : T('(trống)', '(empty)', '（空欄）')) + '</span><span class="rr-new"><u>' + T('Đọc lại', 'Re-read', '再読み取り') + '</u>' + esc(it.n) + '</span></span></button>';
      }).join(''),
      '<button class="btnp rr-ok"></button><div class="rr-2"><button class="sc-ghost rr-ed">' + T('Sửa liên hệ', 'Edit contact', '連絡先を編集') + '</button><button class="sc-ghost rr-no">' + T('Giữ nguyên', 'Keep as saved', '変更しない') + '</button></div>',
      function () { rrDone(); }, 'rr');
    rrPhotos(c);
    var ok = root.querySelector('.rr-ok');
    function paint() {
      var n = on.filter(Boolean).length;
      ok.textContent = T('Cập nhật ' + n + ' mục đã chọn', 'Update ' + n + ' selected', '選択した' + n + '件を更新'); ok.disabled = !n;
    }
    paint();
    [].forEach.call(root.querySelectorAll('.rr-f'), function (el) {
      el.onclick = function () { var n = +el.dataset.n; on[n] = !on[n]; el.setAttribute('aria-pressed', on[n]); paint(); };
    });
    ok.onclick = function () {
      var cur = SH.contactStore.byId(ids[i]); if (cur) rrApply(cur, items.filter(function (_, n) { return on[n]; }), items.filter(function (_, n) { return !on[n]; }));
      rrDrop(ids[i]); SH.toast(T('Đã cập nhật', 'Updated', '更新しました')); rrReview(ids, i + 1);
    };
    root.querySelector('.rr-no').onclick = function () { var cur = SH.contactStore.byId(ids[i]); if (cur) rrApply(cur, [], items); rrDrop(ids[i]); rrReview(ids, i + 1); };
    // Sửa tay: mục đang chọn được điền sẵn; lưu xong thì sang thẻ tiếp theo, bấm quay lại thì về đúng thẻ này
    root.querySelector('.rr-ed').onclick = function () {
      var cur = SH.contactStore.byId(ids[i]); if (!cur) return;
      var d = rrPut(JSON.parse(JSON.stringify(cur)), items.filter(function (_, n) { return on[n]; }));
      SH.scan.edit(ids[i], d, function (id) {
        if (!id) return rrReview(ids, i);
        var now = SH.contactStore.byId(ids[i]); if (now) rrApply(now, [], items.map(function (it) { return it.l && it.k !== 'addr' ? Object.assign({}, it, { o: str(now[it.k] && now[it.k][it.l]) }) : it; }));
        rrDrop(ids[i]); rrReview(ids, i + 1);
      });
    };
  }
  SH.reread = {
    run: rrRun, banner: rrBanner,
    tag: function (id) {
      var st = rrState(), d = st.diff[id]; if (!d || rrPending(st).length) return '';
      var miss = d.filter(function (x) { return !x.o; }).length;
      return miss === d.length ? T('Thiếu ' + d.length + ' mục', d.length + ' missing', d.length + '件未入力') : T('Khác ' + d.length + ' mục', d.length + ' differ', d.length + '件相違');
    },
    _test: { diffCard: diffCard, rrState: rrState, rrApply: rrApply, refused: refused, refuse: refuse, VER: READVER }
  };

  SH.capWords = capWords;
  SH.scan = {
    open: open, draftInfo: draftInfo, resume: resumeDraft, dropDraft: dropDraft,
    edit: function (id, d, then) { var c = d || SH.contactStore.byId(id); after = then || null; if (c) { close(); queue = null; form(splitDept(splitCert(JSON.parse(JSON.stringify(c)))), null, true); } },
    fromFiles: function (fs) { fs = [].slice.call(fs).filter(function (f) { return /^image\//.test(f.type); }).slice(0, MAXSHOTS); if (!fs.length) return; close(); Promise.all(fs.map(function (f) { return createImageBitmap(f).then(function (b) { return scaled(b, b.width, b.height); }, function () { SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません')); }); })).then(function (cs) { cs = cs.filter(Boolean); if (!cs.length) return; cs.forEach(addShot); review(); }); },
    fromFile: function (f) { SH.scan.fromFiles([f]); },
    add: function () { close(); queue = null; form(blank(), null, false, true); },
    _test: { moveField: moveField, resumeDraft: resumeDraft, groupCards: groupCards, splitDept: splitDept, clean: clean, pretty: pretty, looking: function () { return shots.filter(function (x) { return x.pend; }).length; }, keysOf: keysOf, shotsInfo: function () { return shotGroups().map(function (g) { return g.map(function (i) { return shots[i].seq; }); }); }, splitCert: splitCert, layoutText: layoutText, layoutSegs: layoutSegs, weave: weave, mergeLines: mergeLines, startQueue: startQueue, moveOffice: moveOffice, fixLang: fixLang, warp: warp, normalize: normalize, merge: merge, findDup: findDup, blank: blank, detect: detect, parseText: parseText, groupCards: groupCards, textScore: textScore, companyMatch: companyMatch, prefillCompany: prefillCompany, uprightFlat: uprightFlat, applyPhones: applyPhones, phoneSlots: phoneSlots, phoneWith: phoneWith }
  };
})();
