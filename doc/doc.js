/* MeishiDesk — quét tài liệu ra PDF (Kevin 23/12/2026).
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
    session = null; stopCam(); if (root) { root.remove(); root = null; } pages.forEach(function (p) { p.gone = true; }); pages = []; comp = null; relay = null; document.body.style.overflow = '';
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
    root.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + (back ? '‹' : '✕') + '</button><b>' + esc(title) + '</b><span class="dc-hr">' + (right || '') + '</span></div><div class="sc-bd">' + body + '</div>' + (foot ? '<div class="sc-ft">' + foot + '</div>' : '');
    root.querySelector('.sc-x').onclick = back || ask;
    return root;
  }
  /* Luồng 3 bước: Chọn trang → Sửa trang → Tạo PDF (chèn vào PDF đang sửa thì chỉ có 2 bước đầu).
   * ✕ ở góc trên = thoát, ‹ ở dải nút dưới = về bước trước, nút đỏ = bước tiếp theo. */
  function stepPage(n, body, foot, cls, right) {
    var all = cap ? 2 : 3, t = [
      [T('Chọn trang', 'Choose pages', 'ページを選ぶ'), T('Chạm vào vòng tròn để chọn, giữ ảnh để xem', 'Tap the circle to pick, hold a photo to read it', '丸をタップで選択、写真を長押しで拡大')],
      [T('Sửa trang', 'Edit pages', 'ページを編集'), T('Chạm để sửa, giữ và kéo để đổi chỗ', 'Tap to edit, hold and drag to move', 'タップで編集、長押しで並べ替え')],
      [T('Tạo PDF', 'Create PDF', 'PDFを作成'), T('Chọn độ nét, khổ giấy rồi đặt tên', 'Choose sharpness and paper, then name it', '画質と用紙を選び、名前を付ける')]];
    var s = page(T('Quét tài liệu', 'Scan document', '書類スキャン'), body, foot, null, cls + ' dc-st', right), h = '';
    for (var i = 1; i <= all; i++) h += '<button class="' + (i < n ? 'ok' : i === n ? 'cur' : '') + '" data-n="' + i + '"' + (i < n ? '' : ' disabled') + (i === n ? ' aria-current="step"' : '') + '><i>' + (i < n ? '✓' : i) + '</i>' + t[i - 1][0] + '</button>';
    var st = el('<div class="dc-stp"><div class="dc-rt">' + h + '</div><p>' + t[n - 1][1] + '</p></div>');
    s.querySelector('.sc-hd').appendChild(st);
    // chạm bước đã xong = quay lại bước đó
    st.onclick = function (e) { var b = e.target.closest('button.ok'); if (b) { if (b.dataset.n === '1') order(pages.length); else grid(); } };
    return s;
  }
  function backBtn(label) { return '<button class="dc-sq dc-back" data-a="ord" aria-label="' + label + '"><svg viewBox="0 0 24 24"><path d="m14.500 5-7 7 7 7"/></svg></button>'; }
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
   * 1. Tính toán ảnh nằm ở doc/pixels.js, chạy trong luồng nền; máy không hỗ trợ thì chạy ngay trong trang
   * ===================================================================== */
  var PX = SH.pixels, detectDoc = PX.detectDoc, fullPts = PX.fullPts, warp = PX.warp, rotC = PX.rotC, beautify = PX.beautify, mend = PX.mend, foldsOf = PX.foldsOf;
  var pool = null, wid = 0;
  function workers() {
    if (pool) return pool; pool = [];
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !window.createImageBitmap || !OffscreenCanvas.prototype.convertToBlob) return pool;
    try { for (var i = 0; i < ((navigator.hardwareConcurrency || 2) > 3 ? 2 : 1); i++) pool.push(hire()); } catch (e) { pool = []; }
    return pool;
  }
  function hire() {
    var w = new Worker(window.__ASSET ? window.__ASSET('doc/pixels.js') : 'doc/pixels.js'), o = { w: w, wait: {}, n: 0 };
    w.onmessage = function (e) { var f = o.wait[e.data.id]; if (!f) return; delete o.wait[e.data.id]; o.n--; if (e.data.err) f[1](new Error(e.data.err)); else f[0](e.data.r); };
    w.onerror = function () { pool = pool.filter(function (x) { return x !== o; }); Object.keys(o.wait).forEach(function (k) { o.wait[k][1](new Error('worker')); }); o.wait = {}; try { w.terminate(); } catch (x) { } };
    return o;
  }
  function run(msg) { // giao cho luồng nền rảnh nhất
    var ws = workers(); if (!ws.length) return Promise.reject(new Error('worker'));
    var o = ws.reduce(function (a, b) { return b.n < a.n ? b : a; }); msg.id = ++wid; o.n++;
    return new Promise(function (res, rej) { o.wait[msg.id] = [res, rej]; o.w.postMessage(msg); });
  }
  // b: ảnh c đã nén sẵn (nếu có)
  function find(c, b) {
    var v = SH.vision, no = [false, false, false, false];
    return (v && v.corners ? v.corners(c, 3000) : Promise.resolve(null)).catch(function () { return null; }).then(function (m) {
      return (b ? Promise.resolve(b) : pack(c)).then(function (b) { return run({ op: 'find', blob: b, extra: m }); }).catch(function () { return detectDoc(c, 420, false, m); }).then(function (r) { return r || (m ? { pts: m, inf: no } : null); });
    });
  }
  var LOOKS = ['auto', 'color', 'gray', 'bw'];
  function lookName(k) { return { auto: T('Tự động', 'Auto', '自動'), color: T('Màu gốc', 'Original', '元の色'), gray: T('Xám', 'Gray', 'グレー'), bw: T('Đen trắng', 'B&W', '白黒') }[k]; }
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
  function argsOf(p) { return { pts: p.pts, inf: p.inf, nofold: p.nofold, look: p.look, clean: p.clean, sharp: p.sharp, vivid: p.vivid, keep: p.keep, rot: p.rot, fit: p.fit, plain: p.plain, mild: p.mild, mag: p.mag, gr: p.gr, raw: p.magic === false }; }
  function ensure(p) { // có sẵn p.baseB
    if (p.baseB) return Promise.resolve();
    if (p.bjob && p.bjob.v === p.bver) return p.bjob.j;
    var v = p.bver, a, j = p.wait.then(function () {
      a = argsOf(p); if (!p.srcB) throw new Error('image');
      return run(Object.assign({ op: 'base', blob: p.srcB }, a));
    }).catch(function () { // không có luồng nền
      return srcOf(p).then(function (src) { return later(function () { var o = PX.base(src, a || argsOf(p)); if (src !== p.src && src !== o.c) free(src); return o; }); })
        .then(function (o) { return pack(o.c).then(function (b) { var r = { blob: b, w: o.c.width, h: o.c.height, spk: o.spk, folds: o.folds, found: o.found, thumb: scaled(o.c, o.c.width, o.c.height, 360) }; if (o.c !== p.src) free(o.c); return r; }); });
    }).then(function (r) {
      if (p.bver !== v) return ensure(p);
      var t = cv(r.thumb.width, r.thumb.height); t.getContext('2d').drawImage(r.thumb, 0, 0); if (r.thumb.close) r.thumb.close();
      p.baseB = r.blob; p.bthumb = t; p.w = r.w; p.h = r.h; p.spk = r.spk; p.folds = r.folds; p.found = r.found;
    });
    p.bjob = { v: v, j: j }; j.catch(function () { if (p.bjob && p.bjob.j === j) p.bjob = null; });
    return j;
  }
  function base(p) { return ensure(p).then(function () { return unpack(p.baseB); }); }
  function make(p) {
    if (p.outB) return Promise.resolve();
    if (p.job) return p.job;
    var ver = p.ver, job = ensure(p).then(function () {
      if (p.ver !== ver) return;
      if (!p.ed.length) { p.outB = p.baseB; p.thumb = p.bthumb; return; }
      return unpack(p.baseB).then(function (c) {
        SH.docscan.drawEdits(c.getContext('2d'), c.width, c.height, p.ed); var t = scaled(c, c.width, c.height, 360);
        return pack(c).then(function (b) { free(c); if (p.ver === ver) { p.outB = b; p.thumb = t; } });
      });
    });
    p.job = job;
    function end() { if (p.job === job) p.job = null; }
    job.then(end, end);
    return job.then(function () { return p.ver === ver ? undefined : make(p); });
  }
  function dirtyEd(p) { p.ver++; p.outB = null; p.thumb = null; p.job = null; }
  function dirty(p) { dirtyEd(p); p.bver++; p.baseB = null; p.bjob = null; }
  // ảnh căng phẳng chưa làm đẹp, để so sánh trước/sau
  function rawOf(p) {
    var a = argsOf(p); a.raw = true;
    return p.wait.then(function () { return run(Object.assign({ op: 'base', blob: p.srcB }, a)); }).then(function (r) { return unpack(r.blob); }, function () { return srcOf(p).then(function (s) { var o = PX.base(s, a); return scaled(o.c, o.c.width, o.c.height); }); });
  }
  function newPage() { return { src: null, srcB: null, pts: null, inf: [false, false, false, false], look: 'auto', rot: 0, clean: 1, sharp: 0.5, vivid: 0, keep: [], nofold: [true, true, true, true], ed: [], outB: null, baseB: null, fit: '', ver: 0, bver: 0, ready: false }; }
  function locate(p) {
    return pack(p.src).then(function (b) { p.srcB = b; return find(p.src, b); }).then(function (r) {
      if (r) { p.pts = r.pts; p.inf = r.inf; }
      p.ready = true; if (!p.hold) free(p.src); p.src = null;
    });
  }
  function addPage(src) {
    var p = newPage(); p.src = src; if (cap && cap.oneShot) { p.plain = true; p.fit = 'free'; p.clean = 0; p.sharp = 0; p.vivid = 0; p.mild = true; p.mag = 0; } p.time = Date.now(); p.mini = scaled(src, src.width, src.height, 360);
    pages.push(p); p.wait = locate(p);
    return p;
  }
  // Ảnh trong Album: mở lần lượt từng ảnh, không mở cùng lúc cả loạt
  var line = Promise.resolve();
  function addFile(f, meta) {
    var p = newPage(); p.time = meta.time; p.num = meta.num; if (cap && cap.oneShot) { p.plain = true; p.fit = 'free'; p.clean = 0; p.sharp = 0; p.vivid = 0; p.mild = true; p.mag = 0; } pages.push(p);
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
    SH.toast(T('Không mở được ' + bad.length + ' ảnh', 'Can’t open ' + bad.length + ' photos', bad.length + '枚の画像を開けません'));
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
    if (SH.noCam) return pickLib(false, cap ? back : null);
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return pickLib();
    var autoOn = (SH.jget(OPT_KEY) || {}).auto !== false, sub = cap && (cap.direct || cap.oneShot);
    page(T('Quét tài liệu', 'Scan documents', '書類スキャン'),
      '<div class="sc-cam"><video playsinline muted autoplay></video><canvas class="sc-ovl"></canvas><div class="sc-flash"></div>' +
      '<button class="dc-auto' + (autoOn ? ' on' : '') + '" data-a="auto"><i></i>' + T('Tự chụp', 'Auto', '自動撮影') + '</button></div>',
      (cap ? '' : '<div class="dc-modes"><button data-a="card">' + T('Danh thiếp', 'Cards', '名刺') + '</button><button class="on">' + T('PDF tài liệu', 'Documents', '書類') + '</button>' + (SH.portrait ? '<button data-a="pt">' + T('Chân dung', 'ID photo', '証明写真') + '</button>' : '') + '</div>') +
      '<div class="sc-camrow"><button class="sc-ghost" data-a="lib"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/></svg>' + T('Thư viện ảnh', 'Photos', '写真') + '</button>' +
      '<button class="sc-shut" data-a="shut" aria-label="' + T('Chụp', 'Take photo', '撮影') + '"><i></i></button>' +
      '<button class="sc-ghost sc-done" data-a="done"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg><span class="sc-stack"></span>' + '<span>' + T('Xong', 'Done', '完了') + ' <b>0</b></span></button></div>',
      function () { if (pages.length && (!sub || (cap && cap.mode))) grid(); else if (cap) back(); else close(); }, 'dark');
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
    var toPt = root.querySelector('[data-a=pt]');
    if (toPt) toPt.onclick = function () { close(); SH.portrait.open(); };
    root.querySelector('[data-a=auto]').onclick = function (e) {
      autoOn = !autoOn; e.currentTarget.classList.toggle('on', autoOn);
      var o = SH.jget(OPT_KEY) || {}; o.auto = autoOn; SH.jset(OPT_KEY, o);
    };
    root.querySelector('[data-a=lib]').onclick = function () { picking = true; pickLib(false, function () { picking = false; }); };
    root.addEventListener('pointerdown', function (e) { if (!e.target.closest('[data-a=lib]')) picking = false; });
    done.onclick = function () { clearInterval(timer); if (!pages.length) return; stopCam(); if (cap && cap.oneShot) finishOne(); else if (sub) finishDirect(); else grid(); };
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
  function take(fs) {
    busy(true);
    Promise.all(fs.map(metaOf)).then(function (ms) {
      busy(false);
      var had = pages.length;
      sorted(ms).forEach(function (m) { addFile(m.f, m); });
      if (cap && cap.oneShot) finishOne(); else if (cap && cap.direct) finishDirect(); else if (fs.length > 1) order(had); else grid();
    });
  }
  function pickLib(denied, onCancel, onPick) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.style.display = 'none'; document.body.appendChild(i);
    if (denied) SH.toast(T('Chưa mở được camera trong app, chọn ảnh có sẵn', 'Camera unavailable, choose photos', 'カメラが使えません。写真を選んでください'));
    function none() {
      i.remove(); if (onCancel) onCancel();
      // không còn camera để quay lại (máy không cho mở camera): về màn trước
      if (denied) { if (pages.length && (!(cap && (cap.direct || cap.oneShot)) || cap.mode)) grid(); else if (cap) back(); else close(); }
    }
    i.addEventListener('cancel', none);
    i.onchange = function () {
      var fs = Array.prototype.slice.call(i.files || []); if (!fs.length) return none();
      i.remove(); if (onPick) onPick();
      take(fs);
    };
    SH.files.source(i);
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

  /* Thanh tiến độ: báo đang xử lý ảnh, xong mấy trang, còn khoảng bao lâu. Mốc giờ giữ qua các màn (Thứ tự trang → lưới trang). */
  var prog = null;
  function progress() {
    var left = function () { return pages.some(function (p) { return p.sel && !p.outB && !p.bad; }); };
    var old = root.querySelector('.dc-prog'); if (old && !old.classList.contains('done')) return; // đang chạy: thanh tự theo các trang mới chọn
    if (old) old.remove();
    if (!left()) { prog = null; return; }
    var box = el('<div class="dc-prog" role="status"><div><b></b><span></span></div><i><u></u></i></div>'), host = root.querySelector('.sc-bd');
    host.insertBefore(box, host.firstChild);
    var title = box.querySelector('b'), eta = box.querySelector('span'), bar = box.querySelector('u'), timer = 0;
    function tick() {
      if (!box.isConnected) return clearInterval(timer);
      var sl = pages.filter(function (p) { return p.sel && !p.bad; }), n = sl.length, done = 0, f = 0, now = Date.now();
      sl.forEach(function (p) { if (p.outB) { done++; f += 1; } else f += p.baseB ? 0.9 : p.ready ? 0.3 : 0; });
      f = n ? f / n : 1;
      if (done === n) {
        clearInterval(timer); prog = null; bar.style.width = '100%'; box.classList.add('done'); eta.textContent = '';
        title.textContent = T('Đã xử lý xong ' + n + ' ảnh', n + (n > 1 ? ' photos' : ' photo') + ' ready', n + '枚の処理が完了しました');
        return setTimeout(function () { box.remove(); }, 1500);
      }
      if (!prog || prog.n !== n || f < prog.f - 0.001) prog = { n: n, t0: now, f0: f, f: f, ms: 0, at: now };
      if (f > prog.f + 0.001) { prog.f = f; if (f - prog.f0 > 0.08) { prog.ms = (now - prog.t0) * (1 - f) / (f - prog.f0); prog.at = now; } }
      var s = prog.ms ? Math.max(1, Math.ceil((prog.ms - (now - prog.at)) / 1000)) : 0;
      title.textContent = T('Đang xử lý ảnh ', 'Processing photos ', '画像を処理中 ') + done + '/' + n;
      eta.textContent = s ? T('còn khoảng ' + s + ' giây', 'about ' + s + ' s left', 'あと約' + s + '秒') : T('đang tính thời gian…', 'estimating…', '時間を計算中…');
      bar.style.width = Math.max(4, Math.round(f * 100)) + '%';
    }
    tick(); timer = setInterval(tick, 400);
  }
  /* =====================================================================
   * Thứ tự trang: số hiện ngay trên ảnh, chạm ảnh theo thứ tự muốn xếp để đánh số 1, 2, 3...
   * ===================================================================== */
  function allBtn(on) { return '<button class="dc-rb dc-all' + (on ? ' on' : '') + '" data-a="all" aria-label="' + T('Chọn tất cả', 'Select all', 'すべて選択') + '"><svg viewBox="0 0 24 24"><path d="M8 4h11a2 2 0 0 1 2 2v11"/><rect x="3" y="8" width="13" height="13" rx="2.5"/><path d="m6.5 14.500 2.300 2.300 4.200-4.400"/></svg></button>'; }
  // had = số trang đã có thứ tự từ trước; ảnh vừa chọn trong Album để trống, bấm ảnh nào ghi số ảnh đó
  function order(had) {
    stopCam();
    var show = pages.slice(), seq = pages.slice(0, had), k = basis(pages);
    stepPage(1, '<div class="dc-grid dc-og"></div>',
      '<div class="dc-row2 dc-gft"><button class="btnp btn3d" data-a="ok"></button></div>', 'dc-gd2', allBtn());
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
    // chỉ chạm đúng vòng tròn (vùng chạm rộng hơn vòng một chút) mới chọn ảnh; giữ ngón lên ảnh để phóng to xem, nhấc ngón thì về lưới
    var held = 0, hold = null, peek = null;
    function inCircle(c, e) { var r = c.getBoundingClientRect(); return e.clientX > r.right - 58 && e.clientY < r.top + 58; }
    function endPeek() { clearTimeout(hold); hold = null; if (peek) { peek.remove(); peek = null; } }
    g.onclick = function (e) {
      var c = e.target.closest('.dc-pg'); if (!c || Date.now() - held < 450 || !inCircle(c, e)) return;
      var p = show[+c.dataset.i], n = seq.indexOf(p);
      if (n >= 0) seq.splice(n, 1); else seq.push(p); nums();
    };
    g.addEventListener('pointerdown', function (e) {
      var c = e.target.closest('.dc-pg'); if (!c || inCircle(c, e)) return; endPeek();
      var p = show[+c.dataset.i];
      hold = setTimeout(function () {
        hold = null; held = Date.now(); if (navigator.vibrate) navigator.vibrate(10);
        peek = el('<div class="dc-peek"><canvas></canvas></div>'); root.appendChild(peek);
        var cv0 = peek.firstChild, shown = 0;
        function put(img) { var K = Math.min((peek.clientWidth - 24) / img.width, (peek.clientHeight - 24) / img.height); cv0.width = img.width; cv0.height = img.height; cv0.getContext('2d').drawImage(img, 0, 0); cv0.style.width = img.width * K + 'px'; cv0.style.height = img.height * K + 'px'; shown = 1; }
        if (p.mini) put(p.mini);
        (p.srcB ? unpack(p.srcB, 1800) : p.src ? Promise.resolve(p.src) : Promise.reject()).then(function (big) { if (peek && peek.contains(cv0)) put(big); if (big !== p.src) free(big); }).catch(function () { });
      }, 300);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { g.addEventListener(ev, endPeek); });
    g.addEventListener('contextmenu', function (e) { e.preventDefault(); });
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
    stepPage(2, '<div class="dc-grid"></div>',
      '<div class="dc-row2 dc-gft">' + (pages.length > 1 ? backBtn(T('Về bước Chọn trang', 'Back to Choose pages', 'ページ選択に戻る')) : '') + '<button class="dc-ze" data-a="ze"><svg viewBox="0 0 24 24"><circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5M10.500 8v5M8 10.500h5"/></svg>' + T('Phóng to và sửa', 'Zoom &amp; edit', '拡大・編集') + '</button><button class="btnp btn3d" data-a="pdf"><svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11v6M9.500 14.700 12 17.200l2.500-2.500"/></svg><span></span></button></div>',
      'dc-gd2', allBtn(allOn));
    if (cap && cap.fmt) { // Ví giấy tờ: Phóng to và sửa (đỏ), Chèn trang (nút thường), Tiếp
      var ft = root.querySelector('.dc-gft'); ft.classList.add('dc-wal');
      ft.innerHTML = '<div class="dc-wr"><button class="btnp btn3d dc-wz" data-a="ze"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M11 8v6M8 11h6"/></svg><span>' + T('Phóng to và sửa', 'Zoom & edit', '拡大・編集') + '</span></button>' +
        '<button class="dc-wi" data-a="add"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>' + T('Chèn trang', 'Add page', 'ページ追加') + '</span></button></div>' +
        '<button class="dc-wn" data-a="pdf"><span></span><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>';
    }
    var gEl = root.querySelector('.dc-grid'), btn = root.querySelector('[data-a=pdf]');
    function foot() {
      var n = nSel(); btn.disabled = !n;
      btn.querySelector('span').textContent = cap && cap.fmt ? T('Tiếp', 'Next', '次へ') : cap ? T('Chèn trang', 'Insert', '挿入') : T('Tạo PDF', 'Create PDF', 'PDF作成'); root.querySelector('[data-a=ze]').disabled = !n;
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
    // chỉ làm đẹp các trang đã chọn, hai trang một lúc; trang chọn thêm sau đó được làm tiếp
    var q = [], lanes = 0;
    function show(p) { var c = root && root.contains(gEl) && gEl.querySelector('.dc-pg[data-i="' + pages.indexOf(p) + '"] .dc-a4'); if (c && p.thumb) { c.innerHTML = ''; c.appendChild(copy(p.thumb)); } }
    function pump() {
      while (lanes < 2 && q.length && root && root.contains(gEl)) {
        (function (p) {
          p.queued = false; lanes++;
          make(p).then(function () { show(p); }).catch(function () { if (p.bad && root && root.contains(gEl)) grid(); }).then(function () { lanes--; pump(); if (!lanes && !q.length && root && root.contains(gEl)) askFolds(grid); });
        })(q.shift());
      }
    }
    function fill() {
      pages.forEach(function (p) { if (p.sel && !p.outB && !p.bad && !p.queued) { p.queued = true; q.push(p); } });
      progress(); pump();
      if (!lanes && !q.length) setTimeout(function () { if (root && root.contains(gEl)) askFolds(grid); }, 0);
    }
    draw();
    var ob = root.querySelector('[data-a=ord]'); if (ob) ob.onclick = function () { order(pages.length); };
    root.querySelector('[data-a=ze]').onclick = function () { var p = pages.filter(function (p) { return p.sel; })[0]; if (p) SH.docscan.view(p); };
    root.querySelector('[data-a=all]').onclick = function () { var on = nSel() !== pages.length; pages.forEach(function (p) { p.sel = on; }); draw(); };
    btn.onclick = function () {
      var sel = pages.filter(function (p) { return p.sel; }); if (!sel.length) return;
      if (cap) { busy(true); return ready().then(function () { return canvases(sel); }).then(function (out) { var c = cap; cap = null; out.fmt = c.mode; c.resolve(out); restore(c); }); }
      pdfSheet(sel);
    };
    /* Chạm = xem / tích chọn. Giữ rất ngắn rồi kéo = đổi thứ tự: trang nhấc lên theo ngón tay, các trang khác dồn lên hoặc dồn xuống để chừa chỗ.
     * Máy cảm ứng dùng sự kiện touch (chặn được cuộn chắc chắn trên iPhone), máy tính dùng chuột. */
    var HOLD = 140, press = null;
    function down(c, x, y, onCb) {
      if (press) return;
      press = { el: c, x: x, y: y, lx: x, ly: y, cb: onCb, drag: false, moved: false };
      press.t = setTimeout(lift, HOLD);
    }
    function lift() {
      var pr = press; if (!pr || !root.contains(gEl)) return;
      var r = pr.el.getBoundingClientRect(), ph = el('<div class="dc-pg dc-ph" data-i="' + pr.el.dataset.i + '"><div class="dc-a4"></div></div>');
      pr.drag = true; pr.ph = ph; pr.r = r;
      gEl.insertBefore(ph, pr.el); root.appendChild(pr.el); // trang đang kéo nổi lên trên, chỗ cũ thành ô trống
      var st = pr.el.style; st.position = 'fixed'; st.left = r.left + 'px'; st.top = r.top + 'px'; st.width = r.width + 'px'; st.margin = '0'; st.pointerEvents = 'none';
      pr.el.classList.add('drag'); move(pr.lx, pr.ly); pr.scroll = setInterval(autoScroll, 30);
      if (navigator.vibrate) navigator.vibrate(15);
    }
    function move(x, y) {
      var pr = press; if (!pr) return; pr.lx = x; pr.ly = y;
      if (!pr.drag) { if (Math.hypot(x - pr.x, y - pr.y) > 10) { pr.moved = true; clearTimeout(pr.t); } return; }
      pr.el.style.transform = 'translate(' + (x - pr.x) + 'px,' + (y - pr.y) + 'px) scale(1.07)';
      shift(x, y);
    }
    // ô trống chạy tới chỗ ngón tay, các trang khác trượt theo
    function shift(x, y) {
      var pr = press, over = document.elementFromPoint(x, y), oc = over && over.closest('.dc-pg:not(.dc-add):not(.dc-ph)');
      if (!oc || !gEl.contains(oc) || oc.moving) return;
      var cells = [].slice.call(gEl.querySelectorAll('.dc-pg')), before = cells.map(function (c) { return c.getBoundingClientRect(); });
      gEl.insertBefore(pr.ph, cells.indexOf(oc) > cells.indexOf(pr.ph) ? oc.nextSibling : oc);
      cells.forEach(function (c, k) {
        var n = c.getBoundingClientRect(), dx = before[k].left - n.left, dy = before[k].top - n.top;
        if (c === pr.ph || (!dx && !dy)) return;
        c.moving = true; c.style.transition = 'none'; c.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; c.offsetWidth;
        c.style.transition = 'transform .18s ease'; c.style.transform = '';
        setTimeout(function () { c.moving = false; c.style.transition = ''; }, 190);
      });
      renumber();
    }
    function renumber() { [].slice.call(gEl.querySelectorAll('.dc-pg:not(.dc-add)')).forEach(function (c, k) { var no = (c === press.ph ? press.el : c).querySelector('.dc-no'); if (no) no.textContent = k + 1; }); }
    function autoScroll() {
      var pr = press, bd = root.querySelector('.sc-bd'); if (!pr || !bd) return;
      var r = bd.getBoundingClientRect(), d = pr.ly < r.top + 60 ? -9 : pr.ly > r.bottom - 60 ? 9 : 0;
      if (d) { var t = bd.scrollTop; bd.scrollTop = t + d; if (bd.scrollTop !== t) shift(pr.lx, pr.ly); }
    }
    function up(cancel) {
      var pr = press; if (!pr) return; press = null; clearTimeout(pr.t); clearInterval(pr.scroll);
      if (pr.drag) {
        var order = [].slice.call(gEl.querySelectorAll('.dc-pg:not(.dc-add)')).map(function (c) { return pages[+c.dataset.i]; });
        pr.el.remove(); pages = order; return draw();
      }
      if (cancel || pr.moved) return;
      var p = pages[+pr.el.dataset.i]; if (!p) return;
      if (pr.cb) { p.sel = !p.sel; pr.el.classList.toggle('sel', p.sel); pr.el.querySelector('.dc-cb').textContent = p.sel ? '✓' : ''; foot(); return p.sel && fill(); }
      SH.docscan.view(p);
    }
    function pageCell(e) { var c = e.target.closest('.dc-pg'); return c && !c.classList.contains('dc-add') && !c.classList.contains('dc-ph') ? c : null; }
    var touched = 0;
    gEl.addEventListener('touchstart', function (e) {
      touched = Date.now(); if (e.touches.length > 1) return up(true);
      var c = pageCell(e); if (c) down(c, e.touches[0].clientX, e.touches[0].clientY, !!e.target.closest('[data-a=cb]'));
    }, { passive: true });
    gEl.addEventListener('touchmove', function (e) {
      if (!press) return; if (press.drag && e.cancelable) e.preventDefault();
      move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    // ô đang kéo đã rời lưới nhưng sự kiện touch vẫn đi theo phần tử gốc, nên nghe ngay trên nó
    gEl.addEventListener('touchstart', function (e) {
      var c = pageCell(e); if (!c) return;
      function mv(ev) { if (!c.isConnected || gEl.contains(c)) return; if (ev.cancelable) ev.preventDefault(); move(ev.touches[0].clientX, ev.touches[0].clientY); }
      function end(ev) { c.removeEventListener('touchmove', mv); c.removeEventListener('touchend', end); c.removeEventListener('touchcancel', end); if (press && press.el === c) { if (ev.cancelable && ev.type === 'touchend') ev.preventDefault(); up(ev.type === 'touchcancel'); } }
      c.addEventListener('touchmove', mv, { passive: false }); c.addEventListener('touchend', end); c.addEventListener('touchcancel', end);
    }, { passive: true });
    gEl.onmousedown = function (e) {
      if (e.button || Date.now() - touched < 800) return; var c = pageCell(e); if (!c) return;
      e.preventDefault(); down(c, e.clientX, e.clientY, !!e.target.closest('[data-a=cb]'));
      function mm(ev) { move(ev.clientX, ev.clientY); }
      function mu() { window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); up(false); }
      window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
    };
    gEl.oncontextmenu = function (e) { e.preventDefault(); };
    gEl.onclick = function (e) { if (e.target.closest('[data-a=add]')) camera(); };
    var wi = root.querySelector('.dc-wi'); if (wi) wi.onclick = camera;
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
    var pts = (p.pts || fullPts(S)).map(function (q) { return q.slice(); }), inf = p.inf.slice(), touched = false, fit = p.fit;
    function out() { p.hold = false; if (S !== p.src) free(S); SH.docscan.view(p); }
    page(T('Cắt góc', 'Corners', '四隅の調整'),
      '<div class="dc-edit"><div class="sc-stage"><canvas class="sc-src"></canvas><canvas class="sc-ovl"></canvas>' +
      [0, 1, 2, 3].map(function (i) { return '<div class="sc-h dc-h' + (inf[i] ? ' inf' : '') + '" data-i="' + i + '"></div>'; }).join('') + [0, 1, 2, 3].map(function (i) { return '<div class="dc-eh" data-e="' + i + '"><i></i></div>'; }).join('') + '<canvas class="sc-loupe" hidden></canvas></div></div>',
      '<div class="dc-seg" data-n="fit"><button data-f="A">A4 / A3</button><button data-f="free">' + T('Theo ảnh', 'As photo', '写真のまま') + '</button></div><div class="dc-two"><button class="dc-soft" data-a="no">' + T('Huỷ', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + T('Cắt trang', 'Crop page', '切り抜く') + '</button></div>',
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
    function fits() { var z = PX.shape(S.width, S.height, pts, fit), k = z ? z.fit : 'A'; root.querySelectorAll('[data-f]').forEach(function (b) { b.classList.toggle('on', b.dataset.f === k); }); }
    root.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { fit = b.dataset.f; fits(); }; });
    function paint() {
      if (!B) return;
      pts = pts.map(clampQ); fits();
      var g = ov.getContext('2d'), dpr = window.devicePixelRatio || 1; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, B.W, B.H);
      var sp = pts.map(scr);
      g.lineWidth = 2.5; g.strokeStyle = '#FFC93C'; g.fillStyle = 'rgba(255,255,255,.1)';
      g.beginPath(); sp.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill();
      for (var i = 0; i < 4; i++) { var a = sp[i], b = sp[(i + 1) % 4], d = inf[i] || inf[(i + 1) % 4]; g.setLineDash(d ? [7, 6] : []); g.strokeStyle = d ? '#FFB020' : '#FFC93C'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.setLineDash([]);
      hs.forEach(function (h, i) { h.style.left = sp[i][0] + 'px'; h.style.top = sp[i][1] + 'px'; h.classList.toggle('inf', !!inf[i]); });
      ehs.forEach(function (h, i) { var a = sp[i], b = sp[(i + 1) % 4]; h.style.left = (a[0] + b[0]) / 2 + 'px'; h.style.top = (a[1] + b[1]) / 2 + 'px'; h.style.transform = 'translate(-50%,-50%) rotate(' + Math.atan2(b[1] - a[1], b[0] - a[0]) + 'rad)'; });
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
    // Cắt mép: kéo thanh giữa mỗi cạnh để vào/ra theo phương vuông góc với cạnh (cắt ngắn chiều dài hoặc rộng)
    var ehs = root.querySelectorAll('.dc-eh');
    ehs.forEach(function (h) {
      h.onpointerdown = function (e) {
        e.preventDefault(); h.setPointerCapture(e.pointerId);
        var i = +h.dataset.e, j = (i + 1) % 4, r = st.getBoundingClientRect(), prev = null;
        function cur(ev) { return [(ev.clientX - r.left - B.x) / B.k, (ev.clientY - r.top - B.y) / B.k]; }
        h.onpointermove = function (ev) {
          var c = cur(ev); if (!prev) { prev = c; return; }
          var a = pts[i], b = pts[j], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey) || 1;
          var nx = -ey / L, ny = ex / L, dd = (c[0] - prev[0]) * nx + (c[1] - prev[1]) * ny;
          pts[i] = [a[0] + nx * dd, a[1] + ny * dd]; pts[j] = [b[0] + nx * dd, b[1] + ny * dd];
          inf[i] = inf[j] = false; touched = true; prev = c; paint();
        };
        h.onpointerup = h.onpointercancel = function () { h.onpointermove = h.onpointerup = h.onpointercancel = null; };
      };
    });
    root.querySelector('[data-a=no]').onclick = out;
    root.querySelector('[data-a=auto]').onclick = function () {
      busy(true); find(S).then(function (r) { busy(false); if (!root || !root.contains(st)) return; if (r) { pts = r.pts; inf = r.inf; } else { pts = fullPts(S); inf = [false, false, false, false]; } touched = true; paint(); });
    };
    root.querySelector('[data-a=ok]').onclick = function () {
      if (JSON.stringify(pts) !== JSON.stringify(p.pts) || fit !== p.fit) { p.pts = pts; p.inf = inf; p.fit = fit; p.keep = []; dirty(p); }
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
  var QUAL = { s: { max: 1200, q: 0.5 }, m: { max: 1700, q: 0.68 }, h: { max: 2800, q: 0.9 } };
  function opts() { var o = SH.jget(OPT_KEY) || {}; return { paper: o.paper || 'A4', place: o.place || 'fill', qual: o.qual || 'm', auto: o.auto }; }
  function seg(name, cur, list) { return '<div class="dc-seg" data-n="' + name + '">' + list.map(function (x) { return '<button data-v="' + x[0] + '"' + (x[0] === cur ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; }
  function pdfSheet(sel) {
    var o = opts(), name = SH.docs.defName();
    var s = stepPage(3, '<div class="dc-pv"><div class="dc-zm" role="img" aria-label="' + T('Phóng to chữ trên trang', 'Zoomed text of the page', 'ページの拡大表示') + '"><div class="sc-spin"></div><div class="dc-mm"><i></i></div></div>' +
      seg('qual', o.qual, [['s', T('Nhẹ', 'Light', '軽量') + '<small></small>'], ['m', T('Vừa', 'Standard', '標準') + '<small></small>'], ['h', T('Nét nhất', 'Best', '高画質') + '<small></small>']]) + '</div>',
      '<div class="dv-panel">' + seg('paper', o.paper, [['A4', 'A4'], ['A3', 'A3'], ['img', T('Theo size gốc', 'Original size', '元のサイズ')]]) +
      '<div class="dc-pl" data-n="place">' + [['fill', T('Xếp kín trang', 'Fill the page', 'ページ全体に配置'), '<rect class="p" x="7" y="7" width="30" height="42" rx="1"/><path d="M12 14h13M12 20h20M12 25h20M12 30h20M12 35h20M12 40h12"/>'],
        ['white', T('Xếp lên một phần trang', 'Fill part of the page', 'ページの一部に配置'), '<rect class="p" x="9" y="9" width="17" height="19" rx="1"/><path d="M12.500 14h7M12.500 18h10M12.500 22h10"/><rect class="p" x="18" y="32" width="17" height="14" rx="1"/><path d="M21.500 37h10M21.500 41h7"/>'],
        ['onpdf', T('Chèn lên PDF có sẵn', 'Onto a saved PDF', '既存のPDFに配置'), '<path d="M10 12h24M10 18h24M10 24h24M10 30h11"/><rect class="p" x="22" y="34" width="15" height="14" rx="1"/>']].map(function (x) {
          return '<button data-v="' + x[0] + '"' + (x[0] === o.place ? ' class="on"' : '') + '><svg viewBox="0 0 44 56"><rect class="a" x="2" y="2" width="40" height="52" rx="3"/>' + x[2] + '</svg><span>' + x[1] + '</span></button>'; }).join('') + '</div>' +
      '<div class="dc-fld"><input class="sh-in" id="dcName" aria-label="' + T('Tên file', 'File name', 'ファイル名') + '" value="' + esc(name) + '"><span>.pdf</span></div>' +
      '<div class="dc-row2 dc-gft">' + backBtn(T('Về bước Sửa trang', 'Back to Edit pages', 'ページ編集に戻る')) + '<button class="btnp btn3d dc-go" data-a="go"></button></div></div>', 'dc-v dc-mk');
    s.querySelector('[data-a=ord]').onclick = function () { grid(); };
    var pv = quality(s, sel);
    lift(s.querySelector('.sc-ft'));
    var go = s.querySelector('[data-a=go]');
    function label() {
      var white = o.place === 'white', onpdf = o.place === 'onpdf';
      go.textContent = onpdf ? T('Chọn file PDF', 'Choose a PDF', 'PDFを選ぶ') : white ? T('Xếp ảnh lên giấy', 'Arrange on paper', '用紙に配置') : T('Tạo và chia sẻ', 'Create and share', '作成して共有');
      s.querySelector('[data-n=paper]').style.display = onpdf ? 'none' : '';   // khổ giấy theo file PDF đã có
      var b = s.querySelector('[data-n=paper] [data-v=img]'); b.disabled = white; if (white && o.paper === 'img') { o.paper = 'A4'; mark(); }
    }
    function mark() { pv(o.qual); s.querySelectorAll('[data-n] [data-v]').forEach(function (b) { b.classList.toggle('on', o[b.parentNode.dataset.n] === b.dataset.v); }); }
    [s.querySelector('.dv-panel'), s.querySelector('.dc-pv .dc-seg')].forEach(function (x) { x.addEventListener('click', pick); });
    function pick(e) {
      var b = e.target.closest('[data-v]'); if (!b || b.disabled) return;
      o[b.parentNode.dataset.n] = b.dataset.v; mark(); label();
      var sv = SH.jget(OPT_KEY) || {}; sv.paper = o.paper; sv.place = o.place; sv.qual = o.qual; SH.jset(OPT_KEY, sv);
    }
    label(); pv(o.qual);
    go.onclick = function () {
      var nm = SH.docs.cleanName(s.querySelector('#dcName').value);
      if (o.place === 'onpdf') return pickPdf(function (file) { onPdf(sel, file, { qual: o.qual, name: nm === SH.docs.cleanName(name) ? '' : nm }); });
      busy(true);
      ready().then(function () { return finals(sel, o.place === 'white'); }).then(function (cs) {
        if (o.place === 'white') { busy(false); return compose(cs, { paper: o.paper, qual: o.qual, name: nm }); }
        return fillPdf(cs, o.paper, QUAL[o.qual]).then(function (pdf) { return deliver(nm, pdf, cs.length, sel.slice(0, 3).map(function (p) { return p.thumb ? p.thumb.toDataURL('image/jpeg', 0.8) : ''; }).filter(Boolean)); });
      }).catch(function (e) { busy(false); if (e && e.cancel) return; SH.toast(T('Chưa tạo được PDF', 'Couldn’t create the PDF', 'PDFを作成できません') + (e && e.message ? ': ' + e.message : '')); });
    };
  }
  /* Ô phóng to ở bước 3: hiện đúng ảnh sẽ nằm trong PDF (cùng cỡ, cùng độ nén) của từng mức độ nét, mở sẵn ở chỗ nhiều chữ.
   * Kéo để xem chỗ khác. Dung lượng dưới mỗi mức là ước tính từ tối đa 3 trang. Trả về hàm đổi mức. */
  function quality(s, sel) {
    var z = s.querySelector('.dc-zm'), mm = z.querySelector('.dc-mm'), fr = mm.querySelector('i'), im = {}, urls = [], cur = 'm', x = 0, y = 0, W = 0, H = 0, ZOOM = 4.6;
    var alive = function () { return s.contains(z); };
    function show() { Object.keys(im).forEach(function (k) { im[k].style.visibility = k === cur ? 'visible' : 'hidden'; }); }
    function place() {
      var w = z.clientWidth, h = z.clientHeight; x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(H - h, y));
      Object.keys(im).forEach(function (k) { im[k].style.transform = 'translate(' + -x + 'px,' + -y + 'px)'; });
      fr.style.cssText = 'left:' + x / W * 100 + '%;top:' + y / H * 100 + '%;width:' + Math.min(1, w / W) * 100 + '%;height:' + Math.min(1, h / H) * 100 + '%';
    }
    // chỗ nhiều chữ nhất: đếm số lần đổi sáng tối theo hàng ngang trong một khung bằng ô phóng to
    function busiest(t, fw, fh) {
      var w = t.width, h = t.height, d = t.getContext('2d').getImageData(0, 0, w, h).data, bw = Math.max(8, Math.round(w * fw)), bh = Math.max(8, Math.round(h * fh)), best = [-1, 0, 0];
      for (var by = 0; by + bh <= h; by += 6) for (var bx = 0; bx + bw <= w; bx += 6) {
        var n = 0; for (var yy = by; yy < by + bh; yy += 2) for (var xx = bx + 1; xx < bx + bw; xx++) { var q = (yy * w + xx) * 4; if (Math.abs(d[q + 1] - d[q - 3]) > 18) n++; }
        if (n > best[0]) best = [n, bx / w, by / h];
      }
      return best;
    }
    var list = sel.filter(function (p) { return !p.bad; }), smp = list.length > 3 ? [list[0], list[list.length >> 1], list[list.length - 1]] : list, sum = { s: 0, m: 0, h: 0 };
    each(smp, function (p) {
      if (!alive()) return;
      return make(p).then(function () { return unpack(p.outB); }).then(function (c) {
        var first = p === smp[0];
        return each(['s', 'm', 'h'], function (k) {
          if (!alive()) return;
          return later(function () { return jpeg(c, QUAL[k]); }).then(function (j) {
            sum[k] += j.b.length; if (!first || !alive()) return;
            var u = URL.createObjectURL(new Blob([j.b], { type: 'image/jpeg' })), g = new Image(); urls.push(u); g.src = u; g.alt = ''; g.draggable = false;
            return g.decode().catch(function () { }).then(function () { im[k] = g; });
          });
        }).then(function () {
          if (first && alive()) {
            W = z.clientWidth * ZOOM * (c.width > c.height ? 1.4 : 1); H = W * c.height / c.width;
            var b = busiest(p.thumb, z.clientWidth / W, z.clientHeight / H); x = b[1] * W; y = b[2] * H;
            z.querySelector('.sc-spin').remove();
            Object.keys(im).forEach(function (k) { im[k].style.width = W + 'px'; im[k].style.height = H + 'px'; z.insertBefore(im[k], mm); });
            mm.insertBefore(scaled(p.thumb, p.thumb.width, p.thumb.height, 200), fr); mm.classList.add('on'); show(); place();
          }
          free(c);
        });
      });
    }).then(function () {
      if (alive()) ['s', 'm', 'h'].forEach(function (k) { var b = sum[k] / smp.length * list.length; s.querySelector('[data-n=qual] [data-v=' + k + '] small').textContent = '≈ ' + (b < 1e6 ? Math.max(1, Math.round(b / 1e4) * 10) + ' KB' : (b / 1e6).toFixed(1).replace('.', T(',', '.', '.')) + ' MB'); });
    }).catch(function () { var sp = z.querySelector('.sc-spin'); if (sp) sp.remove(); });
    var d0 = null;
    z.addEventListener('pointerdown', function (e) { if (!W) return; d0 = [e.clientX, e.clientY, x, y]; if (z.setPointerCapture) z.setPointerCapture(e.pointerId); });
    z.addEventListener('pointermove', function (e) { if (!d0) return; x = d0[2] - (e.clientX - d0[0]); y = d0[3] - (e.clientY - d0[1]); place(); });
    ['pointerup', 'pointercancel'].forEach(function (k) { z.addEventListener(k, function () { d0 = null; }); });
    function size() { if (!alive()) { window.removeEventListener('resize', size); urls.forEach(function (u) { URL.revokeObjectURL(u); }); return; } if (W) place(); }
    window.addEventListener('resize', size);
    return function (k) { cur = k; show(); };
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
    busy(false); // có thể phải hỏi xoá file cũ
    return SH.docs.save({ name: name, bytes: pdf, pages: n, thumbs: thumbs }).then(function (id) { return SH.docs.get(id); }).then(function (r) {
      busy(false);
      close();
      return SH.docs.share(r).then(function () { done(r); }, function () { shareAgain(r); });
    });
  }
  function done(r) { SH.toast(T('Đã lưu ' + r.name + '.pdf vào Tài liệu PDF', 'Saved ' + r.name + '.pdf to PDF documents', r.name + '.pdf をPDF書類に保存しました'), 3000); }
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
  /* ---------- chèn ảnh lên một phần của file PDF có sẵn ---------- */
  function pickPdf(done) {
    SH.docs.list().then(function (list) {
      var sh = SH.sheet('<h2>' + T('Chèn ảnh lên file nào?', 'Put the photo on which file?', 'どのファイルに配置しますか？') + '</h2><div class="dc-pick">' + list.map(function (r) {
        var t = r.thumbs && r.thumbs[0];
        return '<button data-id="' + r.id + '">' + (t ? '<img src="' + t + '" alt="">' : '<i></i>') + '<span><b>' + esc(r.name) + '</b><small>' + r.pages + T(' trang', r.pages > 1 ? ' pages' : ' page', 'ページ') + '</small></span></button>';
      }).join('') + '</div><button class="dc-other" data-a="file">' + T('Mở file PDF khác trên máy', 'Open another PDF from this device', '端末の別のPDFを開く') + '</button><input type="file" accept="application/pdf,.pdf" hidden>');
      sh.parentNode.style.zIndex = 60;
      var inp = sh.querySelector('input');
      sh.querySelector('[data-a=file]').onclick = function () { inp.click(); };
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return; sh.close();
        f.arrayBuffer().then(function (a) { done({ name: f.name.replace(/\.pdf$/i, ''), bytes: new Uint8Array(a) }); });
      };
      sh.querySelector('.dc-pick').onclick = function (e) {
        var b = e.target.closest('[data-id]'); if (!b) return; sh.close();
        SH.docs.get(b.dataset.id).then(function (r) { done({ name: r.name, bytes: new Uint8Array(r.bytes) }); });
      };
    });
  }
  function onPdf(sel, file, o) {
    var view;
    busy(true);
    ready().then(function () { return Promise.all([finals(sel, true), SH.pdfEditor.sheets(file.bytes)]); }).then(function (x) {
      var cs = x[0]; view = x[1];
      var sizes = []; for (var i = 0; i < view.n; i++) sizes.push(view.size(i));
      return Promise.all(sizes).then(function (ps) {
        var list = ps.map(function (P) { return { items: [], P: P }; });
        comp = { o: { qual: o.qual, name: o.name || SH.docs.cleanName(file.name + T('_chen anh', '_with photo', '_画像追加')) }, pdf: { bytes: file.bytes, view: view, title: file.name }, P: ps[0], pages: list, cur: 0, sel: null };
        cs.forEach(function (c, i) { list[0].items.push(pdfItem(c, ps[0], i)); });
        busy(false); drawComp(); minis(comp);
      });
    }).catch(function (e) { busy(false); SH.toast(T('Chưa mở được file PDF', 'Couldn’t open the PDF', 'PDFを開けません') + (e && e.message ? ': ' + e.message : '')); });
  }
  // ảnh mới thả xuống: rộng khoảng nửa trang, nằm ở góc dưới bên phải
  function pdfItem(c, P, slot) {
    var it = item(c, P), ia = c.width / c.height, w = P[0] * 0.45, h = w / ia;
    if (h > P[1] * 0.4) { h = P[1] * 0.4; w = h * ia; }
    it.w = w; it.h = h; it.cx = P[0] * 0.7 - (slot % 4) * 14; it.cy = P[1] * 0.75 - (slot % 4) * 14; return it;
  }
  function minis(C) {
    var i = 0;
    (function next() {
      if (comp !== C || i >= C.pages.length) return;
      var p = C.pages[i++];
      C.pdf.view.render(i - 1, 80).then(function (u) {
        var im = new Image(); im.onload = function () { p.mini = im; if (comp === C && C.redraw) C.redraw(); next(); }; im.src = u;
      }, next);
    })();
  }
  function moveSheet() {
    var C = comp, i = C.sel;
    if (i == null || !C.pages[C.cur].items[i]) return SH.toast(T('Chạm vào ảnh trước', 'Tap the photo first', '先に画像をタップ'));
    var sh = SH.sheet('<h2>' + T('Chuyển ảnh sang trang', 'Move photo to page', '画像を移すページ') + '</h2><div class="dc-pnum">' + C.pages.map(function (p, k) { return '<button data-p="' + k + '"' + (k === C.cur ? ' disabled' : '') + '>' + (k + 1) + '</button>'; }).join('') + '</div>');
    sh.parentNode.style.zIndex = 60;
    sh.querySelector('.dc-pnum').onclick = function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return; sh.close();
      var from = C.pages[C.cur], to = C.pages[+b.dataset.p], it = from.items.splice(i, 1)[0];
      var k = Math.min(to.P[0] / from.P[0], to.P[1] / from.P[1]); it.w *= k; it.h *= k; it.cx *= to.P[0] / from.P[0]; it.cy *= to.P[1] / from.P[1];
      to.items.push(it); C.cur = +b.dataset.p; C.sel = to.items.length - 1; drawComp();
    };
  }
  function makeOnPdf() {
    var C = comp, all = [];
    C.pages.forEach(function (p, k) { p.items.forEach(function (it) { all.push({ page: k, it: it }); }); });
    if (!all.length) return SH.toast(T('Chưa có ảnh nào trên trang', 'No photo placed yet', '画像がありません'));
    busy(true);
    each(all, function (x) { return jpeg(x.it.c, QUAL[C.o.qual]).then(function (j) { var it = x.it; return { page: x.page, cx: it.cx, cy: it.cy, w: it.w, h: it.h, rot: it.rot, jpg: j.b }; }); })
      .then(function (items) { return SH.pdfEditor.stamp(C.pdf.bytes, items); })
      .then(function (pdf) { return deliver(C.o.name, pdf, C.pages.length); })
      .catch(function (e) { busy(false); if (e && e.cancel) return; SH.toast(T('Chưa tạo được PDF', 'Couldn’t create the PDF', 'PDFを作成できません') + (e && e.message ? ': ' + e.message : '')); });
  }
  var CIC = {
    cam: '<svg viewBox="0 0 24 24"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    img: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/></svg>',
    top: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
  };
  function drawComp(panel) {
    var C = comp, pg = C.pages[C.cur], n = C.pages.length;
    if (C.pdf) C.P = pg.P;
    page(C.pdf ? C.pdf.title : T('Giấy trắng', 'Blank page', '白紙') + ' ' + C.o.paper,
      '<div class="dc-comp"><div class="dc-desk"><div class="dc-page"><div class="dc-sheet"></div><div class="dc-top"></div></div><div class="dc-deg" hidden></div></div>' +
      (panel ? '<div class="dc-dial"><div class="dc-dh"><span>' + T('Độ xoay', 'Rotation', '回転') + '</span><b class="dc-dv"></b></div><input type="range" min="-180" max="180" step="1" class="dc-rg">' +
        '<div class="dc-qk">' + [0, 90, 180, 270].map(function (a) { return '<button data-q="' + a + '">' + a + '°</button>'; }).join('') + '<button data-d="-1">↺ 1°</button><button data-d="1">↻ 1°</button></div></div>'
        : '<div class="dc-strip">' + C.pages.map(function (x, i) { return '<button class="dc-sp' + (i === C.cur ? ' on' : '') + '" data-p="' + i + '"><canvas></canvas><i>' + (i + 1) + '</i></button>'; }).join('') + (C.pdf ? '' : '<button class="dc-sp dc-spadd" data-p="add">＋</button>') + '</div>' +
        '<div class="dc-tools"' + (SH.noCam ? ' style="grid-template-columns:repeat(3,1fr)"' : '') + '><button class="sc-ghost" data-a="cam"' + (SH.noCam ? ' hidden' : '') + '>' + CIC.cam + '<span>' + T('Chụp', 'Scan', '撮影') + '</span></button><button class="sc-ghost" data-a="lib">' + CIC.img + '<span>' + T('Thư viện ảnh', 'Photos', '写真') + '</span></button>' + (C.pdf ? '<button class="sc-ghost" data-a="move">' + CIC.top + '<span>' + T('Sang trang', 'To page', 'ページ移動') + '</span></button>'
          : '<button class="sc-ghost" data-a="top">' + CIC.top + '<span>' + T('Lên trên', 'To front', '前面へ') + '</span></button>') + '<button class="sc-ghost" data-a="del">' + CIC.del + '<span>' + T('Xóa', 'Delete', '削除') + '</span></button></div>') + '</div>',
      panel ? '<div class="dc-two"><button class="sc-ghost" data-a="cancel">' + T('Huỷ', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">✓ ' + T('Xong', 'Done', '完了') + '</button></div>'
        : '<button class="btnp btn3d" data-a="make">' + (C.pdf ? T('Tạo PDF và chia sẻ', 'Create and share PDF', 'PDFを作成して共有') : T('Tạo PDF (' + n + ' trang)', 'Create PDF (' + n + (n > 1 ? ' pages)' : ' page)'), 'PDF作成（' + n + 'ページ）')) + '</button>',
      function () { if (panel) return drawComp(); comp = null; pdfSheet(pages.filter(function (p) { return p.sel; })); }, 'dc-v dc-cp');
    var desk = root.querySelector('.dc-desk'), pgEl = root.querySelector('.dc-page'), sheet = root.querySelector('.dc-sheet'), top = root.querySelector('.dc-top'), deg = root.querySelector('.dc-deg'), S = 1;
    function lay() {
      var W = desk.clientWidth - 24, H = desk.clientHeight - 24; S = Math.min(W / C.P[0], H / C.P[1]);
      pgEl.style.width = C.P[0] * S + 'px'; pgEl.style.height = C.P[1] * S + 'px'; render();
    }
    function render() {
      sheet.innerHTML = ''; top.innerHTML = '';
      if (C.pdf) {
        sheet.style.background = (pg.bg || pg.mini) ? '#fff url("' + (pg.bg || pg.mini.src) + '") center/100% 100% no-repeat' : '#fff';
        if (!pg.bg && !pg.loading) { pg.loading = true; C.pdf.view.render(C.pages.indexOf(pg), 1400).then(function (u) { pg.bg = u; if (comp === C && C.pages[C.cur] === pg && sheet.isConnected) sheet.style.background = '#fff url("' + u + '") center/100% 100% no-repeat'; }, function () { pg.loading = false; }); }
      }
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
        var P = C.pages[i].P || C.P, k = 40 / P[0]; t.width = 40 * 2; t.height = Math.round(P[1] * k * 2); var g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height);
        if (C.pages[i].mini) g.drawImage(C.pages[i].mini, 0, 0, t.width, t.height);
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
    C.redraw = thumbs;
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
    if (C.pdf) root.querySelector('[data-a=move]').onclick = moveSheet;
    else root.querySelector('[data-a=top]').onclick = function () { var i = C.sel; if (i == null || !pg.items[i]) return; pg.items.push(pg.items.splice(i, 1)[0]); C.sel = pg.items.length - 1; render(); };
    root.querySelector('[data-a=del]').onclick = function () {
      var i = C.sel;
      if (i != null && pg.items[i]) { pg.items.splice(i, 1); C.sel = null; return render(); }
      if (!C.pdf && !pg.items.length && C.pages.length > 1) { C.pages.splice(C.cur, 1); C.cur = Math.max(0, C.cur - 1); drawComp(); }
    };
    root.querySelector('[data-a=make]').onclick = C.pdf ? makeOnPdf : makeComp;
    var cur = root.querySelector('.dc-sp.on'); if (cur && C.pdf) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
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
      cs.forEach(function (c, i) { pg.items.push(C.pdf ? pdfItem(c, pg.P, base + i) : item(c, C.P, base + i + 1)); });
      if (cs.length) C.sel = pg.items.length - 1;
    } };
    pages = [];
    if (camera) openCam(); else pickLib(false, back);
  }
  function openCam() { camera(); }
  // Chụp một lần rồi trả ảnh ngay (Ví giấy tờ): không mở màn Sửa trang, người dùng chọn dạng lưu sau
  function finishOne() {
    busy(true);
    ready().then(function () { dropBad(); pages.forEach(function (p) { p.sel = true; }); if (cap && cap.fmt && pages.length) return 'ask'; return canvases(pages); }).then(function (out) {
      if (out === 'ask') { // Ví giấy tờ: hỏi lưu file ảnh hay PDF rồi mở đúng màn sửa; chèn thêm trang thì về lưới
        busy(false); if (cap.mode) return grid();
        return cap.fmt().then(function (f) {
          if (!cap) return; if (!f) { var c0 = cap; cap = null; restore(c0); c0.resolve([]); return; }
          cap.mode = f; if (f === 'img' && pages.length === 1) SH.docscan.view(pages[0]); else grid();
        });
      }
      busy(false); var c = cap; cap = null; restore(c); c.resolve(out);
    }).catch(function () { busy(false); var c = cap; cap = null; if (c) { restore(c); c.resolve([]); } });
  }
  function finishDirect() {
    busy(true);
    ready().then(function () { dropBad(); pages.forEach(function (p) { p.sel = true; }); return pages.reduce(function (pr, p) { return pr.then(function () { return make(p); }).catch(function () { }); }, Promise.resolve()); }).then(function () { busy(false); return new Promise(function (ok) { if (!askFolds(function () { }, ok)) ok(); }); }).then(function () { busy(true); return finals(pages, true); }).then(function (cs) { var c = cap; cap = null; c.resolve(cs); restore(c); });
  }
  function back() { var c = cap; cap = null; if (c) { c.resolve([]); restore(c); } }
  function restore(c) {
    stopCam();
    if (c.comp) { pages = c.keep; comp = c.comp; busy(false); return drawComp(); }
    if (c.external) { pages = []; if (root) { root.remove(); root = null; } document.body.style.overflow = ''; }
  }
  /* Góc đen (dập ghim, gập góc): phát hiện thì hỏi, kèm ảnh từng góc; người dùng đồng ý mới xoá. */
  var asking = false;
  function askFolds(after, closed) {
    if (asking) return;
    var list = [];
    pages.forEach(function (p) {
      if (!p.sel || p.asked || !p.found || !p.baseB) return;
      p.found.forEach(function (f, k) { if (f && p.nofold[k]) list.push({ p: p, k: k, on: true }); });
    });
    if (!list.length) return;
    asking = true; list.forEach(function (x) { x.p.asked = true; });
    var sh = SH.sheet('<h2>' + T('Phát hiện góc đen. Xoá đi không?', 'Dark corners found. Remove them?', '角の影があります。消しますか？') + '</h2><div class="dc-folds">' +
      list.map(function (x, i) { return '<button data-i="' + i + '" class="on"><canvas width="240" height="240"></canvas><i>✓</i><span>' + T('Trang', 'Page', 'ページ') + ' ' + (pages.indexOf(x.p) + 1) + '</span></button>'; }).join('') +
      '</div><div class="dc-two"><button class="sc-ghost" data-close>' + T('Giữ nguyên', 'Keep', 'そのまま') + '</button><button class="btnp btn3d" data-a="x">' + T('Xoá góc đen', 'Remove', '消す') + '</button></div>', { onClose: function () { asking = false; if (closed) setTimeout(closed, 0); } });
    var go = sh.querySelector('[data-a=x]');
    list.forEach(function (x, i) {
      unpack(x.p.baseB, 1400).then(function (c) {
        var v = (x.k + x.p.rot) % 4, s = Math.round(Math.min(c.width, c.height) * 0.34), o = sh.querySelectorAll('.dc-folds canvas')[i];
        o.getContext('2d').drawImage(c, v === 1 || v === 2 ? c.width - s : 0, v > 1 ? c.height - s : 0, s, s, 0, 0, 240, 240); free(c);
      }).catch(function () { });
    });
    sh.querySelector('.dc-folds').onclick = function (e) {
      var b = e.target.closest('[data-i]'); if (!b) return; var x = list[+b.dataset.i]; x.on = !x.on; b.classList.toggle('on', x.on);
      go.disabled = !list.some(function (y) { return y.on; });
    };
    go.onclick = function () {
      var done = [];
      list.forEach(function (x) { if (!x.on) return; x.p.nofold = x.p.nofold.slice(); x.p.nofold[x.k] = false; if (done.indexOf(x.p) < 0) done.push(x.p); });
      done.forEach(dirty); sh.close(); after();
    };
    return true;
  }

  /* Trình sửa PDF mượn công cụ sửa ảnh cho một trang: trả về null (không đổi), {overlay} (chỉ thêm nét vẽ) hoặc {page} (ảnh trang mới) */
  var session = null;
  function editImage(canvas, tool) {
    return new Promise(function (res) {
      close(); pages = [];
      var p = newPage(); p.plain = true; p.clean = 0; p.sharp = 0; p.sel = true; p.asked = true; p.ready = true;
      p.mini = scaled(canvas, canvas.width, canvas.height, 360); pages.push(p);
      p.wait = pack(canvas).then(function (b) { p.srcB = b; });
      session = { p: p, done: function () {
        session = null; busy(true);
        var moved = !!(p.pts || p.rot || p.vivid || p.nofold.indexOf(false) >= 0);
        var out = !moved && !p.ed.length ? Promise.resolve(null) : !moved ? p.wait.then(function () {
          var o = cv(canvas.width, canvas.height); SH.docscan.drawEdits(o.getContext('2d'), o.width, o.height, p.ed.map(function (e) { return e.t === 'hl' ? Object.assign({}, e, { a: e.a * 0.5 }) : e; }));
          return { overlay: o };
        }) : make(p).then(function () { return unpack(p.outB); }).then(function (c) { return { page: c }; });
        out.catch(function () { return null; }).then(function (r) { close(); res(r); });
      } };
      p.wait.then(function () { if (!session || session.p !== p) return; if (tool === 'crop') edit(p); else SH.docscan.tool(p, tool); });
    });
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
    if (!list.length) return SH.toast(T('Trang còn trống', 'The page is empty', 'ページが空です'));
    busy(true);
    makePdf(list, QUAL[C.o.qual]).then(function (pdf) { return deliver(C.o.name, pdf, list.length); })
      .catch(function (e) { busy(false); if (e && e.cancel) return; SH.toast(T('Chưa tạo được PDF', 'Couldn’t create the PDF', 'PDFを作成できません') + (e && e.message ? ': ' + e.message : '')); });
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
    fromFiles: function (fs) { fs = [].slice.call(fs).filter(function (f) { return /^image\//.test(f.type); }); if (!fs.length) return; close(); pages = []; if (SH.vision) SH.vision.preload(); take(fs); },
    // Dùng cho phần Sửa PDF (Chèn trang → Chụp): mở camera chế độ Tài liệu, trả về các trang đã căng phẳng (canvas)
    capture: function (o) {
      return new Promise(function (res) { close(); pages = []; cap = { external: true, oneShot: !!(o && o.oneShot), fmt: o && o.fmt, resolve: res }; if (SH.vision) SH.vision.preload(); camera(); });
    },
    makePdf: makePdf, editImage: editImage,
    // phần dùng chung cho màn xem thành quả và các công cụ (doc/view.js)
    _in: {
      session: function () { return session; }, page: page, grid: function () { grid(); }, crop: edit, busy: busy, later: later, lift: lift, make: make, base: base, dirty: dirty, dirtyEd: dirtyEd, unpack: unpack, scaled: scaled, cv: cv, el: el, free: free,
      srcOf: srcOf, rawOf: rawOf, MAXPX: MAXPX, warp: warp, fullPts: fullPts, mend: mend, beautify: beautify, rotC: rotC, LOOKS: LOOKS, lookName: lookName,
      pages: function () { return pages; }, root: function () { return root; }, relay: function (f) { relay = f; },
      // thoát màn xem: Ví giấy tờ + file ảnh thì xong luôn (Tiếp), còn lại về lưới trang
      walletMode: function () { return cap && cap.fmt ? cap.mode : ''; },
      exit: function () {
        if (!(cap && cap.fmt && cap.mode === 'img')) return grid();
        var sel = pages.filter(function (p) { return p.sel; }); if (!sel.length) return grid();
        busy(true); ready().then(function () { return canvases(sel); }).then(function (out) { busy(false); var c = cap; cap = null; out.fmt = c.mode; c.resolve(out); restore(c); });
      },
      drop: function (p) { var i = pages.indexOf(p); if (i >= 0) pages.splice(i, 1); }
    },
    _test: { detectDoc: detectDoc, find: find, warp: warp, beautify: beautify, mend: mend, foldsOf: foldsOf, makePdf: makePdf, fillPdf: fillPdf, pages: function () { return pages; }, comp: function () { return comp; } }
  };
})();
