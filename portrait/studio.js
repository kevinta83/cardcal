/* MeishiDesk — tính năng Chỉnh ảnh: chọn hoặc chụp một ảnh để chỉnh, và các ảnh đã chỉnh.
 * Ảnh chỉnh xong nằm trong Kho ảnh (SH.files, đánh dấu edited); màn này chỉ lọc ra để xem lại nhanh. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, ov = null;
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var IC = {
    back: '<path d="m15 5-7 7 7 7"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.700"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  function bad() { SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません'), 3000, true); }
  function edit(f) { return createImageBitmap(f, { imageOrientation: 'from-image' }).then(function (b) { SH.portrait.editPhoto(b, { name: f.name }); }).catch(bad); }
  function input(cam) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.capture = 'environment'; i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = function () { var f = i.files && i.files[0]; i.remove(); if (f) edit(f); }; return i;
  }
  function pick() { SH.files.source(input()); }
  function shoot() { input(true).click(); }
  function close() { if (ov) { ov.remove(); ov = null; document.removeEventListener('sh:files', draw); } }
  function list() { return SH.files.list().then(function (a) { return a.filter(function (r) { return r.edited; }); }); }
  function open() {
    close(); ov = document.createElement('div'); ov.className = 'sc-ov dc-list pa-ov';
    ov.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">' + svg('back') + '</button><b>' + T('Chỉnh ảnh', 'Edit photos', '写真編集') + '</b><span></span></div><div class="sc-bd"><div class="pa-grid"></div></div>' +
      '<div class="sc-ft pa-ft"><button class="pa-sq" data-a="cam">' + svg('cam') + T('Chụp', 'Camera', '撮影') + '</button><button class="btnp btn3d" data-a="pick">' + svg('img') + T('Chọn ảnh', 'Choose photo', '写真を選ぶ') + '</button></div>';
    document.body.appendChild(ov);
    ov.querySelector('.sc-x').onclick = close; ov.querySelector('[data-a=pick]').onclick = pick; ov.querySelector('[data-a=cam]').onclick = shoot;
    ov.querySelector('.pa-grid').onclick = function (e) { var b = e.target.closest('[data-k]'); if (b) view(b.dataset.k); };
    document.addEventListener('sh:files', draw); draw();
  }
  function view(k) { return list().then(function (a) { var r = a.filter(function (x) { return x.k === k; })[0]; if (r) SH.files.viewImg(r); }); }
  function cells(a) { return a.map(function (r) { return '<button data-k="' + SH.esc(r.k) + '"><i>' + SH.files.pic(r) + '</i><b>' + SH.esc(SH.files.title(r)) + '</b><small>' + SH.chat.day(r.created) + '</small></button>'; }).join(''); }
  function draw() {
    list().then(function (a) {
      if (!ov) return; var g = ov.querySelector('.pa-grid'), m = {}; a.forEach(function (r) { m[r.k] = r; });
      g.innerHTML = cells(a) || '<div class="empty"><b>' + T('Chưa có ảnh đã chỉnh', 'No edited photos yet', '編集した写真はまだありません') + '</b></div>'; SH.files.fill(g, m);
    }).catch(function (e) { if (window.console) console.warn(e); });
  }
  SH.photoEdit = { open: open, pick: pick, edit: edit, view: view, cells: cells };
})();
