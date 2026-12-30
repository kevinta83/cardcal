/* MeishiDesk — Kho file: thư mục tự tạo, chỗ để file, Sao chép / Cắt / Dán / Xóa (dùng chung điện thoại và máy tính).
 * Ba kho theo loại: Kho PDF ('k:pdf'), Kho ảnh ('k:img'), Kho file khác ('k:oth', có Video). Thư mục mặc định: 'dfl:por' (Ảnh chân dung, trong Kho ảnh)
 * và 'dfl:vid' (Video, trong Kho file khác). Thư mục của tôi bắt đầu từ '' (màn chính).
 * Dữ liệu nằm ở IndexedDB sh-files, store d:
 *   g {id, t:'g', name, parent, created}       thư mục; parent là '', 'k:xxx' hoặc mã thư mục khác
 *   p {id:'p|parent|key', t:'p', parent, key}  file key (mã trong SH.files.list, vd 'd:abc') nằm trong thư mục parent
 *   h {id:'h|key', t:'h', key}                 file đã bị xóa khỏi kho nhưng còn nằm trong thư mục của tôi
 * Quy tắc (Kevin 27/12):
 *  - Thư mục trong kho chỉ để sắp xếp trong cùng loại: file chuyển hẳn vào đó, vẫn thuộc kho.
 *  - Thư mục của tôi gom file hỗn hợp: file nằm cả ở đó và ở kho theo loại (không tốn thêm dung lượng).
 *  - Xóa một chỗ thì chỗ kia còn; file chỉ mất hẳn khi không còn chỗ nào giữ nó.
 *  - Sao chép tạo bản thứ hai thật, thêm "- Copy" vào tên nếu trùng. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var KHO = ['pdf', 'img', 'oth'];
  var DEF = { 'dfl:por': { kho: 'img', glyph: 'por' }, 'dfl:vid': { kho: 'oth', glyph: 'vid' } };
  var VIEW = 'saleshub.files.view';
  var C = null, loading = null, idxc = null;

  function F() { return SH.files; }
  function kname(k) { return { pdf: T('Kho PDF', 'PDF store', 'PDF'), img: T('Kho ảnh', 'Photo store', '写真'), oth: T('Kho file khác', 'Other files', 'その他') }[k]; }
  function dname(id) { return id === 'dfl:por' ? T('Ảnh chân dung', 'ID photos', '証明写真') : T('Video', 'Videos', '動画'); }
  function khoOf(r) { return r.kind === 'pdf' ? 'pdf' : r.kind === 'img' ? 'img' : 'oth'; }

  /* ---------- nạp và lưu ---------- */
  function load() {
    if (C) return Promise.resolve(C);
    return loading || (loading = F().tx('d', 'readonly', function (s) { return s.getAll(); }).then(function (a) {
      var c = { g: {}, p: {}, h: {} };
      (a || []).forEach(function (r) { if (r.t === 'g') c.g[r.id] = r; else if (r.t === 'p') c.p[r.id] = r; else if (r.t === 'h') c.h[r.key] = r; });
      C = c; loading = null; return c;
    }, function () { loading = null; C = { g: {}, p: {}, h: {} }; return C; }));
  }
  function apply(ops) {
    ops.forEach(function (o) {
      if (o.put) { var r = o.put; if (r.t === 'g') C.g[r.id] = r; else if (r.t === 'p') C.p[r.id] = r; else if (r.t === 'h') C.h[r.key] = r; }
      else { var id = o.del; if (id.indexOf('p|') === 0) delete C.p[id]; else if (id.indexOf('h|') === 0) delete C.h[id.slice(2)]; else delete C.g[id]; }
    });
    idxc = null;
  }
  function save(ops) {
    if (!ops.length) return Promise.resolve();
    apply(ops);
    return F().tx('d', 'readwrite', function (s) { ops.forEach(function (o) { if (o.put) s.put(o.put); else s.delete(o.del); }); }).then(function () { F().changed(); });
  }
  function idx() {
    if (idxc) return idxc;
    var by = {}, par = {};
    Object.keys(C.p).forEach(function (i) { var p = C.p[i]; (by[p.key] = by[p.key] || []).push(p); (par[p.parent] = par[p.parent] || []).push(p.key); });
    return idxc = { by: by, par: par };
  }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pid(parent, key) { return 'p|' + parent + '|' + key; }
  function put(parent, key) { return { put: { id: pid(parent, key), t: 'p', parent: parent, key: key } }; }
  function del(parent, key) { return { del: pid(parent, key) }; }

  /* ---------- chỗ nào thuộc phần nào ---------- */
  function isDef(id) { return !!DEF[id]; }
  function isKho(id) { return /^k:/.test(id || ''); }
  function top(parent) { // gốc của một chỗ: '' | 'k:xxx' | 'dfl:xxx'
    var n = 0; while (parent && !isKho(parent) && !DEF[parent] && n++ < 40) { var g = C.g[parent]; if (!g) return null; parent = g.parent; }
    return parent;
  }
  function scope(parent) { var t = top(parent || ''); return t === null ? null : t === '' ? 'my' : DEF[t] ? DEF[t].kho : t.slice(2); }
  function isMy(parent) { return scope(parent) === 'my'; }
  function up(id) {
    if (!id) return ''; if (DEF[id]) return 'k:' + DEF[id].kho; if (isKho(id)) return ''; var g = C.g[id]; return g ? g.parent : '';
  }
  function exists(id) { return !id || isKho(id) || !!DEF[id] || !!C.g[id]; }
  function path(id) { var out = []; while (id) { out.unshift({ id: id, name: nameOf(id) }); id = up(id); } return out; }
  function nameOf(id) { return !id ? T('Kho file', 'Files', 'ファイル') : isKho(id) ? kname(id.slice(2)) : DEF[id] ? dname(id) : C.g[id] ? C.g[id].name : ''; }
  function canHold(dst, r) {
    var s = scope(dst); if (s === 'my') return true; if (s === null) return false;
    if (dst === 'dfl:por') return !!r.por; if (dst === 'dfl:vid') return r.kind === 'vid';
    return khoOf(r) === s && !r.por;
  }
  function khoPlaces(key) { return (idx().by[key] || []).filter(function (p) { return !isMy(p.parent); }); }
  function myPlaces(key) { return (idx().by[key] || []).filter(function (p) { return isMy(p.parent); }); }

  /* ---------- đọc ---------- */
  function subs(parent) {
    var out = [];
    if (isKho(parent)) Object.keys(DEF).forEach(function (id) { if ('k:' + DEF[id].kho === parent) out.push({ id: id, name: dname(id), def: true, glyph: DEF[id].glyph, kho: DEF[id].kho }); });
    if (DEF[parent]) return out;
    Object.keys(C.g).map(function (i) { return C.g[i]; }).filter(function (g) { return g.parent === (parent || ''); }).sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); }).forEach(function (g) { out.push({ id: g.id, name: g.name, kho: isMy(g.id) ? '' : scope(g.id) }); });
    return out;
  }
  function files(parent, all) {
    if (!parent) return [];
    if (isKho(parent)) {
      var x = parent.slice(2);
      return all.filter(function (r) { return khoOf(r) === x && !r.por && !(x === 'oth' && r.kind === 'vid') && !C.h[r.k] && !khoPlaces(r.k).length; });
    }
    if (DEF[parent]) return all.filter(function (r) { return (parent === 'dfl:por' ? r.por : r.kind === 'vid') && !C.h[r.k] && !khoPlaces(r.k).length; });
    var map = {}; all.forEach(function (r) { map[r.k] = r; });
    return (idx().par[parent] || []).map(function (k) { return map[k]; }).filter(Boolean);
  }
  function total(parent, all) { // đếm cả thư mục con
    var n = files(parent, all).length;
    if (!DEF[parent]) subs(parent).forEach(function (s) { if (!s.def) n += total(s.id, all); });
    return n;
  }
  function khoCount(x, all) { return all.filter(function (r) { return khoOf(r) === x && !C.h[r.k]; }).length; }
  function mix(a, b) { return a.concat(b); }
  function view(parent) { // dữ liệu một màn
    return Promise.all([F().list(), load()]).then(function (r) {
      var all = r[0]; gc(all);
      return { all: all, subs: subs(parent), files: files(parent, all).sort(sorter), path: path(parent), parent: parent || '', canNew: !DEF[parent] };
    });
  }
  function sorter(a, b) { return b.created - a.created; }
  // File đã mất ở nơi khác (xóa PDF ở màn Tài liệu, chat) thì bỏ chỗ để của nó
  // Chỉ bỏ file máy này đã từng thấy: chỗ để đồng bộ từ máy kia có thể tới trước file (PDF đang tải, ảnh chân dung không đồng bộ)
  var SAW = 'saleshub.files.saw';
  function gc(all) {
    var have = {}, saw = SH.jget(SAW, null), first = !saw; saw = saw || {}; all.forEach(function (r) { have[r.k] = 1; saw[r.k] = 1; }); var ops = [];
    function lost(k) { return /^[dpf]:/.test(k) && !have[k] && !first && saw[k]; }
    Object.keys(C.p).forEach(function (i) { var p = C.p[i]; if (lost(p.key)) ops.push({ del: i }); else if (!exists(p.parent)) ops.push({ del: i }); });
    Object.keys(C.h).forEach(function (k) { if (lost(k)) ops.push({ del: 'h|' + k }); });
    Object.keys(saw).forEach(function (k) { if (!have[k] && !(idx().by[k] || []).length && !C.h[k]) delete saw[k]; });
    localStorage.setItem(SAW, JSON.stringify(saw));
    if (ops.length) save(ops);
  }
  // Cửa sổ khác (Popup, cửa sổ lớn) hoặc máy khác vừa đổi thư mục: đọc lại từ kho
  document.addEventListener('sh:files', function (e) { if (e.detail === 'win') { C = null; idxc = null; } });
  // Cho link/link.js: thư mục và chỗ để file đi giữa các máy của mình (nhóm 'o')
  var SYNC = {
    recs: function () { return load().then(function () { var a = []; ['g', 'p'].forEach(function (t) { Object.keys(C[t]).forEach(function (i) { a.push(C[t][i]); }); }); Object.keys(C.h).forEach(function (k) { a.push(C.h[k]); }); return a.map(function (r) { return JSON.parse(JSON.stringify(r)); }); }); },
    put: function (r) { return load().then(function () { apply([{ put: r }]); return F().tx('d', 'readwrite', function (s) { s.put(r); }); }).then(function () { F().changed('sync'); }); },
    drop: function (id) { return load().then(function () { apply([{ del: id }]); return F().tx('d', 'readwrite', function (s) { s.delete(id); }); }).then(function () { F().changed('sync'); }); }
  };

  /* ---------- tên ---------- */
  function clean(n) { return String(n || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }
  function taken(parent, name, ignore) {
    var l = subs(parent).filter(function (s) { return s.id !== ignore; }).map(function (s) { return s.name.toLowerCase(); }); return l.indexOf(name.toLowerCase()) >= 0;
  }
  function uniq(parent, name) { var n = name, i = 2; while (taken(parent, n)) n = name + ' (' + i++ + ')'; return n; }
  function create(name, parent) {
    parent = parent || ''; name = clean(name);
    return load().then(function () {
      if (!name) throw new Error('name'); if (DEF[parent] || !exists(parent)) throw new Error('parent');
      if (taken(parent, name)) throw new Error('dup');
      var g = { id: uid('g'), t: 'g', name: name, parent: parent, created: Date.now() };
      return save([{ put: g }]).then(function () { return g.id; });
    });
  }
  function rename(id, name) {
    name = clean(name);
    return load().then(function () {
      var g = C.g[id]; if (!g) throw new Error('parent'); if (!name) throw new Error('name'); if (taken(g.parent, name, id)) throw new Error('dup');
      var n = Object.assign({}, g, { name: name }); return save([{ put: n }]);
    });
  }

  /* ---------- sao chép file ---------- */
  function copyName(name, names) {
    var m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(name), b = m[1], x = m[2] || '', n = b + ' - Copy' + x, i = 2;
    while (names.indexOf(n.toLowerCase()) >= 0) n = b + ' - Copy (' + i++ + ')' + x; return n;
  }
  function dup(r, names) {
    return F().file(r).then(function (f) { return F().add([new File([f], copyName(r.name, names), { type: f.type })]); });
  }

  /* ---------- Sao chép / Cắt / Dán ---------- */
  var clip = null;
  function setClip(mode, items, src) { clip = items && items.length ? { mode: mode, items: items, src: src || '' } : null; document.dispatchEvent(new CustomEvent('sh:clip')); return clip; }
  function getClip() { return clip; }
  function inside(id, anc) { var n = 0; while (id && n++ < 40) { if (id === anc) return true; id = up(id); } return false; }

  // Một file; trả về {ops, link}: link = file vẫn nằm ở kho (chỉ thêm vào thư mục của tôi)
  function moveFile(r, from, dst) {
    var ops = [], fromMy = !!from && isMy(from) && !!C.g[from];
    if (isMy(dst)) {
      if (fromMy && from !== dst) ops.push(del(from, r.k));
      if (from !== dst) ops.push(put(dst, r.k));
      return { ops: ops, link: !fromMy };
    }
    if (!canHold(dst, r)) throw new Error('kind');
    khoPlaces(r.k).forEach(function (p) { if (p.parent !== dst) ops.push(del(p.parent, r.k)); });
    if (fromMy) ops.push(del(from, r.k));
    if (C.h[r.k]) ops.push({ del: 'h|' + r.k });
    if (C.g[dst] && !khoPlaces(r.k).some(function (p) { return p.parent === dst; })) ops.push(put(dst, r.k));
    return { ops: ops };
  }
  function folderOps(id, dst, mode) {
    var g = C.g[id]; if (!g) return { ops: [] };
    if (inside(dst, id)) throw new Error('self');
    if (DEF[dst] || scope(dst) !== scope(id)) throw new Error('scope');
    if (mode === 'cut') { if (g.parent === dst) return { ops: [] }; var n = taken(dst, g.name, id) ? uniq(dst, g.name) : g.name; return { ops: [{ put: Object.assign({}, g, { parent: dst, name: n }) }] }; }
    return null;
  }
  function copyFolder(id, dst, all, ops) { // bản sao: thư mục mới + cùng các file (liên kết, hoặc bản sao thật ở kho)
    var g = C.g[id], nid = uid('g'), name = uniq(dst, g.name);
    ops.push({ put: { id: nid, t: 'g', name: name, parent: dst, created: Date.now() } });
    apply([{ put: { id: nid, t: 'g', name: name, parent: dst, created: Date.now() } }]);
    (idx().par[id] || []).forEach(function (k) { ops.push(put(nid, k)); });
    subs(id).forEach(function (s) { if (!s.def) copyFolder(s.id, nid, all, ops); });
    return nid;
  }
  // items: [{t:'f',k},{t:'g',id}]; trả về {n, link, bad}
  function run(items, mode, from, dst) {
    dst = dst || '';
    return Promise.all([F().list(), load()]).then(function (z) {
      var all = z[0], map = {}, ops = [], n = 0, link = 0, bad = 0, why = '', chain = Promise.resolve();
      all.forEach(function (r) { map[r.k] = r; });
      var names = files(dst, all).map(function (r) { return r.name.toLowerCase(); });
      items.forEach(function (it) {
        chain = chain.then(function () {
          try {
            if (it.t === 'g') {
              if (mode === 'cut') { var o = folderOps(it.id, dst, 'cut'); ops.push.apply(ops, o.ops); n++; apply(o.ops); }
              else { if (inside(dst, it.id)) throw new Error('self'); if (!isMy(it.id) || !isMy(dst)) throw new Error('nocopy'); copyFolder(it.id, dst, all, ops); n++; }
              return;
            }
            var r = map[it.k]; if (!r) { bad++; return; }
            if (!dst) throw new Error('root');
            if (mode === 'cut') { var m = moveFile(r, from, dst); ops.push.apply(ops, m.ops); n++; if (m.link) link++; return; }
            // sao chép: tạo bản mới rồi đặt vào chỗ nhận
            if (!canHold(dst, r)) throw new Error('kind');
            return dup(r, names).then(function (k) {
              names.push(r.name.toLowerCase()); n++;
              if (dst && C.g[dst]) ops.push(put(dst, k));
            });
          } catch (e) { bad++; why = e.message; }
        });
      });
      return chain.then(function () { return save(ops); }).then(function () { return { n: n, link: link, bad: bad, why: why }; });
    });
  }
  function paste(dst) {
    if (!clip) return Promise.resolve({ n: 0, bad: 0 }); var c = clip;
    return run(c.items, c.mode, c.src, dst).then(function (r) { r.mode = c.mode; if (c.mode === 'cut' && r.n) setClip(null); return r; });
  }

  /* ---------- Xóa ---------- */
  function purge(r) { // không còn chỗ nào giữ file đã xóa khỏi kho
    if (C.h[r.k] && !myPlaces(r.k).length) return F().remove(r);
    return Promise.resolve();
  }
  function delOne(r, ctx, done) {
    var s = scope(ctx || ''), inMy = !!ctx && !!C.g[ctx] && s === 'my';
    return load().then(function () {
      if (inMy) return save([del(ctx, r.k)]).then(function () { return purge(r); });
      if (myPlaces(r.k).length) { var ops = [{ put: { id: 'h|' + r.k, t: 'h', key: r.k } }]; khoPlaces(r.k).forEach(function (p) { ops.push({ del: p.id }); }); return save(ops); }
      return F().remove(r);
    }).then(function () { if (done) done(); });
  }
  function delFolder(id) {
    return Promise.all([F().list(), load()]).then(function (z) {
      var all = z[0], ids = [], my = isMy(id);
      (function walk(x) { ids.push(x); subs(x).forEach(function (s) { if (!s.def) walk(s.id); }); })(id);
      var recs = [], map = {}; all.forEach(function (r) { map[r.k] = r; });
      ids.forEach(function (g) { (idx().par[g] || []).forEach(function (k) { if (map[k]) recs.push(map[k]); }); });
      var ops = ids.map(function (g) { return { del: g }; });
      ids.forEach(function (g) { (idx().par[g] || []).forEach(function (k) { ops.push(del(g, k)); }); });
      return save(ops).then(function () {
        return recs.reduce(function (p, r) { return p.then(function () { return my ? purge(r) : F().remove(r); }); }, Promise.resolve());
      }).then(function () { return recs.length; });
    });
  }
  function delItems(items, from) {
    return Promise.all([F().list(), load()]).then(function (z) {
      var map = {}; z[0].forEach(function (r) { map[r.k] = r; });
      return items.reduce(function (p, it) { return p.then(function () { return it.t === 'g' ? delFolder(it.id) : map[it.k] ? delOne(map[it.k], from) : null; }); }, Promise.resolve());
    });
  }
  function forget(key) { // file đã mất hẳn
    if (!C) return load().then(function () { forget(key); });
    var ops = (idx().by[key] || []).map(function (p) { return { del: p.id }; }); if (C.h[key]) ops.push({ del: 'h|' + key });
    return save(ops);
  }
  function count(id, all) { return total(id, all); }

  /* ---------- kiểu xem ---------- */
  function mode() { var v = localStorage.getItem(VIEW); return v === 'R' || v === 'S' ? v : 'L'; }
  function setMode(v) { localStorage.setItem(VIEW, v); document.dispatchEvent(new CustomEvent('sh:files')); }

  load();
  SH.folders = {
    ready: load, loaded: function () { return !!C; }, view: view, subs: subs, files: files, count: count, khoCount: khoCount, path: path, up: up, name: nameOf, kname: kname, dname: dname,
    isDef: isDef, isKho: isKho, isMy: isMy, scope: scope, canHold: canHold, khoOf: khoOf, KHO: KHO, DEF: DEF, exists: exists,
    create: create, rename: rename, run: run, paste: paste, setClip: setClip, clip: getClip, delOne: delOne, delItems: delItems, delFolder: delFolder, forget: forget,
    sync: SYNC, mode: mode, setMode: setMode, clean: clean, inside: inside, myPlaces: myPlaces, sorter: sorter
  };
})();
