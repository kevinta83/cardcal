/* Ví giấy tờ trên máy tính: thư mục bên trái, lưới khung ở giữa, chi tiết bên phải, chuột phải, kéo thả.
   Dùng chung dữ liệu và hộp thoại với bản điện thoại (wallet/wallet.js, SH.wallet.kit). */
(function () {
  'use strict';
  var D = window.DK, SH = window.SalesHub; if (!D || !SH || !SH.wallet || !SH.wallet.kit) return;
  var K = SH.wallet.kit, T = D.T, ic = D.ic, st = D.st, A = D.A, P = D.P, esc = SH.esc, $ = D.$, b3 = D.ui.b3, gh = D.ui.gh;
  var WL = { list: null, sig: '' }, urls = [], cm = null, shown = '';
  st.wf = st.wf || ''; st.wsel = st.wsel || ''; st.wq = st.wq || ''; st.wat = 0;

  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function sigOf(a) { return JSON.stringify(a.map(function (r) { return [r.id, r.f, r.name, r.emo, r.ord, (r.photos || []).map(function (p) { return p.id; }), r.exp, (r.fields || []).length]; })); }
  function due(r) { var x = r.exp; return x && x.on && x.date ? K.daysTo(x.date) : null; }
  function soon(r) { var n = due(r); return n != null && n <= 60; }
  function inFolder(r) { return !st.wf || (st.wf === 'exp' ? soon(r) : r.f === st.wf); }
  function hit(r) {
    var q = plain(st.wq).trim(); if (!q) return true;
    return plain([r.name, r.emo].concat((r.fields || []).filter(function (f) { return !K.secretLabel(f.l); }).map(function (f) { return f.l + ' ' + f.v; })).join(' ')).indexOf(q) >= 0;
  }
  function shownList() { return (WL.list || []).filter(function (r) { return (st.wq ? true : inFolder(r)) && hit(r); }); }
  function byId(id) { return (WL.list || []).filter(function (r) { return r.id === id; })[0]; }
  function folderName(id) { var f = K.FOLD.filter(function (x) { return x.id === id; })[0]; return f ? K.fname(f) : ''; }
  function count(f) { return (WL.list || []).filter(function (r) { return f === 'exp' ? soon(r) : f ? r.f === f : true; }).length; }
  function sizeOf(r) { return r.photos.reduce(function (n, p) { return n + (p.size || 0); }, 0); }
  function chip(r) {
    var n = due(r); if (n == null) return '';
    return '<span class="wlx' + (n < 0 ? ' bad' : n <= 30 ? ' soon' : '') + '">' + (n < 0 ? T('Đã hết hạn ', 'Expired ', '期限切れ ') : T('Hết hạn ', 'Expires ', '期限 ')) + K.fmtD(r.exp.date) + '</span>';
  }

  /* ---------- hình ---------- */
  function folderTile(id, art, name, n, on) {
    return '<button class="wlfo' + (on ? ' on' : '') + '" data-a="wf:' + id + '"' + (art ? ' data-dz="' + id + '"' : '') + '><i>' + (art || '') + '</i><span><b>' + esc(name) + '</b><small>' + (n ? n + ' ' + T('khung', n > 1 ? 'items' : 'item', '件') : T('Chưa có', 'Empty', 'まだありません')) + '</small></span></button>';
  }
  function left() {
    var o = '<div class="wlfh">' + T('Thư mục', 'Folders', 'フォルダ') + '</div>';
    K.FOLD.forEach(function (f) { o += folderTile(f.id, SH.wallet.art(f.id), K.fname(f), count(f.id), st.wf === f.id); });
    var all = count(''), ex = count('exp');
    return o + '<div class="wlsep"></div><button class="wlq' + (!st.wf ? ' on' : '') + '" data-a="wf:"><span>' + T('Tất cả', 'All', 'すべて') + '</span><em>' + all + '</em></button>' +
      '<button class="wlq' + (st.wf === 'exp' ? ' on' : '') + (ex ? ' hot' : '') + '" data-a="wf:exp"><span>' + T('Sắp hết hạn', 'Expiring soon', 'もうすぐ期限') + '</span><em>' + ex + '</em></button>' +
      '<p class="wlnote">' + ic('lock') + T('Tự đồng bộ giữa các máy của anh, đi thẳng từ máy sang máy, không qua máy chủ. Không vào file sao lưu.', 'Syncs between your own devices, device to device, never through a server. Not in backups.', 'ご自身の端末間で直接同期され、サーバーは経由しません。バックアップには含まれません。') + '</p>';
  }
  function card(r) {
    var im = r.photos.filter(function (p) { return !K.isFile(p); })[0], fl = r.photos.filter(K.isFile)[0], n = r.photos.length;
    var cov = im ? '<img alt="" draggable="false" src="' + esc(im.thumb) + '">' : fl ? '<div class="wlfi">' + K.badge(fl) + '<span>' + esc(fl.name) + '</span></div>' : '<div class="wlfi"></div>';
    return '<div class="wlc' + (st.wsel === r.id ? ' on' : '') + '" data-w="' + esc(r.id) + '" data-a="wsel:' + esc(r.id) + '" draggable="true"><div class="wlct">' + (r.emo ? '<span>' + esc(r.emo) + '</span>' : '') + '<b>' + esc(r.name) + '</b>' + (n > 1 ? '<em>' + n + '</em>' : '') + '</div>' +
      '<div class="wlcp">' + cov + '</div><div class="wlcf"><small>' + esc(folderName(r.f)) + '</small>' + chip(r) + '</div>' + (r.fields && r.fields.length ? '<span class="wlbk" role="button" data-a="wbk:' + esc(r.id) + '" aria-label="' + T('Xem nhanh thông tin', 'Quick info', 'クイック表示') + '">' + SH.wallet.bookIcon + '</span>' : '') + '</div>';
  }
  function grid() {
    var a = shownList(), add = '<button class="wlc wlnew" data-a="wnew"><i>' + ic('plus') + '</i><b>' + T('Khung mới', 'New item', '新規') + '</b><small>' + T('hoặc kéo file vào đây', 'or drop files here', 'ファイルをここにドロップ') + '</small></button>';
    if (!WL.list) return '<div class="wlnone">' + T('Đang mở Ví…', 'Opening Wallet…', '読み込み中…') + '</div>';
    if (!a.length && (st.wq || st.wf === 'exp')) return '<div class="wlnone">' + ic(st.wq ? 'search' : 'check') + '<b>' + (st.wq ? T('Không tìm thấy', 'No matches', '見つかりません') : T('Chưa có giấy tờ nào sắp hết hạn', 'Nothing is expiring soon', '期限が近いものはありません')) + '</b></div>';
    return a.map(card).join('') + (st.wq || st.wf === 'exp' ? '' : add);
  }
  function info(r) {
    var f = r.fields || []; if (!f.length) return '';
    return '<div class="wlin"><h4>' + T('Thông tin', 'Info', '情報') + '</h4>' + f.map(function (x, i) {
      var sec = x.secret || K.secretLabel(x.label);
      return '<div class="wlir"><span>' + esc(x.label) + '</span><b>' + (sec ? '••••••' : esc(x.value)) + '</b><button class="wlcp1" data-a="wcopy:' + esc(r.id) + ':' + i + '" title="' + T('Sao chép', 'Copy', 'コピー') + '" aria-label="' + T('Sao chép', 'Copy', 'コピー') + '">' + ic('cp') + '</button></div>';
    }).join('') + '</div>';
  }
  function side() {
    var r = byId(st.wsel); if (!r) return '';
    var at = Math.min(st.wat || 0, r.photos.length - 1), p = r.photos[at], n = r.photos.length, mb = K.mbs(sizeOf(r));
    var pv = !p ? '' : K.isFile(p) ? '<div class="wlfb">' + K.badge(p) + '<b>' + esc(p.name) + '</b><small>' + K.mbs(p.size || 0) + '</small></div>' : '<img alt="" data-b="' + esc(p.id) + '" src="' + esc(p.thumb) + '">';
    return '<div class="wlpv" data-a="wopen:' + esc(r.id) + ':' + at + '" title="' + T('Bấm để phóng to', 'Click to enlarge', 'クリックで拡大') + '">' + pv + '</div>' +
      (n > 1 ? '<div class="wlth">' + r.photos.map(function (q, i) { return '<button class="' + (i === at ? 'on' : '') + '" data-a="wat:' + i + '">' + (K.isFile(q) ? '<span>' + K.badge(q) + '</span>' : '<img alt="" src="' + esc(q.thumb) + '">') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="wlh2"><h2 class="el2">' + (r.emo ? esc(r.emo) + ' ' : '') + esc(r.name) + '</h2><button class="wlcp1" data-a="wmenu:' + esc(r.id) + '" aria-label="' + T('Thêm', 'More', 'その他') + '">' + ic('dots') + '</button></div><p class="wlmeta">' + esc(folderName(r.f)) + ' · ' + n + ' ' + T('file', n > 1 ? 'files' : 'file', 'ファイル') + ' · ' + mb + '</p>' + chip(r) +
      '<div class="wlbt"><button class="b3" data-a="wopen:' + esc(r.id) + ':' + at + '">' + ic('expand') + T('Phóng to', 'Enlarge', '拡大') + '</button><button class="gh" data-a="wshare:' + esc(r.id) + '">' + ic('share') + T('Chia sẻ', 'Share', '共有') + '</button>' +
      '<button class="gh" data-a="wedit:' + esc(r.id) + '">' + ic('edit') + T('Sửa', 'Edit', '編集') + '</button></div>' + info(r);
  }

  /* ---------- trang ---------- */
  P.wallet = function () {
    if (SH.wallet.locked()) return lockedPage();
    var title = st.wq ? T('Kết quả tìm kiếm', 'Search results', '検索結果') : st.wf === 'exp' ? T('Sắp hết hạn', 'Expiring soon', 'もうすぐ期限') : st.wf ? folderName(st.wf) : T('Tất cả giấy tờ', 'All documents', 'すべての書類');
    if (st.wsel && WL.list && !byId(st.wsel)) st.wsel = '';
    var sd = side();
    var hd = '<header class="hd"><h1>' + T('Ví giấy tờ', 'Wallet', '書類ウォレット') + '</h1><div class="r"><div class="f" style="margin:0"><div class="in">' + ic('search') + '<input id="wlQ" type="search" value="' + esc(st.wq) + '" placeholder="' + T('Tìm tên hoặc thông tin', 'Search name or info', '名前・情報の検索') + '"></div></div>' +
      gh('lock', T('Khoá Ví', 'Lock', 'ロック'), 'wlock') + gh('plus', T('Khung mới', 'New item', '新規'), 'wnew') + gh('down', T('Thêm file', 'Add files', 'ファイルの追加'), 'wadd') + '</div></header>';
    return '<div class="main h">' + hd + '<div class="main wlpc' + (sd ? '' : ' one') + '" data-drop="wallet"><section class="p wlf" id="wlF">' + left() + '</section>' +
      '<section class="p wlm"><div class="wlbar"><h3>' + esc(title) + '</h3><span>' + shownList().length + ' ' + T('khung', 'items', '件') + '</span></div><div class="scr wlg" id="wlG">' + grid() + '</div></section>' +
      '<section class="p wls" id="wlS"' + (sd ? '' : ' hidden') + '>' + sd + '</section></div></div>';
  };
  P.wallet.after = function () {
    // ảnh lớn ở khung bên phải: bấm để xem toàn trang, phóng to
    var pv = $('#dk .wlpv'); if (pv && !pv.dataset.zoomOn) { pv.dataset.zoomOn = '1'; pv.addEventListener('click', function (e) { var im = e.target.closest('img'); var rr = st.wsel && byId(st.wsel); if (im) SH.wallet.zoom(im.src, rr ? rr.name : ''); }); }
    if (SH.wallet.locked()) { if (!unlocking) A.wunlock(); return; }
    var q = $('#wlQ'); if (q) q.oninput = function () { st.wq = q.value; var g = $('#wlG'); if (g) g.innerHTML = grid(); var h = $('#dk .wlbar'); if (h) { h.querySelector('h3').textContent = st.wq ? T('Kết quả tìm kiếm', 'Search results', '検索結果') : st.wf ? folderName(st.wf) || T('Sắp hết hạn', 'Expiring soon', 'もうすぐ期限') : T('Tất cả giấy tờ', 'All documents', 'すべての書類'); h.querySelector('span').textContent = shownList().length + ' ' + T('khung', 'items', '件'); } };
    fullImg();
    K.list().then(function (a) { var s = sigOf(a); if (WL.list && s === WL.sig) return; WL.list = a; WL.sig = s; if ($('#dk .wlpc')) D.draw(); });
  };
  /* ---------- khoá Ví (PIN và Face ID / Windows Hello riêng của máy này) ---------- */
  var unlocking = false;
  function lockedPage() {
    return '<div class="main h"><header class="hd"><h1>' + T('Ví giấy tờ', 'Wallet', '書類ウォレット') + '</h1></header><div class="main wlpc one"><section class="p wlm" style="display:grid;place-items:center"><div class="wllock">' + ic('lock') +
      '<b>' + T('Ví đang khoá', 'Wallet is locked', 'ウォレットはロック中') + '</b><button class="b3" data-a="wunlock">' + T('Mở khoá', 'Unlock', 'ロック解除') + '</button></div></section></div></div>';
  }
  A.wunlock = function () {
    if (unlocking) return; unlocking = true;
    SH.wallet.guard().then(function () { unlocking = false; D.draw(); }, function () { unlocking = false; });
  };
  A.wlock = function () { SH.wallet.options(); };
  // ảnh lớn của khung đang chọn: thay ảnh thu nhỏ bằng bản đầy đủ
  function fullImg() {
    urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = [];
    document.querySelectorAll('#dk .wlpv img[data-b]').forEach(function (im) { K.blob(im.dataset.b).then(function (b) { if (!b || !im.isConnected) return; var u = URL.createObjectURL(b); urls.push(u); im.src = u; }); });
  }
  document.addEventListener('sh:wallet', function () { WL.sig = ''; if ($('#dk .wlpc')) D.changed(); });

  /* ---------- xem lớn ---------- */
  function lightbox(r, at) {
    var box = document.createElement('div'), cur = Math.max(0, Math.min(r.photos.length - 1, at || 0)), url = '';
    box.className = 'wlbox'; box.tabIndex = -1;
    function show() {
      var p = r.photos[cur]; if (url) { URL.revokeObjectURL(url); url = ''; }
      box.innerHTML = '<div class="wlbh"><b>' + (r.emo ? esc(r.emo) + ' ' : '') + esc(r.name) + '</b><span>' + (cur + 1) + ' / ' + r.photos.length + '</span><div><button data-x="share">' + ic('share') + T('Chia sẻ mục này', 'Share this one', 'この項目のみ共有') + '</button><button data-x="close" aria-label="' + T('Đóng', 'Close', '閉じる') + '">' + ic('x') + '</button></div></div>' +
        '<div class="wlbb">' + (r.photos.length > 1 ? '<button class="wln l" data-x="prev" aria-label="‹">' + ic('l') + '</button>' : '') + '<div class="wlbi">' + (K.isFile(p) ? '<div class="wlfb big">' + K.badge(p) + '<b>' + esc(p.name) + '</b><small>' + K.mbs(p.size || 0) + '</small><button class="b3" data-x="openfile">' + T('Mở file', 'Open file', 'ファイルの表示') + '</button></div>' : '<img alt="" src="' + esc(p.thumb) + '">') + '</div>' + (r.photos.length > 1 ? '<button class="wln r" data-x="next" aria-label="›">' + ic('r') + '</button>' : '') + '</div>';
      if (!K.isFile(p)) K.blob(p.id).then(function (b) { var im = box.querySelector('.wlbi img'); if (!b || !im) return; url = URL.createObjectURL(b); im.src = url; });
    }
    function close() { if (url) URL.revokeObjectURL(url); document.removeEventListener('keydown', key, true); box.remove(); }
    function go(d) { cur = (cur + d + r.photos.length) % r.photos.length; show(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); }
    box.onclick = function (e) {
      var zi = e.target.closest('.wlbi img'); if (zi) { SH.wallet.zoom(zi.src, r.name); return; }
      var b = e.target.closest('[data-x]'); if (!b) { if (!e.target.closest('.wlbi img,.wlbh,.wlfb')) close(); return; } var x = b.dataset.x;
      if (x === 'close') close(); else if (x === 'prev') go(-1); else if (x === 'next') go(1);
      else if (x === 'share') K.files(r, r.photos[cur]).then(K.shareFiles).catch(K.fail);
      else if (x === 'openfile') K.files(r, r.photos[cur]).then(function (a) { if (a[0]) SH.view.open(a[0]); }).catch(K.fail);
    };
    document.addEventListener('keydown', key, true); document.body.appendChild(box); show(); box.focus();
    K.touch(r).catch(function () { });
  }

  /* ---------- việc làm ---------- */
  function defFolder() { return K.FOLD.some(function (f) { return f.id === st.wf; }) ? st.wf : 'id'; }
  function pickFiles(fid) {
    var i = document.createElement('input'); i.type = 'file'; i.multiple = true;
    i.onchange = function () { if (i.files.length) take([].slice.call(i.files), fid); };
    i.click();
  }
  function take(fs, fid) { K.filesToShots(fs).then(function (s) { if (s.length) K.toWallet(s, fid || defFolder()); }).catch(K.fail); }
  var phone = SH.wallet.open; SH.wallet.open = function () { return window.DKS && window.DKS.popup ? phone() : D.go('wallet'); };   // máy tính: mở trang riêng thay vì hộp thoại cỡ điện thoại
  SH.walletPC = { drop: function (fs) { take(fs, defFolder()); } };
  A.wf = function (f) { st.wf = f || ''; st.wq = ''; st.wsel = ''; D.draw(); };
  A.wsel = function (id) { if (st.wsel === id) return; st.wsel = id; st.wat = 0; D.draw(); };
  A.wat = function (i) { st.wat = +i; D.draw(); };
  A.wnew = function () { K.edit(null, defFolder()); };
  A.wadd = function () { pickFiles(defFolder()); };
  A.wopen = function (id, at) { var r = byId(id); if (r && r.photos.length) lightbox(r, +at || 0); };
  A.wshare = function (id) { var r = byId(id); if (r) K.files(r).then(K.shareFiles).catch(K.fail); };
  A.wedit = function (id) { var r = byId(id); if (r) K.getK(id).then(function (x) { if (x) K.edit(x); }); };
  A.wbk = function (id) { K.getK(id).then(function (r) { if (r && r.fields && r.fields.length) SH.wallet.info(r); }); };
  A.wcopy = function (id, i) { var r = byId(id), f = r && (r.fields || [])[+i]; if (f) K.copyText(f.value); };
  A.wmenu = function (id) { var b = document.querySelector('#wlS [data-a="wmenu:' + id + '"]'); if (!b) return; var q = b.getBoundingClientRect(); menu({ clientX: q.left, clientY: q.bottom + 4, preventDefault: function () { } }, id); };
  function del(id) { var r = byId(id); if (r) K.askDel(r, function () { if (st.wsel === id) st.wsel = ''; }); }

  /* ---------- chuột phải ---------- */
  function closeMenu() { if (cm) { cm.remove(); cm = null; } }
  function menu(e, id) {
    closeMenu(); e.preventDefault(); var r = byId(id); if (!r) return;
    if (st.wsel !== id) { st.wsel = id; st.wat = 0; D.draw(); }
    var l = [['open', T('Mở', 'Open', '開く'), 'Enter'], ['share', T('Chia sẻ', 'Share', '共有'), ''], ['edit', T('Sửa', 'Edit', '編集'), 'F2'], ['move', T('Chuyển thư mục', 'Move to folder', 'フォルダの移動'), ''], ['del', T('Xóa', 'Delete', '削除'), 'Del']];
    cm = document.createElement('div'); cm.className = 'pcm';
    cm.innerHTML = l.map(function (x) { return '<button data-x="' + x[0] + '"' + (x[0] === 'del' ? ' class="del"' : '') + '><span>' + x[1] + '</span><kbd>' + x[2] + '</kbd></button>'; }).join('');
    ($('#dk') || document.body).appendChild(cm);
    var w = cm.offsetWidth, h = cm.offsetHeight; cm.style.left = Math.min(e.clientX, innerWidth - w - 8) + 'px'; cm.style.top = Math.min(e.clientY, innerHeight - h - 8) + 'px';
    cm.onclick = function (ev) {
      var b = ev.target.closest('button'); if (!b) return; var x = b.dataset.x; closeMenu();
      if (x === 'open') A.wopen(id, 0); else if (x === 'share') A.wshare(id); else if (x === 'edit') A.wedit(id); else if (x === 'move') K.getK(id).then(function (q) { if (q) K.move(q); }); else if (x === 'del') del(id);
    };
  }
  document.addEventListener('contextmenu', function (e) { var c = e.target.closest('#dk .wlc[data-w]'); if (c) return menu(e, c.dataset.w); if (cm) closeMenu(); });
  document.addEventListener('mousedown', function (e) { if (cm && !e.target.closest('.pcm')) closeMenu(); }, true);
  document.addEventListener('dblclick', function (e) { var c = e.target.closest('#dk .wlc[data-w]'); if (c) A.wopen(c.dataset.w, 0); });
  document.addEventListener('keydown', function (e) {
    if (!$('#dk .wlpc') || document.querySelector('.sh-sheet,.wlbox,.vw') || e.isComposing) return;
    var t = e.target; if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
    if (e.key === 'Escape') { closeMenu(); if (st.wsel) { st.wsel = ''; D.draw(); } return; }
    if (!st.wsel) return;
    if (e.key === 'Enter') { e.preventDefault(); A.wopen(st.wsel, 0); } else if (e.key === 'F2') { e.preventDefault(); A.wedit(st.wsel); } else if (e.key === 'Delete') { e.preventDefault(); del(st.wsel); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      var a = shownList(), i = a.map(function (r) { return r.id; }).indexOf(st.wsel), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1; if (i < 0 || !a.length) return;
      e.preventDefault(); st.wsel = a[Math.max(0, Math.min(a.length - 1, i + d))].id; st.wat = 0; D.draw();
    }
  });

  /* ---------- kéo thả ---------- */
  var drag = '';
  document.addEventListener('dragstart', function (e) { var c = e.target.closest && e.target.closest('#dk .wlc[data-w]'); if (!c) return; drag = c.dataset.w; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'wl:' + drag); c.classList.add('drag'); });
  document.addEventListener('dragend', function () { drag = ''; document.querySelectorAll('#dk .wlc.drag,#dk .wlc.dz,#dk .wlfo.dz').forEach(function (x) { x.classList.remove('drag', 'dz'); }); });
  function target(e) { return e.target.closest && (e.target.closest('#dk .wlfo[data-dz]') || e.target.closest('#dk .wlc[data-w]:not(.drag)')); }
  document.addEventListener('dragover', function (e) {
    var tt = target(e), files = e.dataTransfer && [].indexOf.call(e.dataTransfer.types, 'Files') >= 0;
    document.querySelectorAll('#dk .wlc.dz,#dk .wlfo.dz').forEach(function (x) { x.classList.remove('dz'); });
    if (!tt || (!drag && !files)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = drag ? 'move' : 'copy'; tt.classList.add('dz');
  });
  document.addEventListener('drop', function (e) {
    var tt = target(e), files = e.dataTransfer && [].indexOf.call(e.dataTransfer.types, 'Files') >= 0;
    if (!tt || (!drag && !files)) return;
    e.preventDefault(); e.stopPropagation();
    if (files) { var fid = tt.dataset.dz || (byId(tt.dataset.w) || {}).f; return take([].slice.call(e.dataTransfer.files), fid); }
    var id = drag; drag = ''; if (!id) return;
    var r = byId(id); if (!r) return;
    if (tt.dataset.dz) { K.getK(id).then(function (x) { return x && K.moveTo(x, tt.dataset.dz); }).then(function () { SH.toast(T('Đã chuyển', 'Moved', '移動しました')); }); return; }
    var dst = byId(tt.dataset.w); if (!dst || dst.f !== r.f) return SH.toast(T('Chỉ đổi chỗ trong cùng thư mục. Kéo vào thư mục bên trái để chuyển.', 'Reorder inside one folder. Drop on a folder at the left to move.', '同じフォルダ内でだけ並べ替えできます。移動は左のフォルダへドロップ。'), 3000);
    K.reorderTo(id, dst.id);
  }, true);
})();
