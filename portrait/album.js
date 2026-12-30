/* MeishiDesk — thư mục Ảnh chân dung (trong Chỉnh ảnh và Kho ảnh): mọi ảnh đã bấm Lưu ảnh ở phần chân dung.
 * IndexedDB "sh-portraits" (v1), chỉ nằm trên máy, không tự xóa ảnh cũ:
 *   p {id, oid, name, created, spec, w, h, size, thumb, set}  thông tin + ảnh nhỏ (đọc nhanh cho lưới)
 *   b {id, bytes}  ảnh đã lưu (JPEG)     o {id, bytes}  ảnh gốc để Chỉnh lại; nhiều ảnh có thể chung một ảnh gốc
 * Mọi thay đổi phát sự kiện document 'sh:portraits'. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var DB = 'sh-portraits', ST = ['p', 'b', 'o'];
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var esc = function (s) { return SH.esc(s); };

  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { ST.forEach(function (s) { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(ST, mode), out = fn(t.objectStore('p'), t.objectStore('b'), t.objectStore('o'));
        t.oncomplete = function () { d.close(); res(out && out.result); };
        t.onerror = t.onabort = function () { d.close(); rej(t.error); };
      });
    });
  }
  function changed(why) { document.dispatchEvent(new CustomEvent('sh:portraits', { detail: why === 'sync' ? 'sync' : '' })); }
  function get(id) { return tx('readonly', function (p) { return p.get(id); }); }
  function bytes(id) { return tx('readonly', function (p, b) { return b.get(id); }).then(function (r) { return r ? r.bytes : get(id).then(pullIt); }); }
  // Ảnh chỉ có ở máy khác của mình (đồng bộ kiểu ảnh nhỏ): tải khi mở. hd = máy giữ ảnh (h là chiều cao ảnh)
  function pullIt(r) {
    if (!r || !SH.files || !SH.files.pull) return null;
    return SH.files.pull('por:' + r.id, { id: r.id, name: (r.name || 'ID photo') + '.jpg', type: 'image/jpeg', size: r.size, created: r.created, h: r.hd, th: r.thumb })
      .then(function () { return tx('readonly', function (p, b) { return b.get(r.id); }); }).then(function (x) { return x ? x.bytes : null; });
  }
  function ab(x) { return x instanceof Blob ? x.arrayBuffer() : Promise.resolve(x); }
  var A = SH.portraits = {
    list: function () { var ks; return tx('readonly', function (p, b) { var q = b.getAllKeys(); q.onsuccess = function () { ks = q.result; }; return p.getAll(); }).then(function (a) { var have = {}; (ks || []).forEach(function (k) { have[k] = 1; }); return (a || []).map(function (r) { if (!have[r.id]) r.cloud = true; return r; }).sort(function (x, y) { return y.created - x.created; }); }); },
    // Cho link/link.js (nhóm 'r'): thông tin + ảnh nhỏ đi giữa các máy của mình, ảnh thật ('por:') chỉ tải khi mở. Ảnh gốc để Chỉnh lại không đi theo.
    sync: {
      recs: function (me) {
        var ks; return tx('readonly', function (p, b) { var q = b.getAllKeys(); q.onsuccess = function () { ks = q.result; }; return p.getAll(); }).then(function (a) {
          a = a || []; var fix = a.filter(function (r) { return !r.hd && (ks || []).indexOf(r.id) >= 0; }); fix.forEach(function (r) { r.hd = me; });
          return (fix.length ? tx('readwrite', function (p) { fix.forEach(function (r) { p.put(r); }); }) : Promise.resolve()).then(function () { return a.map(function (r) { var o = JSON.parse(JSON.stringify(r)); delete o.cloud; return o; }); });
        });
      },
      put: function (r) { return tx('readwrite', function (p) { p.put(r); }).then(function () { changed('sync'); }); },
      drop: function (id) { return tx('readwrite', function (p, b) { p.delete(id); b.delete(id); }).then(function () { changed('sync'); }); },
      blob: function (id) { return tx('readonly', function (p, b) { return b.get(id); }).then(function (x) { return x && x.bytes ? new Blob([x.bytes], { type: 'image/jpeg' }) : null; }); },
      putBlob: function (id, bl) { return ab(bl).then(function (u) { return tx('readwrite', function (p, b) { b.put({ id: id, bytes: u }); }); }).then(function () { changed('sync'); }); }
    },
    count: function () { return tx('readonly', function (p) { return p.count(); }); },
    get: get, bytes: bytes,
    original: function (oid) { return tx('readonly', function (p, b, o) { return o.get(oid); }).then(function (r) { return r ? r.bytes : null; }); },
    // r = thông tin, photo = ArrayBuffer, orig = ArrayBuffer | null (đã lưu trước đó). Cùng id thì thay ảnh, giữ tên đã đặt.
    save: function (r, photo, orig) {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
      return get(r.id).then(function (old) {
        if (old && old.name) r.name = old.name;
        return tx('readwrite', function (p, b, o) { p.put(r); b.put({ id: r.id, bytes: photo }); if (orig) o.put({ id: r.oid, bytes: orig }); });
      }).then(changed);
    },
    rename: function (id, name) { return get(id).then(function (r) { if (!r || r.name === name) return; r.name = name; return tx('readwrite', function (p) { p.put(r); }).then(changed); }); },
    remove: function (id) {
      return tx('readwrite', function (p, b, o) {
        var q = p.getAll();
        q.onsuccess = function () {
          var me = q.result.filter(function (r) { return r.id === id; })[0]; p.delete(id); b.delete(id);
          if (me && !q.result.some(function (r) { return r.id !== id && r.oid === me.oid; })) o.delete(me.oid);
        };
      }).then(changed);
    },
    open: open, view: function (id) { if (!ov) q = ''; view(id); }, size: size
  };

  /* ---------- giao diện ---------- */
  var IC = {
    img: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/>',
    back: '<path d="m15 5-7 7 7 7"/>', find: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    cam: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.700"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function day(t) { var d = new Date(t); return SH.dm(d, true); }
  function hm(t) { var d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function size(id) { var s = SH.portrait.SPECS.filter(function (x) { return x.id === id; })[0]; return s ? s.l : ''; }
  function mb(n) { return (n / 1048576).toFixed(1).replace('.', SH.lang() === 'vi' ? ',' : '.') + ' MB'; }
  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function match(r, q) { q = plain(q).trim(); return !q || plain([r.name, size(r.spec), day(r.created)].join(' ')).indexOf(q) >= 0; }
  function fail(e) { if (window.console) console.warn(e); SH.toast(T('Không mở được ảnh, thử lại', 'Couldn’t open the photo, try again', '写真を開けません。もう一度お試しください')); }

  var ov = null, vw = null, q = '';
  function close() { shut(); if (ov) { ov.remove(); ov = null; document.removeEventListener('sh:portraits', draw); } }
  function open() {
    close(); q = '';
    ov = document.createElement('div'); ov.className = 'sc-ov dc-list pa-ov';
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b>' + T('Ảnh chân dung', 'ID photos', '証明写真') + '</b><span></span></div>' +
      '<div class="sc-bd"><label class="pa-find" hidden>' + svg('find') + '<input type="search" placeholder="' + T('Tên, cỡ ảnh, ngày', 'Name, size, date', '名前・サイズ・日付') + '"></label><div class="pa-grid"></div></div>' +
      '<div class="sc-ft pa-ft"><button class="btnp btn3d" data-a="new">' + svg('cam') + T('Ảnh chân dung mới', 'New ID photo', '新規証明写真') + '</button></div>';
    document.body.appendChild(ov);
    ov.querySelector('.sc-x').onclick = close;
    ov.querySelector('[data-a=new]').onclick = function () { SH.portrait.open({ home: true }); };
    ov.querySelector('input').oninput = function () { q = this.value; draw(); };
    ov.querySelector('.pa-grid').onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) view(b.getAttribute('data-id')); };
    document.addEventListener('sh:portraits', draw);
    draw();
  }
  function draw() {
    if (!ov) return;
    A.list().then(function (a) {
      if (!ov) return;
      var f = a.filter(function (r) { return match(r, q); });
      ov.querySelector('.pa-find').hidden = !a.length;
      ov.querySelector('.pa-grid').innerHTML = f.map(function (r) {
        return '<button data-id="' + esc(r.id) + '"><i><img alt="" src="' + esc(r.thumb) + '"></i><b>' + esc(r.name || size(r.spec)) + '</b><small>' + (r.name ? esc(size(r.spec)) + ' · ' + day(r.created).slice(0, 5) : day(r.created)) + '</small></button>';
      }).join('') || '<div class="empty"><b>' + (a.length ? T('Không tìm thấy ảnh', 'No matching photos', '見つかりません') : T('Chưa có ảnh', 'No photos yet', '写真はまだありません')) + '</b></div>';
    }).catch(fail);
  }

  /* Xem lớn: vuốt ngang giữa các ảnh đang lọc; chỉ nạp ảnh đang xem và hai ảnh bên cạnh */
  function shut() { if (!vw) return; vw.flush(); Object.keys(vw.url).forEach(function (k) { URL.revokeObjectURL(vw.url[k]); }); vw.el.remove(); vw = null; }
  function view(id) {
    A.list().then(function (all) {
      var a = all.filter(function (r) { return match(r, q); }), at = a.map(function (r) { return r.id; }).indexOf(id); if (at < 0) return;
      shut();
      var e = document.createElement('div'), me = vw = { el: e, url: {}, file: {}, flush: flush }; e.className = 'sc-ov dc-ov pt-ov pt-ed pa-v';
      e.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b></b><span></span></div>' +
        '<div class="pt-stage pa-st">' + a.map(function (r) { return '<div><img alt="" src="' + esc(r.thumb) + '"></div>'; }).join('') + '</div>' +
        '<div class="pt-bot"><input class="sh-in pa-nm" maxlength="60" placeholder="' + T('Đặt tên ảnh', 'Name this photo', '写真名の設定') + '"><p class="pt-inf"></p>' +
        '<div class="pa-bt"><button class="pa-sq" data-a="del" aria-label="' + T('Xóa', 'Delete', '削除') + '">' + svg('del') + '</button><button class="pa-sq pa-ed" data-a="edit">' + svg('edit') + T('Chỉnh lại', 'Edit', '再編集') + '</button>' +
        '<button class="btn3d pt-go" data-a="share">' + svg('share') + T('Chia sẻ', 'Share', '共有') + '</button></div></div>';
      document.body.appendChild(e);
      var st = e.querySelector('.pa-st'), nm = e.querySelector('.pa-nm');
      function flush() { var r = a[at], v = nm.value.trim(); if (r && v !== (r.name || '')) { r.name = v; A.rename(r.id, v).catch(fail); } }
      function load(i) {
        var r = a[i]; if (!r || me.url[r.id] !== undefined || r.cloud && i !== at) return; me.url[r.id] = ''; // ảnh còn ở máy kia: chỉ tải ảnh đang xem
        bytes(r.id).then(function (b) {
          if (vw !== me || !b) { if (vw === me) delete me.url[r.id]; return; } r.cloud = false;
          me.file[r.id] = new File([b], (r.name || T('anh-chan-dung', 'id-photo', '証明写真')).replace(/[\\/:*?"<>|]+/g, ' ') + '-' + day(r.created).replace(/\//g, '-') + '.jpg', { type: 'image/jpeg' });
          st.children[i].firstChild.src = me.url[r.id] = URL.createObjectURL(me.file[r.id]);
        }).catch(function (x) { delete me.url[r.id]; if (!x || x.message !== 'off') fail(x); });
      }
      function drop(i) { var r = a[i]; if (r && me.url[r.id]) { st.children[i].firstChild.src = r.thumb; URL.revokeObjectURL(me.url[r.id]); delete me.url[r.id]; delete me.file[r.id]; } }
      function show() {
        var r = a[at]; e.querySelector('.sc-hd b').textContent = (at + 1) + ' / ' + a.length; nm.value = r.name || '';
        e.querySelector('.pt-inf').textContent = [size(r.spec), day(r.created) + ' ' + hm(r.created), r.w + ' × ' + r.h + ' px', mb(r.size)].join(' · ');
        a.forEach(function (x, i) { if (Math.abs(i - at) > 1) drop(i); }); load(at); load(at + 1); load(at - 1);
      }
      function place() { st.scrollLeft = at * st.clientWidth; }
      var W = st.clientWidth;
      place(); show();
      st.onscroll = function () { if (st.clientWidth !== W) return; var i = Math.max(0, Math.min(a.length - 1, Math.round(st.scrollLeft / W))); if (i !== at) { flush(); at = i; show(); } };
      if (window.ResizeObserver) new ResizeObserver(function () { if (vw === me && st.clientWidth !== W) { place(); W = st.clientWidth; } }).observe(st);   // xoay máy: giữ nguyên ảnh đang xem
      nm.onchange = flush; nm.onkeydown = function (k) { if (k.key === 'Enter') nm.blur(); };
      e.querySelector('.sc-x').onclick = shut;
      e.querySelector('[data-a=share]').onclick = function () {
        var f = me.file[a[at].id]; if (!f) return;
        if (!(navigator.canShare && navigator.canShare({ files: [f] }))) return SH.chat.save(f, f.name);
        navigator.share({ files: [f] }).catch(function () { });
      };
      e.querySelector('[data-a=edit]').onclick = function () {
        flush(); var r = a[at];
        A.original(r.oid).then(function (b) {
          if (!b) throw new Error('no original');
          var u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })), i = new Image(); i.src = u;
          return i.decode().then(function () { shut(); SH.portrait.reopen(i, r); setTimeout(function () { URL.revokeObjectURL(u); }, 0); });
        }).catch(fail);
      };
      e.querySelector('[data-a=del]').onclick = function () {
        var r = a[at], s = SH.sheet('<h2>' + T('Xóa ảnh này?', 'Delete this photo?', 'この写真を削除しますか？') + '</h2><div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xóa', 'Delete', '削除') + '</button></div>');
        s.querySelector('[data-a=ok]').onclick = function () {
          s.close(); nm.value = r.name || '';
          A.remove(r.id).then(function () { var n = a[at + 1] || a[at - 1]; if (n) view(n.id); else shut(); }).catch(fail);
        };
      };
    }).catch(fail);
  }
})();
