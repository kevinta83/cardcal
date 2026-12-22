/* SalesHub — quét danh thiếp: chụp, chỉnh 4 góc, nắn thẳng, chỉnh ảnh, Gemini đọc chữ, xác nhận, lưu.
 * Mặc định 1 mặt; mặt sau là tùy chọn. Ảnh chỉ gửi tới Gemini bằng khóa của người dùng. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var esc = function (s) { return SH.esc(s); };
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var LG = ['en', 'ja', 'vi'];
  var root = null, sides = [], side = 0;

  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function close() { if (root) { root.remove(); root = null; } sides = []; side = 0; document.body.style.overflow = ''; }
  function page(title, body, foot, back) {
    if (!root) { root = el('<div class="sc-ov"></div>'); document.body.appendChild(root); document.body.style.overflow = 'hidden'; }
    root.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="Back">' + (back ? '‹' : '✕') + '</button><b>' + esc(title) + '</b><span></span></div><div class="sc-bd">' + body + '</div>' + (foot ? '<div class="sc-ft">' + foot + '</div>' : '');
    root.querySelector('.sc-x').onclick = back || close;
    return root;
  }

  /* ---------- 1. chụp / chọn ảnh ---------- */
  function pick(camera, done) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    if (camera) i.setAttribute('capture', 'environment');
    i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () {
      var f = i.files && i.files[0]; i.remove(); if (!f) return;
      var u = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); done(c);
      };
      img.onerror = function () { URL.revokeObjectURL(u); SH.toast(T('Không mở được ảnh này', 'Cannot open this image', '画像を開けません')); };
      img.src = u;
    };
    i.click();
  }
  function capture(camera) { pick(camera, function (c) { sides[side] = { src: c }; corners(); }); }

  function start() {
    close();
    page(SH.t('scan'), '<div class="sc-start"><div class="sc-big">📇</div><p>' + T('Đặt thẻ trên nền tối, chụp đủ 4 góc.', 'Put the card on a dark surface and capture all 4 corners.', '暗い面に名刺を置いて四隅を撮影してください。') + '</p></div>',
      '<button class="btnp" data-a="cam">📷 ' + T('Chụp danh thiếp', 'Take photo', '撮影する') + '</button><button class="sc-ghost" data-a="lib">🖼 ' + T('Chọn ảnh có sẵn', 'Choose from library', '写真を選ぶ') + '</button><button class="sc-ghost" data-a="manual">⌨️ ' + T('Nhập tay', 'Type manually', '手入力') + '</button>');
    root.querySelector('[data-a=cam]').onclick = function () { capture(true); };
    root.querySelector('[data-a=lib]').onclick = function () { capture(false); };
    root.querySelector('[data-a=manual]').onclick = function () { form(blank()); };
    capture(true);
  }

  /* ---------- 2. chỉnh 4 góc ---------- */
  function corners() {
    var S = sides[side], src = S.src;
    if (!S.pts) { var mx = src.width * .08, my = src.height * .2; S.pts = [[mx, my], [src.width - mx, my], [src.width - mx, src.height - my], [mx, src.height - my]]; }
    page(T('Kéo 4 góc cho khớp thẻ', 'Drag the 4 corners', '四隅を合わせる'),
      '<div class="sc-stage"><canvas class="sc-src"></canvas><svg class="sc-svg"><polygon></polygon></svg>' + [0, 1, 2, 3].map(function (n) { return '<i class="sc-h" data-n="' + n + '"></i>'; }).join('') + '<canvas class="sc-loupe" width="220" height="220" hidden></canvas></div>',
      '<div class="sc-row"><button class="sc-ghost" data-a="again">↺ ' + T('Chụp lại', 'Retake', '撮り直し') + '</button><button class="sc-ghost" data-a="rot">⟳ ' + T('Xoay', 'Rotate', '回転') + '</button><button class="sc-ghost" data-a="full">⤢ ' + T('Cả ảnh', 'Full', '全体') + '</button></div><button class="btnp" data-a="ok">✓ ' + T('Dùng ảnh', 'Use photo', 'この画像を使う') + '</button>',
      function () { if (side === 1) { sides.length = 1; side = 0; adjust(); } else { sides = []; start2(); } });
    var stage = root.querySelector('.sc-stage'), cv = root.querySelector('.sc-src'), poly = root.querySelector('polygon'), hs = root.querySelectorAll('.sc-h'), loupe = root.querySelector('.sc-loupe');
    var k = Math.min((stage.clientWidth - 24) / src.width, (stage.clientHeight - 24) / src.height);
    var w = src.width * k, h = src.height * k, ox = (stage.clientWidth - w) / 2, oy = (stage.clientHeight - h) / 2;
    cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
    cv.style.cssText = 'left:' + ox + 'px;top:' + oy + 'px;width:' + w + 'px;height:' + h + 'px';
    function draw() {
      poly.setAttribute('points', S.pts.map(function (p) { return (ox + p[0] * k) + ',' + (oy + p[1] * k); }).join(' '));
      hs.forEach(function (d, n) { d.style.left = (ox + S.pts[n][0] * k) + 'px'; d.style.top = (oy + S.pts[n][1] * k) + 'px'; });
    }
    draw();
    hs.forEach(function (d) {
      var n = +d.dataset.n;
      d.addEventListener('pointerdown', function (e) {
        e.preventDefault(); d.setPointerCapture(e.pointerId); loupe.hidden = false;
        var sx = e.clientX, sy = e.clientY, p0 = S.pts[n].slice();
        function mv(ev) {
          var x = Math.max(0, Math.min(src.width, p0[0] + (ev.clientX - sx) / k)), y = Math.max(0, Math.min(src.height, p0[1] + (ev.clientY - sy) / k));
          S.pts[n] = [x, y]; draw();
          var g = loupe.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 220, 220);
          g.drawImage(src, x - 40 / k, y - 40 / k, 80 / k, 80 / k, 0, 0, 220, 220);
          g.strokeStyle = '#FFD54F'; g.lineWidth = 3; g.beginPath(); g.moveTo(110, 70); g.lineTo(110, 150); g.moveTo(70, 110); g.lineTo(150, 110); g.stroke();
          loupe.classList.toggle('r', n === 0 || n === 3);
        }
        function up() { loupe.hidden = true; d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up); }
        d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
        mv(e);
      });
    });
    root.querySelector('[data-a=again]').onclick = function () { capture(true); };
    root.querySelector('[data-a=full]').onclick = function () { S.pts = [[0, 0], [src.width, 0], [src.width, src.height], [0, src.height]]; draw(); };
    root.querySelector('[data-a=rot]').onclick = function () {
      var c = document.createElement('canvas'); c.width = src.height; c.height = src.width;
      var g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0);
      var p = S.pts.map(function (q) { return [src.height - q[1], q[0]]; });
      S.src = c; S.pts = [p[3], p[0], p[1], p[2]]; corners();
    };
    root.querySelector('[data-a=ok]').onclick = function () {
      S.flat = warp(S.src, S.pts);
      if (!S.flat) return SH.toast(T('4 góc chưa hợp lệ, kéo lại giúp', 'Invalid corners, please adjust', '四隅を調整してください'));
      S.adj = S.adj || { c: 0, b: 0, s: 0 }; adjust();
    };
  }
  function start2() { close(); start(); }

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

  /* ---------- 3. chỉnh ảnh, thêm mặt sau (tùy chọn) ---------- */
  function adjust() {
    var S = sides[side];
    var sl = [['c', '◐', T('Tương phản', 'Contrast', 'コントラスト')], ['b', '☀️', T('Phơi sáng', 'Brightness', '明るさ')], ['s', '🎨', T('Màu sắc', 'Color', '彩度')]];
    page(T('Chỉnh ảnh', 'Adjust', '画像調整'),
      '<div class="sc-prev"></div>' +
      (sides.length > 1 ? '<div class="sc-thumbs">' + sides.map(function (_, n) { return '<button data-side="' + n + '" class="' + (n === side ? 'on' : '') + '"><canvas></canvas><span>' + (n ? T('Mặt sau', 'Back', '裏面') : T('Mặt trước', 'Front', '表面')) + '</span></button>'; }).join('') + '<button class="sc-rm" data-a="rm">✕ ' + T('Bỏ mặt sau', 'Remove back', '裏面を削除') + '</button></div>' : '') +
      '<div class="sc-sl">' + sl.map(function (x) { return '<label><span>' + x[1] + ' ' + x[2] + '</span><input type="range" min="-40" max="60" data-k="' + x[0] + '" value="' + S.adj[x[0]] + '"></label>'; }).join('') + '</div>',
      (sides.length < 2 ? '<button class="sc-ghost sc-dash" data-a="back">＋ ' + T('Chụp thêm mặt sau (nếu có)', 'Add back side (optional)', '裏面を追加（任意）') + '</button>' : '') +
      '<button class="btnp" data-a="next">✓ ' + T('Tiếp tục', 'Continue', '次へ') + '</button>',
      corners);
    var prev = root.querySelector('.sc-prev'), cv = document.createElement('canvas');
    cv.width = S.flat.width; cv.height = S.flat.height; cv.getContext('2d').drawImage(S.flat, 0, 0); prev.appendChild(cv);
    function css() { var a = S.adj; cv.style.filter = 'brightness(' + (1 + a.b / 100) + ') contrast(' + (1 + a.c / 100) + ') saturate(' + (1 + a.s / 100) + ')'; }
    css();
    root.querySelectorAll('input[type=range]').forEach(function (r) { r.oninput = function () { S.adj[r.dataset.k] = +r.value; css(); }; });
    root.querySelectorAll('.sc-thumbs [data-side]').forEach(function (b) {
      var n = +b.dataset.side, t = b.querySelector('canvas'); t.width = 120; t.height = Math.round(120 * sides[n].flat.height / sides[n].flat.width);
      t.getContext('2d').drawImage(sides[n].flat, 0, 0, t.width, t.height);
      b.onclick = function () { side = n; adjust(); };
    });
    var rm = root.querySelector('[data-a=rm]'); if (rm) rm.onclick = function () { sides.length = 1; side = 0; adjust(); };
    var bk = root.querySelector('[data-a=back]'); if (bk) bk.onclick = function () {
      pick(true, function (c) { sides[1] = { src: c }; side = 1; corners(); });
    };
    root.querySelector('[data-a=next]').onclick = read;
  }

  /* ---------- 4. Gemini đọc chữ ---------- */
  function toBlob(c) { return new Promise(function (res) { c.toBlob(res, 'image/jpeg', .86); }); }
  function joined(cs) {
    var W = Math.max.apply(null, cs.map(function (c) { return c.width; })), H = cs.reduce(function (a, c) { return a + c.height + 30; }, 0);
    var o = document.createElement('canvas'); o.width = W; o.height = H; var g = o.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    var y = 0; cs.forEach(function (c) { g.drawImage(c, 0, y); y += c.height + 30; }); return o;
  }
  var PROMPT = 'This image is a business card (if there are two pictures stacked, they are the front and back of the SAME card). ' +
    'Read it and return ONLY JSON: {"name":{"en":"","ja":"","vi":""},"title":{"en":"","ja":"","vi":""},"company":{"en":"","ja":"","vi":""},' +
    '"addresses":[{"label":"","en":"","ja":"","vi":""}],"phones":[""],"emails":[""],"tax":"","website":""}. ' +
    'Rules: put each text exactly as printed into the field of its own language (Japanese into ja, Vietnamese with diacritics into vi, English or romanized into en). ' +
    'NEVER translate or transliterate; leave a language empty if it is not printed. One entry per distinct office in addresses, label = office name if printed (e.g. head office, Hanoi office). ' +
    'Mobile number first in phones; do not include fax. tax = tax code if printed.';
  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function ml(v) { var o = {}; LG.forEach(function (l) { o[l] = str(v && v[l]); }); return o; }
  function blank() { return { name: ml(), title: ml(), company: ml(), addresses: [{ label: '', en: '', ja: '', vi: '' }], phones: [''], emails: [''], tax: '', website: '', note: '' }; }
  function normalize(r) {
    r = r || {}; var c = blank();
    c.name = ml(r.name); c.title = ml(r.title); c.company = ml(r.company);
    var a = (Array.isArray(r.addresses) ? r.addresses : []).map(function (x) { var o = ml(x); o.label = str(x && x.label); return o; }).filter(function (x) { return x.en || x.ja || x.vi; });
    if (a.length) c.addresses = a;
    ['phones', 'emails'].forEach(function (k) { var l = (Array.isArray(r[k]) ? r[k] : []).map(str).filter(Boolean); if (l.length) c[k] = l; });
    c.tax = str(r.tax); c.website = str(r.website);
    return c;
  }
  var busy = 0;
  function read() {
    var finals = sides.map(function (s) { return enhance(s.flat, s.adj); });
    var job = ++busy;
    page(T('Đang đọc thẻ…', 'Reading card…', '読み取り中…'), '<div class="sc-start"><div class="sc-spin"></div><p>' + T('Gemini đang đọc chữ trên thẻ. Thường mất vài giây.', 'Gemini is reading the card.', 'Geminiが読み取っています。') + '</p></div>',
      '<button class="sc-ghost" data-a="skip">⌨️ ' + T('Không chờ, nhập tay', 'Skip, type manually', '手入力する') + '</button>', function () { busy++; adjust(); });
    root.querySelector('[data-a=skip]').onclick = function () { busy++; form(blank(), finals); };
    toBlob(joined(finals)).then(function (b) { return SH.gemini(PROMPT, b); }).then(function (r) {
      if (job !== busy || !root) return;
      form(normalize(Array.isArray(r) ? r[0] : r), finals);
    }).catch(function (e) {
      if (job !== busy || !root) return;
      page(T('Chưa đọc được', 'Could not read', '読み取れませんでした'), '<div class="sc-start"><div class="sc-big">⚠️</div><p>' + esc(e.message || String(e)) + '</p></div>',
        '<button class="btnp" data-a="retry">' + T('Thử lại', 'Try again', '再試行') + '</button><button class="sc-ghost" data-a="manual">⌨️ ' + T('Nhập tay (vẫn giữ ảnh)', 'Type manually (keep photo)', '手入力（画像は保持）') + '</button>', adjust);
      root.querySelector('[data-a=retry]').onclick = read;
      root.querySelector('[data-a=manual]').onclick = function () { form(blank(), finals); };
    });
  }

  /* ---------- 5. xác nhận / sửa ---------- */
  function form(c, finals, existing) {
    function inp(path, val, ph, type) { return '<input class="sc-in" data-p="' + path + '" type="' + (type || 'text') + '" placeholder="' + esc(ph) + '" value="' + esc(val) + '" autocomplete="off">'; }
    function group(key, label) {
      return '<div class="sc-g"><h4>' + esc(label) + '</h4>' + LG.map(function (l) { return '<div class="sc-l"><i>' + l.toUpperCase() + '</i>' + inp(key + '.' + l, c[key][l], '—') + '</div>'; }).join('') + '</div>';
    }
    if (!c.phones || !c.phones.length) c.phones = ['']; if (!c.emails || !c.emails.length) c.emails = [''];
    if (!c.addresses || !c.addresses.length) c.addresses = blank().addresses;
    var body = '<div class="sc-imgs"></div>' + group('name', T('Tên khách hàng', 'Name', '氏名')) + group('title', T('Chức danh', 'Title', '役職')) + group('company', T('Công ty', 'Company', '会社')) +
      '<div class="sc-g"><h4>' + T('Địa chỉ', 'Addresses', '住所') + '</h4>' + c.addresses.map(function (a, i) {
        return '<div class="sc-addr">' + inp('addresses.' + i + '.label', a.label || '', T('Tên địa chỉ (vd: VP Hà Nội)', 'Label (e.g. Hanoi office)', '名称（例：ハノイ支店）')) + LG.map(function (l) { return '<div class="sc-l"><i>' + l.toUpperCase() + '</i>' + inp('addresses.' + i + '.' + l, a[l], '—') + '</div>'; }).join('') + '</div>';
      }).join('') + '<button class="sc-add" data-add="addresses">＋ ' + T('Thêm địa chỉ', 'Add address', '住所を追加') + '</button></div>' +
      '<div class="sc-g"><h4>' + T('Điện thoại', 'Phone', '電話') + '</h4>' + c.phones.map(function (p, i) { return inp('phones.' + i, p, '—', 'tel'); }).join('') + '<button class="sc-add" data-add="phones">＋ ' + T('Thêm số', 'Add number', '番号を追加') + '</button></div>' +
      '<div class="sc-g"><h4>Email</h4>' + c.emails.map(function (p, i) { return inp('emails.' + i, p, '—', 'email'); }).join('') + '<button class="sc-add" data-add="emails">＋ ' + T('Thêm email', 'Add email', 'メールを追加') + '</button></div>' +
      '<div class="sc-g"><h4>' + T('Mã số thuế', 'Tax code', '税番号') + '</h4>' + inp('tax', c.tax, '—') + '<h4>Website</h4>' + inp('website', c.website, '—') + '</div>' +
      '<div class="sc-g"><h4>📝 ' + T('Ghi chú riêng', 'Private note', 'メモ') + '</h4><textarea class="sc-in" data-p="note" rows="3">' + esc(c.note || '') + '</textarea></div>';
    page(existing ? T('Sửa liên hệ', 'Edit contact', '編集') : T('Thẻ mới', 'New card', '新しい名刺'), body, '<button class="btnp" data-a="save">✓ ' + T('Lưu', 'Save', '保存') + '</button>',
      existing ? close : (finals ? adjust : close));
    var imgs = root.querySelector('.sc-imgs');
    (finals || []).forEach(function (f) { var t = document.createElement('canvas'); t.width = 300; t.height = Math.round(300 * f.height / f.width); t.getContext('2d').drawImage(f, 0, 0, t.width, t.height); imgs.appendChild(t); });
    var bd = root.querySelector('.sc-bd');
    bd.addEventListener('input', function (e) {
      var p = e.target.dataset.p; if (!p) return;
      var parts = p.split('.'), o = c; for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = e.target.value;
    });
    bd.addEventListener('click', function (e) {
      var a = e.target.closest('[data-add]'); if (!a) return;
      var k = a.dataset.add, y = bd.scrollTop;
      c[k].push(k === 'addresses' ? { label: '', en: '', ja: '', vi: '' } : '');
      form(c, finals, existing); root.querySelector('.sc-bd').scrollTop = y;
    });
    root.querySelector('[data-a=save]').onclick = function () { confirmSave(c, finals, existing); };
  }

  function clean(c) {
    c.phones = c.phones.map(function (s) { return s.trim(); }).filter(Boolean);
    c.emails = c.emails.map(function (s) { return s.trim(); }).filter(Boolean);
    c.addresses = c.addresses.filter(function (a) { return a.en || a.ja || a.vi; });
    return c;
  }
  function any(o) { return LG.map(function (l) { return SH.norm(o && o[l]).replace(/\s+/g, ''); }).filter(Boolean); }
  function share(a, b) { return a.some(function (x) { return b.indexOf(x) >= 0; }); }
  function digits(s) { return String(s).replace(/\D/g, '').slice(-9); }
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
    var m = JSON.parse(JSON.stringify(old));
    ['name', 'title', 'company'].forEach(function (k) { m[k] = m[k] || {}; LG.forEach(function (l) { if (c[k][l]) m[k][l] = c[k][l]; }); });
    ['phones', 'emails'].forEach(function (k) { m[k] = c[k].concat((old[k] || []).filter(function (v) { return c[k].indexOf(v) < 0; })); });
    m.addresses = c.addresses.concat((old.addresses || []).filter(function (a) { return !c.addresses.some(function (b) { return share(any(a), any(b)); }); }));
    ['tax', 'website'].forEach(function (k) { if (c[k]) m[k] = c[k]; });
    if (c.note) m.note = old.note ? old.note + '\n' + c.note : c.note;
    return m;
  }
  var saving = false;
  function write(c, finals) {
    if (saving) return; saving = true;
    if (!c.id) { c.id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); c.createdAt = Date.now(); }
    c.updatedAt = Date.now();
    var oldImgs = c.images || [];
    var p = Promise.resolve();
    if (finals && finals.length) {
      var stamp = Date.now().toString(36);
      p = Promise.all(finals.map(toBlob)).then(function (blobs) {
        var map = {}; c.images = blobs.map(function (b, i) { var k = 'img/' + c.id + '-' + stamp + '-' + i + '.jpg'; map[k] = b; return k; });
        return SH.cardFiles.put(map);
      });
    }
    p.then(function () {
      SH.contactStore.save(c);
      if (finals && finals.length && oldImgs.length) SH.cardFiles.del(oldImgs).catch(function () { });
      close(); SH.toast(T('Đã lưu vào danh bạ', 'Saved to contacts', '連絡先に保存しました'));
      SH.show('contacts'); SH.contacts.open(c.id);
    }).catch(function () {
      SH.toast(T('Không lưu được, máy có thể đã đầy bộ nhớ', 'Save failed, storage may be full', '保存できません'), 5000);
    }).then(function () { saving = false; });
  }
  function confirmSave(c, finals, existing) {
    var x = clean(JSON.parse(JSON.stringify(c)));
    if (!any(x.name).length && !any(x.company).length) return SH.toast(T('Cần ít nhất tên hoặc công ty', 'Enter a name or company', '氏名か会社名を入力してください'));
    var dup = existing ? null : findDup(x);
    if (!dup) return write(x, finals);
    var f = function (o) { return o.en || o.vi || o.ja || ''; };
    var s = SH.sheet('<h2>⚠️ ' + T('Có thể trùng khách đã lưu', 'Possible duplicate', '重複の可能性') + '</h2><p class="sc-dup"><b>' + esc(SH.contactName(dup)) + '</b><br>' + esc([f(dup.company), f(dup.title || {})].filter(Boolean).join(' · ')) + '</p>' +
      '<div class="sc-ft in"><button class="btnp" data-a="up">' + T('Cập nhật liên hệ cũ', 'Update existing', '既存を更新') + '</button><button class="sc-ghost" data-a="new">' + T('Lưu thành liên hệ mới', 'Save as new', '新規保存') + '</button><button class="sc-ghost" data-close>' + T('Quay lại', 'Back', '戻る') + '</button></div>');
    s.querySelector('[data-a=up]').onclick = function () { s.close(); write(merge(dup, x), finals); };
    s.querySelector('[data-a=new]').onclick = function () { s.close(); write(x, finals); };
  }

  SH.scan = {
    open: start,
    edit: function (id) { var c = SH.contactStore.byId(id); if (c) { close(); form(JSON.parse(JSON.stringify(c)), null, true); } },
    _test: { warp: warp, normalize: normalize, merge: merge, findDup: findDup, blank: blank }
  };
})();
