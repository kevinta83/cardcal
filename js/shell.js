/* SalesHub — khung app: chuyển tab, đầu trang theo từng tab, tìm kiếm, chọn ngôn ngữ, nút quét.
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
    var list = contacts(), wk = Date.now() - 7 * 864e5;
    tiles.hidden = false;
    $('#tile1k').textContent = SH.t('', 'Danh thiếp', 'Cards', '名刺');
    $('#tile1v').textContent = list.length;
    $('#tile2k').textContent = SH.t('', 'Quét tuần này', 'Scanned this week', '今週スキャン');
    $('#tile2v').textContent = list.filter(function (c) { return (c.createdAt || 0) > wk || (typeof c.createdAt === 'string' && Date.parse(c.createdAt) > wk); }).length;
  }

  function show(view, opts) {
    var views = ['contacts', 'calendar', 'trips', 'more'];
    if (views.indexOf(view) < 0) view = 'contacts';
    var changed = cur !== view; cur = view;
    document.querySelectorAll('#tabs .tab').forEach(function (b) { b.classList.toggle('on', b.dataset.view === view); });
    $('#title').textContent = view === 'more' ? SH.t('settings') : SH.t(view);
    document.title = 'SalesHub · ' + $('#title').textContent;
    document.body.dataset.view = view;
    var v = $('#view'), cal = $('#calHost');
    v.hidden = view === 'calendar'; cal.hidden = view !== 'calendar';
    setTiles(view);
    $('#hSearch').hidden = !(view === 'calendar' || view === 'trips' || (view === 'contacts' && contacts().length));
    $('#hLang').hidden = view !== 'more';
    if (view !== 'trips') $('#hDl').hidden = true;
    if (view === 'contacts') renderContacts(v);
    if (view === 'calendar' && SH.calendar) SH.calendar.mount(cal);
    if (view === 'more' && window.renderSettings) window.renderSettings(v);
    if (changed && !(opts && opts.keepScroll)) window.scrollTo(0, 0);
    var h = '#' + view; if (location.hash.indexOf(h) !== 0) history.replaceState(null, '', h);
  }
  SH.show = show;
  SH.currentView = function () { return cur; };

  /* ---------- nút quét danh thiếp ---------- */
  function openScan() {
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
      res.slice(0, 60).forEach(function (r) {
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
    $('#hLang').addEventListener('click', openLang);
    document.addEventListener('sh:lang', applyLang);
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').slice(1).split('/')[0], b = $('#tabs .tab[data-view="' + h + '"]');
      if (b && h !== cur) b.click();
    });
    applyLang();
  }
  // Chạy sau khi mọi module đã nạp (các module đăng ký SH.calendar, SH.search…)
  function start() {
    var h = (location.hash || '').slice(1).split('/')[0];
    show(h || 'contacts');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); start(); });
  else { init(); start(); }
})();
