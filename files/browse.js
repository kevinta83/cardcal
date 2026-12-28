/* MeishiDesk — Kho file trên điện thoại: ba kho (PDF, Ảnh, File khác), Thư mục của tôi, thư mục trong kho,
 * ba kiểu xem (danh sách, icon nhỏ, icon lớn), Chọn nhiều, giữ để mở menu (Sao chép, Cắt, Dán, Xóa), giữ rồi kéo để chuyển.
 * Dữ liệu và quy tắc nằm ở files/folders.js; phần hiện file nằm ở files/files.js. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var F = SH.files, FD = SH.folders;
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); }, esc = function (s) { return SH.esc(s); };
  var IC = {
    add: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M12 18v-7m-3 4 3 3 3-3"/>', pics: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', go: '<path d="m9 5 7 7-7 7"/>',
    L: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    S: '<rect x="3" y="3" width="4" height="4" rx="1"/><rect x="10" y="3" width="4" height="4" rx="1"/><rect x="17" y="3" width="4" height="4" rx="1"/><rect x="3" y="10" width="4" height="4" rx="1"/><rect x="10" y="10" width="4" height="4" rx="1"/><rect x="17" y="10" width="4" height="4" rx="1"/><rect x="3" y="17" width="4" height="4" rx="1"/><rect x="10" y="17" width="4" height="4" rx="1"/><rect x="17" y="17" width="4" height="4" rx="1"/>',
    R: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    newf: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6m-3-3h6"/>',
    open: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    cut: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.1 16 18 4M15.9 16 6 4"/>', paste: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>',
    ren: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', move: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 13h6m-2.5-2.5L15 13l-2.5 2.5"/>',
    sel: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>', por: '<circle cx="12" cy="9" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
    vid: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5z"/>', pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>', oth: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>', img: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5L6 21"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + IC[k] + '</svg>'; }
  function files(n) { return T(n + ' file', n + (n === 1 ? ' file' : ' files'), n + '件'); }
  function items(n) { return T(n + ' mục', n + (n === 1 ? ' item' : ' items'), n + '件'); }

  var ov = null, cur = '', data = null, sel = false, pick = {}, turn = 0, skip = 0;

  /* ---------- hình các thành phần ---------- */
  function kho(k, all) {
    var n = FD.khoCount(k, all), cap = k === 'img' ? T(n + ' ảnh', n + (n === 1 ? ' photo' : ' photos'), n + '枚') : files(n), peek;
    if (k === 'pdf') peek = '<span class="kpf">PDF</span><span class="kpf">PDF</span>';
    else if (k === 'oth') peek = '<span class="kpf d">DOC</span><span class="kpf x">XLS</span>';
    else peek = all.filter(function (r) { return r.kind === 'img' && !r.por; }).slice(0, 2).map(function (r) { return '<span class="kpf ph" data-kt="' + esc(r.k) + '"></span>'; }).join('') || '<span class="kpf ph"></span><span class="kpf ph"></span>';
    var fr = SH.inbox && SH.inbox.fresh(), nw = fr && (fr[k] || (k === 'oth' && fr.vid));        // file mới từ iPhone: kho rung đến khi mở xem
    return '<div class="kfk-w' + (nw ? ' fresh' : '') + '" data-drop="k:' + k + '"><button class="kfk ' + k + '" data-a="go" data-id="k:' + k + '" aria-label="' + esc(FD.kname(k)) + '"><span class="bk"></span><span class="pk">' + peek + '</span><span class="ft"></span><span class="ic">' + svg(k) + '</span></button><b>' + esc(FD.kname(k)) + '</b><small>' + cap + '</small></div>';
  }
  function chk(id) { return sel ? '<i class="chk' + (pick[id] ? ' on' : '') + '"></i>' : ''; }
  function foldPic(s, w) { return '<span class="kd' + (s.def ? ' d-' + s.glyph : '') + '"' + (w ? ' style="--w:' + w + 'px"' : '') + '><i></i>' + (s.def ? '<b class="kgl">' + svg(s.glyph) + '</b>' : '') + '</span>'; }
  function foldCount(s, all) { var n = s.def ? FD.files(s.id, all).length : FD.count(s.id, all); return files(n); }
  function tileF(s, all) {
    var id = 'g:' + s.id;
    return '<button class="ki' + (pick[id] ? ' kfsel' : '') + '" data-a="item" data-t="g" data-id="' + esc(s.id) + '" data-drop="' + esc(s.id) + '">' + chk(id) + foldPic(s) + '<b>' + esc(s.name) + '</b><small>' + foldCount(s, all) + '</small></button>';
  }
  function tileR(r) {
    var id = 'f:' + r.k;
    return '<button class="ki' + (pick[id] ? ' kfsel' : '') + '" data-a="item" data-t="f" data-id="' + esc(r.k) + '"><span class="pw">' + chk(id) + F.pic(r) + '</span><b>' + esc(F.title(r)) + '</b><small>' + F.mb(r.size) + '</small></button>';
  }
  function rowF(s, all) {
    var id = 'g:' + s.id;
    return '<div class="kr' + (pick[id] ? ' kfsel' : '') + '" data-a="item" data-t="g" data-id="' + esc(s.id) + '" data-drop="' + esc(s.id) + '">' + chk(id) + foldPic(s, 44) + '<span><b>' + esc(s.name) + '</b><small>' + T('Thư mục, ', 'Folder, ', 'フォルダ、') + foldCount(s, all) + '</small></span></div>';
  }
  function rowR(r) {
    var id = 'f:' + r.k;
    return '<div class="kf-r' + (pick[id] ? ' kfsel' : '') + ' kfr" data-a="item" data-t="f" data-id="' + esc(r.k) + '"><button tabindex="-1">' + chk(id) + F.pic(r) + '<span><b>' + esc(F.title(r)) + '</b><small>' + F.sub(r) + '</small></span></button><button class="kf-s" data-a="more" aria-label="' + T('Thêm', 'More', 'その他') + '"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg></button></div>';
  }
  function newTile(m) {
    if (m === 'R') return '<button class="kr kr-new" data-a="newf"><span class="kd new" style="--w:44px"><i></i><b>+</b></span><span><b>' + T('Thư mục mới', 'New folder', '新しいフォルダ') + '</b></span></button>';
    return '<button class="ki" data-a="newf"><span class="kd new"><i></i><b>+</b></span><b>' + T('Thư mục mới', 'New folder', '新しいフォルダ') + '</b><small>&nbsp;</small></button>';
  }
  function modes(on) { return '<div class="kv-m">' + ['R', 'S', 'L'].map(function (k) { return '<button class="' + (k === on ? 'on' : '') + '" data-a="mode" data-m="' + k + '" aria-label="' + { R: T('Danh sách', 'List', 'リスト'), S: T('Icon nhỏ', 'Small icons', '小アイコン'), L: T('Icon lớn', 'Large icons', '大アイコン') }[k] + '">' + svg(k) + '</button>'; }).join('') + '</div>'; }
  function grid(list, m) { return list.length ? '<div class="' + (m === 'S' ? 'kgS' : 'kgL') + '">' + list.join('') + '</div>' : ''; }
  function body(d) {
    var m = FD.mode(), all = d.all, fo = d.subs, fi = d.files, out = '';
    if (m === 'R') out = fo.map(function (s) { return rowF(s, all); }).join('') + (d.canNew ? newTile('R') : '') + fi.map(rowR).join('');
    else out = grid(fo.map(function (s) { return tileF(s, all); }).concat(d.canNew ? [newTile(m)] : []), m) + (fi.length ? '<div class="kf-gap"></div>' + grid(fi.map(tileR), m) : '');
    return out;
  }
  function crumbs(d) {
    var p = [{ id: '', name: T('Kho file', 'Files', 'ファイル') }].concat(d.path);
    return '<div class="crumb">' + p.map(function (c, i) { return i === p.length - 1 ? '<b>' + esc(c.name) + '</b>' : '<span data-a="go" data-id="' + esc(c.id) + '" data-drop="' + esc(c.id) + '">' + esc(c.name) + '</span>›'; }).join('') + '</div>';
  }
  function trips() {
    if (!SH.receipts || !SH.trips) return ''; var n = SH.receipts.count();
    return '<button class="kf-sub kf-rc" data-a="rc"><span><i class="rc-fd"><i></i></i></span><b>' + T('Chứng từ công tác', 'Trip receipts', '出張の領収書') + '</b><small>' + n + '</small>' + svg('go') + '</button>';
  }
  function row(r) { return '<div class="kf-r" data-t="f" data-id="' + esc(r.k) + '"><button data-a="file">' + F.pic(r) + '<span><b>' + esc(F.title(r)) + '</b><small>' + F.sub(r) + '</small></span></button><button class="kf-s" data-a="share" aria-label="' + T('Chia sẻ', 'Share', '共有') + '">' + svg('share') + '</button></div>'; }

  /* ---------- vẽ ---------- */
  function draw() {
    if (!ov) return; var me = ++turn; if (!FD.exists(cur)) cur = '';
    FD.view(cur).then(function (d) { if (!ov || me !== turn) return; data = d; paint(); }).catch(function (e) { console.warn('files', e); });
  }
  function title() { return sel ? T('Đã chọn ' + Object.keys(pick).length, Object.keys(pick).length + ' selected', Object.keys(pick).length + '件選択') : cur ? FD.name(cur) : T('Kho file', 'Files', 'ファイル'); }
  function paint() {
    var d = data, m = FD.mode(), b = ov.querySelector('.sc-bd'), y = b ? b.scrollTop : 0, home = !cur, scrollerHtml;
    // khung
    if (!ov.querySelector('.sc-hd')) ov.innerHTML = '<div class="sc-hd"></div><div class="sc-bd"></div><div class="kf-dock"></div><div class="sc-ft"></div>';
    ov.querySelector('.sc-hd').innerHTML = '<button class="sc-x" data-a="back" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b>' + esc(title()) + '</b><span class="kf-hr"><button class="sel-b' + (sel ? ' on' : '') + '" data-a="sel">' + (sel ? T('Xong', 'Done', '完了') : T('Chọn', 'Select', '選択')) + '</button></span>';
    b = ov.querySelector('.sc-bd');
    if (home) {
      b.innerHTML = '<div class="kfk-g">' + FD.KHO.map(function (k) { return kho(k, d.all); }).join('') + '</div><div class="kf-sep"></div>' +
        '<div class="kv-hd"><h3>' + T('Thư mục của tôi', 'My folders', 'マイフォルダ') + '</h3>' + modes(m) + '</div>' + body(d) +
        '<div class="kf-gap"></div>' + trips() + (d.all.length ? '<h3 class="kf-h">' + T('Mới nhất', 'Recent', '最近') + '</h3>' + d.all.slice().sort(FD.sorter).slice(0, 10).map(row).join('') : '');
    } else {
      b.innerHTML = '<div class="kv-hd kv-cr">' + crumbs(d) + modes(m) + '</div>' + (sel ? '<div class="kf-all"><button class="sel-b" data-a="all">' + T('Chọn tất cả', 'Select all', 'すべて選択') + '</button></div>' : '') + body(d) +
        (!d.subs.length && !d.files.length && !d.canNew ? '<div class="empty"><b>' + T('Chưa có gì ở đây', 'Nothing here yet', 'まだ何もありません') + '</b></div>' : '');
    }
    b.scrollTop = y; var map = {}; d.all.forEach(function (r) { map[r.k] = r; }); F.fill(b, map);
    foot(); dock();
  }
  function addLabel() { var s = FD.scope(cur); return s === 'img' ? T('Thêm ảnh', 'Add photos', '写真を追加') : s === 'pdf' ? T('Thêm PDF', 'Add PDFs', 'PDFを追加') : T('Thêm file', 'Add files', 'ファイルを追加'); }
  function foot() {
    var f = ov.querySelector('.sc-ft'); f.style.display = sel ? 'none' : '';
    if (!cur) f.innerHTML = '<div class="dc-row2"><button class="dc-sq" data-a="add" aria-label="' + T('Thêm file', 'Add files', 'ファイルを追加') + '">' + svg('add') + '</button><button class="dc-sq" data-a="album" aria-label="' + T('Tạo PDF từ ảnh', 'PDF from photos', '写真からPDF作成') + '">' + svg('pics') + '</button><button class="btnp btn3d" data-a="new">' + T('Quét mới', 'New scan', '新規スキャン') + '</button></div>';
    else if (cur === 'dfl:por') f.innerHTML = '<button class="btnp btn3d" data-a="por">' + T('Mở Ảnh chân dung', 'Open ID photos', '証明写真を開く') + '</button>';
    else f.innerHTML = '<div class="dc-row2">' + (FD.isDef(cur) ? '' : '<button class="dc-sq" data-a="newf" aria-label="' + T('Thư mục mới', 'New folder', '新しいフォルダ') + '">' + svg('newf') + '</button>') + '<button class="btnp btn3d" data-a="add">' + addLabel() + '</button></div>';
  }
  // Thanh dưới: chọn nhiều hoặc đang có file chờ dán
  function dock() {
    var d = ov.querySelector('.kf-dock'), c = FD.clip(), n = Object.keys(pick).length;
    if (sel) {
      var nf = Object.keys(pick).some(function (i) { return i[0] === 'g'; });
      d.className = 'kf-dock sb'; d.innerHTML = [['moveSel', 'move', T('Di chuyển', 'Move', '移動'), ''], ['copySel', 'copy', T('Sao chép', 'Copy', 'コピー'), ''], ['shareSel', 'share', T('Chia sẻ', 'Share', '共有'), nf ? 'off' : ''], ['delSel', 'bin', T('Xóa', 'Delete', '削除'), 'del']].map(function (x) { return '<button data-a="' + x[0] + '" class="' + x[3] + '"' + (n && x[3] !== 'off' ? '' : ' disabled') + '>' + svg(x[1]) + x[2] + '</button>'; }).join('');
      return;
    }
    if (c) { d.className = 'kf-dock pb'; d.innerHTML = '<span>' + (c.mode === 'cut' ? T('Đã cắt ' + c.items.length + ' mục', c.items.length + ' cut', c.items.length + '件を切り取り') : T('Đã sao chép ' + c.items.length + ' mục', c.items.length + ' copied', c.items.length + '件をコピー')) + '</span><button class="go" data-a="paste">' + T('Dán vào đây', 'Paste here', 'ここに貼り付け') + '</button><button class="x" data-a="clr" aria-label="' + T('Bỏ', 'Clear', 'クリア') + '">×</button>'; return; }
    d.className = 'kf-dock'; d.innerHTML = '';
  }

  /* ---------- hộp thoại ---------- */
  function say(r, mode) {
    if (r.n && !r.bad) {
      if (mode === 'copy') return SH.toast(T('Đã sao chép ' + r.n + ' mục', 'Copied ' + r.n + (r.n === 1 ? ' item' : ' items'), r.n + '件をコピーしました'));
      return SH.toast(r.link ? T('Đã thêm ' + r.n + ' mục vào thư mục. File vẫn còn trong Kho.', 'Added ' + r.n + ' to the folder. Files stay in the store.', r.n + '件をフォルダに追加しました。ファイルはストアにも残ります') : T('Đã chuyển ' + r.n + ' mục', 'Moved ' + r.n + (r.n === 1 ? ' item' : ' items'), r.n + '件を移動しました'));
    }
    var w = { kind: T('Thư mục này không nhận loại file đó', 'This folder doesn’t accept that kind of file', 'このフォルダには入れられない種類です'), self: T('Không thể đưa thư mục vào chính nó', 'A folder can’t go inside itself', 'フォルダ自身には入れられません'), scope: T('Không chuyển được vào đây', 'Can’t move it here', 'ここには移動できません'), root: T('Hãy mở một thư mục rồi mới đặt file vào', 'Open a folder first', '先にフォルダを開いてください'), nocopy: T('Chỉ sao chép được thư mục trong Thư mục của tôi', 'Only folders in My folders can be copied', 'コピーできるのはマイフォルダ内のフォルダだけです') }[r.why] || T('Không thực hiện được', 'Couldn’t do that', '実行できません');
    SH.toast(w, 3000, true);
  }
  function prompt(ttl, val, ok, cb) {
    var s = SH.sheet('<h2>' + ttl + '</h2><input class="sh-in" id="kfName" maxlength="60" autocomplete="off" value="' + esc(val || '') + '"><div class="dc-two" style="margin-top:12px"><button class="sc-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok">' + ok + '</button></div>');
    var i = s.querySelector('#kfName'); setTimeout(function () { i.focus(); i.select(); }, 60);
    function go() { var v = i.value.trim(); if (!v) return; cb(v, s); }
    s.querySelector('[data-a=ok]').onclick = go; i.onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }
  function err(e) { SH.toast(e && e.message === 'dup' ? T('Đã có thư mục tên này', 'A folder with this name already exists', '同じ名前のフォルダがあります') : T('Không tạo được thư mục', 'Couldn’t create the folder', 'フォルダを作成できません'), 3000, true); }
  function newFolder() {
    if (FD.isDef(cur)) return;
    prompt(T('Thư mục mới', 'New folder', '新しいフォルダ'), '', T('Tạo', 'Create', '作成'), function (v, s) { FD.create(v, cur).then(function () { s.close(); }, err); });
  }
  function renameFolder(id) {
    prompt(T('Đổi tên thư mục', 'Rename folder', 'フォルダ名を変更'), FD.name(id), T('Lưu', 'Save', '保存'), function (v, s) { FD.rename(id, v).then(function () { s.close(); }, err); });
  }
  function parse(i) { return i[0] === 'g' ? { t: 'g', id: i.slice(2) } : { t: 'f', k: i.slice(2) }; }
  function chosen() { return Object.keys(pick).map(parse); }
  function recOf(k) { return data && data.all.filter(function (r) { return r.k === k; })[0]; }
  function askDel(list) {
    var ng = list.filter(function (x) { return x.t === 'g'; }), nf = list.length - ng.length, my = FD.isMy(cur) && !!cur, note = '';
    if (my) note = T('File vẫn còn trong Kho.', 'Files stay in the store.', 'ファイルはストアに残ります。');
    else if (ng.length) note = T('File nằm trong thư mục sẽ bị xóa.', 'Files inside the folder will be deleted.', 'フォルダ内のファイルも削除されます。');
    else if (list.some(function (x) { return x.t === 'f' && FD.myPlaces(x.k).length; })) note = T('File vẫn còn trong Thư mục của tôi.', 'Files stay in My folders.', 'ファイルはマイフォルダに残ります。');
    var what = list.length === 1 ? (ng.length ? FD.name(ng[0].id) : F.title(recOf(list[0].k) || { name: '', k: '' })) : items(list.length);
    var s = SH.sheet('<h2>' + T('Xóa ' + (list.length === 1 ? 'mục này' : list.length + ' mục') + '?', 'Delete ' + (list.length === 1 ? 'this item' : list.length + ' items') + '?', list.length === 1 ? 'この項目を削除しますか？' : list.length + '件を削除しますか？') + '</h2><p class="kf-q">' + esc(what) + (note ? '<br>' + note : '') + '</p><div class="dc-two"><button class="sc-ghost" data-close>' + T('Giữ lại', 'Keep', '残す') + '</button><button class="btnp btn3d" data-a="ok">' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-a=ok]').onclick = function () { s.close(); FD.delItems(list, cur).then(function () { pick = {}; sel = false; draw(); }); };
  }
  // Chọn nơi đến cho Di chuyển
  function where(list, mode) {
    var recs = list.filter(function (x) { return x.t === 'f'; }).map(function (x) { return recOf(x.k); }).filter(Boolean), at = null;
    function ok(id) {
      if (!id) return false;
      if (list.some(function (x) { return x.t === 'g' && (FD.inside(id, x.id) || FD.scope(id) !== FD.scope(x.id) || FD.isDef(id)); })) return false;
      return recs.every(function (r) { return FD.canHold(id, r); });
    }
    function line(id, name, lvl, col) { var on = id === at, can = ok(id); return '<button class="pr' + (on ? ' on' : '') + (can ? '' : ' no') + '" data-w="' + esc(id) + '" style="padding-left:' + (10 + lvl * 24) + 'px"' + (can ? '' : ' disabled') + '>' + (col ? '<i class="dot" style="--c:' + col + '"></i>' : '<span class="kd" style="--w:32px"><i></i></span>') + '<span>' + esc(name) + '</span></button>'; }
    function tree(id, lvl) { return FD.subs(id).filter(function (s) { return !s.def; }).map(function (s) { return line(s.id, s.name, lvl, '') + tree(s.id, lvl + 1); }).join(''); }
    function html() {
      return FD.KHO.map(function (k) { return line('k:' + k, FD.kname(k), 0, { pdf: '#D3281D', img: '#2369A5', oth: '#8896AC' }[k]) + tree('k:' + k, 1); }).join('') +
        '<div class="kf-gap"></div><div class="kf-hh">' + T('Thư mục của tôi', 'My folders', 'マイフォルダ') + '</div>' + tree('', 0) + '<button class="pr nw" data-w="new"><span class="kd new" style="--w:32px"><i></i><b>+</b></span><span>' + T('Thư mục mới', 'New folder', '新しいフォルダ') + '</span></button>';
    }
    var s = SH.sheet('<h2>' + (mode === 'copy' ? T('Sao chép tới', 'Copy to', 'コピー先') : T('Di chuyển tới', 'Move to', '移動先')) + '</h2><div class="kf-pick">' + html() + '</div><div class="dc-two" style="margin-top:10px"><button class="sc-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="btnp btn3d" data-a="ok" disabled>' + (mode === 'copy' ? T('Sao chép vào đây', 'Copy here', 'ここにコピー') : T('Di chuyển vào đây', 'Move here', 'ここに移動')) + '</button></div>');
    var box = s.querySelector('.kf-pick'), okb = s.querySelector('[data-a=ok]');
    function sync() { box.innerHTML = html(); okb.disabled = !at; }
    box.onclick = function (e) {
      var b = e.target.closest('[data-w]'); if (!b || b.disabled) return; var w = b.dataset.w;
      if (w === 'new') return prompt(T('Thư mục mới', 'New folder', '新しいフォルダ'), '', T('Tạo', 'Create', '作成'), function (v, ps) { var par = at && !FD.isKho(at) || !at ? (at || '') : at; FD.create(v, par).then(function (id) { ps.close(); at = id; sync(); }, err); });
      at = w; sync();
    };
    okb.onclick = function () { if (!at) return; s.close(); var from = cur; FD.run(list, mode, from, at).then(function (r) { say(r, mode); pick = {}; sel = false; draw(); }); };
  }

  /* ---------- menu khi giữ ---------- */
  function menu(it, id) {
    var list = sel && pick[(it.t === 'g' ? 'g:' : 'f:') + id] ? chosen() : [it.t === 'g' ? { t: 'g', id: id } : { t: 'f', k: id }], c = FD.clip(), one = list.length === 1, g = it.t === 'g', defg = g && FD.isDef(id);
    var dim = document.createElement('div'), m = document.createElement('div'); dim.className = 'kf-dim'; m.className = 'kf-cm';
    var l = [];
    if (one) l.push(['open', 'open', T('Mở', 'Open', '開く')]);
    if (!defg) l.push(['copy', 'copy', T('Sao chép', 'Copy', 'コピー'), 1], ['cut', 'cut', T('Cắt', 'Cut', '切り取り')]);
    if (c && g && one) l.push(['paste', 'paste', T('Dán vào đây', 'Paste here', 'ここに貼り付け')]);
    if (g && one && !defg) l.push(['ren', 'ren', T('Đổi tên', 'Rename', '名前を変更'), 1]);
    if (!sel) l.push(['sel', 'sel', T('Chọn nhiều', 'Select', '選択')]);
    if (!defg) l.push(['del', 'bin', T('Xóa', 'Delete', '削除'), 1, 'del']);
    m.innerHTML = l.map(function (x) { return '<button data-x="' + x[0] + '" class="' + (x[3] ? 'sep ' : '') + (x[4] || '') + '"><span>' + x[2] + '</span>' + svg(x[1]) + '</button>'; }).join('');
    var h = document.createElement('div'); h.className = 'kf-ch'; h.innerHTML = '<b>' + esc(g ? FD.name(id) : F.title(recOf(id) || { name: '', k: '' })) + '</b><small>' + (one ? (g ? foldCount({ id: id, def: defg }, data.all) : F.mb((recOf(id) || { size: 0 }).size)) : items(list.length)) + '</small>';
    document.body.appendChild(dim); document.body.appendChild(h); document.body.appendChild(m);
    function end() { dim.remove(); m.remove(); h.remove(); }
    dim.onclick = end;
    m.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; var x = b.dataset.x; end();
      if (x === 'open') return g ? go(id) : openFile(id);
      if (x === 'copy' || x === 'cut') { FD.setClip(x === 'cut' ? 'cut' : 'copy', list, cur); sel = false; pick = {}; draw(); return SH.toast(x === 'cut' ? T('Đã cắt ' + list.length + ' mục', 'Cut ' + list.length, list.length + '件を切り取り') : T('Đã sao chép ' + list.length + ' mục', 'Copied ' + list.length, list.length + '件をコピー')); }
      if (x === 'paste') return FD.paste(id).then(function (r) { say(r, r.mode); draw(); });
      if (x === 'ren') return renameFolder(id);
      if (x === 'sel') { sel = true; pick = {}; pick[(g ? 'g:' : 'f:') + id] = 1; return draw(); }
      if (x === 'del') return askDel(list);
    };
  }

  /* ---------- đi đến, mở ---------- */
  function go(id) { cur = id || ''; sel = false; pick = {}; ov.querySelector('.sc-bd').scrollTop = 0; draw(); }
  function openFile(k) {
    var r = recOf(k); if (!r) return;
    if (r.kind === 'pdf') { var ed = F.acts(r, null, cur).filter(function (a) { return a[0] === 'edit'; })[0]; return ed && ed[3](); }
    if (r.por) return SH.portraits.open();
    sheet(r);
  }
  // Ảnh trong Kho file: xem to, có Chỉnh sửa, Dùng công cụ app, Chia sẻ (cùng kiểu nút với các màn khác)
  function viewImg(r) {
    F.file(r).then(function (f) {
      var u = URL.createObjectURL(f);
      var s = SH.sheet('<img class="lk-big kv-full" alt="" src="' + u + '"><div class="kv-name"><b>' + esc(F.title(r)) + '</b><button class="kv-more" type="button">' + T('Xem thêm', 'More', '続き') + '</button></div><div class="lk-menu">' +
        '<button data-x="edit">' + SH.chat.ic('pen') + '<span>' + T('Chỉnh sửa ảnh', 'Edit photo', '写真を編集') + '</span></button>' +
        '<button data-x="tool">' + SH.chat.ic('scan') + '<span>' + T('Dùng công cụ app', 'Use app tools', 'アプリの機能を使う') + '</span></button>' +
        '<button data-x="share">' + SH.chat.ic('send') + '<span>' + T('Chia sẻ', 'Share', '共有') + '</span></button></div>');
      var nm = s.querySelector('.kv-name'); nm.querySelector('.kv-more').onclick = function () { var o = nm.classList.toggle('open'); this.textContent = o ? T('Thu gọn', 'Less', '閉じる') : T('Xem thêm', 'More', '続き'); };
      s.querySelector('.lk-menu').onclick = function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return; var x = b.dataset.x; s.close();
        if (x === 'edit') return createImageBitmap(f).then(function (bm) { SH.portrait.editPhoto(bm, { name: r.name }); }).catch(function () { SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません'), 3000, true); });
        if (x === 'share') {
          if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(function () { });
          return SH.chat.sendTo([f]);
        }
        toolSheet(f);
      };
    }).catch(F.gone);
  }
  SH.files.viewImg = viewImg; SH.files.prompt = prompt; SH.files.folderErr = err;
  function toolSheet(f) {
    var s = SH.sheet('<h2>' + T('Dùng công cụ app', 'Use app tools', 'アプリの機能を使う') + '</h2><div class="lk-menu">' +
      '<button data-x="pdf">' + SH.chat.ic('doc') + '<span>' + T('Tạo file PDF', 'Make a PDF', 'PDFを作成') + '</span></button>' +
      '<button data-x="card">' + SH.chat.ic('card') + '<span>' + T('Tạo danh thiếp', 'Make a business card', '名刺を作成') + '</span></button>' +
      '<button data-x="por">' + SH.chat.ic('scan') + '<span>' + T('Tạo ảnh chân dung', 'Make an ID photo', '証明写真を作成') + '</span></button></div>');
    s.querySelector('.lk-menu').onclick = function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return; var x = b.dataset.x; s.close();
      if (x === 'pdf') return SH.docscan.fromFiles([f]);
      if (x === 'card') return SH.scan.fromFiles([f]);
      createImageBitmap(f).then(function (bm) { SH.portrait.prep(bm); }).catch(function () { });
    };
  }
  // Chọn ảnh từ Kho file: nhiều ảnh (bấm để tích), cb nhận mảng file
  SH.files.pickPhoto = function (cb, multi) {
    F.list().then(function (all) {
      var l = all.filter(function (r) { return r.kind === 'img'; }).sort(function (a, b) { return b.created - a.created; }), map = {}, on = {};
      l.forEach(function (r) { map[r.k] = r; });
      var s = SH.sheet('<h2>' + T('Chọn ảnh trong Kho file', 'Choose photos from Files', 'ファイルから写真を選ぶ') + '</h2><div class="kv-pick">' +
        (l.length ? l.map(function (r) { return '<button data-k="' + esc(r.k) + '">' + F.pic(r) + '<small>' + esc(F.title(r)) + '</small></button>'; }).join('') : '<p class="kf-q">' + T('Chưa có ảnh trong Kho file', 'No photos in Files yet', 'ファイルに写真がありません') + '</p>') + '</div>' +
        (l.length ? '<div class="lk-menu"><button data-ok="1" class="kv-ok">' + SH.chat.ic('save') + '<span data-n>' + T('Dùng ảnh đã chọn', 'Use selected', '選んだ写真を使う') + '</span></button></div>' : ''));
      F.fill(s, map);
      var n = function () { var c = Object.keys(on).length, el = s.querySelector('[data-n]'); if (el) el.textContent = c ? T('Dùng ' + c + ' ảnh đã chọn', 'Use ' + c + ' selected', c + '枚を使う') : T('Dùng ảnh đã chọn', 'Use selected', '選んだ写真を使う'); };
      s.querySelector('.kv-pick').onclick = function (e) {
        var b = e.target.closest('[data-k]'); if (!b) return; var k = b.dataset.k;
        if (!multi) { s.close(); return F.file(map[k]).then(function (f) { cb([f]); }).catch(F.gone); }
        if (on[k]) { delete on[k]; b.classList.remove('kfsel'); } else { on[k] = 1; b.classList.add('kfsel'); }
        n();
      };
      var ok = s.querySelector('.kv-ok'); if (ok) ok.onclick = function () { var ks = Object.keys(on); if (!ks.length) return; s.close(); Promise.all(ks.map(function (k) { return F.file(map[k]); })).then(cb).catch(F.gone); };
    });
  };
  // Thay cho i.click() ở nút Thư viện ảnh: hỏi lấy từ máy hay từ Kho file
  SH.files.source = function (input) {
    var s = SH.sheet('<div class="lk-menu"><button data-x="m">' + SH.chat.ic('save') + '<span>' + T('Tải file từ điện thoại', 'Upload from phone', 'スマホからアップロード') + '</span></button><button data-x="k">' + SH.chat.ic('doc') + '<span>' + T('Từ Kho file của ứng dụng', 'From the app’s Files', 'アプリのファイルから') + '</span></button></div>');
    s.querySelector('.lk-menu').onclick = function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return; s.close();
      if (b.dataset.x === 'm') return input.click();
      SH.files.pickPhoto(function (fs) { var dt = new DataTransfer(); fs.forEach(function (f) { dt.items.add(f); }); input.files = dt.files; input.dispatchEvent(new Event('change')); }, !!input.multiple);
    };
  };
  function sheet(r) {
    if (r.kind === 'img') return viewImg(r);
    F.file(r).then(function (f) {
      var l = F.acts(r, f, cur), u = r.kind === 'oth' ? '' : URL.createObjectURL(f);
      var s = SH.sheet((r.kind === 'img' ? '<img class="lk-big" alt="" src="' + u + '">' : r.kind === 'vid' ? '<video class="lk-big" controls playsinline src="' + u + '"></video>' : '') + '<h2>' + esc(F.title(r)) + '</h2><p class="kf-q">' + F.sub(r) + (r.from ? '<br>' + T('Nhận từ ', 'From ', '送信元：') + esc(r.from) : '') + '</p><div class="lk-menu">' + l.map(function (x, i) { return '<button data-i="' + i + '"' + (x[0] === 'del' ? ' class="del"' : '') + '>' + SH.chat.ic(x[1]) + '<span>' + x[2] + '</span></button>'; }).join('') + '</div>', { onClose: function () { if (u) setTimeout(function () { URL.revokeObjectURL(u); }, 1000); } });
      s.querySelector('.lk-menu').onclick = function (e) { var b = e.target.closest('button'); if (b) { s.close(); l[+b.dataset.i][3](); } };
    }).catch(F.gone);
  }
  function choose(accept, cb) { var i = document.createElement('input'); i.type = 'file'; i.multiple = true; if (accept) i.accept = accept; i.style.display = 'none'; document.body.appendChild(i); i.onchange = function () { var a = [].slice.call(i.files); i.remove(); if (a.length) cb(a); }; i.click(); }
  function take(accept) {
    var at = cur;
    choose(accept, function (a) {
      F.add(a).then(function () {
        var keys = F.lastAdded || [];
        if (at && keys.length && FD.exists(at)) return FD.run(keys.map(function (k) { return { t: 'f', k: k }; }), 'cut', '', at).then(function () { });
      }).then(function () { SH.toast(T('Đã thêm vào Kho file', 'Added to Files', 'ファイルに追加しました')); }, function () { SH.toast(T('Máy hết chỗ, chưa thêm được file', 'Not enough storage to add the file', '空き容量が不足しています')); });
    });
  }

  /* ---------- bấm ---------- */
  function tap(e) {
    if (skip && Date.now() < skip) { skip = 0; return; }
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, it = b.closest('[data-t]'), id = it && it.dataset.id;
    if (a === 'back') { if (sel) { sel = false; pick = {}; return draw(); } return cur ? go(FD.up(cur)) : close(); }
    if (a === 'go') { if (SH.inbox && /^k:/.test(b.dataset.id)) { var kk = b.dataset.id.slice(2); SH.inbox.seen(kk); if (kk === 'oth') SH.inbox.seen('vid'); } return go(b.dataset.id); }
    if (a === 'sel') { sel = !sel; pick = {}; return draw(); }
    if (a === 'all') { var all = data.subs.filter(function (s) { return !s.def; }).map(function (s) { return 'g:' + s.id; }).concat(data.files.map(function (r) { return 'f:' + r.k; })), full = all.every(function (i) { return pick[i]; }); pick = {}; if (!full) all.forEach(function (i) { pick[i] = 1; }); return draw(); }
    if (a === 'mode') { FD.setMode(b.dataset.m); return; }
    if (a === 'newf') return newFolder();
    if (a === 'por') return SH.portraits.open();
    if (a === 'rc') return SH.receipts.open();
    if (a === 'inbox') return SH.inbox.open();
    if (a === 'add') return take({ img: 'image/*' }[FD.scope(cur)] || '');
    if (a === 'album') return SH.docscan.fromAlbum(function () { });
    if (a === 'new') { close(); return SH.docscan.open(); }
    if (a === 'paste') return FD.paste(cur).then(function (r) { say(r, r.mode); draw(); });
    if (a === 'clr') { FD.setClip(null); return draw(); }
    if (a === 'moveSel') return where(chosen(), 'cut');
    if (a === 'copySel') { var l = chosen(); if (!l.length) return; FD.setClip('copy', l, cur); sel = false; pick = {}; draw(); return SH.toast(T('Đã sao chép ' + l.length + ' mục', 'Copied ' + l.length, l.length + '件をコピー')); }
    if (a === 'delSel') { var d = chosen(); if (d.length) askDel(d); return; }
    if (a === 'shareSel') { var fs = chosen().map(function (x) { return recOf(x.k); }).filter(Boolean); if (fs.length) Promise.all(fs.map(F.file)).then(SH.chat.sendTo).catch(F.gone); return; }
    if (a === 'item' || a === 'file') {
      if (!it) { var rw = b.closest('[data-id]'); it = rw; id = rw && rw.dataset.id; }
      if (!it) return;
      var key = (it.dataset.t === 'g' ? 'g:' : 'f:') + id;
      if (sel) { if (pick[key]) delete pick[key]; else pick[key] = 1; return paint(); }
      if (it.dataset.t === 'g') return go(id);
      return openFile(id);
    }
    if (a === 'more') { var rr = b.closest('[data-id]'); if (rr) menu({ t: 'f' }, rr.dataset.id); return; }
    if (a === 'share') { var r2 = recOf(id); if (r2) F.file(r2).then(function (f) { return SH.chat.save(f, r2.name); }).catch(F.gone); }
  }

  /* ---------- giữ để mở menu, giữ rồi kéo để chuyển ---------- */
  var press = null, ghost = null, scroller = 0;
  function hot(x, y) {
    var e = document.elementFromPoint(x, y), t = e && e.closest('[data-drop]'); ov.querySelectorAll('.hot').forEach(function (n) { n.classList.remove('hot'); });
    if (t && ov.contains(t) && !(press && press.ids[t.dataset.drop])) { t.classList.add('hot'); return t.dataset.drop; } return null;
  }
  function endPress() { if (!press) return; clearTimeout(press.timer); clearInterval(scroller); if (ghost) ghost.remove(); ghost = null; ov.querySelectorAll('.hot,.lift').forEach(function (n) { n.classList.remove('hot'); n.classList.remove('lift'); }); press = null; }
  function down(e) {
    if (sel || e.button > 0) return; var it = e.target.closest('[data-t]'); if (!it || e.target.closest('[data-a=more],[data-a=share]')) return;
    if (it.dataset.t === 'g' && FD.isDef(it.dataset.id) && false) return;
    var p = { it: it, t: it.dataset.t, id: it.dataset.id, x: e.clientX, y: e.clientY, armed: false, drag: false, ids: {} };
    p.ids[p.id] = 1; p.timer = setTimeout(function () { p.armed = true; it.classList.add('lift'); if (navigator.vibrate) navigator.vibrate(12); }, 420);
    press = p;
  }
  function move(e) {
    var p = press; if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.armed) { if (Math.abs(dx) + Math.abs(dy) > 10) endPress(); return; }
    if (!p.drag && Math.abs(dx) + Math.abs(dy) > 8) {
      if (p.t === 'g' && FD.isDef(p.id)) return;
      p.drag = true; ghost = document.createElement('div'); ghost.className = 'kf-ghost'; ghost.innerHTML = '<b>' + esc(p.t === 'g' ? FD.name(p.id) : F.title(recOf(p.id) || { name: '', k: '' })) + '</b><i>+</i>'; document.body.appendChild(ghost);
      scroller = setInterval(function () { var b = ov.querySelector('.sc-bd'), r = b.getBoundingClientRect(); if (p.cy < r.top + 70) b.scrollTop -= 14; else if (p.cy > r.bottom - 110) b.scrollTop += 14; }, 16);
    }
    if (p.drag) { p.cx = e.clientX; p.cy = e.clientY; ghost.style.left = (e.clientX - 50) + 'px'; ghost.style.top = (e.clientY - 70) + 'px'; p.over = hot(e.clientX, e.clientY); }
    if (e.cancelable) e.preventDefault();
  }
  function up(e) {
    var p = press; if (!p) return; clearTimeout(p.timer);
    if (p.armed) {
      skip = Date.now() + 400; var over = p.over, id = p.id, t = p.t, it = { t: t }; endPress();
      if (p.drag) { if (over === null || over === undefined) return; var list = [t === 'g' ? { t: 'g', id: id } : { t: 'f', k: id }]; return FD.run(list, 'cut', cur, over).then(function (r) { say(r, 'cut'); draw(); }); }
      return menu(it, id);
    }
    endPress();
  }
  document.addEventListener('touchmove', function (e) { if (press && press.armed && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', function (e) { if (ov && ov.contains(e.target)) e.preventDefault(); });

  function close() { endPress(); if (!ov) return; ov.remove(); ov = null; cur = ''; sel = false; pick = {}; document.removeEventListener('sh:files', draw); document.removeEventListener('sh:clip', dockOnly); document.removeEventListener('sh:inbox', onInbox); }
  function onInbox() { if (ov) draw(); }
  function dockOnly() { if (ov) dock(); }
  function open(k) {
    if (window.DK) return window.DK.go('files');
    close(); ov = document.createElement('div'); ov.className = 'sc-ov dc-list kf-ov'; document.body.appendChild(ov);
    ov.onclick = tap; ov.addEventListener('dragstart', function (e) { e.preventDefault(); }); ov.addEventListener('pointerdown', down); window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', function () { endPress(); });
    document.addEventListener('sh:files', draw); document.addEventListener('sh:clip', dockOnly); document.addEventListener('sh:inbox', onInbox);
    if (SH.inbox) SH.inbox.check();
    cur = { pdf: 'k:pdf', img: 'k:img', vid: 'dfl:vid', oth: 'k:oth' }[k] || (FD.exists(k || '') ? k || '' : ''); draw();
  }
  F.open = open; F.close = close; F._press = function () { return press; };
})();
