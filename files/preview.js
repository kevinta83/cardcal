/* MeishiDesk — xem file ngay trong app: ảnh (phóng to, lướt), video, Word, Excel, PowerPoint. PDF mở bằng pdf/editor.js.
 * File Office đọc thẳng trong máy, không gửi đi đâu. Bản xem giữ chữ, bảng, ảnh và bố cục chính, không thay cho Word hay Excel. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var IC = { x: '<path d="M6 6l12 12M18 6 6 18"/>', save: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19h14"/>', l: '<path d="m15 5-7 7 7 7"/>', r: '<path d="m9 5 7 7-7 7"/>' };
  function b(a, t) { return '<button data-v="' + a + '" aria-label="' + t + '" title="' + t + '"><svg viewBox="0 0 24 24">' + IC[a] + '</svg></button>'; }
  function frame(name, cls) {
    var o = document.createElement('div'), urls = [], S = { el: o, file: null, onEnd: null }; o.className = 'vw ' + (cls || ''); o.setAttribute('role', 'dialog');
    o.innerHTML = '<header>' + b('x', T('Đóng', 'Close', '閉じる')) + '<b></b>' + b('save', T('Tải về hoặc chia sẻ', 'Save or share', '保存・共有')) + '</header><div class="vw-b"></div>';
    S.title = function (t) { o.querySelector('b').textContent = t; }; S.title(name); S.body = o.querySelector('.vw-b');
    S.url = function (bl) { var u = URL.createObjectURL(bl); urls.push(u); return u; };
    S.close = function () { document.removeEventListener('keydown', key, true); o.remove(); urls.forEach(function (u) { URL.revokeObjectURL(u); }); if (S.onEnd) S.onEnd(); };
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); S.close(); } else if (S.onKey) S.onKey(e); }
    document.addEventListener('keydown', key, true); o.querySelector('[data-v=x]').onclick = S.close; o.querySelector('[data-v=save]').onclick = function () { if (S.file) SH.chat.save(S.file, S.file.name); };
    document.body.appendChild(o); return S;
  }

  /* ---------- ảnh: chạm để phóng to, lướt sang ảnh khác ---------- */
  function images(l, at, fail) {
    at = Math.max(0, at || 0); var S = frame(l[at].name, 'dark'), x0 = null, y0, two = false;
    if (l.length > 1) S.el.insertAdjacentHTML('beforeend', '<div class="vw-n">' + b('l', T('Ảnh trước', 'Previous', '前の写真')) + '<span></span>' + b('r', T('Ảnh sau', 'Next', '次の写真')) + '</div>');
    function go(n) {
      at = (n + l.length) % l.length; S.title(l[at].name); S.body.classList.remove('z'); var c = S.el.querySelector('.vw-n span'), me = at; if (c) c.textContent = (at + 1) + ' / ' + l.length;
      l[at].get().then(function (f) { if (me !== at) return; S.file = f; var i = new Image(); i.alt = f.name; i.src = S.url(f); S.body.replaceChildren(i); }, function () { if (l.length === 1) S.close(); else S.body.replaceChildren(); if (fail) fail(); });
    }
    if (l.length > 1) { S.el.querySelector('[data-v=l]').onclick = function () { go(at - 1); }; S.el.querySelector('[data-v=r]').onclick = function () { go(at + 1); }; S.onKey = function (e) { if (e.key === 'ArrowLeft') go(at - 1); if (e.key === 'ArrowRight') go(at + 1); }; }
    S.body.onclick = function (e) {
      if (e.target.tagName !== 'IMG') return S.close(); var i = e.target, r = i.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height, z = S.body.classList.toggle('z');
      if (z) { S.body.scrollLeft = fx * S.body.scrollWidth - S.body.clientWidth / 2; S.body.scrollTop = fy * S.body.scrollHeight - S.body.clientHeight / 2; }
    };
    S.body.addEventListener('touchstart', function (e) { two = e.touches.length > 1; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    S.body.addEventListener('touchend', function (e) { if (two || x0 === null || S.body.classList.contains('z') || window.visualViewport && visualViewport.scale > 1.05) return; var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (l.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) go(at + (dx < 0 ? 1 : -1)); }, { passive: true });
    go(at);
  }

  /* ---------- mở gói zip của Office ---------- */
  function unzip(buf) {
    var d = new DataView(buf), n = buf.byteLength, i = n - 22, out = {}, dec = new TextDecoder();
    while (i >= 0 && d.getUint32(i, true) !== 0x06054b50) i--; if (i < 0) throw new Error('zip');
    var p = d.getUint32(i + 16, true), c = d.getUint16(i + 10, true);
    for (; c > 0 && d.getUint32(p, true) === 0x02014b50; c--) {
      var m = d.getUint16(p + 10, true), sz = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true), nm = dec.decode(new Uint8Array(buf, p + 46, nl));
      out[nm] = { m: m, at: at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), sz: sz }; p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    function bytes(k) { var e = out[k]; if (!e) return Promise.resolve(null); var u = new Uint8Array(buf, e.at, e.sz); return e.m === 0 ? Promise.resolve(u) : new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (a) { return new Uint8Array(a); }); }
    return { names: Object.keys(out), bytes: bytes, xml: function (k) { return bytes(k).then(function (u) { return u && new DOMParser().parseFromString(dec.decode(u), 'application/xml'); }); } };
  }
  function A(e, n) { return e ? [].slice.call(e.getElementsByTagNameNS('*', n)) : []; } // mọi thẻ con cháu, bỏ qua tiền tố
  function K(e, n) { return e ? [].filter.call(e.children, function (c) { return c.localName === n; }) : []; }
  function k1(e) { for (var i = 1; e && i < arguments.length; i++) e = K(e, arguments[i])[0]; return e; }
  function at(e, n) { if (!e) return null; for (var i = 0; i < e.attributes.length; i++) if (e.attributes[i].localName === n) return e.attributes[i].value; return null; }
  function join(base, t) { if (t[0] === '/') return t.slice(1); var p = base.split('/').slice(0, -1); t.split('/').forEach(function (x) { if (x === '..') p.pop(); else if (x !== '.') p.push(x); }); return p.join('/'); }
  function rels(z, part) { var i = part.lastIndexOf('/'); return z.xml(part.slice(0, i + 1) + '_rels/' + part.slice(i + 1) + '.rels').then(function (x) { var o = {}; A(x, 'Relationship').forEach(function (r) { if (r.getAttribute('TargetMode') !== 'External') o[r.getAttribute('Id')] = { to: join(part, r.getAttribute('Target')), type: r.getAttribute('Type') || '' }; }); return o; }); }
  var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };
  function pics(z, S, r) { // ảnh trong file: mã → địa chỉ
    var o = {}; return Promise.all(Object.keys(r).map(function (id) { var x = (/\.(\w+)$/.exec(r[id].to) || [])[1], t = MIME[(x || '').toLowerCase()]; if (!t) return; return z.bytes(r[id].to).then(function (u) { if (u) o[id] = S.url(new Blob([u], { type: t })); }); })).then(function () { return o; });
  }
  function on(e) { if (!e) return false; var v = at(e, 'val'); return v === null || !/^(0|false|none)$/.test(v); }

  /* ---------- Word ---------- */
  function docx(z, S) {
    var P = 'word/document.xml';
    return Promise.all([z.xml(P), rels(z, P).then(function (r) { return pics(z, S, r); }), z.xml('word/numbering.xml'), z.xml('word/styles.xml')]).then(function (r) {
      var im = r[1], fmt = {}, head = {}, snum = {}, cnt = {}, ab = {}; if (!r[0]) throw new Error('docx');
      A(r[2], 'abstractNum').forEach(function (a) { ab[at(a, 'abstractNumId')] = K(a, 'lvl').map(function (l) { return at(k1(l, 'numFmt'), 'val'); }); }); A(r[2], 'num').forEach(function (n) { fmt[at(n, 'numId')] = ab[at(k1(n, 'abstractNumId'), 'val')] || []; });
      A(r[3], 'style').forEach(function (s) { var np = A(s, 'numPr')[0]; if (np) snum[at(s, 'styleId')] = np; var l = at(A(s, 'outlineLvl')[0], 'val'), m = /^(heading|title) ?(\d?)/i.exec(at(k1(s, 'name'), 'val') || ''); if (m) head[at(s, 'styleId')] = m[2] ? +m[2] : 1; else if (l !== null && +l < 6) head[at(s, 'styleId')] = +l + 1; });
      function run(e) {
        var p = k1(e, 'rPr'), c = at(k1(p, 'color'), 'val'), sz = at(k1(p, 'sz'), 'val'), hl = k1(p, 'highlight'), st = '', h = '';
        [].forEach.call(e.children, function (x) { var n = x.localName; if (n === 't') h += esc(x.textContent); else if (n === 'tab') h += '\t'; else if (n === 'br' || n === 'cr') h += at(x, 'type') === 'page' ? '<hr>' : '<br>'; else if (n === 'drawing' || n === 'pict' || n === 'AlternateContent') A(x, 'blip').slice(0, 20).forEach(function (q) { var u = im[at(q, 'embed')], ex = A(x, 'extent')[0]; if (u) h += '<img alt="" src="' + u + '"' + (ex ? ' style="width:' + Math.round(+ex.getAttribute('cx') / 9525) + 'px"' : '') + '>'; }); });
        if (!h) return ''; if (on(k1(p, 'b'))) st += 'font-weight:700;'; if (on(k1(p, 'i'))) st += 'font-style:italic;'; if (on(k1(p, 'u'))) st += 'text-decoration:underline;'; if (on(k1(p, 'strike'))) st += 'text-decoration:line-through;';
        if (/^[0-9a-f]{6}$/i.test(c || '') && !/^f[c-f]f[c-f]f[c-f]$/i.test(c)) st += 'color:#' + c + ';'; if (hl) st += 'background:#FFF3A3;'; if (sz && +sz >= 8 && +sz < 200) st += 'font-size:' + (+sz / 21).toFixed(2) + 'em;'; return st ? '<span style="' + st + '">' + h + '</span>' : h;
      }
      function inline(p) { return [].map.call(p.children, function (x) { return x.localName === 'r' ? run(x) : /^(hyperlink|ins|smartTag|sdt|sdtContent|fldSimple)$/.test(x.localName) ? inline(x) : ''; }).join(''); }
      function para(p) {
        var q = k1(p, 'pPr'), lv = head[at(k1(q, 'pStyle'), 'val')], j = at(k1(q, 'jc'), 'val'), np = k1(q, 'numPr') || snum[at(k1(q, 'pStyle'), 'val')], h = inline(p), mk = '', ind = 0;
        if (np && h) { var id = at(k1(np, 'numId'), 'val'), l = +at(k1(np, 'ilvl'), 'val') || 0, f = (fmt[id] || [])[l]; if (id !== '0') { ind = l + 1; if (!f || f === 'bullet' || f === 'none') mk = '•'; else { var c = cnt[id] = cnt[id] || []; c[l] = (c[l] || 0) + 1; c.length = l + 1; mk = f === 'lowerLetter' ? String.fromCharCode(96 + c[l]) + '.' : c[l] + '.'; } } }
        var st = (j === 'center' || j === 'right' ? 'text-align:' + j + ';' : j === 'end' ? 'text-align:right;' : '') + (ind ? 'padding-left:' + ind * 1.6 + 'em;text-indent:-1.3em;' : ''), g = lv ? 'h' + Math.min(4, lv + 1) : 'p';
        return '<' + g + (st ? ' style="' + st + '"' : '') + '>' + (mk ? '<span class="mk">' + mk + '</span>' : '') + (h || '&nbsp;') + '</' + g + '>';
      }
      function table(t) {
        return '<div class="tw"><table>' + K(t, 'tr').map(function (tr) { return '<tr>' + K(tr, 'tc').map(function (tc) { var q = k1(tc, 'tcPr'), sp = +at(k1(q, 'gridSpan'), 'val') || 1, vm = k1(q, 'vMerge'), f = at(k1(q, 'shd'), 'fill'); return '<td' + (sp > 1 ? ' colspan="' + sp + '"' : '') + (vm && at(vm, 'val') !== 'restart' ? ' class="vm"' : '') + (/^[0-9a-f]{6}$/i.test(f || '') ? ' style="background:#' + f + '"' : '') + '>' + block(tc) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
      }
      function block(e) { return [].map.call(e.children, function (x) { return x.localName === 'p' ? para(x) : x.localName === 'tbl' ? table(x) : x.localName === 'sdt' ? block(k1(x, 'sdtContent') || x) : ''; }).join(''); }
      S.body.innerHTML = '<article class="vw-doc">' + block(A(r[0], 'body')[0]) + '</article>';
    });
  }

  /* ---------- Excel ---------- */
  function col(ref) { var n = 0; ref.replace(/[A-Z]/g, function (c) { n = n * 26 + c.charCodeAt(0) - 64; }); return n - 1; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dateOf(v, f, d04) {
    var d = new Date(Math.round((v - 25569 + (d04 ? 1462 : 0)) * 864e5)), day = /[dy]/i.test(f) || /m/i.test(f) && !/h|s/i.test(f), tm = /h|s/i.test(f), o = '';
    if (day) o = SH.lang() === 'ja' ? d.getUTCFullYear() + '/' + p2(d.getUTCMonth() + 1) + '/' + p2(d.getUTCDate()) : p2(d.getUTCDate()) + '/' + p2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); return o + (tm ? (o ? ' ' : '') + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) : '');
  }
  function xlsx(z, S) {
    return Promise.all([z.xml('xl/workbook.xml'), rels(z, 'xl/workbook.xml'), z.xml('xl/sharedStrings.xml'), z.xml('xl/styles.xml')]).then(function (r) {
      if (!r[0]) throw new Error('xlsx'); function txt(e) { return A(e, 't').filter(function (t) { return t.parentNode.localName !== 'rPh'; }).map(function (t) { return t.textContent; }).join(''); }
      var ss = A(r[2], 'si').map(txt), nf = {}, sh = A(r[0], 'sheet').filter(function (s) { return at(s, 'state') !== 'hidden' && at(s, 'state') !== 'veryHidden'; }), d04 = /^(1|true)$/.test(at(A(r[0], 'workbookPr')[0], 'date1904') || ''), MAXR = 1000, MAXC = 60;
      A(r[3], 'numFmt').forEach(function (n) { nf[n.getAttribute('numFmtId')] = n.getAttribute('formatCode') || ''; });
      var fonts = K(k1(r[3] && r[3].documentElement, 'fonts'), 'font').map(function (f) { return !!k1(f, 'b'); }), fills = K(k1(r[3] && r[3].documentElement, 'fills'), 'fill').map(function (f) { var c = at(A(f, 'fgColor')[0], 'rgb'); return c && c.length === 8 ? '#' + c.slice(2) : ''; });
      var xf = K(k1(r[3] && r[3].documentElement, 'cellXfs'), 'xf').map(function (x) { var i = +x.getAttribute('numFmtId') || 0; return { f: nf[i] || (i >= 14 && i <= 17 ? 'd/m/y' : i >= 18 && i <= 21 || i >= 45 && i <= 47 ? 'h:m' : i === 22 ? 'd/m/y h:m' : i === 9 ? '0%' : i === 10 ? '0.00%' : i === 3 || i === 37 || i === 38 ? '#,##0' : i === 4 || i === 39 || i === 40 ? '#,##0.00' : ''), b: fonts[+x.getAttribute('fontId')], g: fills[+x.getAttribute('fillId')] }; });
      function val(c) {
        var t = c.getAttribute('t'), v = k1(c, 'v'), x = xf[+c.getAttribute('s') || 0] || {}, f = (x.f || '').replace(/\[[^\]]*\]|"[^"]*"|\\./g, ''); if (t === 'inlineStr') return txt(c); if (!v) return ''; v = v.textContent; if (t === 's') return ss[+v] || ''; if (t === 'b') return v === '1' ? 'TRUE' : 'FALSE'; if (t === 'str' || t === 'e') return v;
        var n = +v; if (isNaN(n)) return v; if (/[ymdhs]/i.test(f) && !/[#0]/.test(f.replace(/[ymdhs.]0+/gi, ''))) return dateOf(n, f, d04); if (/%/.test(f)) return (n * 100).toFixed(((/\.(0+)/.exec(f) || [])[1] || '').length) + '%';
        var dp = (/\.([0#]+)/.exec(f) || [])[1]; return n.toLocaleString(SH.lang() === 'vi' ? 'vi-VN' : 'en-US', { useGrouping: /,/.test(f), minimumFractionDigits: dp ? dp.replace(/#/g, '').length : 0, maximumFractionDigits: dp ? dp.length : /0$/.test(f) ? 0 : 10 });
      }
      var zl = 1, zs = [0.3, 0.4, 0.5, 0.6, 0.75, 1, 1.25, 1.5], zlab = null;
      function zoomApply() { var tb = S.body.querySelector('table'); if (tb) tb.style.zoom = zl; if (zlab) zlab.textContent = Math.round(zl * 100) + '%'; }
      function zoomStep(d) { var i = zs.indexOf(zl); if (i < 0) i = zs.indexOf(1); zl = zs[Math.max(0, Math.min(zs.length - 1, i + d))]; zoomApply(); }
      function show(i) {
        var part = r[1][at(sh[i], 'id')]; if (!part) return; S.el.querySelectorAll('.vw-t button').forEach(function (x, k) { x.classList.toggle('on', k === i); });
        return z.xml(part.to).then(function (x) {
          var rows = A(x, 'row'), skip = {}, sp = {}, mc = 0, h = '', last = 0, wd = {};
          A(x, 'col').forEach(function (c) { for (var k = +c.getAttribute('min'); k <= Math.min(MAXC, +c.getAttribute('max')); k++) wd[k - 1] = Math.round(+c.getAttribute('width') * 7.2); });
          A(x, 'mergeCell').forEach(function (m) { var p = m.getAttribute('ref').split(':'), a = col(p[0]), b0 = col(p[1] || p[0]), r0 = +p[0].replace(/\D/g, ''), r1 = +(p[1] || p[0]).replace(/\D/g, ''); sp[r0 + ':' + a] = [r1 - r0 + 1, b0 - a + 1]; if ((r1 - r0 + 1) * (b0 - a + 1) > 20000) return; for (var y = r0; y <= r1; y++) for (var q = a; q <= b0; q++) if (y !== r0 || q !== a) skip[y + ':' + q] = 1; });
          rows.slice(0, MAXR).forEach(function (w) { K(w, 'c').forEach(function (c) { if (k1(c, 'v') || k1(c, 'is')) mc = Math.max(mc, col(c.getAttribute('r') || 'A') + 1); }); }); mc = Math.min(mc, MAXC);
          rows.slice(0, MAXR).forEach(function (w) {
            var n = +w.getAttribute('r') || last + 1, m = {}, t = ''; if (w.getAttribute('hidden') === '1') { last = n; return; } for (var g = last + 1; g < n && g < last + 6; g++) t += '<tr><th>' + g + '</th>' + Array(mc + 1).join('<td></td>') + '</tr>'; last = n; K(w, 'c').forEach(function (c, k) { m[c.getAttribute('r') ? col(c.getAttribute('r')) : k] = c; });
            t += '<tr><th>' + n + '</th>'; for (var q = 0; q < mc; q++) { if (skip[n + ':' + q]) continue; var c = m[q], s = sp[n + ':' + q], y = c && xf[+c.getAttribute('s') || 0] || {}, v = c ? val(c) : '', num = c && /^n?$/.test(c.getAttribute('t') || '') && v; t += '<td' + (s ? (s[0] > 1 ? ' rowspan="' + s[0] + '"' : '') + (s[1] > 1 ? ' colspan="' + s[1] + '"' : '') : '') + (num ? ' class="n"' : '') + (y.b || y.g ? ' style="' + (y.b ? 'font-weight:700;' : '') + (y.g ? 'background:' + y.g : '') + '"' : '') + '>' + esc(v) + '</td>'; } h += t + '</tr>';
          });
          var hd = ''; for (var q = 0; q < mc; q++) hd += '<th style="min-width:' + Math.max(44, Math.min(320, wd[q] || 72)) + 'px">' + (q > 25 ? String.fromCharCode(64 + Math.floor(q / 26)) : '') + String.fromCharCode(65 + q % 26) + '</th>';
          S.body.innerHTML = mc ? '<table class="vw-x"><thead><tr><th></th>' + hd + '</tr></thead><tbody>' + h + '</tbody></table>' + (rows.length > MAXR ? '<p class="vw-more">' + T('Hiện ' + MAXR + ' dòng đầu trong ' + rows.length + ' dòng', 'First ' + MAXR + ' of ' + rows.length + ' rows', rows.length + '行中、最初の' + MAXR + '行を表示') + '</p>' : '') : '<p class="vw-more">' + T('Trang tính trống', 'Empty sheet', '空のシートです') + '</p>'; zoomApply(); S.body.scrollTop = S.body.scrollLeft = 0;
        });
      }
      if (sh.length > 1) { S.el.insertAdjacentHTML('beforeend', '<nav class="vw-t">' + sh.map(function (s, i) { return '<button data-s="' + i + '">' + esc(s.getAttribute('name')) + '</button>'; }).join('') + '</nav>'); S.el.querySelector('.vw-t').onclick = function (e) { var x = e.target.closest('button'); if (x) show(+x.dataset.s); }; }
      var tp = {}, pinch = null;
      S.body.style.touchAction = 'none';
      S.body.addEventListener('touchstart', function (e) {
        Array.prototype.forEach.call(e.changedTouches, function (t) { tp[t.identifier] = { x: t.clientX, y: t.clientY }; });
        if (e.touches.length === 2) { var a = e.touches[0], b = e.touches[1]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zl }; }
      }, { passive: true });
      S.body.addEventListener('touchmove', function (e) {
        e.preventDefault();
        if (e.touches.length === 1) { var t = e.touches[0], o = tp[t.identifier]; if (o) { S.body.scrollLeft -= t.clientX - o.x; S.body.scrollTop -= t.clientY - o.y; } tp[t.identifier] = { x: t.clientX, y: t.clientY }; return; }
        if (e.touches.length !== 2 || !pinch) return;
        var a = e.touches[0], b = e.touches[1], r = S.body.getBoundingClientRect();
        var mx = (a.clientX + b.clientX) / 2 - r.left, my = (a.clientY + b.clientY) / 2 - r.top;
        var d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), oz = zl, nz = Math.min(1.5, Math.max(0.3, pinch.z * d / pinch.d));
        if (nz === oz) return;
        var cx = (S.body.scrollLeft + mx) / oz, cy = (S.body.scrollTop + my) / oz;
        zl = nz; zoomApply();
        S.body.scrollLeft = cx * nz - mx; S.body.scrollTop = cy * nz - my;
      }, { passive: false });
      function tend(e) { Array.prototype.forEach.call(e.changedTouches, function (t) { delete tp[t.identifier]; }); if (e.touches.length < 2) pinch = null; }
      S.body.addEventListener('touchend', tend, { passive: true }); S.body.addEventListener('touchcancel', tend, { passive: true });
      S.el.insertAdjacentHTML('beforeend', '<div class="vw-z"><button data-z="-1" aria-label="' + T('Thu nhỏ', 'Zoom out', '縮小') + '">−</button><span>100%</span><button data-z="1" aria-label="' + T('Phóng to', 'Zoom in', '拡大') + '">+</button></div>');
      zlab = S.el.querySelector('.vw-z span'); S.el.querySelector('.vw-z').onclick = function (e) { var b = e.target.closest('button'); if (b) zoomStep(+b.dataset.z); };
      return show(0);
    });
  }

  /* ---------- PowerPoint: đặt chữ và ảnh đúng chỗ trên từng trang ---------- */
  function pptx(z, S) {
    var P = 'ppt/presentation.xml', theme = {};
    return Promise.all([z.xml(P), rels(z, P)]).then(function (r) {
      if (!r[0]) throw new Error('pptx'); var s = A(r[0], 'sldSz')[0], W = +s.getAttribute('cx'), H = +s.getAttribute('cy'), ids = A(r[0], 'sldId').map(function (x) { for (var i = 0; i < x.attributes.length; i++) if (x.attributes[i].localName === 'id' && x.attributes[i].prefix) return x.attributes[i].value; }), cache = {}, wrap = document.createElement('div'); wrap.className = 'vw-p'; S.body.replaceChildren(wrap);
      function part(p) { return cache[p] = cache[p] || Promise.all([z.xml(p), rels(z, p)]).then(function (a) { return pics(z, S, a[1]).then(function (im) { return { x: a[0], r: a[1], im: im }; }); }); }
      function up(o, kind) { var k = Object.keys(o.r).filter(function (i) { return o.r[i].type.slice(-kind.length) === kind; })[0]; return k ? part(o.r[k].to) : Promise.resolve(null); }
      function color(e) { if (!e) return ''; var c = K(e, 'srgbClr')[0], q = K(e, 'schemeClr')[0], n; if (c) return '#' + c.getAttribute('val'); if (!q) return ''; n = q.getAttribute('val'); return theme[{ tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }[n] || n] || ''; }
      function box(sp) { var x = A(k1(sp, 'spPr') || k1(sp, 'grpSpPr') || sp, 'xfrm')[0], o = k1(x, 'off'), e = k1(x, 'ext'); return o && e ? { x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy'), rot: +x.getAttribute('rot') / 60000 || 0 } : null; }
      function ph(sp) { var p = A(k1(sp, 'nvSpPr') || k1(sp, 'nvPicPr'), 'ph')[0]; return p && { t: p.getAttribute('type') || 'body', i: p.getAttribute('idx') || '' }; }
      function same(o, p) { return o && A(o.x, 'sp').filter(function (q) { var h = ph(q); return h && (h.t === p.t && h.i === p.i || /^(ctrT|t)itle$/.test(h.t) && /^(ctrT|t)itle$/.test(p.t)); })[0] || o && A(o.x, 'sp').filter(function (q) { var h = ph(q); return h && (p.i ? h.i === p.i || h.t === p.t : h.t === p.t); })[0]; }
      function pc(v, a) { return (v / a * 100).toFixed(2) + '%'; }
      function paint(tree, o, g, chain, base) { // g: phép đổi toạ độ của nhóm
        return [].map.call(tree.children, function (e) {
          var n = e.localName; if (n === 'AlternateContent') return paint(k1(e, 'Fallback') || k1(e, 'Choice') || e, o, g, chain, base);
          if (n === 'grpSp') { var x = A(k1(e, 'grpSpPr'), 'xfrm')[0], b0 = box(e), co = k1(x, 'chOff'), ce = k1(x, 'chExt'); if (!b0 || !co) return paint(e, o, g, chain, base); var kx = b0.w / (+ce.getAttribute('cx') || 1), ky = b0.h / (+ce.getAttribute('cy') || 1), cx = +co.getAttribute('x'), cy = +co.getAttribute('y'); return paint(e, o, function (q) { return g({ x: b0.x + (q.x - cx) * kx, y: b0.y + (q.y - cy) * ky, w: q.w * kx, h: q.h * ky, rot: q.rot }); }, chain, base); }
          if (!/^(sp|pic|cxnSp|graphicFrame)$/.test(n)) return ''; var p = ph(e); if (base && p) return ''; var up1 = p ? chain.map(function (c) { return same(c, p); }).filter(Boolean) : [], b1 = n === 'graphicFrame' ? (function () { var q = k1(e, 'xfrm'); return q && { x: +k1(q, 'off').getAttribute('x'), y: +k1(q, 'off').getAttribute('y'), w: +k1(q, 'ext').getAttribute('cx'), h: +k1(q, 'ext').getAttribute('cy'), rot: 0 }; })() : box(e) || up1.map(box).filter(Boolean)[0]; if (!b1) return ''; b1 = g(b1);
          var pr = k1(e, 'spPr'), fill = color(k1(pr, 'solidFill')), ln = k1(pr, 'ln'), lc = ln && color(k1(ln, 'solidFill')), geo = at(k1(pr, 'prstGeom'), 'prst'), st = 'left:' + pc(b1.x, W) + ';top:' + pc(b1.y, H) + ';width:' + pc(b1.w, W) + ';' + (n === 'cxnSp' ? 'height:0;border-top:1.5px solid ' + (lc || '#8A94A6') + ';' : 'height:' + pc(b1.h, H) + ';') + (b1.rot ? 'transform:rotate(' + b1.rot + 'deg);' : '') + (fill ? 'background:' + fill + ';' : '') + (lc && n === 'sp' ? 'box-shadow:inset 0 0 0 1.5px ' + lc + ';' : '') + (geo === 'ellipse' ? 'border-radius:50%;' : geo === 'roundRect' ? 'border-radius:1cqw;' : '');
          if (n === 'cxnSp') return '<div style="' + st + '"></div>'; if (n === 'pic') { var u = o.im[at(A(e, 'blip')[0], 'embed')]; return u ? '<div style="' + st + '"><img alt="" src="' + u + '"></div>' : ''; }
          if (n === 'graphicFrame') { var tb = A(e, 'tbl')[0]; return tb ? '<div class="tx" style="' + st + 'height:auto"><table>' + K(tb, 'tr').map(function (tr) { return '<tr>' + K(tr, 'tc').map(function (c) { if (c.getAttribute('hMerge') || c.getAttribute('vMerge')) return ''; var f = color(k1(c, 'tcPr', 'solidFill')); return '<td colspan="' + (c.getAttribute('gridSpan') || 1) + '" rowspan="' + (c.getAttribute('rowSpan') || 1) + '" style="' + (f ? 'background:' + f : '') + '">' + words(k1(c, 'txBody'), 18, '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>' : ''; }
          var tx = k1(e, 'txBody'), bp = k1(tx, 'bodyPr'), an = bp && bp.getAttribute('anchor') || up1.map(function (q) { var v = k1(q, 'txBody', 'bodyPr'); return v && v.getAttribute('anchor'); }).filter(Boolean)[0], title = p && /^(ctrT|t)itle$/.test(p.t), sz = title ? 40 : p ? 24 : 18, al = ''; up1.slice().reverse().forEach(function (q) { var l = A(k1(q, 'txBody', 'lstStyle'), 'lvl1pPr')[0], d = k1(l, 'defRPr'); if (d && d.getAttribute('sz')) sz = +d.getAttribute('sz') / 100; if (l && l.getAttribute('algn')) al = l.getAttribute('algn'); });
          return '<div class="tx" style="' + st + (an === 'ctr' ? 'justify-content:center;' : an === 'b' ? 'justify-content:flex-end;' : '') + '">' + (tx ? words(tx, sz, al, p && !title && !/sub|ctr|sldNum|dt|ftr/i.test(p.t)) : '') + '</div>';
        }).join('');
      }
      function words(tx, sz, al, bul) {
        var sc = +at(A(tx, 'normAutofit')[0], 'fontScale') / 100000 || 1;
        return K(tx, 'p').map(function (p) { var q = k1(p, 'pPr'), a = q && q.getAttribute('algn') || al, lv = q && +q.getAttribute('lvl') || 0, h = ''; [].forEach.call(p.children, function (r1) { if (r1.localName === 'br') h += '<br>'; if (r1.localName !== 'r' && r1.localName !== 'fld') return; var d = k1(r1, 'rPr'), c = color(k1(d, 'solidFill')), f = (d && +d.getAttribute('sz') / 100 || sz - lv * 2) * sc; h += '<span style="font-size:' + (f * 12700 / W * 100).toFixed(3) + 'cqw;' + (c ? 'color:' + c + ';' : '') + (d && d.getAttribute('b') === '1' ? 'font-weight:700;' : '') + (d && d.getAttribute('i') === '1' ? 'font-style:italic;' : '') + (d && /^(sng|dbl)$/.test(d.getAttribute('u') || '') ? 'text-decoration:underline;' : '') + '">' + esc((k1(r1, 't') || {}).textContent || '') + '</span>'; }); var bc = at(k1(q, 'buChar'), 'char'), dot = h && !k1(q, 'buNone') && (bc || bul); return '<p style="' + (a === 'ctr' ? 'text-align:center;' : a === 'r' ? 'text-align:right;' : '') + (dot ? 'padding-left:' + (2 + lv * 2) + 'cqw;text-indent:-1.6cqw;' : '') + (h ? '' : 'font-size:' + (sz * sc * 12700 / W * 100).toFixed(3) + 'cqw') + '">' + (dot ? '<span style="font-size:' + (sz * sc * 12700 / W * 100).toFixed(3) + 'cqw">' + esc(bc && bc.charCodeAt(0) < 0xf000 ? bc : '•') + ' </span>' : '') + (h || '&nbsp;') + '</p>'; }).join('');
      }
      function bg(l) { for (var i = 0; i < l.length; i++) { var b0 = l[i] && A(l[i].x, 'bgPr')[0], c = b0 && color(k1(b0, 'solidFill')), im = b0 && l[i].im[at(A(b0, 'blip')[0], 'embed')]; if (im) return 'background:url(' + im + ') center/cover'; if (c) return 'background:' + c; } return ''; }
      return ids.reduce(function (pr, id, i) {
        return pr.then(function () { return part(r[1][id].to); }).then(function (o) {
          return up(o, '/slideLayout').then(function (l) { return (l ? up(l, '/slideMaster') : Promise.resolve(null)).then(function (m) { return (m ? up(m, '/theme') : Promise.resolve(null)).then(function (t) { theme = {}; [].forEach.call((t && A(t.x, 'clrScheme')[0] || { children: [] }).children, function (c) { var f = c.firstElementChild; theme[c.localName] = '#' + (f.getAttribute('lastClr') || f.getAttribute('val')); }); return [o, l, m]; }); }); });
        }).then(function (l) {
          if (!S.el.isConnected) return; var id0 = function (q) { return q; }, e = document.createElement('section'); e.style.cssText = 'aspect-ratio:' + W + '/' + H + ';color:' + (theme.dk1 || '#111') + ';' + bg(l);
          e.innerHTML = [l[2], l[1]].map(function (b0) { return b0 ? paint(A(b0.x, 'spTree')[0], b0, id0, [], true) : ''; }).join('') + paint(A(l[0].x, 'spTree')[0], l[0], id0, [l[1], l[2]].filter(Boolean)) + '<i>' + (i + 1) + '</i>'; wrap.appendChild(e);
        });
      }, Promise.resolve());
    });
  }

  function extOf(n) { return ((/\.([a-z0-9]+)$/i.exec(n) || [])[1] || '').toLowerCase(); }
  var DO = { docx: docx, docm: docx, xlsx: xlsx, xlsm: xlsx, pptx: pptx, pptm: pptx, ppsx: pptx };
  function can(name) { return !!DO[extOf(name)] || /^(txt|csv|md|log|json)$/.test(extOf(name)); }
  function text(f, S) { return f.slice(0, 2e6).arrayBuffer().then(function (a) { var s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(a); } catch (e) { try { s = new TextDecoder('shift_jis', { fatal: true }).decode(a); } catch (x) { s = new TextDecoder().decode(a); } } var p = document.createElement('pre'); p.textContent = s; S.body.replaceChildren(p); }); }
  function open(f) {
    var x = extOf(f.name), k = SH.files.kindOf(f.name, f.type);
    if (k === 'pdf') return f.arrayBuffer().then(function (a) { return SH.pdfEditor.open({ name: SH.docs.cleanName(f.name), bytes: new Uint8Array(a), tab: 'view' }); }).catch(function () { SH.toast(T('Không mở được file này', 'Couldn’t open this file', 'ファイルを開けません')); });
    if (k === 'img') return images([{ name: f.name, get: function () { return Promise.resolve(f); } }], 0);
    var S = frame(f.name, k === 'vid' ? 'dark' : ''); S.file = f;
    if (k === 'vid') { S.body.innerHTML = '<video controls playsinline autoplay src="' + S.url(f) + '"></video>'; return; }
    function no() { S.body.innerHTML = '<div class="vw-no">' + SH.files.pic({ k: '', name: f.name, kind: 'oth' }) + '<b>' + esc(f.name) + '</b><p>' + T('Loại file này không xem trong app được. Tải về để mở bằng app khác.', 'This file can’t be shown here. Download it to open in another app.', 'この形式はアプリ内で表示できません。ダウンロードして他のアプリで開いてください。') + '</p><button class="btnp btn3d">' + T('Tải về hoặc chia sẻ', 'Save or share', '保存・共有') + '</button></div>'; S.body.querySelector('.btnp').onclick = function () { SH.chat.save(f, f.name); }; }
    if (!can(f.name)) return no(); S.body.innerHTML = '<p class="vw-more">' + T('Đang mở…', 'Opening…', '読み込み中…') + '</p>';
    (DO[x] ? f.arrayBuffer().then(function (a) { return DO[x](unzip(a), S); }) : text(f, S)).catch(function (e) { console.warn('xem file', e); no(); });
  }
  SH.view = { open: open, images: images, can: can };
})();
