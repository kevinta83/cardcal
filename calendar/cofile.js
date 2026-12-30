/* MeishiDesk: đọc lịch công ty từ file PDF hoặc ảnh (SalesHub.coFile).
 * Đọc trên máy trước: PDF lấy chữ có sẵn, ảnh và PDF scan dùng Tesseract. Tìm các dòng "Tên kỳ nghỉ: 04.02 - 10.02".
 * Chỉ khi máy không đọc đủ mới gửi ảnh trang lịch cho AI.
 * read(file, {ai, busy}) -> { year, ai, groups: [{ key, name, days: ['YYYY-MM-DD'] }] } */
/* global LUNAR */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', LIB = 'lib/pdf/', loaded = {};
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function asset(p) { return window.__ASSET ? window.__ASSET(p) : p; }
  function p2(n) { return String(n).padStart(2, '0'); }
  function script(src) {
    if (!loaded[src]) loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = function () { delete loaded[src]; s.remove(); rej(new Error(T('Không tải được bộ đọc, kiểm tra mạng', 'Couldn’t load the reader. Check your connection.', '読み取り機能を読み込めません。通信環境を確認してください'))); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  /* ---------- tên kỳ nghỉ ---------- */
  var KINDS = [
    ['tet', /lunar|nguyên đán|\btet\b|âm lịch|旧正月|テト/i, 'Tết Nguyên đán'],
    ['yend', /year[\s-]*end|end[\s-]*(of[\s-]*)?year|cuối năm|年末/i, 'Nghỉ cuối năm'],
    ['ny', /new year|dương lịch|元日|新年/i, 'Tết Dương lịch'],
    ['hung', /hung\s*king|hùng vương|giỗ tổ|フン/i, 'Giỗ Tổ Hùng Vương'],
    ['labour', /reunification|lab(ou)?r|workers|giải phóng|thống nhất|lao động|南部解放|メーデー/i, 'Giải phóng miền Nam & Quốc tế Lao động'],
    ['refresh', /refresh|nghỉ dưỡng/i, 'Nghỉ dưỡng (Refreshment)'],
    ['nat', /national day|independence|quốc khánh|建国|国慶/i, 'Quốc khánh'],
    ['equi', /autumnal|equinox|thu phân|秋分/i, 'Ngày Thu phân (Autumnal Equinox)'],
    ['culture', /cultur|heritage|di sản|văn hóa|文化/i, 'Ngày Di sản văn hóa VN']
  ];
  function canon(name) {
    name = String(name || '').replace(/\s+/g, ' ').replace(/^[\s.,;:|\-–•*]+|[\s.,;:|]+$/g, '');
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][1].test(name)) return { key: KINDS[i][0], name: KINDS[i][2] };
    return { key: 'x:' + name.toLowerCase(), name: name };
  }

  /* ---------- khoảng ngày ---------- */
  function mk(y, m, d) { var x = new Date(y, m - 1, d); return m >= 1 && m <= 12 && x.getMonth() === m - 1 && x.getDate() === d ? x : null; }
  function span(y, a, b) {
    var s = mk(y, a.m, a.d), e = b ? mk(y, b.m, b.d) : s, out = [];
    if (!s || !e || e < s || (e - s) / 864e5 > 20) return null;
    for (var x = new Date(s); x <= e; x.setDate(x.getDate() + 1)) out.push(x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()));
    return out;
  }
  function group(list) {
    var by = {}, out = [];
    list.forEach(function (r) {
      var c = canon(r.name); if (!c.name) return;
      if (!by[c.key]) out.push(by[c.key] = { key: c.key, name: c.name, days: [] });
      r.days.forEach(function (d) { if (by[c.key].days.indexOf(d) < 0) by[c.key].days.push(d); });
    });
    out.forEach(function (g) { g.days.sort(); });
    return out.sort(function (a, b) { return a.days[0] < b.days[0] ? -1 : 1; });
  }

  /* Tết phải chứa mùng 1 tháng Giêng, Giỗ Tổ chứa mùng 10 tháng Ba: vừa kiểm tra chữ đọc đúng, vừa tìm ra năm nếu số năm không đọc được */
  function hasLunar(g, d, m) { return g.days.some(function (s) { var p = s.split('-'), L = LUNAR(+p[2], +p[1], +p[0]); return L.d === d && L.m === m; }); }
  function sane(gs) {
    var k = {}; gs.forEach(function (g) { k[g.key] = g; });
    var md = function (g, x) { return g && g.days.some(function (s) { return s.slice(5) === x; }); };
    return !!(gs.length >= 5 && k.tet && hasLunar(k.tet, 1, 1) && k.hung && hasLunar(k.hung, 10, 3) && md(k.ny, '01-01') && md(k.nat, '09-02') && k.labour && (md(k.labour, '04-30') || md(k.labour, '05-01')));
  }

  var DATE = '(\\d{1,2})\\s*[.\\/]\\s*(\\d{1,2})(?:\\s*[.\\/]\\s*20\\d\\d)?';
  function parse(text) {
    var re = new RegExp('([^:\\n\\d]{3,90}?)\\s*[:：]\\s*' + DATE + '(?:\\s*[-–—~〜]+\\s*' + DATE + ')?', 'g'), m, raw = [];
    while ((m = re.exec(text))) raw.push({ name: m[1], a: { d: +m[2], m: +m[3] }, b: m[4] ? { d: +m[4], m: +m[5] } : null });
    if (raw.length < 5) return null;
    // Dòng có tên kỳ nghỉ và dấu hai chấm nhưng không đọc ra ngày: coi như đọc chưa đủ
    var left = text.replace(re, '\n').split('\n').some(function (l) { return /[:：]/.test(l) && KINDS.some(function (k) { return k[1].test(l); }); });
    if (left) return null;
    var seen = {}, ys = [], now = new Date().getFullYear();
    (text.match(/\b20\d\d\b/g) || []).forEach(function (y) { seen[y] = (seen[y] || 0) + 1; });
    ys = Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; }).map(Number);
    [now + 1, now, now + 2].forEach(function (y) { if (ys.indexOf(y) < 0) ys.push(y); });
    for (var i = 0; i < ys.length; i++) {
      var ok = true, list = raw.map(function (r) { var d = span(ys[i], r.a, r.b); if (!d) ok = false; return { name: r.name, days: d || [] }; });
      if (!ok) continue;
      var gs = group(list);
      if (sane(gs)) return { year: ys[i], groups: gs };
    }
    return null;
  }

  /* ---------- lấy chữ và ảnh ---------- */
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }
  function openPdf(file) {
    return Promise.all([script(asset(LIB + 'pdf.min.js')), file.arrayBuffer()]).then(function (a) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = asset(LIB + 'pdf.worker.min.js');
      return window.pdfjsLib.getDocument({ data: a[1], isEvalSupported: false }).promise;
    });
  }
  function pageText(pg) {
    return pg.getTextContent().then(function (tc) {
      var its = tc.items.filter(function (i) { return i.str.trim(); }).map(function (i) { return { s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 8 }; });
      its.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var lines = [];
      its.forEach(function (i) { var l = lines[lines.length - 1]; if (l && Math.abs(l.y - i.y) < i.h * 0.5) l.a.push(i); else lines.push({ y: i.y, a: [i] }); });
      return lines.map(function (l) {
        l.a.sort(function (a, b) { return a.x - b.x; });
        // khoảng cách lớn = cột khác, tách thành dòng riêng
        return l.a.reduce(function (t, i, n) { var p = l.a[n - 1]; return t + (!p ? '' : i.x - p.x - p.w > i.h * 2.5 ? '\n' : i.x - p.x - p.w > i.h * 0.15 ? ' ' : '') + i.s; }, '');
      }).join('\n');
    });
  }
  function pageCanvas(pg) {
    var v = pg.getViewport({ scale: 1 }), k = 3400 / Math.max(v.width, v.height); v = pg.getViewport({ scale: k });
    var c = canvas(v.width, v.height), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return pg.render({ canvasContext: x, viewport: v }).promise.then(function () { return c; });
  }
  function photoCanvas(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(3, 3400 / Math.max(im.naturalWidth, im.naturalHeight)), c = canvas(im.naturalWidth * k, im.naturalHeight * k), x = c.getContext('2d');
        x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c);
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error(T('Không mở được ảnh này', 'Couldn’t open this image', '画像を開けません'))); };
      im.src = u;
    });
  }
  function jpeg(c) {
    var k = Math.min(1, 2400 / Math.max(c.width, c.height)), o = canvas(c.width * k, c.height * k);
    o.getContext('2d').drawImage(c, 0, 0, o.width, o.height);
    return new Promise(function (res) { o.toBlob(res, 'image/jpeg', 0.88); });
  }
  function ocr(c) {
    var w;
    return (window.Tesseract ? Promise.resolve() : script(TESS)).then(function () { return window.Tesseract.createWorker(['eng', 'vie'], 1); }).then(function (x) {
      w = x; return w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' });
    }).then(function () { return w.recognize(c); }).then(function (r) {
      var t = r.data.text; w.terminate(); return t;
    }, function (e) { if (w) w.terminate(); throw e; });
  }

  /* ---------- AI: chỉ khi máy không đọc đủ ---------- */
  var PROMPT = 'Đây là lịch làm việc một năm của một công ty. Đọc năm của lịch và MỌI kỳ nghỉ lễ của công ty (thường ghi ở chú thích cuối trang dạng "Tên: dd.mm - dd.mm", và tô màu trên lịch). ' +
    'Không lấy thứ Bảy, Chủ nhật thông thường, không lấy ngày thành lập công ty. Số nhỏ cạnh ngày là âm lịch, bỏ qua. Không tự thêm ngày không có trên lịch. ' +
    'Trả về JSON {"year":2028,"holidays":[{"name":"tên tiếng Việt, tên riêng không dịch được thì giữ nguyên","start":"YYYY-MM-DD","end":"YYYY-MM-DD"}]}. Chỉ trả JSON.';
  function askAI(blobs) {
    if (!SH.geminiKey()) return Promise.reject(new Error(T('Máy không đọc được file này và chưa bật AI. Vào Cài đặt, đăng nhập Google.', 'Couldn’t read this file on this device, and AI isn’t on yet. Sign in with Google in Settings.', 'この端末では読み取れず、AIが未設定です。設定でGoogleにログインしてください。')));
    return SH.gemini(PROMPT, blobs).then(function (r) {
      if (Array.isArray(r)) r = r[0] || {};
      var y = +r.year, list = [];
      (r.holidays || []).forEach(function (h) {
        var a = /^(\d{4})-(\d\d)-(\d\d)$/.exec(h.start), b = /^(\d{4})-(\d\d)-(\d\d)$/.exec(h.end || h.start);
        var d = a && b && +a[1] === y && +b[1] === y && span(y, { m: +a[2], d: +a[3] }, { m: +b[2], d: +b[3] });
        if (d && h.name) list.push({ name: h.name, days: d });
      });
      if (!(y >= 2020 && y <= 2099) || !list.length) throw new Error(T('Không tìm thấy kỳ nghỉ nào trong file này', 'No holidays found in this file', 'このファイルに休日が見つかりません'));
      return { year: y, groups: group(list), ai: true };
    });
  }

  function read(file, opt) {
    opt = opt || {}; var busy = opt.busy || function () { };
    var pdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name || ''), src;
    // -> trang đã có chữ, hoặc ảnh trang để đọc chữ
    var pages = !pdf ? photoCanvas(file).then(function (c) { return [{ c: c }]; }) : openPdf(file).then(function (doc) {
      var out = [], p = Promise.resolve();
      for (var i = 1; i <= Math.min(doc.numPages, 3); i++) (function (n) { p = p.then(function () { return doc.getPage(n); }).then(function (pg) { return pageText(pg).then(function (t) { out.push({ pg: pg, t: t }); }); }); })(i);
      return p.then(function () { return out; });
    });
    function draw(ps) { return ps.reduce(function (p, x) { return p.then(function () { return x.c || pageCanvas(x.pg).then(function (c) { x.c = c; }); }); }, Promise.resolve()); }
    function ai() { busy('ai'); return draw(src).then(function () { return Promise.all(src.map(function (x) { return jpeg(x.c); })); }).then(askAI); }
    busy('read');
    return pages.then(function (ps) {
      src = ps;
      if (opt.ai) return ai();
      var hit = pdf && parse(ps.map(function (x) { return x.t; }).join('\n'));
      if (hit) return hit;
      return draw(ps).then(function () { return ocr(ps[0].c); }).then(parse).catch(function (e) { console.warn('coFile ocr', e); return null; }).then(function (r) { return r || ai(); });
    });
  }

  // PDF -> một ảnh JPEG (tối đa 3 trang đầu, xếp dọc) cho các nơi chỉ đọc được ảnh
  function image(file) {
    if (!(/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name || ''))) return Promise.resolve(file);
    return openPdf(file).then(function (doc) {
      var cs = [], p = Promise.resolve();
      for (var i = 1; i <= Math.min(doc.numPages, 3); i++) (function (n) { p = p.then(function () { return doc.getPage(n); }).then(pageCanvas).then(function (c) { cs.push(c); }); })(i);
      return p.then(function () {
        var k = Math.min(1, 1700 / cs[0].width), w = Math.round(cs[0].width * k), hs = cs.map(function (c) { return Math.round(c.height * w / c.width); }), o = canvas(w, hs.reduce(function (a, b) { return a + b; }, 0)), x = o.getContext('2d'), y = 0;
        cs.forEach(function (c, i) { x.drawImage(c, 0, y, w, hs[i]); y += hs[i]; });
        return new Promise(function (res) { o.toBlob(function (b) { res(new File([b], (file.name || 'file').replace(/\.pdf$/i, '') + '.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', 0.9); });
      });
    });
  }

  SH.coFile = { image: image, read: read, parse: parse, canon: canon, group: group };
})();
