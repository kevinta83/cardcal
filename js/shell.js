/* MeishiDesk — khung app: chuyển tab, đầu trang theo từng tab, tìm kiếm, chọn ngôn ngữ, nút quét.
 * Mỗi tab tự vẽ nội dung của mình: Lịch (calendar.js), Công tác (trips.js), Thêm (settings.js). */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var $ = function (s) { return document.querySelector(s); };
  var cur = null;
  SH.search = SH.search || {}; // SH.search[tab] = function (q) -> [{ic,title,sub,go}]

  function contacts() { return SH.jget('saleshub.contacts', []); }

  function renderContacts(view) {
    if (SH.contacts && SH.contacts.render) return SH.contacts.render(view);
    view.innerHTML = '<div class="empty"><div class="ic"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.5 1.7-2 3-2s2.5.5 3 2M14 10h4M14 13h3"/></svg></div>' +
      '<b>' + SH.t('', 'Chưa có danh thiếp nào', 'No business cards yet', 'まだ名刺がありません') + '</b>' +
      '<p>' + SH.t('', 'Bấm nút máy ảnh ở giữa thanh dưới để quét danh thiếp đầu tiên.', 'Tap the camera button to scan your first card.', '下の中央のカメラボタンで最初の名刺をスキャンします。') + '</p>' +
      '<button class="btnp" id="emptyScan">' + SH.t('scan') + '</button></div>';
    var b = $('#emptyScan'); if (b) b.onclick = openScan;
  }

  function setTiles(view) {
    var tiles = $('#hTiles');
    if (view !== 'contacts') { tiles.hidden = true; return; }
    var list = contacts();
    tiles.hidden = false;
    $('#tile1k').textContent = SH.t('', 'Danh thiếp', 'Cards', '名刺');
    $('#tile1v').textContent = list.length;
    $('#tile2k').textContent = SH.t('', 'Công ty', 'Companies', '会社');
    var seen = {}, n = 0; // cùng một công ty ghi bằng ngôn ngữ khác nhau vẫn tính là một
    var al = {}, key = function (v) { return SH.norm(v || '').replace(/\s+/g, ''); };
    list.forEach(function (c) { var o = c.company || {}; if (c.group) al[key(o.en || o.vi || o.ja)] = c.group; });
    list.forEach(function (c) {
      var o = c.company || {}, up = c.group || al[key(o.en || o.vi || o.ja)]; // công ty con đã gộp thì tính theo công ty mẹ
      var ks = (up ? [up] : ['en', 'vi', 'ja'].map(function (l) { return o[l]; })).map(key).filter(Boolean);
      if (!ks.length || ks.some(function (k) { return seen[k]; })) { ks.forEach(function (k) { seen[k] = 1; }); return; }
      ks.forEach(function (k) { seen[k] = 1; }); n++;
    });
    $('#tile2v').textContent = n;
  }

  function show(view, opts) {
    var views = ['contacts', 'calendar', 'trips', 'more'];
    if (views.indexOf(view) < 0) view = SH.firstTab ? SH.firstTab() : 'contacts';
    var changed = cur !== view; cur = view;
    document.querySelectorAll('#tabs .tab').forEach(function (b) { b.classList.toggle('on', b.dataset.view === view); });
    $('#title').textContent = view === 'more' ? SH.t('settings') : SH.t(view);
    document.title = 'MeishiDesk · ' + $('#title').textContent;
    document.body.dataset.view = view;
    var v = $('#view'), cal = $('#calHost');
    v.hidden = view === 'calendar'; cal.hidden = view !== 'calendar';
    setTiles(view);
    $('#hSearch').hidden = !(view === 'calendar' || view === 'trips' || (view === 'contacts' && contacts().length));
    $('#hImp').hidden = $('#hAdd').hidden = view !== 'contacts';
    $('#hSel').hidden = !(view === 'contacts' && contacts().length);
    $('#hSelCnt').hidden = true;
    $('#hLang').hidden = view !== 'more';
    if (view !== 'trips') { $('#hTrSet').hidden = true; $('#hTrG').hidden = true; }
    if (view === 'contacts') renderContacts(v);
    if (view === 'calendar' && SH.calendar) SH.calendar.mount(cal);
    var cs = $('#calStrip'); if (cs) cs.hidden = view !== 'calendar';
    if ($('#hNote')) $('#hNote').hidden = view !== 'calendar' && view !== 'trips' || SH.menuTabs().some(function (m) { return m.id === 'notes' && m.on; });
    var cg = $('#hCalGear'); if (cg) cg.hidden = view !== 'calendar';
    if (view === 'more' && window.renderSettings) window.renderSettings(v);
    if (changed && !(opts && opts.keepScroll)) window.scrollTo(0, 0);
    var h = '#' + view; if (location.hash.indexOf(h) !== 0) history.replaceState(null, '', h);
  }
  SH.show = show;
  SH.currentView = function () { return cur; };


  /* ---------- thanh menu đáy: Camera giữa, Cài đặt cuối, 4 mục tùy chọn (tối đa 3 bật) ---------- */
  var MENU_OPT = ['contacts', 'calendar', 'trips', 'notes', 'pdf', 'files', 'wallet', 'photo'], MENU_DEF = { contacts: true, calendar: true, trips: true, notes: false, pdf: false, files: false, wallet: false, photo: false }, OWN = { notes: 1, pdf: 1, files: 1, wallet: 1, photo: 1 }; // OWN: mở màn riêng, không phải một tab
  SH.MENU_MAX = 5; // 5 mục tùy chọn = thanh 7 ô (kèm Camera, Cài đặt); 3 mục = thanh 5 ô
  SH.menuTabs = function () {
    var saved = []; try { saved = (JSON.parse(localStorage.getItem('salesHub.settings')) || {}).menuTabs || []; } catch (e) { }
    var out = []; if (!Array.isArray(saved)) saved = [];
    if (saved.some(function (m) { return m && m.id === 'por' && m.on; })) saved = saved.filter(function (m) { return m && m.id !== 'photo'; }).map(function (m) { return m.id === 'por' ? { id: 'photo', on: m.on } : m; });    // Ảnh chân dung đã gộp vào Chỉnh ảnh
    saved.forEach(function (m) { if (m && MENU_OPT.indexOf(m.id) >= 0 && !out.some(function (x) { return x.id === m.id; })) out.push({ id: m.id, on: !!m.on }); });
    MENU_OPT.forEach(function (id) { if (!out.some(function (x) { return x.id === id; })) out.push({ id: id, on: MENU_DEF[id] }); });
    var n = 0; out.forEach(function (m) { if (m.on && ++n > SH.MENU_MAX) m.on = false; });
    return out;
  };
  SH.saveMenuTabs = function (list) {
    var o = {}; try { o = JSON.parse(localStorage.getItem('salesHub.settings')) || {}; } catch (e) { }
    o.menuTabs = list.map(function (m) { return { id: m.id, on: !!m.on }; });
    localStorage.setItem('salesHub.settings', JSON.stringify(o));
    layoutTabs();
  };
  // 2 ô bên trái Camera, 2 ô bên phải (ô cuối là Cài đặt). Thiếu mục thì để ô trống để Camera luôn ở giữa.
  function layoutTabs() {
    var tb = $('#tabs'); if (!tb) return;
    var on = SH.menuTabs().filter(function (m) { return m.on; }).map(function (m) { return m.id; });
    var btn = function (id) { return tb.querySelector('.tab[data-view="' + id + '"]'); };
    var gap = function () { var g = document.createElement('span'); g.className = 'tabgap'; return g; };
    Array.prototype.slice.call(tb.querySelectorAll('.tabgap')).forEach(function (g) { g.remove(); });
    // Thanh 7 ô khi có từ 4 mục trở lên (4 mục = còn thiếu 1, ô trống); thanh 5 ô khi 3 mục trở xuống
    var seven = on.length > 3, seq = seven ? [on[0], on[1], on[2], 'cam', on[3], on[4], 'more'] : [on[0], on[1], 'cam', on[2], 'more'];
    tb.classList.toggle('m7', seven);
    seq.forEach(function (id) { tb.appendChild(id === 'cam' ? $('#camBtn') : id ? btn(id) : gap()); });
    MENU_OPT.forEach(function (id) { var b = btn(id); if (!b) return; b.hidden = on.indexOf(id) < 0; if (b.hidden) tb.appendChild(b); });
    document.dispatchEvent(new CustomEvent('sh:menu'));
  }
  // Chế độ chụp trong màn camera: tắt bớt ở Quản lý menu, luôn còn ít nhất một
  SH.camModes = function () {
    var o = {}; try { o = (JSON.parse(localStorage.getItem('salesHub.settings')) || {}).camModes || {}; } catch (e) { }
    var m = { card: o.card !== false, doc: o.doc !== false, pt: o.pt !== false };
    if (!m.card && !m.doc && !m.pt) m.card = true;
    return m;
  };
  SH.saveCamMode = function (id, on) {
    var o = {}; try { o = JSON.parse(localStorage.getItem('salesHub.settings')) || {}; } catch (e) { }
    var m = SH.camModes(); m[id] = !!on; o.camModes = m;
    localStorage.setItem('salesHub.settings', JSON.stringify(o)); markModes();
  };
  function markModes() { var m = SH.camModes(); Object.keys(m).forEach(function (k) { document.body.classList.toggle('nm-' + k, !m[k]); }); }
  markModes();
  SH.firstTab = function () { var m = SH.menuTabs().filter(function (x) { return x.on && !OWN[x.id]; })[0]; return m ? m.id : 'more'; };
  // Nút Ghi chú, PDF và Chat mở màn riêng, không phải một tab: chặn trước mọi bộ nghe khác trên thanh menu
  // Kho file, Ví giấy tờ, Tài liệu PDF mở ngay trên thanh menu (không che thanh): bấm mục khác trên thanh thì đóng màn đang mở
  var KEPT = '.sc-ov.dc-list, .wl-ov.wl-home';
  function closeKept() { for (var i = 0; i < 8; i++) { var o = document.querySelector(KEPT), x = o && o.querySelector('.sc-x'); if (!x) return; x.click(); if (o.isConnected && i > 6) o.remove(); } }
  window.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('#tabs .tab, #camBtn');
    if (t && document.querySelector(KEPT) && !(t.dataset && OWN[t.dataset.view])) closeKept();
    var b = e.target.closest && e.target.closest('#tabs .tab'); if (!b || !OWN[b.dataset.view]) return;
    e.stopPropagation(); e.preventDefault();
    if (b.dataset.view === 'notes') { if (SH.notes) SH.notes.open(); return; }
    if (b.dataset.view === 'files') { closeKept(); if (SH.files) SH.files.open(); return; }
    if (b.dataset.view === 'wallet') { closeKept(); if (SH.wallet) SH.wallet.open(); return; }
    if (b.dataset.view === 'photo') { closeKept(); if (SH.photoEdit) SH.photoEdit.open(); return; }
    closeKept(); if (SH.docs && SH.docs.openList) SH.docs.openList();
  }, true);
  // Mục mở trên thanh menu thì sáng đỏ trong lúc màn đang mở; đóng màn thì trả về tab đang xem
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#tabs .tab'); if (!b || !OWN[b.dataset.view] || b.dataset.view === 'notes') return;
    setTimeout(function () {
      if (!document.querySelector(KEPT)) return;
      document.querySelectorAll('#tabs .tab.on').forEach(function (t) { t.classList.remove('on'); }); b.classList.add('on');
      var iv = setInterval(function () {
        if (document.querySelector(KEPT)) return; clearInterval(iv); b.classList.remove('on');
        var cur = document.body.dataset.view, c = cur && document.querySelector('#tabs .tab[data-view="' + cur + '"]'); if (c) c.classList.add('on');
      }, 250);
    }, 400);
  });
  // Chiều cao thanh menu, để các màn mở trên thanh chừa chỗ cho nó
  // --tbh: cao thanh menu; --camup: phần nút Chụp nhô lên trên thanh (kèm viền trắng), màn nằm trên thanh phải chừa ra
  function tabHeight() {
    var tb = $('#tabs'), c = $('#camBtn'), st = document.documentElement.style; if (!tb) return;
    st.setProperty('--tbh', tb.offsetHeight + 'px');
    st.setProperty('--camup', (c && c.offsetHeight ? Math.max(0, Math.round(tb.getBoundingClientRect().top - c.getBoundingClientRect().top) + 5) : 0) + 'px');
  }
  window.addEventListener('resize', tabHeight); document.addEventListener('sh:menu', tabHeight); setTimeout(tabHeight, 0);
  layoutTabs();

  /* ---------- nút quét danh thiếp ---------- */
  function openScan() {
    var m = SH.camModes();
    if (!m.card && m.doc && SH.docscan) return SH.docscan.open();
    if (!m.card && m.pt && SH.portrait) return SH.portrait.open();
    if (SH.scan && SH.scan.open) return SH.scan.open();
    SH.sheet('<h2>' + SH.t('scan') + '</h2><p style="margin:0 4px 14px;color:var(--ink2);font-size:14.5px;line-height:1.5">' +
      SH.t('', 'Phần quét danh thiếp (chụp 2 mặt, nắn thẳng thẻ, đọc chữ Anh/Nhật/Việt) đang được hoàn thiện và sẽ có trong bản cập nhật tới. Khi có bản mới, thanh “Có bản mới” sẽ hiện ở dưới màn hình.',
        'Card scanning (both sides, auto-crop, EN/JA/VI text) is being finished and will arrive in the next update.',
        '名刺スキャン（両面撮影・自動補正・英日越の読み取り）は次の更新で追加されます。') +
      '</p><button class="btnp" data-close style="width:100%">OK</button>');
  }

  /* ---------- tìm kiếm theo tab ---------- */
  function openSearch() {
    var prov = SH.search[cur];
    var s = SH.sheet('<h2>' + SH.t('search') + '</h2><input class="sh-in" id="shQ" type="search" autocomplete="off" placeholder="' +
      SH.t('', 'Gõ tên, địa điểm, ghi chú…', 'Type a name, place, note…', '名前・場所・メモ…') + '"><div class="sh-res" id="shR"></div>', { full: true });
    var q = s.querySelector('#shQ'), out = s.querySelector('#shR');
    function run() {
      var t = q.value.trim();
      if (!t) { out.innerHTML = ''; return; }
      var res = prov ? prov(t) : [];
      out.innerHTML = res.length ? '' : '<div class="none">' + SH.t('', 'Không tìm thấy', 'No results', '見つかりません') + '</div>';
      var grp = '';
      res.slice(0, 60).forEach(function (r) {
        if (r.grp && r.grp !== grp) { grp = r.grp; var hd = document.createElement('div'); hd.className = 'sh-grp'; hd.textContent = grp; out.appendChild(hd); }
        var b = document.createElement('button');
        b.innerHTML = '<span>' + SH.esc(r.ic || '•') + '</span><span>' + SH.esc(r.title) + (r.sub ? '<small>' + SH.esc(r.sub) + '</small>' : '') + '</span>';
        b.onclick = function () { s.close(); if (r.go) r.go(); };
        out.appendChild(b);
      });
    }
    q.addEventListener('input', run);
    setTimeout(function () { q.focus(); }, 50);
  }
  // So khớp không dấu, không phân biệt hoa thường (gõ "ha noi" vẫn ra "Hà Nội")
  SH.norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); };
  SH.match = function (q, fields) { var n = SH.norm(q); return fields.some(function (f) { return SH.norm(f).indexOf(n) >= 0; }); };

  /* ---------- chọn ngôn ngữ ---------- */
  function applyLang() {
    var l = SH.lang();
    $('#hLangTxt').textContent = l.toUpperCase();
    document.querySelectorAll('#tabs [data-t]').forEach(function (el) { el.textContent = SH.t(el.dataset.t); });
    $('#camBtn').setAttribute('aria-label', SH.t('scan'));
    [['#hAdd', 'Thêm liên hệ', 'New contact', '連絡先を追加'], ['#hImp', 'Thêm từ file dữ liệu', 'Import from file', 'ファイルから追加'], ['#hSearch', 'Tìm kiếm', 'Search', '検索'], ['#hSel', 'Chọn nhiều', 'Select', '複数選択'], ['#hNote', 'Ghi chú', 'Notes', 'メモ'], ['#hTrSet', 'Cài đặt Công tác', 'Trip settings', '出張の設定']].forEach(function (x) { var b = $(x[0]); if (b) b.setAttribute('aria-label', SH.t('', x[1], x[2], x[3])); });
    if (cur) show(cur, { keepScroll: true });
  }
  function openLang() {
    var old = $('.sh-langm'); if (old) { old.remove(); return; }
    var r = $('#hLang').getBoundingClientRect(), l = SH.lang();
    var m = document.createElement('div'); m.className = 'sh-langm';
    m.style.top = (r.bottom + 8) + 'px'; m.style.right = Math.max(12, window.innerWidth - r.right) + 'px';
    [['en', 'English'], ['ja', '日本語'], ['vi', 'Tiếng Việt']].forEach(function (x) {
      var b = document.createElement('button');
      b.innerHTML = x[1] + (x[0] === l ? ' <b>✓</b>' : '');
      b.onclick = function () { m.remove(); SH.setLang(x[0]); };
      m.appendChild(b);
    });
    document.body.appendChild(m);
    setTimeout(function () { document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off, true); } }, true); }, 0);
  }

  function init() {
    document.documentElement.lang = SH.lang();
    $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('.tab'); if (b) show(b.dataset.view); });
    $('#camBtn').addEventListener('click', openScan);
    $('#hSearch').addEventListener('click', openSearch);
    $('#hAdd').addEventListener('click', function () { SH.scan.add(); });
    $('#hImp').addEventListener('click', function () { $('#hImpFile').click(); });
    $('#hImpFile').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; if (f && SH.contacts && SH.contacts.importFile) SH.contacts.importFile(f); e.target.value = ''; });
    $('#hSel').addEventListener('click', function () { if (SH.contacts && SH.contacts.toggleSel) SH.contacts.toggleSel(); });
    $('#hLang').addEventListener('click', openLang);
    if ($('#hNote')) $('#hNote').addEventListener('click', function () { SH.notes.open(); });
    document.addEventListener('sh:lang', applyLang);
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').slice(1).split('/')[0], b = $('#tabs .tab[data-view="' + h + '"]');
      if (b && h !== cur) b.click();
    });
    applyLang();
    // Xoay máy: báo cho các màn tự tính kích thước (khung ảnh thẻ, 4 góc, dòng thời gian) vẽ lại.
    // Chỉ xét chiều rộng, vì bàn phím mở ra chỉ làm đổi chiều cao.
    var w = document.documentElement.clientWidth, rt = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        var n = document.documentElement.clientWidth; if (n === w) return;
        w = n; var m = $('.sh-langm'); if (m) m.remove();
        document.dispatchEvent(new CustomEvent('sh:rotate'));
      }, 120);
    });
  }
  /* iOS chỉ đọc kiểu thanh trạng thái (black-translucent) lúc "Thêm vào MH chính".
     Icon thêm trước khi có thẻ meta này sẽ giữ dải màu phẳng ở vùng giờ/sóng.
     Nhận biết: chạy từ MH chính, iPhone có tai thỏ/Dynamic Island, nhưng vùng an toàn trên = 0. */
  function safeTop() {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;left:0;height:env(safe-area-inset-top);width:1px;visibility:hidden';
    document.body.appendChild(d);
    var h = d.getBoundingClientRect().height;
    d.remove();
    return h;
  }
  function checkStatusBar() {
    var standalone = window.navigator.standalone === true;
    var iphone = /iPhone/.test(navigator.userAgent);
    var notch = Math.max(screen.width, screen.height) >= 812;
    if (!standalone || !iphone || !notch || safeTop() > 0) return;
    if (localStorage.getItem('saleshub.sbHint') === '2') return;
    localStorage.setItem('saleshub.sbHint', '2');
    var t = SH.t;
    SH.sheet(
      '<h3 style="margin:4px 4px 10px;font-size:18px">' + t('', 'Cần thêm lại icon một lần', 'Re-add the icon once', 'アイコンを一度追加し直してください') + '</h3>' +
      '<p style="margin:0 4px 10px;font-size:14px;line-height:1.5;color:var(--ink2)">' +
        t('', 'Icon MeishiDesk trên màn hình chính được thêm từ bản cũ, nên iPhone vẫn giữ dải màu phẳng ở vùng giờ và sóng. iPhone chỉ nhận kiểu hiển thị mới khi thêm lại icon.',
          'The home-screen icon was added from an old version, so iPhone keeps a flat band behind the clock. iPhone only picks up the new style when the icon is added again.',
          'ホーム画面のアイコンは旧版から追加されたため、時計の部分が単色のままです。アイコンを追加し直すと新しい表示になります。') + '</p>' +
      '<p style="margin:0 4px 10px;font-size:13.5px;line-height:1.5;color:#A8150F"><b>' +
        t('', 'Lưu ý: xóa icon sẽ xóa dữ liệu lưu trong app.', 'Note: removing the icon deletes the app data.', '注意：アイコンを削除するとアプリのデータも消えます。') + '</b></p>' +
      '<ol style="margin:0 4px 16px;padding-left:20px;font-size:14px;line-height:1.6">' +
        '<li>' + t('', 'Cài đặt → Sao lưu & Google → <b>Xuất gói dữ liệu</b>, lưu vào app Tệp.', 'Settings → Backup & Google → <b>Export data file</b>, save to Files.', '「設定」→「バックアップとGoogle」→<b>データを書き出す</b>で「ファイル」に保存。') + '</li>' +
        '<li>' + t('', 'Giữ icon MeishiDesk → Xóa ứng dụng.', 'Hold the MeishiDesk icon → Remove app.', 'MeishiDeskのアイコンを長押し → 削除。') + '</li>' +
        '<li>' + t('', 'Mở Safari, vào kevinta83.github.io/cardcal → nút Chia sẻ → <b>Thêm vào MH chính</b>.', 'Open Safari at kevinta83.github.io/cardcal → Share → <b>Add to Home Screen</b>.', 'Safariで kevinta83.github.io/cardcal を開く → 共有 → <b>ホーム画面に追加</b>。') + '</li>' +
        '<li>' + t('', 'Mở app mới: <b>Nhập gói dữ liệu</b>, đăng nhập Google, dán lại khóa Gemini.', 'Open the new app: <b>Import data file</b>, sign in to Google, paste the Gemini key.', '新しいアプリで<b>データを読み込む</b>を実行し、Googleにログインして、Geminiキーを再入力。') + '</li>' +
      '</ol>' +
      '<button class="btnp btn3d" data-close style="width:100%">OK</button>'
    );
  }
  SH.checkStatusBar = function (force) { if (force) localStorage.removeItem('saleshub.sbHint'); checkStatusBar(); };

  // Chạy sau khi mọi module đã nạp (các module đăng ký SH.calendar, SH.search…)
  function start() {
    var h = (location.hash || '').slice(1).split('/')[0];
    show(h || SH.firstTab());
    setTimeout(checkStatusBar, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); start(); });
  else { init(); start(); }
})();
