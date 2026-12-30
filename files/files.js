/* MeishiDesk — Kho file: gom mọi file trong app về bốn thư mục PDF, Ảnh (có Ảnh chân dung), Video, File khác.
 * Không chép thêm bản thứ hai: PDF nằm ở SH.docs, ảnh chân dung ở SH.portraits, file nhận qua chat ở SH.link.
 * Chỉ file thêm thẳng vào kho mới nằm ở IndexedDB "sh-files" (v2):
 *   f {id, name, type, created, size, blob}   t {id, u}  ảnh nhỏ đã vẽ, đọc lại cho nhanh
 *   d thư mục tự tạo và chỗ để file (xem files/folders.js)
 * PDF nhận qua chat tự vào SH.docs để ký và sửa được. Mọi thay đổi phát sự kiện document 'sh:files'. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var SEEN = 'saleshub.files.seen';

  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('sh-files', 2);
      r.onupgradeneeded = function () { ['f', 't', 'd'].forEach(function (n) { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); }); };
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
  function changed(why) { document.dispatchEvent(new CustomEvent('sh:files', { detail: why === 'sync' ? 'sync' : '' })); }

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
      var out = r[0].map(function (d) { return { k: 'd:' + d.id, name: d.name + '.pdf', type: 'application/pdf', size: d.size, created: d.created, pages: d.pages, pin: d.pin, kind: 'pdf', thumb: d.thumbs && d.thumbs[0] || '', cloud: !!d.cloud, h: d.h || '' }; });
      r[1].forEach(function (p) { out.push({ k: 'p:' + p.id, name: (p.name || T('Ảnh chân dung', 'ID photo', '証明写真')) + '.jpg', type: 'image/jpeg', size: p.size, created: p.created, kind: 'img', por: true, thumb: p.thumb, cloud: !!p.cloud, h: p.hd || '' }); });
      (r[2] || []).forEach(function (f) { var o = { k: 'f:' + f.id, name: f.name, type: f.type, size: f.size, created: f.created, kind: kindOf(f.name, f.type), edited: !!f.edited, h: f.h || '' }; if (!(f.blob instanceof Blob)) { o.cloud = true; o.thumb = f.th || ''; } out.push(o); });
      return out.concat(r[3]).sort(function (a, b) { return b.created - a.created; });
    });
  }
  function id(r) { return r.k.slice(2); }
  function file(r) { // File để mở, gửi, tải về
    var p = r.k[0] === 'd' ? SH.docs.get(id(r)).then(function (d) { return d && d.bytes; }) : r.k[0] === 'p' ? SH.portraits.bytes(id(r)) :
      r.k[0] === 'm' ? SH.link.file(r.bid) : r.k[0] === 'n' ? SH.notes.blob(id(r)) : tx('f', 'readonly', function (s) { return s.get(id(r)); }).then(function (f) { return f && (f.blob instanceof Blob ? f.blob : fetch(f)); });
    return p.then(function (b) { if (!b) throw new Error('gone'); return new File([b], r.name, { type: r.type || 'application/octet-stream' }); });
  }
  function remove(r) {
    tx('t', 'readwrite', function (s) { s.delete(r.bid || r.k); }).catch(function () { });
    if (SH.folders) SH.folders.forget(r.k);
    if (r.k[0] === 'd') return SH.docs.remove(id(r)); if (r.k[0] === 'p') return SH.portraits.remove(id(r));
    if (r.k[0] === 'm') return SH.link.act('removeMsg', id(r)).then(changed);
    return tx('f', 'readwrite', function (s) { s.delete(id(r)); }).then(changed);
  }
  function add(fs, more) { // more: thông tin kèm theo, vd {edited: true} cho ảnh đã chỉnh.  PDF vào kho PDF để ký và sửa được, còn lại giữ nguyên file
    var last = '', keys = [];
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    return [].slice.call(fs).reduce(function (p, f) {
      return p.then(function () {
        if (isPdf(f)) return f.arrayBuffer().then(function (b) { return SH.docs.save({ name: f.name, bytes: new Uint8Array(b) }); }).then(function (i) { last = 'd:' + i; keys.push(last); });
        var r = { id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: f.name, type: f.type, created: Date.now(), size: f.size, blob: new Blob([f], { type: f.type }) }; if (more) Object.assign(r, more); last = 'f:' + r.id; keys.push(last);
        return tx('f', 'readwrite', function (s) { s.put(r); });
      });
    }, Promise.resolve()).then(function () { SH.files.lastAdded = keys; changed(); return last; });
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

  /* ---------- file chỉ có ở máy khác (đồng bộ kiểu OneDrive) ----------
   * Máy kia chỉ gửi tên, cỡ và ảnh nhỏ (th). Chạm vào mới tải file thật: nối thẳng nếu máy giữ file đang mở app,
   * không thì lấy bản tạm trên Google Drive (giữ 7 ngày). Không được thì báo mở MeishiDesk ở máy kia. */
  var getting = {};
  function holder(f) { return SH.link && SH.link.devices().filter(function (x) { return x.did === f.h; })[0] || null; }
  function holderName(f) { var d = holder(f); return d ? d.name : T('máy kia', 'your other device', '他の端末'); }
  function quiet() { document.querySelectorAll('.sh-toast').forEach(function (n) { n.remove(); }); }
  function fetch(f) { return pull('kf:' + f.id, f); }
  // key: 'kf:<id>' (Kho file), 'doc:<id>' (Tài liệu PDF), 'por:<id>' (Ảnh chân dung). f: {name, type, size, created, h, th}
  function pull(key, f) {
    if (getting[key]) return getting[key];
    var X = SH.link && SH.link._, done = false, t0 = Date.now(), tm, tick;
    var p = new Promise(function (res, rej) {
      function have() { return X ? X.blobGet(key).then(function (b) { return b instanceof Blob && b.size ? b : null; }) : Promise.resolve(null); }
      function finish(b) { if (done) return; done = true; clearTimeout(tm); clearInterval(tick); document.removeEventListener('sh:blob', on); delete getting[key]; quiet(); if (b) res(b); else rej(new Error('off')); }
      function on(e) { if (e.detail === key) have().then(function (b) { if (b) finish(b); }); }
      document.addEventListener('sh:blob', on);
      SH.toast(T('Đang tải về từ ' + holderName(f) + '…', 'Downloading from ' + holderName(f) + '…', holderName(f) + 'からダウンロード中…'), 60000);
      function viaDrive() { return SH.link && SH.link.driveGet ? SH.link.driveGet(key, f.type).then(function (b) { if (b) finish(b); return !!b; }, function () { return false; }) : Promise.resolve(false); }
      (SH.link ? SH.link.act('want', key).catch(function () { return false; }) : Promise.resolve(false)).then(function (up) {
        if (done) return;
        if (!up) return viaDrive().then(function (ok) { if (!ok) finish(null); });
        // Đang nối thẳng: chờ file về; 25 giây không thấy chạy thì thử Drive
        tick = setInterval(function () { var pr = ((SH.link.state() || {}).prog || {})[key]; if (pr) t0 = Date.now(); else if (Date.now() - t0 > 25000) { clearInterval(tick); viaDrive().then(function (ok) { if (!ok) finish(null); }); } }, 1000);
        tm = setTimeout(function () { finish(null); }, 10 * 60000);
      });
    }).then(function (b) { changed(); return b; }, function (e) { offSheet(f); throw e; });
    return getting[key] = p;
  }
  // Mẫu đã duyệt (27/12): ảnh nhỏ, tên, giờ và cỡ, máy đang giữ file, lý do chưa tải được
  function offSheet(f) {
    quiet();
    var old = Date.now() - f.created > 7 * 864e5, d = holder(f), nm = esc(holderName(f)), r = { k: 'x:' + f.id, name: f.name, type: f.type, size: f.size, created: f.created, kind: kindOf(f.name, f.type), thumb: f.th || '', cloud: true, h: f.h }, map = {};
    map[r.k] = r;
    var s = SH.sheet('<div class="kf-off"><span class="kf-offp">' + pic(r, true) + '</span><h2>' + esc(r.name) + '</h2><p class="kf-q">' + sub(r) + '<br>' + devIc(d) + T('Chỉ có trên ' + nm, 'Only on ' + nm, nm + 'にのみあります') + '</p>' +
      '<div class="kf-why"><i>i</i><span><b>' + (old ? T('File đã quá 7 ngày nên không tải tự động được', 'This file is over 7 days old, so it can’t download by itself', '7日を過ぎたため自動でダウンロードできません') : T('Chưa tải được file này', 'This file couldn’t be downloaded yet', 'まだダウンロードできません')) + '</b>' +
      T('Bật MeishiDesk trên ' + nm + ' để tải về.', 'Open MeishiDesk on ' + nm + ' to download it.', nm + 'でMeishiDeskを開くとダウンロードできます。') + '</span></div>' +
      '<button class="btnp btn3d" data-close>' + T('Đã hiểu', 'Got it', '了解') + '</button></div>');
    fill(s, map);
  }
  var PCI = '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="11" rx="1.6"/><path d="M9 19.5h6M12 15.5v4"/></svg>', PHI = '<svg viewBox="0 0 24 24"><rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M11 18h2"/></svg>';
  function devIc(d) { return '<span class="kf-dv">' + (d && d.k === 'phone' ? PHI : PCI) + '</span>'; }
  // Dấu nhỏ góc ảnh: tích xanh = đã có ở máy này, hình máy = chỉ có ở máy kia (chạm để tải). Chỉ hiện khi đã ghép máy khác.
  function mark(r, no) {
    if (no || !SH.link || !SH.link.own().length || !/^[fdp]:/.test(r.k)) return '';
    return r.cloud ? '<i class="kf-st off">' + devIc(holder(r)) + '</i>' : '<i class="kf-st ok"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></i>';
  }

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
    if (r.thumb || r.cloud) return Promise.resolve(r.thumb || ''); var key = r.bid || r.k; if (key in mem) return Promise.resolve(mem[key]);
    if (r.kind === 'oth') return Promise.resolve('');
    if (r.kind === 'pdf') return file(r).then(function (f) { return f.arrayBuffer(); }).then(function (b) { return SH.pdfEditor.thumbs(new Uint8Array(b), 1); }).then(function (l) { return mem[key] = l[0] || ''; }, function () { return mem[key] = ''; });
    // Vẽ lần lượt từng file: mở nhiều ảnh lớn cùng lúc làm iPhone hết bộ nhớ
    return line = line.then(function () { return tx('t', 'readonly', function (s) { return s.get(key); }); }).then(function (t) {
      if (t) return t.u;
      return file(r).then(function (f) { return r.kind === 'vid' ? videoShot(f) : createImageBitmap(f).then(function (b) { var u = shrink(b, b.width, b.height); b.close(); return u; }); })
        .then(function (u) { if (u) tx('t', 'readwrite', function (s) { s.put({ id: key, u: u }); }).catch(function () { }); return u; });
    }).catch(function () { return ''; }).then(function (u) { return mem[key] = u; });
  }
  function fill(root, map) { root.querySelectorAll('[data-kt]').forEach(function (e) { var r = map[e.dataset.kt]; if (r) thumb(r).then(function (u) { if (u) { var m = e.querySelector('.kf-st'); e.innerHTML = '<img alt="" src="' + esc(u) + '">'; if (m) e.appendChild(m); } }); }); }

  /* ---------- hình của từng loại ---------- */
  var COL = { xls: '#1F7A4D', xlsx: '#1F7A4D', csv: '#1F7A4D', doc: '#245FA8', docx: '#245FA8', ppt: '#C2542A', pptx: '#C2542A', zip: '#6B5B95', rar: '#6B5B95', '7z': '#6B5B95', dwg: '#5A6678', dxf: '#5A6678', mp3: '#A03A6B', m4a: '#A03A6B', pdf: '#C9261C', cardcal: '#2369A5', memo: '#B7791F' };
  function badge(r) { var x = extOf(r.name), o = own(r), s = o === 'card' ? T('Danh bạ', 'Contacts', '連絡先') : o === 'trip' ? T('Lịch', 'Trip', '行程') : o === 'memo' ? T('Ghi chú', 'Note', 'メモ') : { docx: 'DOC', xlsx: 'XLS', pptx: 'PPT' }[x] || x.toUpperCase().slice(0, 4) || 'FILE'; return '<span class="kf-x' + (o ? ' o' : '') + '" style="--c:' + (o === 'trip' ? '#2369A5' : COL[x] || '#5A6678') + '"><b>' + s + '</b></span>'; }
  function pic(r, no) { var m = mark(r, no); return r.kind === 'oth' ? badge(r).replace(/<\/span>$/, m + '</span>') : '<span class="kf-p ' + r.kind + (r.cloud ? ' cloud' : '') + '" data-kt="' + esc(r.k) + '">' + (r.kind === 'pdf' ? badge(r) : '') + m + '</span>'; }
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
      return '<button class="kf-f ' + k + (on === k ? ' on' : '') + '" ' + attr(k) + '><span class="kf-o"><i class="bk"></i><span class="pk">' + l.map(pic).join('') + '</span><i class="ft"></i></span><b>' + kname(k) + '</b><small>' + count(a, k) + '</small></button>';
    }).join('') + '</div>';
  }

  /* ---------- việc làm được với từng file: [mã, biểu tượng, chữ, việc] ---------- */
  function send(r) { return file(r).then(function (f) { if (r.n) f.items = r.n; SH.chat.sendTo([f]); }); }
  function share(r, f) { return f ? SH.chat.save(f, r.name) : file(r).then(function (x) { return SH.chat.save(x, r.name); }); }
  function edit(r, tab) { return SH.docs.get(id(r)).then(function (d) { return SH.pdfEditor.open({ id: d.id, name: d.name, bytes: d.bytes, tab: tab || 'view' }); }); }
  function img(r) { return file(r).then(function (f) { return new Promise(function (res, rej) { var i = new Image(), u = URL.createObjectURL(f); i.onload = function () { res(i); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }; i.onerror = rej; i.src = u; }); }); }
  function acts(r, f, ctx) {
    var o = own(r), a = [], touch = matchMedia('(pointer:coarse)').matches;
    if (o === 'card') a.push(['use', 'card', T('Thêm vào Danh bạ', 'Add to Contacts', '連絡先に追加'), function () { file(r).then(function (x) { SH.contacts.importFile(x); }); }]);
    if (o === 'trip') a.push(['use', 'plane', T('Thêm vào Công tác', 'Add to Trips', '出張に追加'), function () { file(r).then(function (x) { SH.files.close(); SH.show('trips'); SH.trips.importFile(x); }); }]);
    if (o === 'memo') a.push(['use', 'note', T('Thêm vào Ghi chú', 'Add to Notes', 'メモに追加'), function () { file(r).then(function (x) { SH.files.close(); SH.notes.importFile(x); }); }]);
    if (r.kind === 'oth' && !o && SH.view.can(r.name)) a.push(['view', 'eye', T('Mở xem', 'Open', '開く'), function () { file(r).then(SH.view.open).catch(gone); }]);
    if (r.kind === 'pdf') a.push(['edit', 'pen', T('Chỉnh sửa', 'Edit', '編集'), function () { edit(r); }], ['sign', 'sign', T('Gắn chữ ký', 'Add signature', '署名の追加'), function () { edit(r, 'sign'); }]);
    if (r.kind === 'img') a.push(['edit', 'pen', T('Chỉnh sửa ảnh', 'Edit photo', '写真の編集'), function () { img(r).then(function (i) { SH.portrait.editPhoto(i, { name: r.name }); }); }]);
    if (r.kind === 'img') a.push(['pdf', 'doc', T('Tạo PDF', 'Create PDF', 'PDFの作成'), function () { file(r).then(function (x) { SH.docscan.fromFiles([x]); }); }]);
    if (r.kind === 'img' && !r.por) a.push(['por', 'por', T('Tạo ảnh chân dung', 'Create ID photo', '証明写真の作成'), function () { img(r).then(function (i) { SH.portrait.preload(); SH.portrait.prep(i); }); }], ['scan', 'card', T('Đọc danh thiếp', 'Read business card', '名刺の読み取り'), function () { file(r).then(function (x) { SH.scan.fromFiles([x]); }); }]);
    a.push(['chat', 'chat', T('Gửi qua chat', 'Send in chat', 'チャットで送信'), function () { send(r); }]);
    a.push(['save', 'save', touch ? T('Lưu hoặc chia sẻ', 'Save or share', '保存・共有') : T('Tải về máy', 'Download', 'ダウンロード'), function () { share(r, f); }]);
    if (r.k[0] === 'd') a.push(['pin', 'pin', r.pin ? T('Bỏ ghim', 'Unpin', '固定解除') : T('Ghim', 'Pin', '固定'), function () { SH.docs.pin(id(r), !r.pin); }]);
    a.push(['del', 'bin', T('Xóa', 'Delete', '削除'), function () { if (ctx && SH.folders) SH.folders.delOne(r, ctx); else ask(r); }]);
    return a;
  }
  function ask(r, done) {
    var s = SH.sheet('<h2>' + T('Xóa file này?', 'Delete this file?', 'このファイルを削除しますか？') + '</h2><p class="kf-q">' + esc(title(r)) + '</p><div class="dc-two"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); remove(r).then(done || function () { }); };
  }
  function gone() { SH.toast(T('Không mở được file này', 'Couldn’t open this file', 'ファイルを開けません')); }

  /* ---------- cho link/link.js: danh sách file ở kho riêng, đi giữa các máy của mình (nhóm 'k') ----------
   * Mỗi mục: tên, loại, cỡ, giờ, máy đang giữ (h) và ảnh nhỏ (th, ~160px). File gốc chỉ đi khi máy kia chạm mở (mã 'kf:'). */
  var META = ['name', 'type', 'size', 'created', 'edited', 'h', 'th'], thBad = {};
  function meta(f) { var o = { id: f.id }; META.forEach(function (k) { if (f[k] !== undefined && f[k] !== '') o[k] = f[k]; }); return o; }
  function small(src, w, h) { var k = Math.min(1, 160 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .6); }
  function makeTh(f) {
    var k = kindOf(f.name, f.type);
    if (k === 'img') return createImageBitmap(f.blob).then(function (b) { var u = small(b, b.width, b.height); b.close(); return u; });
    if (k === 'vid') return videoShot(f.blob).then(function (u) { return u ? new Promise(function (res) { var i = new Image(); i.onload = function () { res(small(i, i.naturalWidth, i.naturalHeight)); }; i.onerror = function () { res(''); }; i.src = u; }) : ''; });
    return Promise.resolve('');
  }
  var SYNC = {
    // me: mã máy này. File cũ chưa ghi máy giữ thì ghi là máy này; ảnh nhỏ vẽ lần lượt một lần rồi cất vào bản ghi
    recs: function (me) {
      return tx('f', 'readonly', function (s) { return s.getAll(); }).then(function (a) {
        a = a || []; var fix = a.filter(function (f) { return f.blob instanceof Blob && (!f.h || !f.th && !thBad[f.id] && /img|vid/.test(kindOf(f.name, f.type))); });
        return fix.reduce(function (p, f) {
          return p.then(function () { if (!f.h) f.h = me; return f.th || !/img|vid/.test(kindOf(f.name, f.type)) ? '' : makeTh(f).catch(function () { return ''; }); })
            .then(function (u) { if (u) f.th = u; else if (!f.th) thBad[f.id] = 1; return tx('f', 'readwrite', function (s) { s.put(f); }); });
        }, Promise.resolve()).then(function () { return a.map(meta); });
      });
    },
    put: function (m) { // giữ file gốc nếu máy này đã có
      return tx('f', 'readwrite', function (s) { var q = s.get(m.id); q.onsuccess = function () { var o = Object.assign({}, q.result && q.result.blob instanceof Blob ? { blob: q.result.blob } : {}, m); s.put(o); }; }).then(function () { changed('sync'); });
    },
    drop: function (id) { if (SH.folders) SH.folders.forget('f:' + id); tx('t', 'readwrite', function (s) { s.delete('f:' + id); }).catch(function () { }); return tx('f', 'readwrite', function (s) { s.delete(id); }).then(function () { changed('sync'); }); },
    blob: function (id) { return tx('f', 'readonly', function (s) { return s.get(id); }).then(function (f) { return f && f.blob instanceof Blob ? f.blob : null; }); },
    putBlob: function (id, b) { return tx('f', 'readwrite', function (s) { var q = s.get(id); q.onsuccess = function () { if (q.result) { q.result.blob = b; s.put(q.result); } }; }); }
  };

  // Khôi phục từ gói sao lưu: bản ghi file và file gốc (ghi đè cùng khóa)
  function restoreAll(recs, blobs) {
    return tx('f', 'readwrite', function (s) {
      recs.forEach(function (r) { s.put(r); });
      blobs.forEach(function (x) { var r = recs.filter(function (q) { return q.id === x.id; })[0]; s.put(Object.assign({ id: x.id, name: x.id, type: x.blob.type, created: Date.now(), size: x.blob.size }, r || {}, { blob: x.blob })); });
    }).then(function () { changed(); });
  }
  SH.files = { sync: SYNC, fetch: fetch, pull: pull, mark: mark, restoreAll: restoreAll, tx: tx, gone: gone, changed: changed, remove: remove, list: list, file: file, add: add, ask: ask, acts: acts, kindOf: kindOf, kname: kname, KINDS: KINDS, count: count, folders: folders, pic: pic, fill: fill, title: title, sub: sub, own: own, intake: intake, close: function () { }, open: function () { }, extOf: extOf, mb: mb, lastAdded: [] };
})();
