/* MeishiDesk — Ghi chú (Memo): kho dùng chung cho điện thoại và máy tính, file đính kèm, gửi cho người khác, màn trên điện thoại.
 * Ghi chú nằm ở localStorage "saleshub.notes": {id, t: tiêu đề, b: nội dung, k: [{x, d}], c: màu, pin, f: [{id, name, type, size}], u: giờ sửa, …}
 * File nằm ở IndexedDB "sh-notes" (v1), f {id, at, blob}. Xoá ghi chú thì xoá luôn file. Đồng bộ ở link/link.js (nhóm "note:") và link/drive.js. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, KEY = 'saleshub.notes', BIG = 25 * 1048576;
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };

  /* ---------- kho ---------- */
  function raw() { return SH.jget(KEY, []); }
  function save(a) { localStorage.setItem(KEY, JSON.stringify(a)); }
  function done(n) { return !!(n.k || []).length && n.k.every(function (k) { return k.d; }); }
  function empty(n) { return !n.t && !n.b && !n.day && !(n.f || []).length && !(n.k || []).some(function (k) { return k.x; }); }
  function all() { return raw().slice().sort(function (a, b) { return done(a) - done(b) || (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.u || 0) - (a.u || 0); }); }
  function of(id) { return raw().filter(function (n) { return n.id === id; })[0]; }
  function put(n) { var a = raw(), i = a.findIndex(function (x) { return x.id === n.id; }); n.u = Date.now(); if (i < 0) a.push(n); else a[i] = n; save(a); return n; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function make(o) { return Object.assign({ id: uid(), t: '', b: '', k: [], c: 'y', pin: false }, o); }
  function del(id) { var n = of(id); save(raw().filter(function (x) { return x.id !== id; })); if (n) (n.f || []).forEach(function (f) { dropBlob(f.id); }); }
  function text(n) { return [n.t, (n.k || []).map(function (k) { return (k.d ? '☑ ' : '☐ ') + k.x; }).join('\n'), n.b].filter(Boolean).join('\n'); }
  function name(n) { return (n.t || (n.b || '').split('\n')[0] || ((n.k || [])[0] || {}).x || T('Ghi chú', 'Note', 'メモ')).trim().slice(0, 60); }

  /* ---------- file ---------- */
  function tx(mode, fn) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('sh-notes', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f', { keyPath: 'id' }); }; r.onerror = function () { rej(r.error); };
      r.onsuccess = function () { var d = r.result, t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = function () { d.close(); res(q && q.result); }; t.onerror = t.onabort = function () { d.close(); rej(t.error); }; };
    });
  }
  function blob(id) { return tx('readonly', function (s) { return s.get(id); }).then(function (r) { return r && r.blob; }); }
  function putBlob(id, b) { return tx('readwrite', function (s) { s.put({ id: id, at: Date.now(), blob: b }); }); }
  function dropBlob(id) { return tx('readwrite', function (s) { s.delete(id); }).catch(function () { }); }
  function keys() { return tx('readonly', function (s) { return s.getAllKeys(); }); }
  function used() { var u = {}; raw().forEach(function (n) { (n.f || []).forEach(function (f) { u[f.id] = f; }); }); return u; }
  // Ghi chú bị xoá ở máy kia: dọn file của nó ở máy này. File vừa chép chưa quá 2 phút thì để yên, có thể ghi chú chưa kịp ghi
  function gc() {
    if (localStorage.getItem(KEY) === null) return Promise.resolve(); var u = used();
    return tx('readonly', function (s) { return s.getAll(); }).then(function (a) { a.forEach(function (r) { if (!u[r.id] && Date.now() - r.at > 120000) dropBlob(r.id); }); }).catch(function () { });
  }
  var gt; document.addEventListener('sh:data', function () { clearTimeout(gt); gt = setTimeout(gc, 5000); }); setTimeout(gc, 20000);
  function add(id, fs) {
    fs = [].slice.call(fs); if (!fs.length) return Promise.resolve();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    return fs.reduce(function (p, f) {
      return p.then(function () {
        var r = { id: uid() + uid(), name: f.name || 'file', type: f.type || '', size: f.size };
        return putBlob(r.id, new Blob([f], { type: f.type })).then(function () { var n = of(id); if (!n) return dropBlob(r.id); n.f = (n.f || []).concat(r); put(n); });
      });
    }, Promise.resolve()).then(function () {
      if (fs.some(function (f) { return f.size > BIG; })) SH.toast(T('File trên 25 MB chỉ sang máy kia khi hai máy cùng mở app', 'Files over 25 MB sync only while both devices have the app open', '25MBを超えるファイルは両方の端末でアプリを開いている時だけ同期します'), 5000);
    }, function (e) { SH.toast(T('Máy hết chỗ, chưa thêm được file', 'Not enough storage to add the file', '空き容量が不足しています')); throw e; });
  }
  function drop(id, fid) { var n = of(id); if (!n) return; n.f = (n.f || []).filter(function (f) { return f.id !== fid; }); put(n); dropBlob(fid); }
  function recs(n) { return (n.f || []).map(function (f) { return { k: 'n:' + f.id, id: f.id, name: f.name, type: f.type, size: f.size, kind: SH.files.kindOf(f.name, f.type), created: n.u }; }); }
  function pics(n) { return recs(n).filter(function (r) { return r.kind === 'img' || r.kind === 'vid'; }); }
  function rest(n) { return recs(n).filter(function (r) { return r.kind === 'pdf' || r.kind === 'oth'; }); }
  function getFile(f) { return blob(f.id).then(function (b) { if (!b) throw new Error('gone'); return new File([b], f.name, { type: f.type || 'application/octet-stream' }); }); }

  // Ảnh thành hình nhỏ, file khác thành biểu tượng ở dưới tờ ghi chú. o.edit: có nút bỏ từng file; o.max: số ô tối đa
  function strip(n, o) {
    o = o || {}; var im = pics(n), ot = rest(n), mx = o.max || 99; if (!im.length && !ot.length) return '';
    function one(r, more) {
      var pic = r.kind === 'img' || r.kind === 'vid';
      return '<span class="nf' + (pic ? ' im' : '') + '"><button type="button" data-a="nfile:' + n.id + ':' + r.id + '" title="' + esc(r.name) + '" aria-label="' + esc(r.name) + '">' + SH.files.pic(Object.assign({}, r, { kind: r.kind === 'pdf' ? 'oth' : r.kind })) + (pic ? '' : '<em>' + esc(r.name) + '</em>') + (more ? '<i class="mo">+' + more + '</i>' : '') + '</button>' +
        (o.edit ? '<button type="button" class="nfx" data-a="nfdel:' + n.id + ':' + r.id + '" aria-label="' + T('Bỏ file ', 'Remove ', '削除：') + esc(r.name) + '"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></button>' : '') + '</span>';
    }
    function group(l, c) { return l.length ? '<div class="nfs ' + c + '">' + l.slice(0, mx).map(function (r, i) { return one(r, i === mx - 1 && l.length > mx ? l.length - mx : 0); }).join('') + '</div>' : ''; }
    return group(im, 'na') + group(ot, 'nb');
  }
  function fill(root) { var m = {}; raw().forEach(function (n) { recs(n).forEach(function (r) { m[r.k] = r; }); }); SH.files.fill(root, m); }
  function show(id, fid) {
    var n = of(id), r = n && recs(n).filter(function (x) { return x.id === fid; })[0]; if (!r) return;
    function late() { SH.toast(T('File chưa sang máy này. Mở app ở máy kia để nhận.', 'Not on this device yet. Open the app on the other device.', 'まだ届いていません。もう一方の端末でアプリを開いてください'), 4000); }
    if (r.kind === 'img') { var l = pics(n).filter(function (x) { return x.kind === 'img'; }); return SH.view.images(l.map(function (x) { return { name: x.name, get: function () { return getFile(x); } }; }), l.map(function (x) { return x.id; }).indexOf(fid), late); }
    getFile(r).then(function (f) { SH.view.open(f); }, late);
  }

  /* ---------- gửi cho người khác: một file .memo gồm phần chữ và mọi file ---------- */
  var MAGIC = 'MDMEMO1\n';
  function pack(id) { // không kèm liên hệ, sự kiện, giờ nhắc của mình
    var n = of(id), fs = n.f || [];
    return Promise.all(fs.map(function (f) { return blob(f.id); })).then(function (b) {
      var have = fs.filter(function (f, i) { return b[i]; }), bs = b.filter(Boolean), h = new TextEncoder().encode(JSON.stringify({ id: n.id, t: n.t, b: n.b, k: n.k, c: n.c, f: have.map(function (f, i) { return { name: f.name, type: f.type, size: bs[i].size }; }) })), len = new Uint8Array(4);
      new DataView(len.buffer).setUint32(0, h.length); if (have.length < fs.length) SH.toast(T((fs.length - have.length) + ' file chưa có ở máy này nên không gửi kèm', (fs.length - have.length) + ' file(s) not on this device were left out', 'この端末にない' + (fs.length - have.length) + '件は送信されません'), 4000);
      return new File([MAGIC, len, h].concat(bs), name(n).replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').trim() + '.memo', { type: 'application/octet-stream' });
    });
  }
  function read(file) {
    return file.slice(0, 12).arrayBuffer().then(function (a) {
      if (new TextDecoder().decode(a.slice(0, 8)) !== MAGIC) throw new Error('memo'); var len = new DataView(a).getUint32(8); if (len > 5e6 || 12 + len > file.size) throw new Error('memo');
      return file.slice(12, 12 + len).text().then(function (s) { var j = JSON.parse(s), at = 12 + len; j.files = (Array.isArray(j.f) ? j.f : []).slice(0, 200).map(function (f) { var b = file.slice(at, at + (+f.size || 0), String(f.type || '')); at += +f.size || 0; return new File([b], String(f.name || 'file').slice(0, 200), { type: String(f.type || '') }); }); return j; });
    });
  }
  // Nhận lại đúng ghi chú cũ mà mình chưa sửa thì thay bản cũ, đã sửa thì thêm bản mới
  function importFile(file) {
    return read(file).then(function (j) {
      var from = String(j.id || '').slice(0, 40), old = from && raw().filter(function (n) { return n.from === from && n.u === n.fu; })[0];
      var n = Object.assign(old || make(), { t: String(j.t || '').slice(0, 120), b: String(j.b || ''), k: (Array.isArray(j.k) ? j.k : []).map(function (k) { return { x: String(k && k.x || ''), d: k && k.d ? 1 : 0 }; }), c: /^[ybgpw]$/.test(j.c) ? j.c : 'y' }), gone = n.f || [];
      n.f = []; n.from = from; put(n); gone.forEach(function (f) { dropBlob(f.id); });
      return add(n.id, j.files).then(function () { var a = raw(), m = a.filter(function (x) { return x.id === n.id; })[0]; m.fu = m.u; save(a); SH.toast(T('Đã thêm vào Ghi chú', 'Added to Notes', 'メモに追加しました')); open(n.id); });
    }).catch(function (e) { console.warn('memo', e); SH.toast(T('Không đọc được ghi chú này', 'Couldn’t read this note', 'このメモを読み込めません')); });
  }
  function send(id) {
    var n = of(id), fn = n && (n.f || []).length, x = n && text(n); if (!n || empty(n)) return SH.toast(T('Ghi chú đang trống', 'This note is empty', 'メモが空です'));
    var s = SH.sheet('<h2>' + T('Gửi ghi chú', 'Send note', 'メモを送る') + '</h2><div class="lk-menu"><button data-x="all">' + SH.chat.ic('note') + '<span>' + (fn ? T('Cả tờ ghi chú và ' + fn + ' file', 'The whole note with ' + fn + (fn > 1 ? ' files' : ' file'), 'メモ全体とファイル' + fn + '件') : T('Cả tờ ghi chú', 'The whole note', 'メモ全体')) + '</span></button>' + (x ? '<button data-x="txt">' + SH.chat.ic('chat') + '<span>' + T('Chỉ gửi phần chữ', 'Text only', '文字だけ送る') + '</span></button>' : '') + '</div>');
    s.querySelector('.lk-menu').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; s.close(); if (b.dataset.x === 'txt') return SH.chat.sendText(x); pack(id).then(function (f) { SH.chat.sendTo([f]); }); };
  }
  function askDel(n) { var c = (n.f || []).length; return empty(n) || confirm(c ? T('Xóa ghi chú này và ' + c + ' file kèm theo?', 'Delete this note and its ' + c + (c > 1 ? ' files?' : ' file?'), 'このメモと添付ファイル' + c + '件を削除しますか？') : T('Xóa ghi chú này?', 'Delete this note?', 'このメモを削除しますか？')); }

  /* ---------- màn trên điện thoại ---------- */
  var IC = {
    pen: '<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13.5 6.5l4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6zM12 13v8"/>', x: '<path d="M7 7l10 10M17 7 7 17"/>', cal: '<rect x="3" y="4.500" width="18" height="16" rx="3"/><path d="M3 9.500h18M8 2.500v4M16 2.500v4"/>',
    clip: '<path d="m20 11-8.200 8.200a5 5 0 0 1-7-7L13 4a3.300 3.300 0 0 1 4.700 4.700l-8.200 8.200a1.700 1.700 0 0 1-2.400-2.400L14.500 7"/>', send: '<path d="M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.500 1.700-2 3-2s2.500.5 3 2M14 10h4M14 13h3"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>'
  };
  function ic(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  var COLS = [['y', 'Vàng', 'Yellow', '黄'], ['b', 'Xanh dương', 'Blue', '青'], ['g', 'Xanh lá', 'Green', '緑'], ['p', 'Hồng', 'Pink', 'ピンク'], ['w', 'Trắng', 'White', '白']];
  var ov = null, ed = null, cur = '', q = '', seen = '';
  function card(n) {
    var h = n.t || (n.b || '').split('\n')[0].slice(0, 60), body = n.t ? n.b || '' : (n.b || '').split('\n').slice(1).join('\n'), ks = (n.k || []).slice(0, 6), ev = n.ev && SH.meet.find(n.ev), dn = done(n);
    return '<div class="nc ' + (dn ? 'dn' : 'n-' + (n.c || 'y')) + '" role="button" tabindex="0" data-a="edit" data-n="' + n.id + '">' + (h ? '<b>' + esc(h) + '</b>' : '') + (n.pin ? '<s>' + ic('pin') + '</s>' : '') +
      ks.map(function (k, i) { return '<div class="nk' + (k.d ? ' on' : '') + '"><i role="checkbox" tabindex="0" aria-checked="' + !!k.d + '" data-a="tick" data-i="' + i + '">' + (k.d ? ic('check') : '') + '</i><span>' + esc(k.x) + '</span></div>'; }).join('') + ((n.k || []).length > 6 ? '<small>+' + (n.k.length - 6) + '</small>' : '') +
      (body && !dn ? '<p>' + esc(body.length > 220 ? body.slice(0, 220) + '…' : body) + '</p>' : '') + strip(n, { max: 4 }) + (n.day || ev ? '<u>' + ic('cal') + esc(SH.dm(new Date((ev ? ev.date : n.day) + 'T00:00'))) + (ev && ev.start ? ', ' + ev.start : '') + '</u>' : '') + '</div>';
  }
  function list(force) {
    if (!ov) return; var a = all().filter(function (n) { return !empty(n) && (!q || SH.match(q, [n.t, n.b].concat((n.k || []).map(function (k) { return k.x; }), (n.f || []).map(function (f) { return f.name; })))); });
    // Hai cột, tờ sau nối vào cột đang ngắn hơn
    var cs = ['', ''], hs = [0, 0]; a.forEach(function (n) { var i = hs[0] <= hs[1] ? 0 : 1; cs[i] += card(n); hs[i] += 60 + Math.min(6, (n.k || []).length) * 26 + Math.min(10, Math.ceil((n.b || '').length / 20)) * 20 + (pics(n).length ? 74 : 0) + (rest(n).length ? 84 : 0); });
    var h = a.length ? '<div class="nt-c">' + cs[0] + '</div><div class="nt-c">' + cs[1] + '</div>' : '<div class="empty">' + (q ? '<b>' + T('Không tìm thấy', 'No matches', '見つかりません') + '</b>' : '<b>' + T('Chưa có ghi chú', 'No notes yet', 'メモはありません') + '</b>') + '</div>';
    if (h === seen && !force) return; seen = h; var e = ov.querySelector('.nt-g'); e.className = 'nt-g' + (a.length ? '' : ' no'); e.innerHTML = h; fill(e);
  }
  function open(id) {
    if (window.DK) return id ? window.DK.A.note(id) : window.DK.go('note');
    if (!ov) {
      ov = document.createElement('div'); ov.className = 'sc-ov dc-list nt-ov'; q = ''; seen = '';
      ov.innerHTML = '<div class="sc-hd"><button class="sc-x" data-a="back" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b>' + T('Ghi chú', 'Notes', 'メモ') + '</b><span></span></div><div class="sc-bd"><input class="sh-in" type="search" placeholder="' + T('Tìm trong ghi chú', 'Search notes', 'メモを検索') + '" aria-label="' + T('Tìm trong ghi chú', 'Search notes', 'メモを検索') + '"><div class="nt-g"></div></div><div class="sc-ft"><button class="btnp btn3d" data-a="new">' + T('Ghi chú mới', 'New note', '新規メモ') + '</button></div>';
      document.body.appendChild(ov); ov.querySelector('input').oninput = function (e) { q = e.target.value.trim(); list(); };
      ov.onclick = function (e) {
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, c = b.closest('[data-n]'), n = c && of(c.dataset.n);
        if (a === 'back') return close(); if (a === 'new') return edit(make(), true); if (a.indexOf('nfile:') === 0) { a = a.split(':'); return show(a[1], a[2]); }
        if (!n) return; if (a === 'tick') { var k = n.k[+b.dataset.i]; k.d = k.d ? 0 : 1; put(n); return list(); } if (a === 'edit') edit(n);
      };
      ['sh:data', 'sh:blob'].forEach(function (x) { document.addEventListener(x, fresh); });
    }
    list(true); if (id && of(id)) edit(of(id));
  }
  function fresh(e) { list(e && e.type === 'sh:blob'); if (!ed) return; var a = document.activeElement; if (a && ed.contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) return; if (!of(cur)) { if (ed.dataset.had) shut(); return; } if (sig(of(cur)) !== ed.dataset.sig || e && e.type === 'sh:blob') paint(); }
  function close() { shut(); if (!ov) return; ov.remove(); ov = null; ['sh:data', 'sh:blob'].forEach(function (x) { document.removeEventListener(x, fresh); }); }
  function shut() { if (!ed) return; var n = of(cur); ed.remove(); ed = null; if (n && empty(n)) del(n.id); cur = ''; list(); }
  function sig(n) { return JSON.stringify([n.t, n.b, n.k, n.c, n.pin, n.f, n.at, n.ev, n.ct]); }

  /* ---------- sửa một ghi chú ---------- */
  var draft = null;
  function edit(n, fresh0) {
    cur = n.id; draft = fresh0 ? n : null; if (ed) ed.remove(); ed = document.createElement('div'); ed.className = 'sc-ov dc-list nt-ed'; if (!fresh0) ed.dataset.had = '1'; document.body.appendChild(ed); paint();
    ed.addEventListener('input', function (e) {
      var d = e.target.dataset, n = now(); if (d.f === 't') n.t = e.target.value; else if (d.f === 'b') { n.b = e.target.value; grow(e.target); } else if (d.k !== undefined) n.k[+d.k].x = e.target.value; else return; keep(n);
    });
    inkBind();
    ed.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset.k !== undefined && !e.isComposing) { e.preventDefault(); todo(); } });
    ed.onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a.split(':'), n = now();
      if (a[0] === 'back') return shut(); if (a[0] === 'nfile') return show(a[1], a[2]); if (a[0] === 'nfdel') { drop(a[1], a[2]); return paint(); }
      if (a[0] === 'pen') return penOn(true); if (a[0] === 'penoff') return penOn(false); if (a[0] === 'pc') { PEN.c = a[1]; PEN.t = 'pen'; return paint(); } if (a[0] === 'pw') { PEN.w = +a[1]; PEN.t = 'pen'; return paint(); } if (a[0] === 'pt') { PEN.t = a[1]; return paint(); } if (a[0] === 'pu') return undoInk(n, 0); if (a[0] === 'pr') return undoInk(n, 1);
      if (a[0] === 'todo') return todo(); if (a[0] === 'col') { n.c = a[1]; keep(n); return paint(); } if (a[0] === 'pin') { n.pin = !n.pin; keep(n); return paint(); }
      if (a[0] === 'tick') { var k = n.k[+a[1]]; k.d = k.d ? 0 : 1; keep(n); return paint(); } if (a[0] === 'kdel') { n.k.splice(+a[1], 1); keep(n); return paint(); }
      if (a[0] === 'file') return choose(function (l) { keep(now()); add(cur, l).then(paint, paint); }); if (a[0] === 'send') { if (!of(cur)) return SH.toast(T('Ghi chú đang trống', 'This note is empty', 'メモが空です')); return send(cur); }
      if (a[0] === 'del') { if (!askDel(n)) return; del(n.id); ed.remove(); ed = null; cur = ''; list(); }
    };
    if (fresh0) ed.querySelector('.ne-t').focus();
  }
  function now() { return of(cur) || draft || make({ id: cur }); }
  function keep(n) { put(n); draft = null; ed.dataset.had = '1'; ed.dataset.sig = sig(n); }
  function todo() { var n = now(); n.k = (n.k || []).concat({ x: '', d: 0 }); keep(n); paint(); var l = ed.querySelectorAll('[data-k]'); l[l.length - 1].focus(); }
  function choose(cb) { var i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.style.display = 'none'; document.body.appendChild(i); i.onchange = function () { var a = [].slice.call(i.files); i.remove(); if (a.length) cb(a); }; i.click(); }
  function grow(t) { var s = ed.querySelector('.sc-bd'), y = s.scrollTop; t.style.height = 'auto'; t.style.height = Math.max(96, t.scrollHeight) + 'px'; s.scrollTop = y; }
  function paint() {
    if (!ed) return; var n = now(), o = ed.querySelector('.sc-bd'), y = o ? o.scrollTop : 0, ev = n.ev && SH.meet.find(n.ev), ct = n.ct && SH.contactStore.byId(n.ct); ed.dataset.sig = sig(n);
    ed.innerHTML = '<div class="sc-hd"><button class="sc-x" data-a="back" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b>' + T('Ghi chú', 'Notes', 'メモ') + '</b><button class="sc-x' + (n.pin ? ' on' : '') + '" data-a="pin" aria-pressed="' + !!n.pin + '" aria-label="' + T('Ghim', 'Pin', '固定') + '">' + ic('pin') + '</button></div>' +
      '<div class="sc-bd"><div class="ne n-' + (n.c || 'y') + (ed.dataset.pen === '1' ? ' pen' : '') + '">' + inkSvg(n) + '<input class="ne-t" data-f="t" maxlength="120" value="' + esc(n.t) + '" placeholder="' + T('Tiêu đề', 'Title', 'タイトル') + '" aria-label="' + T('Tiêu đề', 'Title', 'タイトル') + '">' +
      (n.k || []).map(function (k, i) { return '<div class="nk' + (k.d ? ' on' : '') + '"><i role="checkbox" tabindex="0" aria-checked="' + !!k.d + '" data-a="tick:' + i + '">' + (k.d ? ic('check') : '') + '</i><input data-k="' + i + '" value="' + esc(k.x) + '" aria-label="' + T('Việc cần làm', 'To-do', 'ToDo') + '"><button data-a="kdel:' + i + '" aria-label="' + T('Bỏ', 'Remove', '削除') + '">' + ic('x') + '</button></div>'; }).join('') + '<button class="ne-a" data-a="todo">' + ic('plus') + T('Thêm việc cần làm', 'Add a to-do', 'ToDoを追加') + '</button>' +
      '<textarea data-f="b" placeholder="' + T('Nội dung', 'Write here', '内容') + '" aria-label="' + T('Nội dung', 'Content', '内容') + '">' + esc(n.b) + '</textarea>' + strip(n, { edit: true }) +
      (n.day || ev || ct || n.at ? '<u>' + (n.day || ev ? ic('cal') + esc(ev ? SH.dm(new Date(ev.date + 'T00:00')) + ' ' + ev.title : SH.dm(new Date(n.day + 'T00:00'))) : '') + (ct ? ic('card') + esc(SH.contactName(ct)) : '') + (n.at ? ic('bell') + esc(SH.dm(new Date(n.at)) + ' ' + n.at.slice(11, 16)) : '') + '</u>' : '') + '</div></div>' +
      '<div class="sc-ft">' + (ed.dataset.pen === '1' ? penBar() : '<div class="ne-c">' + COLS.map(function (c) { return '<button class="' + c[0] + (n.c === c[0] ? ' on' : '') + '" data-a="col:' + c[0] + '" aria-label="' + T(c[1], c[2], c[3]) + '" aria-pressed="' + (n.c === c[0]) + '"></button>'; }).join('') + '</div><div class="ne-b"><button class="nb-pen" data-a="pen">' + ic('pen') + '<span>' + T('Viết tay', 'Handwrite', '手書き') + '</span></button><button data-a="file">' + ic('clip') + '<span>' + T('Thêm file', 'Add files', 'ファイル') + '</span></button><button data-a="send">' + ic('send') + '<span>' + T('Gửi', 'Send', '送る') + '</span></button><button data-a="del" class="del">' + ic('bin') + '<span>' + T('Xóa', 'Delete', '削除') + '</span></button></div>') + '</div>';
    ed.querySelector('.sc-bd').scrollTop = y; grow(ed.querySelector('textarea')); fill(ed);
  }

  /* ---------- viết tay: nét lưu trong ghi chú, zoom theo tờ ---------- */
  var PEN = { c: '#1D4ED8', w: 3, t: 'pen' }, REDO = {};
  var WS = { 2: 2, 3: 4.5, 4: 7 };
  var PCOL = ['#1D4ED8', '#111827', '#DA251D', '#16803C', '#F08A00'];
  function inkSvg(n) {
    var ink = n.ink || [], body = ink.map(function (k) {
      return '<path d="' + k.p.map(function (q, i) { return (i ? 'L' : 'M') + q[0] + ',' + q[1]; }).join('') + '" style="stroke:' + k.c + ';stroke-width:' + k.w + 'px"/>';
    }).join('');
    return '<svg class="ink" data-ink="1" viewBox="0 0 1000 2000" preserveAspectRatio="none">' + body + '</svg>';
  }
  function penBar() {
    var sel = function (on, x) { return on ? ' class="on"' : ''; };
    return '<div class="pn-bar"><div class="pn-c">' + PCOL.map(function (c, i) { return '<button data-a="pc:' + c + '" aria-label="' + c + '" style="background:' + c + '"' + (PEN.c === c && PEN.t === 'pen' ? ' class="on"' : '') + '></button>'; }).join('') + '</div>' +
      '<div class="pn-t"><button data-a="pw:2"' + (PEN.w === 2 && PEN.t === 'pen' ? ' class="on"' : '') + '><i style="width:5px;height:5px"></i></button><button data-a="pw:3"' + (PEN.w === 3 && PEN.t === 'pen' ? ' class="on"' : '') + '><i style="width:9px;height:9px"></i></button><button data-a="pw:4"' + (PEN.w === 4 && PEN.t === 'pen' ? ' class="on"' : '') + '><i style="width:15px;height:15px"></i></button>' +
      '<button data-a="pt:eraser"' + (PEN.t === 'eraser' ? ' class="on"' : '') + ' aria-label="' + T('Tẩy', 'Eraser', '消しゴム') + '">' + PI.eraser + '</button><button data-a="pu">' + PI.undo + '</button><button data-a="pr">' + PI.redo + '</button><button data-a="penoff" class="pn-ok">' + T('Xong', 'Done', '完了') + '</button></div></div>';
  }
  var PI = {
    eraser: '<svg viewBox="0 0 24 24"><g transform="rotate(-45 12 12)"><rect x="5.6" y="7.6" width="12.8" height="8.8" rx="2.6"/><path d="M11.2 7.6v8.8"/></g><path d="M4 20.6h16"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>'
  };
  function penOn(on) { if (!ed) return; if (on && !of(cur)) keep(now()); ed.dataset.pen = on ? '1' : ''; PEN.t = 'pen'; paint(); }
  function undoInk(n, dir) {
    if (dir === 0) { var k = (n.ink || []).pop(); if (!k) return paint(); (REDO[n.id] = REDO[n.id] || []).push(k); }
    else { var r = (REDO[n.id] || []).pop(); if (!r) return paint(); (n.ink = n.ink || []).push(r); }
    keep(n); paint();
  }
  // nét vẽ: tọa độ theo hệ 1000 x 2000 của tờ (không phụ thuộc zoom)
  function inkPoint(e, sheet) {
    var r = sheet.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 2000)];
  }
  var DRAW = null;
  /* zoom tờ bằng hai ngón: ghi nhớ khoảng cách và điểm giữa lúc bắt đầu */
  var PZ = null;
  function pinchStart(sheet) {
    var a = ed.__pts.values(), p = []; for (var v of a) p.push(v); PZ = { d: dist(p), z: ed.__z || { s: 1, x: 0, y: 0 }, m: mid(p) };
  }
  function pinchMove(sheet) {
    var p = []; for (var v of ed.__pts.values()) p.push(v); if (!PZ || p.length < 2) return;
    var d = dist(p), m = mid(p), z = PZ.z, s = Math.max(1, Math.min(3, z.s * d / PZ.d));
    var x = z.x + (m[0] - PZ.m[0]), y = z.y + (m[1] - PZ.m[1]);
    ed.__z = { s: s, x: x, y: y }; sheet.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
  }
  function dist(p) { var a = p[0], b = p[1]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }
  function mid(p) { var a = p[0], b = p[1]; return [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2]; }
  function inkBind() {
    var pts = ed.__pts = new Map();
    ed.addEventListener('pointerdown', function (e) {
      var sheet = ed && ed.querySelector('.ne'); if (!sheet || ed.dataset.pen !== '1' || !e.target.closest('.ne')) return;
      pts.set(e.pointerId, e); if (pts.size === 2) { DRAW = null; pinchStart(sheet); return; }
      e.preventDefault(); var n = now(), q = inkPoint(e, sheet);
      if (PEN.t === 'eraser') { DRAW = { erase: true, n: n }; eraseAt(n, q, sheet); return; }
      DRAW = { n: n, k: { c: PEN.c, w: WS[PEN.w] || 4.5, p: [q] } }; (n.ink = n.ink || []).push(DRAW.k);
    });
    ed.addEventListener('pointermove', function (e) {
      var sheet = ed && ed.querySelector('.ne'); if (pts.has(e.pointerId)) pts.set(e.pointerId, e);
      if (pts.size === 2 && sheet) { pinchMove(sheet); return; }
      if (!DRAW || !sheet || pts.size > 1) return; e.preventDefault(); var q = inkPoint(e, sheet);
      if (DRAW.erase) return eraseAt(DRAW.n, q, sheet);
      var p = DRAW.k.p, l = p[p.length - 1]; if (Math.abs(q[0] - l[0]) + Math.abs(q[1] - l[1]) < 2) return; p.push(q); repaintInk(sheet, DRAW.n);
    });
    var up = function (e) { pts.delete(e.pointerId); if (pts.size < 2) PZ = null; if (DRAW) { var d = DRAW; DRAW = null; if (d.k) { REDO[d.n.id] = []; keep(d.n); } } };
    ed.addEventListener('pointerup', up); ed.addEventListener('pointercancel', up);
  }
  function repaintInk(sheet, n) { var s = sheet.querySelector('svg.ink'); if (s) s.outerHTML = inkSvg(n); }
  function eraseAt(n, q, sheet) {
    var before = (n.ink || []).length; n.ink = (n.ink || []).filter(function (k) { return !k.p.some(function (x) { return Math.abs(x[0] - q[0]) < 26 && Math.abs(x[1] - q[1]) < 26; }); });
    if (n.ink.length !== before) { keep(n); repaintInk(sheet, n); }
  }

  SH.notes = { all: all, of: of, put: put, make: make, del: del, done: done, empty: empty, askDel: askDel, raw: raw, save: save, add: add, drop: drop, blob: blob, putBlob: putBlob, keys: keys, used: used, gc: gc, strip: strip, fill: fill, show: show, recs: recs, pack: pack, importFile: importFile, send: send, open: open, close: close, name: name };

  /* ---------- vuốt từ mép trái để quay lại màn hình chính (có thanh Menu) ---------- */
  var sw = null;
  document.addEventListener('touchstart', function (e) {
    sw = null; if (e.touches.length !== 1 || !(ov || ed)) return;
    var t = e.touches[0]; if (t.clientX > 24) return;
    sw = { x: t.clientX, y: t.clientY, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!sw) return; var t = e.touches[0]; if (Math.abs(t.clientY - sw.y) > 40 && Math.abs(t.clientY - sw.y) > Math.abs(t.clientX - sw.x)) sw = null;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!sw) return; var s0 = sw; sw = null; var t = e.changedTouches[0];
    if (t.clientX - s0.x < 80 || Date.now() - s0.t > 700 || Math.abs(t.clientY - s0.y) > 60) return;
    var b = (ed || ov) && (ed || ov).querySelector('[data-a="back"]'); if (b) b.click();
  }, { passive: true });
})();
