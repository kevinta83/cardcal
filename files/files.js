/* MeishiDesk — Kho file: gom mọi file trong app về bốn thư mục PDF, Ảnh (có Ảnh chân dung), Video, File khác.
 * Không chép thêm bản thứ hai: PDF nằm ở SH.docs, ảnh chân dung ở SH.portraits, file nhận qua chat ở SH.link.
 * Chỉ file thêm thẳng vào kho mới nằm ở IndexedDB "sh-files" (v1):
 *   f {id, name, type, created, size, blob}   t {id, u}  ảnh nhỏ đã vẽ, đọc lại cho nhanh
 * PDF nhận qua chat tự vào SH.docs để ký và sửa được. Mọi thay đổi phát sự kiện document 'sh:files'. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var SEEN = 'saleshub.files.seen';

  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('sh-files', 1);
      r.onupgradeneeded = function () { ['f', 't'].forEach(function (n) { r.result.createObjectStore(n, { keyPath: 'id' }); }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(st, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(st, mode), out = fn(t.objectStore(st));
        t.oncomplete = function () { d.close(); res(out && out.result); };
        t.onerror = t.onabort = function () { d.close(); rej(t.error); };
      });
    });
  }
  function changed() { document.dispatchEvent(new CustomEvent('sh:files')); }

  /* ---------- phân loại ---------- */
  function extOf(n) { var m = /\.([a-z0-9]{1,5})$/i.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
  var IMG = /^(jpe?g|png|gif|webp|heic|heif|bmp|svg)$/, VID = /^(mp4|mov|m4v|webm|avi|mkv)$/;
  function kindOf(name, type) {
    var x = extOf(name); type = type || '';
    return type === 'application/pdf' || x === 'pdf' ? 'pdf' : /^image\//.test(type) || IMG.test(x) ? 'img' : /^video\//.test(type) || VID.test(x) ? 'vid' : 'oth';
  }
  function isPdf(f) { return kindOf(f.name, f.type) === 'pdf'; }
  function own(r) { return /\.cardcal$/i.test(r.name) ? 'card' : /\.memo$/i.test(r.name) ? 'memo' : /^(MeishiDesk|SalesHub)-.*\.json$/i.test(r.name) ? 'trip' : ''; }
  function title(r) { return /trip|memo/.test(own(r)) ? SH.chat.fname(r) : r.name; }

  /* ---------- danh sách chung ---------- */
  function got() { // file nhận qua chat và đã tải xong
    var L = SH.link; if (!L) return Promise.resolve([]);
    return L.ready.then(function () {
      return Promise.all(L.msgs().filter(function (m) { return m.f && !L.mine(m) && kindOf(m.f.name, m.f.type) !== 'pdf'; }).map(function (m) {
        return L.file(m.f.id).then(function (b) { return b && { k: 'm:' + m.id, bid: m.f.id, name: m.f.name, type: m.f.type || b.type, size: b.size, created: m.t, n: m.f.n, from: sender(m), kind: kindOf(m.f.name, m.f.type) }; });
      }));
    }).then(function (a) { return a.filter(Boolean); });
  }
  function sender(m) {
    var L = SH.link, d = m.p === 'me' ? L.devices().filter(function (x) { return x.did === m.did; })[0] : L.peers().filter(function (x) { return x.pub === m.p; })[0];
    return d ? d.name : '';
  }
  function list() {
    return Promise.all([SH.docs.list(), SH.portraits.list(), tx('f', 'readonly', function (s) { return s.getAll(); }), got()]).then(function (r) {
      var out = r[0].map(function (d) { return { k: 'd:' + d.id, name: d.name + '.pdf', type: 'application/pdf', size: d.size, created: d.created, pages: d.pages, pin: d.pin, kind: 'pdf', thumb: d.thumbs && d.thumbs[0] || '' }; });
      r[1].forEach(function (p) { out.push({ k: 'p:' + p.id, name: (p.name || T('Ảnh chân dung', 'ID photo', '証明写真')) + '.jpg', type: 'image/jpeg', size: p.size, created: p.created, kind: 'img', por: true, thumb: p.thumb }); });
      (r[2] || []).forEach(function (f) { out.push({ k: 'f:' + f.id, name: f.name, type: f.type, size: f.size, created: f.created, kind: kindOf(f.name, f.type) }); });
      return out.concat(r[3]).sort(function (a, b) { return b.created - a.created; });
    });
  }
  function id(r) { return r.k.slice(2); }
  function file(r) { // File để mở, gửi, tải về
    var p = r.k[0] === 'd' ? SH.docs.get(id(r)).then(function (d) { return d && d.bytes; }) : r.k[0] === 'p' ? SH.portraits.bytes(id(r)) :
      r.k[0] === 'm' ? SH.link.file(r.bid) : r.k[0] === 'n' ? SH.notes.blob(id(r)) : tx('f', 'readonly', function (s) { return s.get(id(r)); }).then(function (f) { return f && f.blob; });
    return p.then(function (b) { if (!b) throw new Error('gone'); return new File([b], r.name, { type: r.type || 'application/octet-stream' }); });
  }
  function remove(r) {
    tx('t', 'readwrite', function (s) { s.delete(r.bid || r.k); }).catch(function () { });
    if (r.k[0] === 'd') return SH.docs.remove(id(r)); if (r.k[0] === 'p') return SH.portraits.remove(id(r));
    if (r.k[0] === 'm') return SH.link.act('removeMsg', id(r)).then(changed);
    return tx('f', 'readwrite', function (s) { s.delete(id(r)); }).then(changed);
  }
  function add(fs) { // PDF vào kho PDF để ký và sửa được, còn lại giữ nguyên file
    var last = '';
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    return [].slice.call(fs).reduce(function (p, f) {
      return p.then(function () {
        if (isPdf(f)) return f.arrayBuffer().then(function (b) { return SH.docs.save({ name: f.name, bytes: new Uint8Array(b) }); }).then(function (i) { last = 'd:' + i; });
        var r = { id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: f.name, type: f.type, created: Date.now(), size: f.size, blob: new Blob([f], { type: f.type }) }; last = 'f:' + r.id;
        return tx('f', 'readwrite', function (s) { s.put(r); });
      });
    }, Promise.resolve()).then(function () { changed(); return last; });
  }

  // PDF nhận qua chat: chép vào SH.docs một lần. Mã cố định nên hai máy của cùng một người không tạo hai bản.
  var busy = false, again = false;
  function intake() {
    var L = SH.link; if (!L) return; if (busy) { again = true; return; } busy = true;
    L.ready.then(function () { return SH.docs.list(); }).then(function (docs) {
      var seen = SH.jget(SEEN, {}), n = 0;
      return L.msgs().filter(function (m) { return m.f && !L.mine(m) && !seen[m.f.id] && kindOf(m.f.name, m.f.type) === 'pdf'; }).reduce(function (p, m) {
        return p.then(function () { return L.file(m.f.id); }).then(function (b) {
          if (!b) return; var nm = SH.docs.cleanName(m.f.name), did = 'dc' + m.f.id; seen[m.f.id] = 1; n++;
          if (docs.some(function (d) { return d.id === did || d.name === nm && d.size === b.size; })) return;
          return b.arrayBuffer().then(function (a) { return SH.docs.save({ id: did, name: nm, created: m.t, bytes: new Uint8Array(a) }); });
        });
      }, Promise.resolve()).then(function () { if (n) localStorage.setItem(SEEN, JSON.stringify(seen)); });
    }).catch(function (e) { console.warn('files', e); }).then(function () { busy = false; if (again) { again = false; intake(); } });
  }
  document.addEventListener('sh:blob', function () { intake(); changed(); });
  ['sh:docs', 'sh:portraits'].forEach(function (n) { document.addEventListener(n, changed); });
  window.addEventListener('load', function () { setTimeout(intake, 1500); });

  /* ---------- ảnh nhỏ ---------- */
  function shrink(src, w, h) { var k = Math.min(1, 420 / Math.min(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); }
  function videoShot(b) {
    return new Promise(function (res) {
      var v = document.createElement('video'), u = URL.createObjectURL(b), t = setTimeout(end, 8000, ''); function end(x) { clearTimeout(t); URL.revokeObjectURL(u); v.removeAttribute('src'); res(x || ''); }
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.onerror = function () { end(''); };
      v.onloadeddata = function () { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
      v.onseeked = function () { try { end(shrink(v, v.videoWidth, v.videoHeight)); } catch (e) { end(''); } }; v.src = u;
    });
  }
  var mem = {}, line = Promise.resolve();
  function thumb(r) {
    if (r.thumb) return Promise.resolve(r.thumb); var key = r.bid || r.k; if (key in mem) return Promise.resolve(mem[key]);
    if (r.kind === 'oth') return Promise.resolve('');
    if (r.kind === 'pdf') return file(r).then(function (f) { return f.arrayBuffer(); }).then(function (b) { return SH.pdfEditor.thumbs(new Uint8Array(b), 1); }).then(function (l) { return mem[key] = l[0] || ''; }, function () { return mem[key] = ''; });
    // Vẽ lần lượt từng file: mở nhiều ảnh lớn cùng lúc làm iPhone hết bộ nhớ
    return line = line.then(function () { return tx('t', 'readonly', function (s) { return s.get(key); }); }).then(function (t) {
      if (t) return t.u;
      return file(r).then(function (f) { return r.kind === 'vid' ? videoShot(f) : createImageBitmap(f).then(function (b) { var u = shrink(b, b.width, b.height); b.close(); return u; }); })
        .then(function (u) { if (u) tx('t', 'readwrite', function (s) { s.put({ id: key, u: u }); }).catch(function () { }); return u; });
    }).catch(function () { return ''; }).then(function (u) { return mem[key] = u; });
  }
  function fill(root, map) { root.querySelectorAll('[data-kt]').forEach(function (e) { var r = map[e.dataset.kt]; if (r) thumb(r).then(function (u) { if (u) e.innerHTML = '<img alt="" src="' + esc(u) + '">'; }); }); }

  /* ---------- hình của từng loại ---------- */
  var COL = { xls: '#1F7A4D', xlsx: '#1F7A4D', csv: '#1F7A4D', doc: '#245FA8', docx: '#245FA8', ppt: '#C2542A', pptx: '#C2542A', zip: '#6B5B95', rar: '#6B5B95', '7z': '#6B5B95', dwg: '#5A6678', dxf: '#5A6678', mp3: '#A03A6B', m4a: '#A03A6B', pdf: '#C9261C', cardcal: '#2369A5', memo: '#B7791F' };
  function badge(r) { var x = extOf(r.name), o = own(r), s = o === 'card' ? T('Danh bạ', 'Contacts', '連絡先') : o === 'trip' ? T('Lịch', 'Trip', '行程') : o === 'memo' ? T('Ghi chú', 'Note', 'メモ') : { docx: 'DOC', xlsx: 'XLS', pptx: 'PPT' }[x] || x.toUpperCase().slice(0, 4) || 'FILE'; return '<span class="kf-x' + (o ? ' o' : '') + '" style="--c:' + (o === 'trip' ? '#2369A5' : COL[x] || '#5A6678') + '"><b>' + s + '</b></span>'; }
  function pic(r) { return r.kind === 'oth' ? badge(r) : '<span class="kf-p ' + r.kind + '" data-kt="' + esc(r.k) + '">' + (r.kind === 'pdf' ? badge(r) : '') + '</span>'; }
  function mb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', SH.lang() === 'en' ? '.' : SH.lang() === 'vi' ? ',' : '.') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function sub(r) { return SH.chat.day(r.created) + ' ' + SH.chat.hm(r.created) + ', ' + (r.n ? SH.chat.what(r) : mb(r.size)) + (r.pages ? ', ' + r.pages + ' ' + T('trang', r.pages > 1 ? 'pages' : 'page', 'ページ') : ''); }
  var KINDS = ['pdf', 'img', 'vid', 'oth'];
  function kname(k) { return { pdf: 'PDF', img: T('Ảnh', 'Photos', '写真'), vid: 'Video', oth: T('File khác', 'Other files', 'その他') }[k]; }
  function files(n) { return T(n + ' file', n + (n === 1 ? ' file' : ' files'), n + '件'); }
  function count(a, k) {
    var l = a.filter(function (r) { return r.kind === k; }), p = l.filter(function (r) { return r.por; }).length, n = l.length - p;
    if (k === 'vid') return T(n + ' video', n + (n === 1 ? ' video' : ' videos'), n + '件'); if (k !== 'img') return files(n);
    return T(n + ' ảnh', n + (n === 1 ? ' photo' : ' photos'), n + '枚') + (p ? T(', ' + p + ' ảnh chân dung', ', ' + p + ' ID', '、証明写真' + p + '枚') : '');
  }
  // Bốn thư mục; attr(k) cho biết nút mang thuộc tính gì ở từng màn
  function folders(a, attr, on) {
    return '<div class="kf-fs">' + KINDS.map(function (k) {
      var l = a.filter(function (r) { return r.kind === k; }).slice(0, 2);
      var nw = SH.inbox && SH.inbox.fresh()[k];
      return '<button class="kf-f ' + k + (on === k ? ' on' : '') + (nw ? ' fresh' : '') + '" ' + attr(k) + '><span class="kf-o"><i class="bk"></i><span class="pk">' + l.map(pic).join('') + '</span><i class="ft"></i></span><b>' + kname(k) + '</b><small>' + count(a, k) + '</small></button>';
    }).join('') + '</div>';
  }

  /* ---------- việc làm được với từng file: [mã, biểu tượng, chữ, việc] ---------- */
  function send(r) { return file(r).then(function (f) { if (r.n) f.items = r.n; SH.chat.sendTo([f]); }); }
  function share(r, f) { return f ? SH.chat.save(f, r.name) : file(r).then(function (x) { return SH.chat.save(x, r.name); }); }
  function edit(r, tab) { return SH.docs.get(id(r)).then(function (d) { return SH.pdfEditor.open({ id: d.id, name: d.name, bytes: d.bytes, tab: tab }); }); }
  function img(r) { return file(r).then(function (f) { return new Promise(function (res, rej) { var i = new Image(), u = URL.createObjectURL(f); i.onload = function () { res(i); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }; i.onerror = rej; i.src = u; }); }); }
  function acts(r, f) {
    var o = own(r), a = [], touch = matchMedia('(pointer:coarse)').matches;
    if (o === 'card') a.push(['use', 'card', T('Thêm vào Danh bạ', 'Add to Contacts', '連絡先に追加'), function () { file(r).then(function (x) { SH.contacts.importFile(x); }); }]);
    if (o === 'trip') a.push(['use', 'plane', T('Thêm vào Công tác', 'Add to Trips', '出張に追加'), function () { file(r).then(function (x) { close(); SH.show('trips'); SH.trips.importFile(x); }); }]);
    if (o === 'memo') a.push(['use', 'note', T('Thêm vào Ghi chú', 'Add to Notes', 'メモに追加'), function () { file(r).then(function (x) { close(); SH.notes.importFile(x); }); }]);
    if (r.kind === 'oth' && !o && SH.view.can(r.name)) a.push(['view', 'eye', T('Mở xem', 'Open', '開く'), function () { file(r).then(SH.view.open).catch(gone); }]);
    if (r.kind === 'pdf') a.push(['edit', 'pen', T('Chỉnh sửa', 'Edit', '編集'), function () { edit(r); }], ['sign', 'sign', T('Gắn chữ ký', 'Add signature', '署名を追加'), function () { edit(r, 'sign'); }]);
    if (r.kind === 'img') a.push(['pdf', 'doc', T('Tạo PDF', 'Create PDF', 'PDFを作成'), function () { file(r).then(function (x) { SH.docscan.fromFiles([x]); }); }]);
    if (r.kind === 'img' && !r.por) a.push(['por', 'por', T('Tạo ảnh chân dung', 'Create ID photo', '証明写真を作成'), function () { img(r).then(function (i) { SH.portrait.preload(); SH.portrait.prep(i); }); }], ['scan', 'card', T('Đọc danh thiếp', 'Read business card', '名刺を読み取る'), function () { file(r).then(function (x) { SH.scan.fromFiles([x]); }); }]);
    a.push(['chat', 'chat', T('Gửi qua chat', 'Send in chat', 'チャットで送る'), function () { send(r); }]);
    a.push(['save', 'save', touch ? T('Lưu hoặc chia sẻ', 'Save or share', '保存・共有') : T('Tải về máy', 'Download', 'ダウンロード'), function () { share(r, f); }]);
    if (r.k[0] === 'd') a.push(['pin', 'pin', r.pin ? T('Bỏ ghim', 'Unpin', '固定解除') : T('Ghim', 'Pin', '固定'), function () { SH.docs.pin(id(r), !r.pin); }]);
    a.push(['del', 'bin', T('Xóa', 'Delete', '削除'), function () { ask(r); }]);
    return a;
  }
  function ask(r, done) {
    var s = SH.sheet('<h2>' + T('Xóa file này?', 'Delete this file?', 'このファイルを削除しますか？') + '</h2><p class="kf-q">' + esc(title(r)) + '</p><div class="dc-two"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', '残す') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); remove(r).then(done || function () { }); };
  }
  function gone() { SH.toast(T('Không mở được file này', 'Couldn’t open this file', 'ファイルを開けません')); }

  /* ---------- màn trên điện thoại ---------- */
  var IC = {
    add: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M12 18v-7m-3 4 3 3 3-3"/>', pics: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.500-3.500L6 21"/>',
    down: '<path d="M12 4v11m-4.500-4.500L12 15l4.500-4.500M5 19h14"/>', share: '<path d="M12 15V4M7.500 8.500 12 4l4.500 4.500M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', go: '<path d="m9 5 7 7-7 7"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  var ov = null, at = '', now = [], turn = 0;
  function close() { if (!ov) return; ov.remove(); ov = null; at = ''; document.removeEventListener('sh:files', draw); document.removeEventListener('sh:inbox', onInbox); }
  function choose(accept, cb) { var i = document.createElement('input'); i.type = 'file'; i.multiple = true; if (accept) i.accept = accept; i.style.display = 'none'; document.body.appendChild(i); i.onchange = function () { var a = [].slice.call(i.files); i.remove(); if (a.length) cb(a); }; i.click(); }
  function take(accept) { choose(accept, function (a) { add(a).then(function () { SH.toast(T('Đã thêm vào Kho file', 'Added to Files', 'ファイルに追加しました')); }, function () { SH.toast(T('Máy hết chỗ, chưa thêm được file', 'Not enough storage to add the file', '空き容量が不足しています')); }); }); }
  function open(k) {
    if (window.DK) return window.DK.go('files');
    close(); ov = document.createElement('div'); ov.className = 'sc-ov dc-list kf-ov'; document.body.appendChild(ov);
    ov.onclick = tap; document.addEventListener('sh:files', draw); document.addEventListener('sh:inbox', onInbox); show(k || '');
    if (SH.inbox) SH.inbox.check();
  }
  function show(k) {
    at = k;
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" data-a="back" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b>' + (k ? kname(k) : T('Kho file', 'Files', 'ファイル')) + '</b><span></span></div><div class="sc-bd"></div><div class="sc-ft">' +
      (k ? '<button class="btnp btn3d" data-a="add">' + (k === 'img' ? T('Thêm ảnh', 'Add photos', '写真を追加') : k === 'vid' ? T('Thêm video', 'Add videos', '動画を追加') : T('Thêm file', 'Add files', 'ファイルを追加')) + '</button>' :
        '<div class="dc-row2"><button class="dc-sq" data-a="add" aria-label="' + T('Thêm file', 'Add files', 'ファイルを追加') + '">' + svg('add') + '</button><button class="dc-sq" data-a="album" aria-label="' + T('Tạo PDF từ ảnh', 'PDF from photos', '写真からPDF作成') + '">' + svg('pics') + '</button><button class="btnp btn3d" data-a="new">' + T('Quét mới', 'New scan', '新規スキャン') + '</button></div>') + '</div>';
    draw(); notice();
  }
  function onInbox() { notice(); draw(); }
  // Thông báo file đang chờ ở mép dưới; chạm là tải về máy
  function notice() {
    if (!ov) return; var o = ov.querySelector('.kf-in'), n = SH.inbox ? SH.inbox.pending() : 0;
    if (!n) { if (o) o.remove(); return; }
    if (!o) { o = document.createElement('button'); o.className = 'kf-in'; o.dataset.a = 'recv'; ov.appendChild(o); }
    o.disabled = false; o.innerHTML = svg('down') + '<b>' + T(n + ' file mới', n + (n === 1 ? ' new file' : ' new files'), '新着' + n + '件') + '</b><small>' + T('Chạm để tải về', 'Tap to download', 'タップして保存') + '</small>';
  }
  function row(r) { return '<div class="kf-r" data-k="' + esc(r.k) + '"><button data-a="file">' + pic(r) + '<span><b>' + esc(title(r)) + '</b><small>' + sub(r) + '</small></span></button><button class="kf-s" data-a="share" aria-label="' + T('Chia sẻ', 'Share', '共有') + '">' + svg('share') + '</button></div>'; }
  function trips() {
    if (!SH.receipts || !SH.trips) return ''; var n = SH.receipts.count();
    return '<button class="kf-sub kf-rc" data-a="rc"><span><i class="rc-fd"><i></i></i></span><b>' + T('Chứng từ công tác', 'Trip receipts', '出張の領収書') + '</b><small>' + n + '</small>' + svg('go') + '</button>';
  }
  function none(t) { return '<div class="empty"><b>' + t + '</b></div>'; }
  function draw() {
    if (!ov) return; var me = ++turn;
    list().then(function (a) {
      if (!ov || me !== turn) return; now = a; var b = ov.querySelector('.sc-bd'), y = b.scrollTop, l = a.filter(function (r) { return r.kind === at; });
      if (!at) b.innerHTML = folders(a, function (k) { return 'data-a="open" data-f="' + k + '"'; }) + trips() + (SH.inbox ? SH.inbox.row() : '') + (a.length ? '<h3 class="kf-h">' + T('Mới nhất', 'Recent', '最近') + '</h3>' + a.slice(0, 10).map(row).join('') : '');
      else if (at === 'oth') b.innerHTML = l.map(row).join('') || none(T('Chưa có file', 'No files yet', 'ファイルはありません'));
      else {
        var p = l.filter(function (r) { return r.por; }); l = l.filter(function (r) { return !r.por; });
        b.innerHTML = (at === 'img' ? '<button class="kf-sub" data-a="por"><span>' + (p.slice(0, 3).map(function (r) { return '<img alt="" src="' + esc(r.thumb) + '">'; }).join('') || svg('pics')) + '</span><b>' + T('Ảnh chân dung', 'ID photos', '証明写真') + '</b><small>' + p.length + '</small>' + svg('go') + '</button>' : '') +
          (l.length ? '<div class="kf-g">' + l.map(function (r) { return '<button data-a="file" data-k="' + esc(r.k) + '" aria-label="' + esc(r.name) + '">' + pic(r) + '</button>'; }).join('') + '</div>' : none(at === 'img' ? T('Chưa có ảnh', 'No photos yet', '写真はまだありません') : T('Chưa có video', 'No videos yet', '動画はありません')));
      }
      b.scrollTop = y; var m = {}; a.forEach(function (r) { m[r.k] = r; }); fill(b, m);
    }).catch(function (e) { console.warn('files', e); });
  }
  function tap(e) {
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, k = (b.closest('[data-k]') || { dataset: {} }).dataset.k, r = k && now.filter(function (x) { return x.k === k; })[0];
    if (a === 'back') return at ? show('') : close();
    if (a === 'recv') { b.disabled = true; b.querySelector('small').textContent = T('Đang tải…', 'Downloading…', 'ダウンロード中…'); return SH.inbox.receive().catch(function () { SH.toast(T('Chưa kết nối được trạm nhận, thử lại sau', 'Can’t reach the inbox, try again later', '接続できません。後でもう一度お試しください'), 3000, true); notice(); }); }
    if (a === 'open') { if (SH.inbox) SH.inbox.seen(b.dataset.f); return b.dataset.f === 'pdf' ? SH.docs.openList() : show(b.dataset.f); }
    if (a === 'por') return SH.portraits.open();
    if (a === 'rc') return SH.receipts.open();
    if (a === 'inbox') return SH.inbox.open();
    if (a === 'add') return take({ img: 'image/*', vid: 'video/*' }[at] || '');
    if (a === 'album') return SH.docscan.fromAlbum(function () { });
    if (a === 'new') { close(); return SH.docscan.open(); }
    if (!r) return; if (a === 'share') return share(r).catch(gone);
    if (r.kind === 'pdf') return edit(r).catch(gone);
    if (r.por) return SH.portraits.open();
    sheet(r);
  }
  // File mở sẵn trước khi hiện bảng, để bấm Chia sẻ là iPhone mở được ngay
  function sheet(r) {
    file(r).then(function (f) {
      var l = acts(r, f), u = r.kind === 'oth' ? '' : URL.createObjectURL(f);
      var s = SH.sheet((r.kind === 'img' ? '<img class="lk-big" alt="" src="' + u + '">' : r.kind === 'vid' ? '<video class="lk-big" controls playsinline src="' + u + '"></video>' : '') + '<h2>' + esc(title(r)) + '</h2><p class="kf-q">' + sub(r) + (r.from ? '<br>' + T('Nhận từ ', 'From ', '送信元：') + esc(r.from) : '') + '</p><div class="lk-menu">' + l.map(function (x, i) { return '<button data-i="' + i + '"' + (x[0] === 'del' ? ' class="del"' : '') + '>' + SH.chat.ic(x[1]) + '<span>' + x[2] + '</span></button>'; }).join('') + '</div>', { onClose: function () { if (u) setTimeout(function () { URL.revokeObjectURL(u); }, 1000); } });
      s.querySelector('.lk-menu').onclick = function (e) { var b = e.target.closest('button'); if (b) { s.close(); l[+b.dataset.i][3](); } };
    }).catch(gone);
  }

  SH.files = { list: list, file: file, add: add, remove: remove, ask: ask, acts: acts, kindOf: kindOf, kname: kname, KINDS: KINDS, count: count, folders: folders, pic: pic, fill: fill, title: title, sub: sub, own: own, open: open, close: close, intake: intake };
})();
