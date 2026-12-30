/* Kho file trên máy tính: cây thư mục, danh sách, chuột phải, Ctrl+C/X/V, kéo thả, chọn khung.
   Dùng chung dữ liệu với điện thoại (files/folders.js). */
(function () {
  'use strict';
  var D = window.DK, SH = window.SalesHub; if (!D || !SH || !SH.folders) return;
  var FD = SH.folders, F = SH.files, T = D.T, ic = D.ic, st = D.st, A = D.A, P = D.P, esc = SH.esc, $ = D.$;
  var VK = 'saleshub.files.pcview', COL = { pdf: ['#E2432F', '#B71F10'], img: ['#2F7BC0', '#1B558F'], oth: ['#8896AC', '#5F6D84'], my: ['#F7BE3F', '#D89617'] };
  var pick = {}, anchor = '', drag = null, cm = null, band = null;
  st.fcur = st.fcur || '';

  function mode() { var v = localStorage.getItem(VK); return v === 'S' || v === 'L' ? v : 'R'; }
  function typing(e) { var t = e.target; return t && /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t && t.isContentEditable; }
  function keyOf(it) { return (it.t === 'g' ? 'g:' + it.id : 'f:' + it.k); }
  function itOf(k) { return k[0] === 'g' ? { t: 'g', id: k.slice(2) } : { t: 'f', k: k.slice(2) }; }
  function recOf(k) { return D.fileOf(k); }
  function chosen() { return Object.keys(pick).map(itOf); }
  function colOf(s) { var k = s.kho || (FD.isKho(s.id) ? s.id.slice(2) : FD.scope(s.id)); return COL[k] || COL.my; }

  /* ---------- dữ liệu của chỗ đang đứng ---------- */
  function here() {
    var cur = st.fcur, q = (st.fileQ || '').trim();
    if (cur && !FD.isKho(cur) && !FD.isDef(cur) && !FD.exists(cur)) cur = st.fcur = '';
    if (q) return { cur: cur, subs: [], files: st.files.filter(function (r) { return SH.match(q, [F.title(r), r.name]); }).sort(FD.sorter), q: q };
    return { cur: cur, subs: FD.subs(cur), files: FD.files(cur, st.files).sort(FD.sorter), q: '' };
  }
  function items(h) { return h.subs.map(function (s) { return { t: 'g', id: s.id, s: s }; }).concat(h.files.map(function (r) { return { t: 'f', k: r.k, r: r }; })); }

  /* ---------- hình ---------- */
  function fold(c, w, peek) { return '<svg class="pfi" viewBox="0 0 64 52" style="width:' + w + 'px"><path d="M4 10a5 5 0 0 1 5-5h14l6 7h26a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="' + c[1] + '"/>' + (peek ? '<rect x="13" y="10" width="38" height="28" rx="3" fill="#fff"/>' : '') + '<rect x="4" y="17" width="56" height="30" rx="5" fill="' + c[0] + '"/></svg>'; }
  function cnt(s, all) { return FD.count(s.id, all) + ' ' + T('file', 'files', 'ファイル'); }
  function when(r) { var d = new Date(r.created || 0); return isNaN(d) || !r.created ? '' : ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }

  function node(it, m, h) {
    var k = keyOf(it), on = pick[k] ? ' on' : '', g = it.t === 'g', cut = clipHas(k) ? ' cut' : '', s = it.s, r = it.r, dz = g ? ' data-dz="' + esc(it.id) + '"' : '';
    var base = '<div class="pit ' + m + on + cut + '" data-it="' + k + '" draggable="true"' + dz + '>';
    if (m === 'R') return base + '<span class="pc1">' + (g ? fold(colOf(s), 30) : '<span class="pth">' + F.pic(r) + '</span>') + '<b>' + esc(g ? s.name : F.title(r)) + '</b></span><span class="pc2">' + (g ? T('Thư mục', 'Folder', 'フォルダ') : esc(F.kname(r.kind))) + '</span><span class="pc3">' + (g ? cnt(s, st.files) : F.mb(r.size)) + '</span><span class="pc4">' + (g ? '' : when(r)) + '</span></div>';
    return base + (g ? fold(colOf(s), m === 'L' ? 104 : 56) : '<span class="pth">' + F.pic(r) + '</span>') + '<b>' + esc(g ? s.name : F.title(r)) + '</b>' + (m === 'L' ? '<small>' + (g ? cnt(s, st.files) : F.mb(r.size)) + '</small>' : '') + '</div>';
  }
  function clipHas(k) { var c = FD.clip(); return !!c && c.mode === 'cut' && c.items.some(function (x) { return keyOf(x) === k; }); }

  function tree() {
    if (!FD.loaded()) return '';
    function sub(id, lvl) { return FD.subs(id).map(function (s) { return '<a class="tn' + (st.fcur === s.id ? ' on' : '') + '" data-a="pfgo:' + esc(s.id) + '" data-dz="' + esc(s.id) + '" style="padding-left:' + (12 + lvl * 16) + 'px">' + fold(colOf(s), 18) + '<span>' + esc(s.name) + '</span></a>' + (s.def ? '' : sub(s.id, lvl + 1)); }).join(''); }
    var o = '<a class="tn' + (!st.fcur ? ' on' : '') + '" data-a="pfgo:" data-dz=""><i class="tdot"></i><b>' + T('Kho file', 'Files', 'ファイル') + '</b></a>';
    FD.KHO.forEach(function (k) { var id = 'k:' + k; o += '<a class="tn k' + (st.fcur === id ? ' on' : '') + '" data-a="pfgo:' + id + '" data-dz="' + id + '" style="padding-left:12px">' + fold(COL[k], 20, 1) + '<span>' + esc(FD.kname(k)) + '</span><small>' + FD.khoCount(k, st.files) + '</small></a>' + sub(id, 1); });
    return o + '<div class="tsep"></div><div class="tmy">' + T('Thư mục của tôi', 'My folders', 'マイフォルダ') + '</div>' + sub('', 0);
  }

  function crumbs(cur) {
    var p = FD.path(cur), o = '<a class="cr' + (cur ? '' : ' on') + '" data-a="pfgo:" data-dz="">' + T('Kho file', 'Files', 'ファイル') + '</a>';
    p.forEach(function (x, i) { o += '<i>›</i><a class="cr' + (i === p.length - 1 ? ' on' : '') + '" data-a="pfgo:' + esc(x.id) + '" data-dz="' + esc(x.id) + '">' + esc(x.name) + '</a>'; });
    return o;
  }

  function side() {
    var l = chosen(), r = l.length === 1 && l[0].t === 'f' ? recOf(l[0].k) : null;
    st.file = r ? r.k : '';
    if (!r) return '';
    return '<div class="fpv ' + r.kind + '">' + F.pic(r) + '</div><h3 class="el2">' + esc(F.title(r)) + '</h3><p class="fin">' + F.sub(r) + (r.from ? '<br>' + T('Nhận từ ', 'From ', '送信元：') + esc(r.from) : '') + '</p><div class="tls">' + F.acts(r, null, st.fcur).map(function (a) { return '<button class="' + (a[0] === 'del' ? 'del' : '') + '" data-a="fact:' + a[0] + '">' + SH.chat.ic(a[1]) + a[2] + '</button>'; }).join('') + '</div>';
  }
  function status(h) {
    var n = Object.keys(pick).length, c = FD.clip();
    return '<span>' + (n ? T(n + ' mục được chọn', n + ' selected', n + '件選択') : T(h.subs.length + ' thư mục, ' + h.files.length + ' file', h.subs.length + ' folders, ' + h.files.length + ' files', 'フォルダ' + h.subs.length + '・ファイル' + h.files.length)) + '</span>' + (c ? '<span class="pcl">' + (c.mode === 'cut' ? T('Đã cắt ', 'Cut ', '切り取り ') : T('Đã sao chép ', 'Copied ', 'コピー ')) + c.items.length + ' · Ctrl+V</span>' : '');
  }

  function body(h) {
    var m = mode(), its = items(h), o = '';
    if (!h.cur && !h.q) {
      o += '<div class="pkho">' + FD.KHO.map(function (k) { var id = 'k:' + k; return '<button class="kt" data-a="pfgo:' + id + '" data-dz="' + id + '">' + fold(COL[k], 118, 1) + '<b>' + esc(FD.kname(k)) + '</b><small>' + FD.khoCount(k, st.files) + ' ' + T('file', 'files', 'ファイル') + '</small></button>'; }).join('') + '</div><div class="ch pmy"><h1>' + T('Thư mục của tôi', 'My folders', 'マイフォルダ') + '</h1></div>';
    }
    if (m === 'R') o += '<div class="phd"><span class="pc1">' + T('Tên', 'Name', '名前') + '</span><span class="pc2">' + T('Loại', 'Type', '種類') + '</span><span class="pc3">' + T('Kích thước', 'Size', 'サイズ') + '</span><span class="pc4">' + T('Ngày', 'Date', '日付') + '</span></div>';
    o += '<div class="pl ' + m + '" id="pfL">' + (its.length ? its.map(function (it) { return node(it, m, h); }).join('') : (!h.cur && !h.q ? '' : '<div class="pnone">' + (h.q ? T('Không tìm thấy', 'No matches', '見つかりません') : T('Thư mục trống. Kéo file vào đây hoặc bấm Thêm file.', 'This folder is empty. Drop files here or click Add files.', '空のフォルダです。ここにファイルをドロップしてください。')) + '</div>')) + '</div>';
    return o;
  }

  P.files = function () {
    if (!FD.loaded()) { FD.ready().then(function () { D.changed(); }); return '<div class="main h"><header class="hd"><h1>' + T('Kho file', 'Files', 'ファイル') + '</h1></header><div class="main files one"><section class="p"></section></div></div>'; }
    var h = here(), m = mode(), canNew = !FD.isDef(h.cur) && !h.q;
    var hd = '<div class="main h"><header class="hd"><h1>' + T('Kho file', 'Files', 'ファイル') + '</h1><div class="r"><button class="gh" data-a="fadd">' + ic('down') + T('Thêm file', 'Add files', 'ファイルの追加') + '</button>' + (h.cur === 'k:img' || h.cur === 'dfl:por' ? '<button class="gh" data-a="porin">' + ic('photo') + T('Tạo ảnh chân dung', 'Create ID photo', '証明写真の作成') + '</button>' : '') + '<button class="b3" data-a="docimg">' + ic('img') + T('Tạo PDF từ ảnh', 'PDF from photos', '写真からPDF作成') + '</button></div></header>';
    var sd = side();
    return hd + '<div class="main files fpg' + (sd ? '' : ' one') + '" data-drop="files"><section class="p ftree" id="pfT">' + tree() + '</section><section class="p fmain"><div class="ptb"><div class="pcr">' + crumbs(h.cur) + '</div><span style="flex:1"></span>' +
      (canNew ? '<button class="gh" data-a="pfnew">' + ic('plus') + T('Thư mục mới', 'New folder', '新規フォルダ') + '</button>' : '') +
      '<div class="seg"><button class="' + (m === 'R' ? 'on' : '') + '" data-a="pfmode:R" title="' + T('Chi tiết', 'Details', '詳細') + '">' + T('Chi tiết', 'Details', '詳細') + '</button><button class="' + (m === 'S' ? 'on' : '') + '" data-a="pfmode:S">' + T('Icon nhỏ', 'Small icons', '小アイコン') + '</button><button class="' + (m === 'L' ? 'on' : '') + '" data-a="pfmode:L">' + T('Icon lớn', 'Large icons', '大アイコン') + '</button></div>' +
      '<div class="f" style="margin:0"><div class="in">' + ic('search') + '<input id="fileQ" type="search" value="' + esc(st.fileQ || '') + '" placeholder="' + T('Tìm trong kho file', 'Search files', 'ファイルの検索') + '"></div></div></div><div class="scr" id="pfS">' + body(h) + '</div><div class="pst" id="pfSt">' + status(h) + '</div></section><section class="p y" id="pfSd"' + (sd ? '' : ' hidden') + '>' + sd + '</section></div></div>';
  };
  P.files.after = function () {
    var q = $('#fileQ'); if (q) q.oninput = function () { st.fileQ = q.value; pick = {}; st.file = ''; var h = here(); $('#pfS').innerHTML = body(h); $('#pfSt').innerHTML = status(h); paintThumbs(); };
    paintThumbs();
  };
  function paintThumbs() { var m = {}; st.files.forEach(function (r) { m[r.k] = r; }); F.fill($('#dk'), m); }

  /* ---------- chọn ---------- */
  function paintSel() {
    document.querySelectorAll('#dk .pit').forEach(function (e) { e.classList.toggle('on', !!pick[e.dataset.it]); });
    var sd = $('#pfSd'), html = side(), pg = $('#dk .fpg'); if (!sd) return;
    sd.innerHTML = html; sd.hidden = !html; if (pg) pg.classList.toggle('one', !html);
    var s = $('#pfSt'); if (s) s.innerHTML = status(here()); paintThumbs();
  }
  function order() { return [].map.call(document.querySelectorAll('#pfL .pit'), function (e) { return e.dataset.it; }); }
  function clickIt(k, e) {
    if (e.shiftKey && anchor) { var o = order(), a = o.indexOf(anchor), b = o.indexOf(k); if (a >= 0 && b >= 0) { pick = {}; o.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (x) { pick[x] = 1; }); } }
    else if (e.ctrlKey || e.metaKey) { if (pick[k]) delete pick[k]; else pick[k] = 1; anchor = k; }
    else { pick = {}; pick[k] = 1; anchor = k; }
    paintSel();
  }
  function clear() { pick = {}; anchor = ''; paintSel(); }

  /* ---------- việc làm ---------- */
  function refresh() { D.changed(); }
  function say(r, mode) {
    if (r.n && !r.bad) return SH.toast(mode === 'copy' ? T('Đã sao chép ' + r.n + ' mục', 'Copied ' + r.n, r.n + '件をコピーしました') : r.link ? T('Đã thêm ' + r.n + ' mục vào thư mục. File vẫn còn trong Kho.', 'Added ' + r.n + ' to the folder. Files stay in the store.', r.n + '件をフォルダに追加しました') : T('Đã chuyển ' + r.n + ' mục', 'Moved ' + r.n, r.n + '件を移動しました'));
    var w = { kind: T('Thư mục này không nhận loại file đó', 'This folder doesn’t accept that kind of file', 'このフォルダには入れられない種類です'), self: T('Không thể đưa thư mục vào chính nó', 'A folder can’t go inside itself', 'フォルダ自身には入れられません'), scope: T('Không chuyển được vào đây', 'Can’t move it here', 'ここには移動できません'), root: T('File phải nằm trong một Kho hoặc thư mục', 'A file must be in a store or a folder', 'ファイルはストアかフォルダに入れてください'), nocopy: T('Chỉ sao chép thư mục trong Thư mục của tôi', 'Folders can only be copied inside My folders', 'フォルダのコピーはマイフォルダ内のみです') }[r.why] || T('Không thực hiện được', 'Couldn’t do that', '実行できません');
    SH.toast(w, 3000, true);
  }
  function name(ttl, val, ok, cb) {
    var s = SH.sheet('<h2>' + ttl + '</h2><input class="sh-in" id="pfName" maxlength="60" autocomplete="off" value="' + esc(val || '') + '"><div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + ok + '</button></div>');
    var i = s.querySelector('#pfName'); setTimeout(function () { i.focus(); i.select(); }, 60);
    function go() { var v = i.value.trim(); if (v) cb(v, s); }
    s.querySelector('[data-a=ok]').onclick = go; i.onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }
  function err(e) { SH.toast(e && e.message === 'dup' ? T('Đã có thư mục tên này', 'A folder with this name already exists', '同じ名前のフォルダがあります') : T('Không tạo được thư mục', 'Couldn’t create the folder', 'フォルダを作成できません'), 3000, true); }
  function newFolder(dst) { name(T('Thư mục mới', 'New folder', '新規フォルダ'), '', T('Tạo', 'Create', '作成'), function (v, s) { FD.create(v, dst === undefined ? st.fcur : dst).then(function () { s.close(); }, err); }); }
  function rename(id) { if (FD.isDef(id)) return; name(T('Đổi tên thư mục', 'Rename folder', 'フォルダ名の変更'), FD.name(id), T('Lưu', 'Save', '保存'), function (v, s) { FD.rename(id, v).then(function () { s.close(); }, err); }); }
  function items2(l) { return l.length + ' ' + T('mục', 'items', '件'); }
  function del(list) {
    if (!list.length || list.some(function (x) { return x.t === 'g' && FD.isDef(x.id); })) return;
    var my = FD.isMy(st.fcur) && !!st.fcur, ng = list.some(function (x) { return x.t === 'g'; });
    var note = my ? T('File vẫn còn trong Kho.', 'Files stay in the store.', 'ファイルはストアに残ります。') : ng ? T('File nằm trong thư mục sẽ bị xóa.', 'Files inside the folder will be deleted.', 'フォルダ内のファイルも削除されます。') : list.some(function (x) { return x.t === 'f' && FD.myPlaces(x.k).length; }) ? T('File vẫn còn trong Thư mục của tôi.', 'Files stay in My folders.', 'ファイルはマイフォルダに残ります。') : '';
    var s = SH.sheet('<h2>' + T('Xóa ' + items2(list) + '?', 'Delete ' + items2(list) + '?', list.length + '件を削除しますか？') + '</h2>' + (note ? '<p class="kf-q">' + note + '</p>' : '') + '<div class="dc-two"><button class="sc-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok" style="background:#C8301F">' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); FD.delItems(list, st.fcur).then(function () { pick = {}; refresh(); }); };
  }
  function copy(list, m) { if (!list.length || list.some(function (x) { return x.t === 'g' && FD.isDef(x.id); })) return; FD.setClip(m, list, st.fcur); SH.toast(m === 'cut' ? T('Đã cắt ' + items2(list), 'Cut ' + list.length, list.length + '件を切り取りました') : T('Đã sao chép ' + items2(list), 'Copied ' + list.length, list.length + '件をコピーしました')); D.changed(); }
  function paste(dst) { if (!FD.clip()) return; FD.paste(dst === undefined ? st.fcur : dst).then(function (r) { say(r, r.mode); pick = {}; refresh(); }); }
  function open(it) {
    if (it.t === 'g') return go(it.id);
    var r = recOf(it.k); if (!r) return; var a = F.acts(r, null, st.fcur); var o = a.filter(function (x) { return x[0] === 'open' || x[0] === 'use'; })[0] || a[0]; if (o) o[3]();
  }
  function go(id) { st.fcur = id || ''; pick = {}; anchor = ''; st.fileQ = ''; D.draw(); }
  function toPhone(list) { var fs = list.filter(function (x) { return x.t === 'f'; }).map(function (x) { return recOf(x.k); }).filter(Boolean); if (!fs.length) return; Promise.all(fs.map(function (r) { return F.file(r); })).then(function (x) { D.sendTo(x.filter(Boolean)); }); }

  /* ---------- menu chuột phải ---------- */
  function closeMenu() { if (cm) { cm.remove(); cm = null; } }
  function menu(e, k) {
    closeMenu(); e.preventDefault();
    var list, one, it, g, defg;
    if (k) { if (!pick[k]) { pick = {}; pick[k] = 1; anchor = k; paintSel(); } list = chosen(); one = list.length === 1; it = list[0]; g = one && it.t === 'g'; defg = g && FD.isDef(it.id); }
    else { list = []; one = false; }
    var c = FD.clip(), l = [];
    if (k && one) l.push(['open', T('Mở', 'Open', '開く'), 'Enter']);
    if (k && !defg) l.push(['copy', T('Sao chép', 'Copy', 'コピー'), 'Ctrl+C'], ['cut', T('Cắt', 'Cut', '切り取り'), 'Ctrl+X']);
    if (c && (!k || g)) l.push(['paste', k ? T('Dán vào thư mục này', 'Paste into folder', 'このフォルダに貼り付け') : T('Dán', 'Paste', '貼り付け'), 'Ctrl+V']);
    if (k && g && !defg) l.push(['ren', T('Đổi tên', 'Rename', '名前の変更'), 'F2']);
    if (k && list.some(function (x) { return x.t === 'f'; })) l.push(['phone', T('Gửi sang thiết bị', 'Send to device', '端末へ送信'), '']);
    if (!k && !FD.isDef(st.fcur)) l.push(['new', T('Thư mục mới', 'New folder', '新規フォルダ'), '']);
    if (k && !defg) l.push(['del', T('Xóa', 'Delete', '削除'), 'Del']);
    if (!l.length) return;
    cm = document.createElement('div'); cm.className = 'pcm';
    cm.innerHTML = l.map(function (x) { return '<button data-x="' + x[0] + '"' + (x[0] === 'del' ? ' class="del"' : '') + '><span>' + x[1] + '</span><kbd>' + x[2] + '</kbd></button>'; }).join('');
    ($('#dk') || document.body).appendChild(cm);
    var w = cm.offsetWidth, h = cm.offsetHeight; cm.style.left = Math.min(e.clientX, innerWidth - w - 8) + 'px'; cm.style.top = Math.min(e.clientY, innerHeight - h - 8) + 'px';
    cm.onclick = function (ev) {
      var b = ev.target.closest('button'); if (!b) return; var x = b.dataset.x; closeMenu();
      if (x === 'open') open(it); else if (x === 'copy' || x === 'cut') copy(list, x); else if (x === 'paste') paste(g ? it.id : st.fcur); else if (x === 'ren') rename(it.id); else if (x === 'phone') toPhone(list); else if (x === 'del') del(list); else if (x === 'new') newFolder();
    };
  }

  /* ---------- bàn phím ---------- */
  document.addEventListener('keydown', function (e) {
    if (!$('#dk .fpg') || typing(e) || document.querySelector('.sh-sheet,.vw') || e.isComposing) return;
    var mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), l = chosen();
    if (k === 'escape') { closeMenu(); return clear(); }
    if (mod && k === 'a') { e.preventDefault(); pick = {}; order().forEach(function (x) { pick[x] = 1; }); return paintSel(); }
    if (mod && k === 'c') { e.preventDefault(); return copy(l, 'copy'); }
    if (mod && k === 'x') { e.preventDefault(); return copy(l, 'cut'); }
    if (mod && k === 'v') { e.preventDefault(); var g = l.length === 1 && l[0].t === 'g' ? l[0].id : st.fcur; return paste(g); }
    if (k === 'delete') { e.preventDefault(); return del(l); }
    if (k === 'f2' && l.length === 1 && l[0].t === 'g') { e.preventDefault(); return rename(l[0].id); }
    if (k === 'enter' && l.length === 1) { e.preventDefault(); return open(l[0]); }
    if ((k === 'backspace' || e.altKey && k === 'arrowleft') && st.fcur) { e.preventDefault(); return go(FD.up(st.fcur)); }
  });
  document.addEventListener('click', function (e) { if (cm && !e.target.closest('.pcm')) closeMenu(); });
  document.addEventListener('contextmenu', function (e) {
    var t = e.target.closest && e.target.closest('#dk .fpg'); if (!t) return;
    var it = e.target.closest('.pit'); if (it) return menu(e, it.dataset.it);
    if (e.target.closest('#pfS')) { pick = {}; paintSel(); return menu(e, ''); }
  });

  /* ---------- chọn bằng click, nhấp đúp ---------- */
  document.addEventListener('click', function (e) {
    var it = e.target.closest && e.target.closest('#dk .fpg .pit'); if (!it) return; clickIt(it.dataset.it, e);
  });
  document.addEventListener('dblclick', function (e) { var it = e.target.closest && e.target.closest('#dk .fpg .pit'); if (it) open(itOf(it.dataset.it)); });

  /* ---------- kéo thả trong app ---------- */
  document.addEventListener('dragstart', function (e) {
    var it = e.target.closest && e.target.closest('#dk .fpg .pit'); if (!it) return;
    var k = it.dataset.it; if (!pick[k]) { pick = {}; pick[k] = 1; paintSel(); }
    drag = chosen(); e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/x-sh-items', String(drag.length));
    var gh = document.createElement('div'); gh.className = 'pgh'; gh.textContent = items2(drag); document.body.appendChild(gh); e.dataTransfer.setDragImage(gh, 12, 12); setTimeout(function () { gh.remove(); }, 0);
  });
  function dz(e) { return e.target.closest && e.target.closest('#dk .fpg [data-dz]'); }
  function over(e) { return drag && e.dataTransfer && [].indexOf.call(e.dataTransfer.types, 'text/x-sh-items') >= 0; }
  document.addEventListener('dragover', function (e) {
    if (!over(e)) return; var z = dz(e), pg = e.target.closest && e.target.closest('#dk .fpg');
    document.querySelectorAll('#dk .dzo').forEach(function (x) { x.classList.remove('dzo'); });
    if (z && !drag.some(function (x) { return x.t === 'g' && x.id === z.dataset.dz; })) { e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move'; z.classList.add('dzo'); }
    else if (pg && e.target.closest('#pfS')) { e.preventDefault(); }
  });
  document.addEventListener('dragend', function () { drag = null; document.querySelectorAll('#dk .dzo').forEach(function (x) { x.classList.remove('dzo'); }); });
  document.addEventListener('drop', function (e) {
    if (!over(e)) return; var z = dz(e); e.preventDefault(); e.stopPropagation(); document.querySelectorAll('#dk .dzo').forEach(function (x) { x.classList.remove('dzo'); });
    var l = drag; drag = null; if (!z || !l) return;
    var m = e.ctrlKey ? 'copy' : 'cut';
    FD.run(l, m, st.fcur, z.dataset.dz).then(function (r) { say(r, m); pick = {}; refresh(); });
  }, true);

  /* ---------- kéo khung chọn ---------- */
  document.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return; var box = e.target.closest && e.target.closest('#pfS'); if (!box || e.target.closest('.pit,.kt,button,a,input')) return;
    var x0 = e.clientX, y0 = e.clientY, base = e.ctrlKey || e.metaKey ? Object.assign({}, pick) : {}, moved = false;
    function mv(ev) {
      if (!moved && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) return; moved = true;
      if (!band) { band = document.createElement('div'); band.className = 'pband'; document.body.appendChild(band); }
      var l = Math.min(x0, ev.clientX), t = Math.min(y0, ev.clientY), w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - y0);
      band.style.cssText = 'left:' + l + 'px;top:' + t + 'px;width:' + w + 'px;height:' + h + 'px';
      pick = Object.assign({}, base);
      document.querySelectorAll('#pfL .pit').forEach(function (n) { var b = n.getBoundingClientRect(); if (b.left < l + w && b.right > l && b.top < t + h && b.bottom > t) pick[n.dataset.it] = 1; });
      document.querySelectorAll('#dk .pit').forEach(function (n) { n.classList.toggle('on', !!pick[n.dataset.it]); });
    }
    function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); if (band) { band.remove(); band = null; } if (!moved) pick = Object.assign({}, base); paintSel(); }
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); e.preventDefault();
  });

  /* ---------- nút bấm ---------- */
  A.pfgo = function () { go([].join.call(arguments, ':')); };
  A.pfnew = function () { newFolder(); };
  A.pfmode = function (m) { localStorage.setItem(VK, m); D.draw(); };
  A.fact = function (k) { var r = D.fileOf(st.file), a = r && F.acts(r, null, st.fcur).filter(function (x) { return x[0] === k; })[0]; if (a) a[3](); };
  // File vừa thêm vào thì xếp luôn vào thư mục đang mở
  D.fPlace = function () {
    var ks = F.lastAdded || [], cur = st.fcur; if (!ks.length || !cur || FD.isKho(cur) || FD.isDef(cur)) return;
    FD.run(ks.map(function (k) { return { t: 'f', k: k }; }), 'cut', '', cur);
  };
  document.addEventListener('sh:clip', function () { if ($('#dk .fpg')) paintSel(); });
  D.pfState = function () { return { pick: pick, cur: st.fcur }; };
})();
