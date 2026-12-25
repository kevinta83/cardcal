/* MeishiDesk — đọc ảnh lịch trình ngay trên máy, không gọi AI (SalesHub.itin).
 * Bảng: tìm hàng ngày -> cột ngày -> cắt từng ô theo đường kẻ và màu nền -> đọc chữ từng ô -> giờ, nội dung, loại.
 * Dạng dòng (email, danh sách): đọc cả ảnh, dòng ngày mở ngày mới, dòng có giờ mở mục mới.
 * read(file) -> { ok, items, why }. ok = false nghĩa là máy không tự dựng được, nơi gọi mới hỏi AI. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', tessP = null, workers = {};
  function loadTess() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tessP) tessP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = TESS; s.async = true;
      s.onload = function () { res(window.Tesseract); };
      s.onerror = function () { tessP = null; rej(new Error(window.SalesHub.t('', 'Không tải được bộ đọc chữ', 'Couldn’t load the text reader', '文字認識を読み込めません'))); };
      document.head.appendChild(s);
    });
    return tessP;
  }
  function worker(langs) {
    var k = langs.join('+');
    if (!workers[k]) workers[k] = loadTess().then(function (Ts) { return Ts.createWorker(langs, 1); }).catch(function (e) { delete workers[k]; throw e; });
    return workers[k];
  }
  function ocr(w, cv, psm) {
    return w.setParameters({ tessedit_pageseg_mode: String(psm) }).then(function () { return w.recognize(cv); }).then(function (r) { return r.data; });
  }

  /* ---------- ngày ---------- */
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MN = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  var DW = [/\bsun(day)?\b|chủ nhật|\bcn\b|[（(]日[)）]|日曜/i, /\bmon(day)?\b|thứ (hai|2)|\bt2\b|[（(]月[)）]|月曜/i, /\btue(s(day)?)?\b|thứ (ba|3)|\bt3\b|[（(]火[)）]|火曜/i, /\bwed(nesday)?\b|thứ (tư|4)|\bt4\b|[（(]水[)）]|水曜/i, /\bthu(r(s(day)?)?)?\b|thứ (năm|5)|\bt5\b|[（(]木[)）]|木曜/i, /\bfri(day)?\b|thứ (sáu|6)|\bt6\b|[（(]金[)）]|金曜/i, /\bsat(urday)?\b|thứ (bảy|7)|\bt7\b|[（(]土[)）]|土曜/i];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function valid(y, m, d) { var x = new Date(y, m - 1, d); return m >= 1 && m <= 12 && x.getDate() === d && x.getMonth() === m - 1; }
  function dow(s) { for (var i = 0; i < 7; i++) if (DW[i].test(s)) return i; return -1; }
  // -> { y (0 nếu không ghi), m, d, alt (đảo ngày/tháng), at, len }
  function findDate(s) {
    var m, L = s.toLowerCase();
    function r(y, mo, d, alt) { y = +y || 0; if (y && y < 100) y += 2000; mo = +mo; d = +d; return valid(y || 2024, mo, d) ? { y: y, m: mo, d: d, alt: alt && valid(y || 2024, d, mo) ? { m: d, d: mo } : null, at: m.index, len: m[0].length } : null; }
    if ((m = /(20\d\d)\s*[-\/.年]\s*(\d{1,2})\s*[-\/.月]\s*(\d{1,2})日?/.exec(L))) return r(m[1], m[2], m[3]);
    if ((m = /(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(L))) return r(0, m[1], m[2]);
    if ((m = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-\\/.,]*' + MN + '\\b(?:[\\s\\-\\/.,]*(20\\d\\d))?').exec(L))) return r(m[3], MON[m[2].slice(0, 3)], m[1]);
    if ((m = new RegExp('\\b' + MN + '[\\s\\-\\/.,]*(\\d{1,2})(?:st|nd|rd|th)?\\b(?![:h])(?:[\\s,]*(20\\d\\d))?').exec(L))) return r(m[3], MON[m[1].slice(0, 3)], m[2]);
    if ((m = /(?:^|[^\d\/.:])(\d{1,2})\s*[\/]\s*(\d{1,2})(?:\s*[\/]\s*(20\d\d|\d\d))?(?![\d\/:])/.exec(L))) return r(m[3], m[2], m[1], true) || r(m[3], m[1], m[2]);
    if ((m = /ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})(?:\s*năm\s*(20\d\d))?/.exec(L))) return r(m[3], m[2], m[1]);
    return null;
  }
  /* Ảnh thường không ghi năm: thứ trong tuần cho biết năm (1-Jul Wed = 2026). Thứ cũng giúp phân biệt 7/1 và 1/7. */
  function fixYears(ds) {
    var now = new Date(), Y = now.getFullYear(), best = null;
    [false, true].forEach(function (sw) {
      [Y, Y + 1, Y - 1].forEach(function (y, yi) {
        var hit = 0, miss = 0, bad = false, prev = 0, gap = 0;
        ds.forEach(function (d) {
          if (sw && !d.alt) { bad = true; return; }
          var mo = sw ? d.alt.m : d.m, da = sw ? d.alt.d : d.d, yy = d.y || y, t = new Date(yy, mo - 1, da);
          if (!valid(yy, mo, da)) { bad = true; return; }
          if (d.w >= 0) { if (t.getDay() === d.w) hit++; else miss++; }
          if (prev) gap += Math.abs(Math.round((t - prev) / 864e5) - 1); prev = t;
        });
        if (bad || (sw && (miss || !hit))) return; // chỉ đảo ngày/tháng khi thứ trong tuần chứng minh
        var sc = hit * 100 - miss * 100 - Math.min(gap, 60) - yi * 5 - (sw ? 3 : 0);
        if (!hit && !miss) { var f = ds[0], t0 = new Date(f.y || y, (sw ? f.alt.m : f.m) - 1, sw ? f.alt.d : f.d); sc -= Math.min(40, Math.abs(t0 - now) / 864e5 / 10); }
        if (!best || sc > best.sc) best = { sc: sc, y: y, sw: sw };
      });
    });
    ds.forEach(function (d) { var mo = best && best.sw ? d.alt.m : d.m, da = best && best.sw ? d.alt.d : d.d; d.iso = (d.y || (best ? best.y : Y)) + '-' + pad(mo) + '-' + pad(da); });
  }

  /* ---------- giờ ---------- */
  var T1 = '(\\d{1,2})\\s*(?:[:;.h時]\\s*([0-5]\\d)分?|(?:h|時|(?=\\s*[ap]m)))\\s*([ap]\\.?m\\.?)?', SEP = '\\s*(?:~|-|–|—|−|=|〜|～|→|to|đến|から)+\\s*';
  var RANGE = new RegExp('(?:^|[^\\d])' + T1 + SEP + T1 + '(?!\\d)', 'i'), ONE = new RegExp('(?:^|[^\\d.])' + T1 + '(?!\\d)', 'i');
  function hm(h, m, ap, ap2) {
    h = +h; m = +(m || 0); ap = (ap || ap2 || '').toLowerCase();
    if (ap[0] === 'p' && h < 12) h += 12; if (ap[0] === 'a' && h === 12) h = 0;
    return h < 24 && m < 60 ? pad(h) + ':' + pad(m) : '';
  }
  function findTime(s) {
    var m = RANGE.exec(s), a, b;
    if (m) { a = hm(m[1], m[2], m[3], m[6]); b = hm(m[4], m[5], m[6]); if (a && b) return { s: a, e: b, m: m[0] }; }
    m = ONE.exec(s); if (m) { a = hm(m[1], m[2], m[3]); if (a) return { s: a, e: '', m: m[0] }; }
    return null;
  }

  /* ---------- một ô / một nhóm dòng -> mục lịch trình ---------- */
  var FNO = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?-?(\d{2,4})\b/;
  var K = [['flight', /\bflight\b|\bfly\b|chuyến bay|\bbay\b|フライト|便|搭乗/i], ['hotel', /hotel|check.?in|check.?out|khách sạn|nhận phòng|trả phòng|ホテル|宿泊/i],
    ['meet', /\bmtg\b|meeting|\bvisit|\bsite\b|\bdemo\b|survey|audit|interview|ceremony|turn.?on|kick.?off|họp|gặp|khảo sát|làm việc với|thăm|ký |打合|会議|訪問|面談|商談|視察/i],
    ['meal', /lunch|dinner|breakfast|\bparty\b|ăn (trưa|tối|sáng)|cơm|昼食|夕食|朝食|会食|懇親/i],
    ['move', /^\s*(back |go |move |return )?to\b|\bby (car|bus|train|taxi)\b|airport|\bcar\b|\btaxi\b|\btrain\b|\bmove\b|transfer|di chuyển|sân bay|xe |移動|空港|新幹線|電車/i]];
  function kind(t) { for (var i = 0; i < K.length; i++) if (K[i][1].test(t)) return K[i][0]; return FNO.test(t) ? 'flight' : 'other'; }
  // Hai nơi xa nhau (HN - HCM - Đà Nẵng...) không ghi "flight" thì vẫn là bay
  var FAR = [/\bha\s?noi\b|\bhn\b|\bhan\b|hà nội|noi bai|nội bài|ハノイ/i, /\bhcmc?\b|\bsgn\b|sai\s?gon|sài gòn|ho chi minh|hồ chí minh|\btsn\b|ホーチミン/i, /da\s?nang|đà nẵng|\bdad\b|ダナン/i, /chu\s?lai|\bvcl\b/i, /hai phong|hải phòng/i, /can tho|cần thơ/i, /phu quoc|phú quốc/i, /nha trang|cam ranh/i, /tokyo|東京|narita|haneda|成田|羽田/i, /osaka|大阪|kansai|関西/i];
  function city(t) { for (var i = 0; i < FAR.length; i++) if (FAR[i].test(t)) return i; return -1; }
  function route(t) { var m = /^(.*?)\s*(?:\bto\b|đến|→|->|⇒)\s*(.+)$/i.exec(t); if (!m || !m[1]) return ''; var a = city(m[1]), b = city(m[2]); return a >= 0 && b >= 0 && a !== b && !(a + b === 4 && a * b === 0) ? 'flight' : 'move'; }
  function clean(s) { return s.replace(/[|\\_\[\]{}©®™•]+/g, ' ').replace(/^[\s:;,.\-–—~=*'"`]+|[\s:;,\-–—~=*'"`]+$/g, '').replace(/\s+/g, ' ').trim(); }
  function build(date, lines, conf) {
    var tm = null, rest = [];
    lines.forEach(function (l) {
      if (!tm) { var f = findTime(l); if (f) { tm = f; l = l.replace(f.m, ' '); } }
      l = clean(l); if (l) rest.push(l);
    });
    var no = '', txt = rest.join(' ').replace(/\bhem\b(?=\s+to\b)|(\bto\s+)hem\b/gi, '$1HCM'), k = kind(txt);
    if (k === 'other') k = route(txt) || k;
    rest = [txt];
    if (k === 'flight') { var m = FNO.exec(txt); if (m) { no = m[1] + m[2]; rest = rest.map(function (r) { return clean(r.replace(m[0], ' ')); }).filter(Boolean); } }
    var title = clean(rest.join(' ').replace(/\(\s*\)|^\s*\)|\(\s*$|(^[^(]*)\)\s*$/g, '$1')), loc = '', ad = /\(([^()]*\d[^()]*[,\s][^()]*)\)/.exec(title);
    if (ad && /[,]|street|\bst\b|road|dist|đường|quận/i.test(ad[1])) { loc = clean(ad[1]); title = clean(title.replace(ad[0], ' ')); }
    if (!loc && (k === 'flight' || k === 'move')) { var d = /(?:\bto|đến|→|->)\s+(.+?)(?:\s+by\s+\w+)?$/i.exec(title); if (d) loc = clean(d[1]); }
    if (no) title += (title ? ' · ' : '') + no;
    if ((title.match(/[\p{L}]/gu) || []).length < 2) return tm ? { date: date, start: tm.s, end: tm.e, kind: 'other', title: window.SalesHub.t('', '(chưa đọc được nội dung)', '(couldn’t read the text)', '（内容を読み取れません）'), loc: '', conf: 0 } : null;
    return { date: date, start: tm ? tm.s : '', end: tm ? tm.e : '', kind: k, title: title, loc: loc, conf: conf };
  }
  // Một ô có nhiều khoảng giờ -> tách ở mỗi dòng có giờ. Chữ đứng trước giờ đầu tiên vẫn thuộc mục đầu.
  function split(date, lines, conf) {
    var gs = [], cur = [], seen = false;
    lines.forEach(function (l) { var f = findTime(l); if (f && seen) { var pv = /^\s*[(（]/.test(l) && cur.length > 2 ? cur.pop() : null; gs.push(cur); cur = pv ? [pv] : []; } if (f) seen = true; cur.push(l); });
    gs.push(cur);
    return gs.map(function (g) { return build(date, g, conf); }).filter(Boolean);
  }

  /* ---------- ảnh ---------- */
  function toCanvas(f) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var W = im.naturalWidth, H = im.naturalHeight, k = Math.min(1600 / W, 3600 / H, 1), c = document.createElement('canvas');
        c.width = Math.round(W * k); c.height = Math.round(H * k); var g = c.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c);
      };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error(window.SalesHub.t('', 'Không mở được ảnh', 'Couldn’t open the photo', '画像を開けません'))); }; im.src = u;
    });
  }
  function crop(c, x0, y0, x1, y1, k, bg) {
    var w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), p = 12, o = document.createElement('canvas');
    o.width = Math.round(w * k) + p * 2; o.height = Math.round(h * k) + p * 2;
    var g = o.getContext('2d'), s = c.getContext('2d').getImageData(x0 + (w >> 1), y0, 1, 1).data;
    g.fillStyle = 'rgb(' + s[0] + ',' + s[1] + ',' + s[2] + ')'; g.fillRect(0, 0, o.width, o.height);
    g.imageSmoothingQuality = 'high'; g.drawImage(c, x0, y0, w, h, p, p, w * k, h * k);
    if (bg) { // chữ đen trên nền trắng, bất kể nền vàng, xanh hay chữ trắng nền đậm
      var im = g.getImageData(0, 0, o.width, o.height), d = im.data;
      // dùng độ sáng, không dùng từng kênh màu: ảnh JPEG nền vàng bị nhòe màu quanh chữ
      var L = bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11, gain = 255 / Math.max(90, L, 255 - L);
      for (var i = 0; i < d.length; i += 4) { var v = 255 - Math.min(255, Math.abs(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 - L) * gain); d[i] = d[i + 1] = d[i + 2] = v > 235 ? 255 : v; }
      g.putImageData(im, 0, 0);
    }
    return o;
  }
  // Ảnh chụp màn hình dọc: bảng là mảng cao nhất không bị hàng trơn một màu cắt ngang
  function band(c) {
    if (c.height < c.width * 1.1) return null;
    var P = pixels(c), best = null, a = -1, blank = 0, y, x;
    for (y = 0; y <= P.H; y++) {
      var lo = 255, hi = 0; if (y < P.H) for (x = 0; x < P.W; x += 3) { var v = P.l(x, y); if (v < lo) lo = v; if (v > hi) hi = v; }
      if (y < P.H && hi - lo > 24) { if (a < 0) a = y; blank = 0; }
      else if (a >= 0 && (++blank > 4 || y === P.H)) { if (!best || y - blank - a > best[1] - best[0]) best = [a, y - blank + 1]; a = -1; }
    }
    return best && best[1] - best[0] > P.H * 0.12 && best[1] - best[0] < P.H * 0.9 ? sub(c, best[0], best[1] + 1) : null;
  }
  function sub(c, a, z) { var o = document.createElement('canvas'); o.width = c.width; o.height = z - a; o.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, -a); return o; }
  function pixels(c) {
    var W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
    return { W: W, H: H, d: d, l: function (x, y) { var i = (y * W + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; } };
  }
  // Đường kẻ dọc: cột điểm ảnh tối hơn hai bên trên phần lớn chiều cao bảng
  function vlines(P, y0, y1) {
    var out = [], g = Math.max(3, Math.round(P.W / 200));
    for (var x = 0; x < P.W; x++) {
      var n = 0, t = 0;
      for (var y = y0; y < y1; y += 2) { t++; var v = P.l(x, y); if (v < 215 && P.l(Math.max(0, x - g), y) - v > 30 | P.l(Math.min(P.W - 1, x + g), y) - v > 30) n++; }
      if (n > t * 0.6) { var L = out[out.length - 1]; if (L && x - L.b <= 2) L.b = x; else out.push({ a: x, b: x }); }
    }
    return out;
  }
  // Cắt một cột thành ô: theo đường kẻ ngang (cả nét chấm) và chỗ đổi màu nền
  function cells(P, x0, x1, y0, y1) {
    var rows = [], n = 0, x, y;
    for (y = y0; y < y1; y++) {
      var h = {}, top = null, step = 2; n = 0;
      for (x = x0; x < x1; x += step) { var i = (y * P.W + x) * 4, k = (P.d[i] >> 4) + ',' + (P.d[i + 1] >> 4) + ',' + (P.d[i + 2] >> 4); n++; var o = h[k] = h[k] || { n: 0, r: 0, g: 0, b: 0 }; o.n++; o.r += P.d[i]; o.g += P.d[i + 1]; o.b += P.d[i + 2]; if (!top || o.n > top.n) top = o; }
      rows.push({ c: [top.r / top.n, top.g / top.n, top.b / top.n], n: top.n / n });
    }
    function lum(c) { return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; }
    function far(a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); }
    var cut = [], g = 3;
    function mark(y, ln) { var c = cut[cut.length - 1]; if (c && y - c.b <= 1 && c.ln === ln) c.b = y; else cut.push({ a: y, b: y, ln: ln }); }
    for (y = g; y < rows.length - g; y++) {
      var a = rows[y - g].c, b = rows[y + g].c, dark = 0, yy = y0 + y; n = 0;
      if (far(a, b) > 28 && rows[y - g].n > 0.4 && rows[y + g].n > 0.4) { mark(y, 0); continue; }
      var ref = Math.min(lum(a), lum(b));
      for (x = x0; x < x1; x++) { n++; if (ref - P.l(x, yy) > 14) dark++; }
      if (dark > n * 0.42) {
        // đường kẻ (kể cả nét chấm) không có quãng hở lớn, còn dòng chữ hở ở giữa các từ và hai lề
        var gap = 0, mx = 0; for (x = x0 + 1; x < x1 - 1; x++) { if (ref - P.l(x, yy) > 14) gap = 0; else if (++gap > mx) mx = gap; }
        if (mx <= Math.max(5, P.W / 220)) mark(y, 1);
      }
    }
    var out = [], from = 0;
    cut.map(function (c) { var m = (c.a + c.b) >> 1; return c.ln ? [c.a - 1, c.b + 2] : [m - 1, m + 2]; }).concat([[rows.length, 0]]).forEach(function (c) {
      if (c[0] - from > 10) {
        var cs = {}, tp = null; rows.slice(from, c[0]).forEach(function (r) { var k = r.c.map(function (v) { return v >> 3; }).join(); var o = cs[k] = cs[k] || { n: 0, c: r.c }; o.n += r.n; if (!tp || o.n > tp.n) tp = o; });
        out.push([y0 + from, y0 + c[0], tp.c]);
      }
      from = Math.max(from, c[1]);
    });
    return out.filter(function (r) { // bỏ ô trống
      var bg = r[2], ink = 0;
      for (var yy = r[0] + 1; yy < r[1] - 1; yy++) for (var xx = x0 + 3; xx < x1 - 3; xx++) { var q = (yy * P.W + xx) * 4; if (far(bg, [P.d[q], P.d[q + 1], P.d[q + 2]]) > 90) ink++; }
      return ink > 25;
    });
  }

  function linesOf(d) {
    return ((d && d.lines) || []).map(function (l) { return { t: l.text.replace(/\s+/g, ' ').trim(), c: l.confidence, b: l.bbox, w: l.words || [] }; }).filter(function (l) { return l.t; });
  }
  // Các ngày trên cùng một hàng -> tiêu đề bảng
  function header(lines) {
    var ds = [];
    lines.forEach(function (l) {
      var ws = l.w, i = 0;
      while (i < ws.length) { // gộp tối đa 3 chữ cạnh nhau: "1-Jul", "1 Jul 2026", "Jul 1"
        var hit = null;
        for (var n = Math.min(3, ws.length - i); n >= 1; n--) {
          var a = ws[i], b = ws[i + n - 1], h = a.bbox.y1 - a.bbox.y0, near = true;
          for (var q = i + 1; q < i + n; q++) if (ws[q].bbox.x0 - ws[q - 1].bbox.x1 > h * 1.5) near = false;
          if (!near) continue;
          var d = findDate(ws.slice(i, i + n).map(function (w) { return w.text; }).join(' '));
          if (d) { hit = d; d.x = (a.bbox.x0 + b.bbox.x1) / 2; d.y0 = a.bbox.y0; d.y1 = a.bbox.y1; d.h = h; d.n = n; break; }
        }
        if (hit) { ds.push(hit); i += hit.n; } else i++;
      }
    });
    var best = [];
    ds.forEach(function (d) { var r = ds.filter(function (e) { return Math.abs(e.y0 - d.y0) < d.h * 1.2; }); if (r.length > best.length) best = r; });
    return best.length > 1 ? best.sort(function (a, b) { return a.x - b.x; }) : null;
  }
  function seq(list, fn) { var out = []; return list.reduce(function (p, x) { return p.then(function () { return fn(x); }).then(function (r) { out.push(r); }); }, Promise.resolve()).then(function () { return out; }); }

  // Hàng ngày bị bỏ sót khi đọc cả ảnh: đọc riêng hai ô trên cùng của từng cột
  function headCells(w, c, P, lines, k0) {
    var vs = vlines(P, 0, P.H), xs = [0].concat(vs.map(function (v) { return v.b + 2; })), xe = vs.map(function (v) { return v.a - 1; }).concat([P.W]), cs = [];
    xs.forEach(function (x, i) { if (xe[i] - x > P.W * 0.06) cs.push([x, xe[i]]); });
    if (cs.length < 2 || cs.length > 16) return Promise.resolve(null);
    return seq(cs, function (x) {
      return seq(cells(P, x[0], x[1], 0, Math.round(P.H * 0.4)).slice(0, 2), function (r) {
        return ocr(w, crop(c, x[0], r[0], x[1], r[1], 3, r[2]), 6).then(function (d) { return { r: r, ls: linesOf(d) }; });
      }).then(function (rs) {
        var o = null;
        rs.forEach(function (a) { a.ls.forEach(function (l) {
          var d = !o && findDate(l.t), W = dow(l.t), hh = (l.b.y1 - l.b.y0) / 3, yy = a.r[0] + (l.b.y0 - 12) / 3;
          if (d) { o = d; o.x = (x[0] + x[1]) / 2; o.y0 = yy; o.y1 = yy + hh; o.h = hh; }
          if (o && W >= 0 && o.w == null) { o.w = W; o.y1 = Math.max(o.y1, yy + hh); }
        }); });
        return o;
      });
    }).then(function (a) { a = a.filter(Boolean); return a.length > 1 ? a : null; });
  }
  function table(w, c, lines, k0, step) {
    var P = pixels(c), h0 = header(lines);
    if (h0) h0.forEach(function (d) { d.x /= k0; d.y0 /= k0; d.y1 /= k0; d.h /= k0; });
    return (h0 ? Promise.resolve(h0) : headCells(w, c, P, lines, k0)).then(function (hd) { return hd ? grid(w, c, lines, k0, step, P, hd) : null; }).then(function (a) {
      return a || !h0 ? a : headCells(w, c, P, lines, k0).then(function (hd) { return hd ? grid(w, c, lines, k0, step, P, hd) : null; });
    });
  }
  var WHO = /^(members?|attendees?|participants?|persons?|pic|thành viên|thành phần|người đi|参加者|出席者|同行者|メンバー)\b/i;
  function grid(w, c, lines, k0, step, P, hd) {
    var top = Math.round(hd[0].y0), vs = vlines(P, top, P.H), cols = [];
    hd.forEach(function (d, i) {
      var l = vs.filter(function (v) { return v.b < d.x; }).pop(), r = vs.filter(function (v) { return v.a > d.x; })[0];
      var ml = i ? (hd[i - 1].x + d.x) / 2 : Math.max(0, d.x - (hd[1].x - d.x) / 2), mr = i < hd.length - 1 ? (d.x + hd[i + 1].x) / 2 : Math.min(P.W, d.x + (d.x - hd[i - 1].x) / 2);
      cols.push({ d: d, x0: Math.round(l && (!i || l.b > hd[i - 1].x) ? l.b + 2 : ml), x1: Math.round(r && (i === hd.length - 1 || r.a < hd[i + 1].x) ? r.a - 1 : mr) });
    });
    // thứ trong tuần nằm cùng dòng hoặc ngay dưới ngày
    lines.forEach(function (l) { l.w.forEach(function (x) {
      var W = dow(x.text); if (W < 0) return; var cx = (x.bbox.x0 + x.bbox.x1) / 2 / k0, cy = x.bbox.y0 / k0;
      cols.forEach(function (o) { if (cx > o.x0 && cx < o.x1 && Math.abs(cy - o.d.y0) < o.d.h * 4 && o.d.w == null) { o.d.w = W; o.d.y1 = Math.max(o.d.y1, x.bbox.y1 / k0); } });
    }); });
    hd.forEach(function (d) { if (d.w == null) d.w = -1; });
    fixYears(hd);
    var y0 = Math.round(Math.max.apply(null, hd.map(function (d) { return d.y1; }))) + 2, jobs = [];
    // Cột trái: trục giờ (8:00, 9:00...) và hàng Member / Thành viên
    var axis = [], who = [], lx = cols[0].x0;
    lines.forEach(function (l) { l.w.forEach(function (x) {
      if (x.bbox.x1 / k0 > lx + 2 || RANGE.test(x.text)) return; var f = findTime(x.text), y = (x.bbox.y0 + x.bbox.y1) / 2 / k0;
      if (f && y > y0) axis.push({ y: y, m: +f.s.slice(0, 2) * 60 + +f.s.slice(3) });
    }); });
    axis.sort(function (a, b) { return a.y - b.y; });
    if (axis.length < 3 || axis.some(function (a, i) { return i && a.m <= axis[i - 1].m; })) axis = [];
    // Có khoảng giờ nằm bên trái cột đầu: đã sót một cột ngày
    if (lines.some(function (l) { return l.w.some(function (x) { return x.bbox.x1 / k0 < lx && RANGE.test(x.text); }); })) return Promise.resolve(null);
    function span(r) { var a = axis.filter(function (q) { return q.y > r[0] && q.y < r[1]; }); if (!a.length) return null; var st = axis[1].m - axis[0].m, e = a[a.length - 1].m + st; return [hm(a[0].m / 60 | 0, a[0].m % 60), hm(e / 60 | 0, e % 60)]; }
    var lv = vs.filter(function (v) { return v.b < lx - 25; }).pop(), l0 = lv ? lv.b + 2 : 0, left = axis.length || lx < P.W * 0.03 ? [] : cells(P, l0, lx - 3, y0, P.H);
    return seq(left.length > 10 ? [] : left, function (r) {
      return ocr(w, crop(c, l0, r[0], lx - 3, r[1], 3, r[2]), 6).then(function (d) { if (WHO.test(clean((d.text || '')))) who.push(r); });
    }).then(function () {
    cols.forEach(function (o) { cells(P, o.x0, o.x1, y0, P.H).forEach(function (r) { if (!who.some(function (m) { return (r[0] + r[1]) / 2 > m[0] && (r[0] + r[1]) / 2 < m[1]; })) jobs.push({ o: o, r: r }); else jobs.push({ o: o, r: r, who: true }); }); });
    var n = 0;
    return seq(jobs, function (j) {
      step(++n, jobs.length);
      return ocr(w, crop(c, j.o.x0, j.r[0], j.o.x1, j.r[1], Math.max(2, Math.min(4, 2200 / P.W)), j.r[2]), 6).then(function (d) {
        var ls = linesOf(d).filter(function (l) { return l.c > 25; }); if (!ls.length) return [];
        var tx = ls.map(function (l) { return l.t; });
        if (j.who) { j.o.who = tx.join('\n'); return []; }
        var it = split(j.o.d.iso, tx, ls.reduce(function (a, l) { return a + l.c; }, 0) / ls.length), sp = span(j.r);
        if (sp && it.length === 1) { if (!it[0].start) { it[0].start = sp[0]; it[0].end = sp[1]; it[0].guess = true; } else if (!it[0].end && sp[1] > it[0].start) it[0].end = sp[1]; }
        it.forEach(function (x) { x.bg = j.r[2]; }); return it;
      });
    }).then(function (a) {
      a = [].concat.apply([], a);
      // Ô chưa rõ loại: cùng màu nền với ô đã rõ loại thì cùng loại
      a.forEach(function (x) { if (x.kind !== 'other' || Math.min.apply(null, x.bg) > 235) return; var m = a.filter(function (y) { return y.kind !== 'other' && Math.max(Math.abs(x.bg[0] - y.bg[0]), Math.abs(x.bg[1] - y.bg[1]), Math.abs(x.bg[2] - y.bg[2])) < 24; }); if (m.length && m.filter(function (y) { return y.kind === 'meet'; }).length) x.kind = 'meet'; });
      cols.forEach(function (o) { if (o.who) a.forEach(function (x) { if (x.date === o.d.iso && x.kind === 'meet') x.note = window.SalesHub.t('', 'Thành viên: ', 'Attendees: ', '参加者：') + o.who; }); });
      return a;
    });
    });
  }
  function listing(lines) {
    var ds = [], cur = null, blocks = [];
    lines.forEach(function (l) {
      var d = findDate(l.t), t = l.t;
      if (d) { d.w = dow(t); ds.push(d); t = clean((t.slice(0, d.at) + ' ' + t.slice(d.at + d.len)).replace(d.w >= 0 ? DW[d.w] : /$^/, ' ')); cur = { d: d, l: [] }; blocks.push(cur); }
      if (cur && t) cur.l.push({ t: t, c: l.c });
    });
    if (!ds.length) return [];
    fixYears(ds);
    return [].concat.apply([], blocks.map(function (b) {
      return b.l.some(function (x) { return findTime(x.t); }) ? split(b.d.iso, b.l.map(function (x) { return x.t; }), b.l.reduce(function (a, x) { return a + x.c; }, 0) / b.l.length) : [];
    }));
  }
  function mean(l) { return l.length ? l.reduce(function (a, x) { return a + x.conf; }, 0) / l.length : 0; }
  // Đủ tin để khỏi gọi AI: có mục, đa số có giờ, chữ đọc rõ
  function judge(items) {
    if (!items || !items.length) return 'none';
    if (items.filter(function (x) { return x.start; }).length < items.length * 0.5) return 'time';
    if (mean(items) < 65) return 'blur';
    return '';
  }
  // Mọi khoảng giờ thấy trên cả ảnh phải có trong kết quả, thiếu nhiều nghĩa là dựng sót
  function sot(items, lines) {
    var n = 0, miss = 0;
    lines.forEach(function (l) { if (!RANGE.test(l.t)) return; var f = findTime(l.t); if (!f || !f.e) return; n++; if (!items.some(function (x) { return x.start === f.s; })) miss++; });
    return miss > Math.max(0, n * 0.2);
  }
  function once(c, langs, step, inner) {
    var k = Math.max(1, Math.min(3, 2100 / c.width));
    return worker(langs).then(function (w) {
      var big = crop(c, 0, 0, c.width, c.height, k), lines;
      return ocr(w, big, 11).then(function (d) {
        lines = linesOf(d);  lines.forEach(function (l) { l.w.forEach(function (x) { ['x0', 'x1', 'y0', 'y1'].forEach(function (q) { x.bbox[q] -= 12; }); }); });
        return table(w, c, lines, k, step);
      }).then(function (items) {
        if (items && sot(items, lines)) items = null;
        if (items && !judge(items)) return items;
        // Ảnh chụp màn hình: bảng chỉ chiếm một khoảng giữa ảnh -> cắt quanh vùng có giờ rồi đọc lại
        var tl = lines.filter(function (l) { return findTime(l.t); });
        if (!inner && !items && tl.length > 2) {
          var a = Math.min.apply(null, tl.map(function (l) { return (l.b.y0 - 12) / k; })), z = Math.max.apply(null, tl.map(function (l) { return (l.b.y1 - 12) / k; })), h = z - a;
          a = Math.max(0, Math.round(a - h * 0.25)); z = Math.min(c.height, Math.round(z + h * 0.12));
          if (z - a < c.height * 0.8) return once(sub(c, a, z), langs, step, true);
        }
        return ocr(w, big, 4).then(function (d) { var l = listing(linesOf(d)); if (sot(l, lines)) l = []; return !judge(l) || !items || !items.length ? l : items; });
      });
    });
  }
  function read(file, onStep) {
    var step = onStep || function () { };
    return toCanvas(file).then(function (c) {
      var b = band(c);
      return (b ? once(b, ['eng'], step, true) : Promise.resolve([])).then(function (a) { return !judge(a) && mean(a) >= 88 ? { ok: true, items: a } : full(c); });
    }).then(function (r) {
      r.items.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; }); // giữ thứ tự trên ảnh trong cùng ngày
      return r;
    });
    function full(c) {
      return once(c, ['eng'], step).then(function (a) {
        var why = judge(a), odd = a.some(function (x) { return /[a-z]&|&[a-z]/.test(x.title); }) || mean(a) < 88; // bộ chữ Anh gặp chữ có dấu hoặc chữ Nhật
        if (!why && !odd) return { ok: true, items: a };
        return once(c, ['eng', 'vie', 'jpn'], step).then(function (b) { // chữ Việt, Nhật
          var w2 = judge(b); if (!why && (w2 || mean(b) < mean(a) - 5)) return { ok: true, items: a };
          if (!w2) return { ok: true, items: b };
          return { ok: false, why: w2, items: (b.length >= a.length ? b : a) };
        });
      });
    }
  }
  SH.itin = { read: read, warm: function () { worker(['eng']).catch(function () { }); }, _t: { findDate: findDate, findTime: findTime, fixYears: fixYears, listing: listing, kind: kind } };
})();
