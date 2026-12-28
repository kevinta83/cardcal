/* MeishiDesk — tính năng Chỉnh ảnh: chụp hoặc chọn ảnh để chỉnh, Ảnh chân dung, và các ảnh đã chỉnh xếp theo thư mục.
 * Ảnh nằm trong Kho ảnh (SH.files, đánh dấu edited). Thư mục ở đây chính là thư mục con của Kho ảnh (SH.folders):
 * hiện thư mục trống hoặc thư mục có ảnh đã chỉnh. Ảnh chân dung là thư mục riêng, luôn đứng đầu (SH.portraits giữ dữ liệu).
 * Bản máy tính (desktop/pages.js) dùng chung data(), menu(), newFolder(). */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, ov = null, cur = '', sel = false, pick = {}, D = null, turn = 0, skip = 0, ROOT = 'k:img';
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var IC = {
    back: '<path d="m15 5-7 7 7 7"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.700"/>',
    por: '<rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="12" cy="10" r="3"/><path d="M7 21c.4-3.300 2.300-5 5-5s4.600 1.700 5 5"/>', glyph: '<circle cx="12" cy="9" r="3.500"/><path d="M5 20c1-4 4-5.500 7-5.500s6 1.500 7 5.500"/>',
    move: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 13h6M12.500 10.500 15 13l-2.500 2.500"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  function FD() { return SH.folders; }
  function pics(n) { return T(n + ' ảnh', n + (n === 1 ? ' photo' : ' photos'), n + '枚'); }
  function porName() { return T('Ảnh chân dung', 'ID photos', '証明写真'); }
  function warn(e) { if (window.console) console.warn(e); }
  function bad() { SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません'), 3000, true); }

  /* ---------- dữ liệu ---------- */
  // at: '' (ngoài cùng) hoặc mã thư mục → {at, name, por: số ảnh chân dung, folders: [{id, name, n}], photos}
  function data(at) {
    return FD().ready().then(function () { return FD().view(at && FD().exists(at) ? at : ROOT); }).then(function (v) {
      var top = v.parent === ROOT, fo = v.subs.filter(function (s) { return !s.def; }).map(function (s) { var l = deep(s.id, v.all); return { id: s.id, name: s.name, n: l.length, ok: !l.length || l.some(function (r) { return r.edited; }) }; });
      return { at: top ? '' : v.parent, name: top ? '' : FD().name(v.parent), up: top ? '' : FD().up(v.parent) === ROOT ? '' : FD().up(v.parent), all: v.all, por: v.all.filter(function (r) { return r.por; }).length, folders: top ? fo.filter(function (f) { return f.ok; }) : fo, photos: top ? v.files.filter(function (r) { return r.edited; }) : v.files };
    });
  }
  function deep(id, all) { return FD().subs(id).reduce(function (a, s) { return s.def ? a : a.concat(deep(s.id, all)); }, FD().files(id, all)); }
  function place(keys, at) { return at && keys.length && FD().exists(at) ? FD().run(keys.map(function (k) { return { t: 'f', k: k }; }), 'cut', '', at) : Promise.resolve(); }
  function add(fs, at) { return SH.files.add(fs, { edited: true }).then(function (k) { return place((SH.files.lastAdded || [k]).slice(), at).then(function () { return k; }); }); }

  /* ---------- lấy ảnh ---------- */
  function edit(f, at) { return createImageBitmap(f, { imageOrientation: 'from-image' }).then(function (b) { SH.portrait.editPhoto(b, { name: f.name, folder: typeof at === 'string' ? at : cur }); }).catch(bad); }
  // một ảnh: vào chỉnh luôn; nhiều ảnh: giữ hết trong màn này rồi chỉnh từng ảnh
  function take(fs, at) {
    if (fs.length === 1) return edit(fs[0], at);
    return add(fs, at).then(function () { SH.toast(T('Đã thêm ' + fs.length + ' ảnh, bấm vào ảnh để chỉnh', fs.length + ' photos added. Tap one to edit.', fs.length + '枚を追加しました。タップして編集')); }, function () { SH.toast(T('Máy hết chỗ, chưa thêm được ảnh', 'Not enough storage to add the photos', '空き容量が不足しています'), 3000, true); });
  }
  function shoot() { var at = cur; SH.portrait.open({ photo: true, take: function (fs) { return take(fs, at); } }); }
  function portrait() { SH.portrait.open({ home: true }); }

  /* ---------- thư mục ---------- */
  function newFolder(at, done) { SH.files.prompt(T('Thư mục mới', 'New folder', '新しいフォルダ'), '', T('Tạo', 'Create', '作成'), function (v, s) { FD().create(v, at || ROOT).then(function (id) { s.close(); if (done) done(id); }, SH.files.folderErr); }); }
  function rename(id) { SH.files.prompt(T('Đổi tên thư mục', 'Rename folder', 'フォルダ名を変更'), FD().name(id), T('Lưu', 'Save', '保存'), function (v, s) { FD().rename(id, v).then(function () { s.close(); }, SH.files.folderErr); }); }
  function askDel(list, from, done) {
    var g = list[0].t === 'g', n = list.length, s = SH.sheet('<h2>' + (g ? T('Xóa thư mục này?', 'Delete this folder?', 'このフォルダを削除しますか？') : T('Xóa ' + pics(n) + '?', 'Delete ' + pics(n) + '?', pics(n) + 'を削除しますか？')) + '</h2>' + (g ? '<p class="kf-q">' + esc(FD().name(list[0].id)) + '<br>' + T('Ảnh nằm trong thư mục cũng bị xóa.', 'Photos inside are deleted too.', 'フォルダ内の写真も削除されます。') + '</p>' : '') + '<div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', '残す') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); FD().delItems(list, from || ROOT).then(function () { if (done) done(); }, warn); };
  }
  function moveTo(list, from, done) {
    function rows(p, lv) { return FD().subs(p).filter(function (s) { return !s.def; }).map(function (s) { return row(s.id, s.name, lv) + rows(s.id, lv + 1); }).join(''); }
    function row(id, name, lv) { var no = id === (from || ROOT); return '<button class="pr' + (no ? ' no' : '') + '" data-w="' + esc(id) + '" style="padding-left:' + (10 + lv * 24) + 'px"' + (no ? ' disabled' : '') + '><span class="kd" style="--w:32px"><i></i></span><span>' + esc(name) + '</span></button>'; }
    var s = SH.sheet('<h2>' + T('Chuyển vào thư mục', 'Move to folder', 'フォルダへ移動') + '</h2><div class="kf-pick">' + (from && from !== ROOT ? '<button class="pr" data-w="' + ROOT + '"><i class="dot" style="--c:#8E44D6"></i><span>' + T('Để ngoài thư mục', 'Outside folders', 'フォルダの外') + '</span></button>' : '') + rows(ROOT, 0) + '<button class="pr nw" data-w="new"><span class="kd new" style="--w:32px"><i></i><b>+</b></span><span>' + T('Thư mục mới', 'New folder', '新しいフォルダ') + '</span></button></div>');
    s.querySelector('.kf-pick').onclick = function (e) {
      var b = e.target.closest('[data-w]'); if (!b || b.disabled) return; s.close();
      var go = function (id) { FD().run(list, 'cut', from || ROOT, id).then(function (r) { SH.toast(T('Đã chuyển ' + pics(r.n), 'Moved ' + pics(r.n), pics(r.n) + 'を移動しました')); if (done) done(); }, warn); };
      if (b.dataset.w === 'new') newFolder(ROOT, go); else go(b.dataset.w);
    };
  }
  // giữ (hoặc bấm chuột phải) vào thư mục, ảnh
  function menu(t, id, from) {
    var g = t === 'g', it = [g ? { t: 'g', id: id } : { t: 'f', k: id }], s = SH.sheet('<div class="lk-menu">' + (g ? '<button data-x="ren">' + SH.chat.ic('pen') + '<span>' + T('Đổi tên', 'Rename', '名前を変更') + '</span></button>' : '<button data-x="move">' + svg('move').replace('<svg', '<svg class="lk-i"') + '<span>' + T('Chuyển vào thư mục', 'Move to folder', 'フォルダへ移動') + '</span></button>') + '<button data-x="del" class="del">' + svg('bin').replace('<svg', '<svg class="lk-i"') + '<span>' + T('Xóa', 'Delete', '削除') + '</span></button></div>');
    s.querySelector('.lk-menu').onclick = function (e) { var b = e.target.closest('[data-x]'); if (!b) return; s.close(); if (b.dataset.x === 'ren') rename(id); else if (b.dataset.x === 'move') moveTo(it, from); else askDel(it, from); };
  }

  /* ---------- màn hình điện thoại ---------- */
  function close() { if (ov) { ov.remove(); ov = null; document.removeEventListener('sh:files', draw); document.removeEventListener('sh:portraits', draw); } }
  function open() {
    close(); cur = ''; sel = false; pick = {}; ov = document.createElement('div'); ov.className = 'sc-ov dc-list pa-ov pa-home';
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b></b><span class="kf-hr"><button class="sel-b" data-a="sel"></button></span></div><div class="sc-bd"><div class="pa-fd"></div><div class="pa-grid"></div></div><div class="kf-dock"></div>' +
      '<div class="sc-ft pa-ft pa-two"><button class="btnp btn3d" data-a="cam">' + svg('cam') + T('Chụp ảnh', 'Take photo', '写真を撮る') + '</button><button class="btnp btn3d" data-a="por">' + svg('por') + T('Ảnh chân dung', 'ID photo', '証明写真') + '</button></div>';
    document.body.appendChild(ov);
    ov.querySelector('.sc-x').onclick = function () { if (sel) { sel = false; pick = {}; paint(); } else if (cur && D) go(D.up); else close(); };
    ov.querySelector('[data-a=cam]').onclick = shoot; ov.querySelector('[data-a=por]').onclick = portrait;
    ov.querySelector('[data-a=sel]').onclick = function () { sel = !sel; pick = {}; paint(); };
    var bd = ov.querySelector('.sc-bd'), hold = 0, at = null;
    bd.onclick = function (e) {
      if (skip && Date.now() < skip) { skip = 0; return; } var b = e.target.closest('[data-g],[data-k]'); if (!b) return;
      if (b.dataset.k) { if (sel) { if (pick[b.dataset.k]) delete pick[b.dataset.k]; else pick[b.dataset.k] = 1; return paint(); } return view(b.dataset.k); }
      if (sel) return; if (b.dataset.g === 'por') return SH.portraits.open(); if (b.dataset.g === 'new') return newFolder(cur); go(b.dataset.g);
    };
    function stop() { clearTimeout(hold); hold = 0; }
    bd.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-g],[data-k]'); stop(); if (!b || sel || b.dataset.g === 'por' || b.dataset.g === 'new') return; at = [e.clientX, e.clientY]; hold = setTimeout(function () { hold = 0; skip = Date.now() + 1200; if (navigator.vibrate) navigator.vibrate(12); menu(b.dataset.k ? 'f' : 'g', b.dataset.k || b.dataset.g, cur); }, 480); });
    bd.addEventListener('pointermove', function (e) { if (hold && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 9) stop(); }); ['pointerup', 'pointercancel', 'scroll'].forEach(function (k) { bd.addEventListener(k, stop); }); bd.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('sh:files', draw); document.addEventListener('sh:portraits', draw); draw();
  }
  function go(id) { cur = id || ''; sel = false; pick = {}; if (ov) ov.querySelector('.sc-bd').scrollTop = 0; draw(); }
  function view(k) { return SH.files.list().then(function (a) { var r = a.filter(function (x) { return x.k === k; })[0]; if (r) SH.files.viewImg(r); }); }
  function cells(a) { return a.map(function (r) { return '<button data-k="' + esc(r.k) + '"' + (pick[r.k] ? ' class="on"' : '') + '><i>' + SH.files.pic(r) + '</i>' + (sel ? '<em class="chk' + (pick[r.k] ? ' on' : '') + '"></em>' : '') + '<b>' + esc(SH.files.title(r)) + '</b><small>' + SH.chat.day(r.created) + '</small></button>'; }).join(''); }
  function fold(id, cls, in1, name, sub) { return '<button data-g="' + esc(id) + '"><span class="kd' + cls + '"><i></i>' + in1 + '</span><b>' + esc(name) + '</b><small>' + (sub || '&nbsp;') + '</small></button>'; }
  function folds(d) { return (d.at ? '' : fold('por', ' d-por', '<b class="kgl">' + svg('glyph') + '</b>', porName(), pics(d.por))) + d.folders.map(function (f) { return fold(f.id, '', '', f.name, pics(f.n)); }).join('') + fold('new', ' new', '<b>+</b>', T('Thư mục mới', 'New folder', '新しいフォルダ')); }
  function draw() { var me = ++turn; data(cur).then(function (d) { if (!ov || me !== turn) return; D = d; cur = d.at; paint(); }).catch(warn); }
  function paint() {
    if (!ov || !D) return; var g = ov.querySelector('.pa-grid'), m = {}, n = Object.keys(pick).length, q = ov.querySelector('[data-a=sel]'), dk = ov.querySelector('.kf-dock'); D.photos.forEach(function (r) { m[r.k] = r; });
    ov.querySelector('.sc-hd>b').textContent = sel ? T('Đã chọn ' + n, n + ' selected', n + '件選択') : D.at ? D.name : T('Chỉnh ảnh', 'Edit photos', '写真編集');
    q.textContent = sel ? T('Xong', 'Done', '完了') : T('Chọn', 'Select', '選択'); q.classList.toggle('on', sel); q.style.visibility = D.photos.length ? '' : 'hidden';
    ov.querySelector('.pa-fd').innerHTML = folds(D); ov.querySelector('.pa-fd').style.opacity = sel ? 0.4 : '';
    g.innerHTML = cells(D.photos) || '<div class="empty"><b>' + (D.at ? T('Thư mục trống', 'This folder is empty', 'フォルダは空です') : T('Chưa có ảnh đã chỉnh', 'No edited photos yet', '編集した写真はまだありません')) + '</b></div>'; SH.files.fill(g, m);
    ov.querySelector('.sc-ft').style.display = sel ? 'none' : ''; dk.className = 'kf-dock' + (sel ? ' sb' : '');
    dk.innerHTML = sel ? '<button data-a="mv"' + (n ? '' : ' disabled') + '>' + svg('move') + T('Chuyển vào thư mục', 'Move to folder', 'フォルダへ移動') + '</button><button data-a="rm" class="del"' + (n ? '' : ' disabled') + '>' + svg('bin') + T('Xóa', 'Delete', '削除') + '</button>' : '';
    if (sel) { var L = Object.keys(pick).map(function (k) { return { t: 'f', k: k }; }), end = function () { sel = false; pick = {}; draw(); }; dk.querySelector('[data-a=mv]').onclick = function () { moveTo(L, cur, end); }; dk.querySelector('[data-a=rm]').onclick = function () { askDel(L, cur, end); }; }
  }
  SH.photoEdit = { open: open, edit: edit, take: take, add: add, view: view, data: data, menu: menu, newFolder: newFolder, porName: porName, pics: pics };
})();
