// Màn Cài đặt theo mockup đã duyệt: tài khoản, bảo mật (Face ID / PIN / tự khóa), hiển thị lịch,
// xuất / nhập gói dữ liệu. Không có khóa hay dữ liệu cá nhân trong file này.
(function () {
  'use strict';
  var CLIENT_ID = '1018332426359-c38vsknch0hc3ps224uf0c4rfhe30kl7.apps.googleusercontent.com';
  var KEY_STORE = 'saleshub.geminiKey', SET_KEY = 'salesHub.settings', SEC_KEY = 'salesHub.secrets', DONE = 'sx.restored';
  var LAYERS = {
    co: ['#E5484D', 'building', 'Ngày nghỉ công ty', 'Company holidays', '会社休日', true],
    lv: ['#2E9E5B', 'cup', 'Nghỉ phép', 'Leave', '休暇', true],
    tr: ['#1E88E5', 'plane', 'Công tác', 'Business trips', '出張', true],
    ev: ['#E0A100', 'pin', 'Sự kiện', 'Events', '予定', true],
    jp: ['#6E56CF', 'flag', 'Ngày lễ Nhật Bản', 'Japan holidays', '日本の祝日', false],
    lu: ['#D99A0B', 'moon', 'Âm lịch Việt Nam', 'Vietnamese lunar', 'ベトナム旧暦', false]
  };
  var P = {
    check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2 2M14 9l2 2"/>',
    face: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9.5v1M15 9.5v1M12 9.5v4h-1M9.5 16c1.5 1 3.5 1 5 0"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    up: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    down: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M16 5.5a3 3 0 0 1 0 5.8M18 14c1.6.6 2.6 2.4 3 5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plane: '<path d="M10.5 3.5c.8-.8 2.2-.8 2.4.2l-1.6 6.3 6.2 3.2c.6.3.8 1 .5 1.5l-.4.6-6.8-1.8-2.8 2.9.4 2.6-1.1.9-1.7-3.2-3.2-1.7.9-1.1 2.6.4 2.9-2.8L6.9 4.8l.6-.4c.5-.3 1.2-.1 1.5.5z"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    building: '<path d="M4 21V5l8-2v18M12 8h8v13M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2"/>',
    cup: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M11 3v3"/>',
    flag: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="4"/>',
    pin: '<path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v9"/>',
    portrait: '<rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="12" cy="10" r="3"/><path d="M7 21c.4-3.300 2.300-5 5-5s4.600 1.700 5 5"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.5 1.7-2 3-2s2.5.5 3 2M14 10h4M14 13h3"/>',
    cam: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
    menu: '<rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 17.5h.01M12 17.5h.01M17 17.5h.01M5 4h14M5 8h14"/>',
    gear2: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    plane2: '<g transform="translate(2.2 -1.4) scale(.9)"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></g><path d="M3 22h7"/>',
    note: '<path d="M5 4h14v10l-5 6H5z"/><path d="M19 14h-5v6M9 9h6M9 13h3"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.500h5"/>',
    link: '<rect x="3" y="5" width="12" height="9" rx="1.500"/><path d="M7 18h4M9 14v4"/><rect x="16" y="9" width="5" height="10" rx="1.500"/>',
    moon: '<path d="M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5z"/>'
  };
  var screen = 'main', host = null, pkgFile = null, lockEl = null, hiddenAt = 0;

  function sh() { return window.SalesHub || {}; }
  function L(vi, en, ja) { var l = sh().lang ? sh().lang() : 'vi'; return l === 'en' ? en : l === 'ja' ? ja : vi; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  P.fold = '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 11h18"/>';
  P.photo = '<path d="M13 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-7"/><path d="m3.500 17.500 4.500-4.500 7 7.500"/><path d="M18.500 2l1 2.700 2.700 1-2.700 1-1 2.700-1-2.700-2.700-1 2.700-1z"/>';
  P.wallet = '<path d="M4 7a2 2 0 0 1 2-2h11v3"/><path d="M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-1z"/><circle cx="16" cy="14" r="1.2"/>';
  function svg(n) { return '<svg viewBox="0 0 24 24">' + P[n] + '</svg>'; }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
  function jset(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function upd(k, fn) { var o = jget(k); fn(o); jset(k, o); }
  function lockApp() { return jget(SET_KEY).lockApp !== false; } // false = mở app không hỏi PIN, chỉ các việc riêng (Ví giấy tờ) hỏi
  function lockSec() { var v = jget(SET_KEY).lockSec; return v === undefined ? 60 : v; }
  function layers() {
    var saved = jget(SET_KEY).calLayers, out = [];
    if (!Array.isArray(saved)) saved = [];
    saved.forEach(function (l) { if (LAYERS[l.id]) out.push({ id: l.id, on: !!l.on }); });
    Object.keys(LAYERS).forEach(function (id) { if (!out.some(function (l) { return l.id === id; })) out.push({ id: id, on: LAYERS[id][5] }); });
    return out;
  }
  function saveLayers(list) { upd(SET_KEY, function (o) { o.calLayers = list; }); }
  function toast(m) { window.SalesHub.toast(m); }
  function sheet(html) {
    var o = document.createElement('div'); o.className = 'sx-ov'; o.innerHTML = '<div class="sx-sheet">' + html + '</div>';
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('[data-close]')) o.remove(); });
    document.body.appendChild(o); return o;
  }
  function row(color, icon, title, value, attrs) {
    return '<button class="sx-row" ' + (attrs || '') + '><span class="sx-ib ' + color + '">' + svg(icon) + '</span><span>' + title + '</span><span class="sx-v">' + (value === undefined ? '<span class="sx-chev">›</span>' : value) + '</span></button>';
  }
  var CHEV = '<span class="sx-chev">›</span>';

  /* ---------- đầu trang ---------- */
  function header(title, back) {
    var t = document.getElementById('title'); if (t) t.textContent = title;
    var b = document.getElementById('sxBack');
    if (back && !b && t) {
      b = document.createElement('button'); b.id = 'sxBack'; b.textContent = '‹'; b.setAttribute('aria-label', 'Back');
      b.onclick = function () { go(screen === 'export' || screen === 'import' ? 'google' : 'main'); }; t.parentNode.insertBefore(b, t);
    } else if (!back && b) b.remove();
  }
  function leave() { document.body.classList.remove('sx-on', 'sx-sub'); var b = document.getElementById('sxBack'); if (b) b.remove(); screen = 'main'; }

  function go(s) { screen = s; render(host); window.scrollTo(0, 0); }
  if (window.SalesHub && window.SalesHub.backPage) window.SalesHub.backPage(function () {
    var b = document.getElementById('sxBack');
    return b && b.offsetHeight && host && host.offsetHeight ? { el: host, back: function () { b.click(); } } : null;
  });

  /* ---------- màn chính ---------- */
  function accountHTML() {
    var a = sh().account ? sh().account() : null;
    if (!a) {
      var old = localStorage.getItem('saleshub.account'); if (old) a = { email: old };
    }
    if (!a) return '<button class="sx-acc" data-a="google"><span class="sx-av">G</span><span><b>' + L('Đăng nhập Google', 'Sign in with Google', 'Googleでログイン') + '</b></span>' + CHEV + '</button>';
    var email = a.email && a.email.indexOf('@') > 0 ? a.email : '';
    var name = a.name || (email ? email.split('@')[0] : 'Google');
    // Lần đăng nhập cũ không lưu được email: mời chạm để đăng nhập lại, chưa đánh dấu quyền nào
    return '<button class="sx-acc" data-a="google"><span class="sx-av">' + (a.picture && /^https:/.test(a.picture) ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(a.picture) + '">' : esc(name.charAt(0).toUpperCase())) + '</span><span><b>' + esc(name) + '</b><small>' + esc(email || L('Chạm để hiện email', 'Tap to show your email', 'タップしてメールを表示')) + '</small></span>' + CHEV + '</button>' +
      (email ? '<div class="sx-chips"><span>✓ Sheets</span><span>✓ Drive</span><span>✓ Calendar</span></div>' : '') +
      '<div id="sxSync">' + syncHTML() + '</div>';
  }
  // Dòng trạng thái tự đồng bộ (không có nút)
  function syncHTML() {
    if (!sh().sync) return '';
    var x = sh().sync.status(), d = x.at ? new Date(x.at) : null;
    function z(n) { return (n < 10 ? '0' : '') + n; }
    var when = d ? (d.toDateString() === new Date().toDateString() ? '' : sh().dm(d) + ' ') + z(d.getHours()) + ':' + z(d.getMinutes()) : '';
    var text = x.state === 'busy' ? L('Đang đồng bộ…', 'Syncing…', '同期中…')
      : x.state === 'ok' ? L('Tự đồng bộ · ', 'Auto sync · ', '自動同期 · ') + when
      : x.state === 'wait' ? L('Chờ đồng bộ', 'Waiting to sync', '同期待ち')
      : x.state === 'login' ? L('Phiên Google hết hạn · chạm để đồng bộ', 'Google session expired · tap to sync', 'Googleのログイン期限切れ · タップして同期')
      : x.state === 'err' ? (x.err === 'perm' ? L('Google chưa cho ghi Sheet (403)', 'Google refused Sheet access (403)', 'シートの権限がありません (403)') : L('Chưa đồng bộ được (', 'Sync failed (', '同期できません (') + esc(x.err) + ')')
      : L('Tự đồng bộ', 'Auto sync', '自動同期');
    var body = '<span><b>Google Sheet</b><small' + (x.state === 'err' ? ' class="bad"' : '') + '>' + text + '</small></span>' +
      (x.state === 'ok' ? '<span class="sx-dot"></span>' : '<span></span>') + (x.url ? CHEV : '<span></span>');
    if (x.state === 'login') return '<button class="sx-sync" data-a="syncnow">' + body + '</button>';
    return x.url ? '<a class="sx-sync" target="_blank" rel="noopener" href="' + x.url + '">' + body + '</a>' : '<div class="sx-sync">' + body + '</div>';
  }
  document.addEventListener('sh:sync', function () { var el = document.getElementById('sxSync'); if (el) el.innerHTML = syncHTML(); });
  function lockLabel(s) { return s === 0 ? L('Ngay', 'Immediately', '即時') : L((s / 60) + ' phút', (s / 60) + ' min', (s / 60) + '分'); }
  function keyValue(store) {
    var key = localStorage.getItem(store) || '';
    return (key ? '<span class="sx-dot"></span>' + esc(key.slice(0, 4)) + '••••' + esc(key.slice(-3)) : L('Chưa có', 'Not set', '未設定')) + CHEV;
  }
  // Mục đã tắt khỏi thanh dưới vẫn mở được từ đây (Ghi chú, PDF và Chat có dòng riêng)
  function offTabs() {
    if (!window.DKS) return ''; // điện thoại: mọi tính năng tắt khỏi thanh đã có icon ở mục Tính năng
    return sh().menuTabs().filter(function (m) { return !m.on && ['notes', 'pdf', 'chat', 'files', 'wallet', 'photo'].concat(window.DKS ? [] : ['trips']).indexOf(m.id) < 0; }).map(function (m) {
      var d = MENU[m.id]; return row(d[0], d[1], L(d[2], d[3], d[4]), undefined, 'data-a="tab:' + m.id + '"');
    }).join('');
  }
  function aiShort() {
    var n = [localStorage.getItem(KEY_STORE) && 'Gemini', localStorage.getItem('saleshub.groqKey') && 'Groq'].filter(Boolean);
    return n.length ? '<span class="sx-dot"></span>' + n.join(' · ') : L('Chưa có', 'Not set', '未設定');
  }
  function lockShort() {
    var sec = jget(SEC_KEY); if (!sec.pin) return L('Đang tắt', 'Off', 'オフ');
    if (!lockApp()) return L('Không hỏi khi mở', 'Not asked at open', '起動時は確認なし');
    return (sec.faceCred ? 'Face ID · ' : '') + 'PIN · ' + lockLabel(lockSec());
  }
  /* ---------- trang con Tích hợp AI, Khóa app ---------- */
  function aiHTML() {
    return '<div class="sx-g">' + row('sx-purple', 'key', L('Gemini API Key', 'Gemini API key', 'Gemini APIキー'), keyValue(KEY_STORE), 'data-a="gemini"') +
      row('sx-orange', 'key', L('Groq API Key', 'Groq API key', 'Groq APIキー'), keyValue('saleshub.groqKey'), 'data-a="groq"') + '</div>';
  }
  function lockHTML() {
    var sec = jget(SEC_KEY);
    return '<div class="sx-g">' + row('sx-green', 'face', 'Face ID', '<span class="sx-tg' + (sec.faceCred ? ' on' : '') + '"></span>', 'data-a="face" role="switch" aria-checked="' + !!sec.faceCred + '"') +
      row('sx-blue', 'lock', L('Mã PIN', 'PIN code', 'PINコード'), (sec.pin ? '••••' : L('Chưa đặt', 'Not set', '未設定')) + CHEV, 'data-a="pin"') +
      row('sx-red', 'lock', L('Hỏi khi mở app', 'Ask when opening the app', 'アプリを開くとき確認'), '<span class="sx-tg' + (lockApp() ? ' on' : '') + '"></span>', 'data-a="lockapp" role="switch" aria-checked="' + lockApp() + '"') +
      '<label class="sx-row"><span class="sx-ib sx-orange">' + svg('clock') + '</span><span>' + L('Tự khóa sau', 'Auto-lock', '自動ロック') + '</span><span class="sx-v">' + lockLabel(lockSec()) + CHEV + '</span><select id="sxLockSel">' +
      [0, 60, 300, 900].map(function (s) { return '<option value="' + s + '"' + (s === lockSec() ? ' selected' : '') + '>' + lockLabel(s) + '</option>'; }).join('') + '</select></label></div>';
  }
  // Tính năng không nằm trên thanh menu dưới hiện thành icon to; đã bật xuống thanh thì icon tự ẩn
  function features() {
    var on = {}; sh().menuTabs().forEach(function (m) { if (m.on) on[m.id] = 1; });
    var f = [['contacts', 'data-a="tab:contacts"', 'Danh bạ', 'Contacts', '連絡先'], ['calendar', 'data-a="tab:calendar"', 'Lịch', 'Calendar', 'カレンダー'], ['files', 'data-a="files"', 'Kho file', 'Files', 'ファイル'], ['wallet', 'data-a="wallet"', 'Ví giấy tờ', 'Wallet', '書類ウォレット'], ['photo', 'data-a="photo"', 'Chỉnh ảnh', 'Edit photos', '写真編集'], ['trips', 'data-a="tab:trips"', 'Công tác', 'Trips', '出張'], ['pdf', 'data-a="pdf"', 'Tài liệu PDF', 'PDF', 'PDF書類'], ['notes', 'data-a="notes"', 'Ghi chú', 'Notes', 'メモ']];
    return f.filter(function (x) { return !on[x[0]] && (x[0] !== 'wallet' || sh().wallet); }).map(function (x) {
      return '<button class="sx-ft" ' + x[1] + '>' + (window.SXI || {})[x[0]] + '<span>' + L(x[2], x[3], x[4]) + '</span>' + '</button>';
    }).join('');
  }
  /* dòng phím tắt iPhone: chỉ hiện trên iPhone khi đã có link shortcut */
  function shortcutRow() {
    if (!(/iPhone|iPad/.test(navigator.userAgent) && window.SH_SHORTCUT && sh().inbox)) return '';
    return row('sx-red', 'doc', L('Hiện shortcut trong iPhone', 'Show shortcut in iPhone', 'iPhoneの共有メニューに表示'), '<small>' + (localStorage.getItem('saleshub.inbox') ? L('Đã thêm', 'Added', '追加済み') : L('Chưa thêm', 'Not added', '未追加')) + '</small>' + CHEV, 'data-a="inbox" style="border-top:1px solid #F3EFEF"');
  }
  function mainHTML() {
    var f = window.DKS ? '' : features(), line = ' style="border-top:1px solid #F3EFEF"'; // máy tính có menu riêng cho các tính năng này
    return (!window.DKS ? '<div class="sx-sec">' + L('Tính năng', 'Features', '機能') + '</div><div class="sx-g sx-fts' + (f ? (f.split('class="sx-ft"').length - 1) % 3 ? '' : ' sx-fts3' : ' sx-fts0') + '">' + f + '<button class="sx-gear" data-a="menu" aria-label="' + L('Quản lý menu', 'Edit menu', 'メニューを編集') + '">' + svg('gear2') + '</button></div>' : '') +
      '<div class="sx-sec">' + L('Tài khoản và dữ liệu', 'Account & data', 'アカウントとデータ') + '</div><div class="sx-g">' +
      row('sx-red', 'up', L('Sao lưu & Google', 'Backup & Google', 'バックアップとGoogle'), '<small id="sxBk">' + bkShort() + '</small>' + CHEV, 'data-a="google-page"') +
      (window.DKS ? row('sx-green', 'chat', L('Chat và file', 'Chat and files', 'チャットとファイル'), '<span data-unread></span>' + CHEV, 'data-a="chat"') : '') +
      row('sx-purple', 'key', L('Tích hợp AI', 'AI setup', 'AI連携'), '<small>' + aiShort() + '</small>' + CHEV, 'data-a="ai"' + line) +
      shortcutRow() +
      '</div>' + (window.DKS ? '<div class="sx-sec">' + L('Máy tính này', 'This computer', 'このパソコン') + '</div><div class="sx-g">' + row('sx-orange', 'cal', L('Cài đặt cho Popup', 'Popup settings', 'ポップアップの設定'), CHEV, 'data-a="pset:pop"') + row('sx-red', 'menu', L('Cài đặt cho thanh Menu', 'Side menu settings', 'サイドメニューの設定'), CHEV, 'data-a="pset:menu" style="border-top:1px solid #F3EFEF"') + row('sx-purple', 'key', L('Cài đặt cho phím tắt', 'Shortcut settings', 'ショートカットの設定'), CHEV, 'data-a="pset:keys" style="border-top:1px solid #F3EFEF"') + '</div>' : '') + '<div class="sx-sec">' + L('Tuỳ chỉnh', 'Preferences', '設定') + '</div><div class="sx-g">' +
      (window.DKS ? '' : offTabs()) +
      row('sx-blue', 'lock', L('Khóa app', 'App lock', 'アプリロック'), '<small>' + lockShort() + '</small>' + CHEV, 'data-a="lock"') +
      row('sx-blue', 'link', L('Thiết bị của tôi', 'My devices', '自分の端末'), '<span data-devs></span>' + CHEV, 'data-a="link" style="border-top:1px solid #F3EFEF"') +
      '</div>';
  }

  /* ---------- trang con Sao lưu & Google ---------- */
  function hm(t) {
    var d = new Date(t); function z(n) { return (n < 10 ? '0' : '') + n; }
    return (d.toDateString() === new Date().toDateString() ? '' : sh().dm(d) + ' ') + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  function bkShort() {
    var x = sh().drive && sh().drive.status();
    if (!x || !x.signed) return L('Chưa đăng nhập', 'Not signed in', '未ログイン');
    if (!x.auto) return L('Đang tắt', 'Off', 'オフ');
    if (x.blocked) return L('Chờ khôi phục', 'Restore needed', '復元待ち');
    if (x.dirty) return L('Chưa lưu', 'Not backed up', '未バックアップ');
    return x.at ? 'Drive · ' + hm(x.at) : 'Drive';
  }
  function driveHTML() {
    var x = sh().drive.status();
    return x.busy ? L('Đang lưu…', 'Saving…', '保存中…')
      : !x.auto ? L('Đang tắt', 'Off', 'オフ')
      : x.blocked ? L('Drive đã có bản lưu · khôi phục trước', 'Drive has a backup · restore first', 'ドライブにバックアップあり · 先に復元')
      : x.err ? L('Chưa lưu được (', 'Backup failed (', 'バックアップできません (') + esc(x.err) + ')'
      : x.dirty && !x.live ? L('Tạm dừng · chạm để lưu', 'Paused · tap to back up', '停止中 · タップしてバックアップ')
      : x.at ? L('Lần cuối ', 'Last backup ', '最終バックアップ ') + hm(x.at) : L('Tự lưu khi có thay đổi', 'Backs up when data changes', '変更時に自動でバックアップ');
  }
  function tg(on) { return '<span class="sx-tg' + (on ? ' on' : '') + '"></span>'; }
  function googleHTML() {
    var head = '<div class="sx-sec">Google</div><div class="sx-g">' + accountHTML() + '</div>';
    var file = '<div class="sx-sec">' + L('File dữ liệu', 'Data file', 'データファイル') + '</div><div class="sx-g">' +
      row('sx-red', 'up', L('Xuất gói dữ liệu', 'Export data file', 'データを書き出す'), undefined, 'data-a="export"') +
      row('sx-blue', 'down', L('Nhập gói dữ liệu', 'Import data file', 'データを読み込む'), undefined, 'data-a="import"') + '</div>' +
      '<p class="sx-note">' + L('Không gồm file PDF và ảnh thẻ.', 'PDFs and ID photos are not included.', 'PDFと証明写真は含まれません。') + '</p>';
    if (!sh().drive || !signedIn()) return head + file;
    var x = sh().drive.status();
    return head + '<div class="sx-sec">Google Drive</div><div class="sx-g">' +
      row('sx-red', 'up', L('Tự lưu lên Drive', 'Auto backup to Drive', 'ドライブに自動バックアップ') + '<small id="sxDrv">' + driveHTML() + '</small>', tg(x.auto), 'data-a="drive-auto" role="switch" aria-checked="' + x.auto + '"') +
      row('sx-orange', 'lock', L('Mật khẩu gói', 'File password', 'ファイルのパスワード'), tg(x.pw), 'data-a="drive-pw" role="switch" aria-checked="' + x.pw + '"') +
      row('sx-blue', 'down', L('Khôi phục từ Drive', 'Restore from Drive', 'ドライブから復元'), undefined, 'data-a="drive-get"') + '</div>' +
      '<div class="sx-sec">' + L('Gồm trong bản sao lưu', 'Included in backup', 'バックアップに含む') + '</div><div class="sx-g">' +
      row('sx-orange', 'fold', L('Kho file (ảnh, file, thư mục)', 'Files (photos, files, folders)', 'ファイル（写真・ファイル・フォルダ）'), tg(localStorage.getItem('saleshub.backup.files') === '1'), 'data-a="bk-files" role="switch" aria-checked="' + (localStorage.getItem('saleshub.backup.files') === '1') + '"') + '</div>' +
      '<p class="sx-note">' + L('Ví giấy tờ luôn được sao lưu. Kho file có thể rất lớn, nên mặc định tắt.', 'Wallet is always backed up. Files can be large, so this is off by default.', 'ウォレットは常に含まれます。ファイルは大きくなるため、初期設定はオフです。') + '</p>' + file;
  }
  function drivePw() {
    if (sh().drive.status().pw) { sh().drive.setPassword(''); return render(host); }
    var o = sheet('<h3>' + L('Mật khẩu gói', 'File password', 'ファイルのパスワード') + '</h3><p class="sx-note">' + L('Quên mật khẩu thì không mở được bản lưu.', 'If you forget it, the backup can’t be opened.', 'パスワードを忘れるとバックアップを開けません。') + '</p><input class="sx-inp" type="password" autocomplete="new-password"><button class="sx-btn btn3d" data-x="ok">OK</button>');
    o.querySelector('[data-x=ok]').onclick = function () { var v = o.querySelector('input').value; if (!v) return; o.remove(); sh().drive.setPassword(v); render(host); };
  }
  document.addEventListener('sh:aikey', function () { if (host && host.isConnected && !document.querySelector('.sx-ov')) render(host); });
  document.addEventListener('sh:drive', function () {
    var el = document.getElementById('sxDrv'); if (el) el.innerHTML = driveHTML();
    el = document.getElementById('sxBk'); if (el) el.textContent = bkShort();
  });

  /* ---------- tài khoản, Gemini ---------- */
  function signedIn() { return !!((sh().account && sh().account()) || localStorage.getItem('saleshub.account')); }
  // Nạp sẵn thư viện Google để cửa sổ đăng nhập mở ngay khi bấm (iPhone chặn nếu mở chậm)
  function preloadGoogle() {
    if ((window.google && window.google.accounts) || document.querySelector('script[src="https://accounts.google.com/gsi/client"]')) return;
    var g = document.createElement('script'); g.src = 'https://accounts.google.com/gsi/client'; g.async = true; document.head.appendChild(g);
  }
  function doSignIn() {
    if (!sh().signIn) { toast(L('Chưa tải xong, thử lại', 'Still loading. Try again.', '読み込み中です。もう一度お試しください')); return; }
    sh().signIn(true).then(function () {
      if (sh().sync) sh().sync.tick();
      if (sh().drive) sh().drive.offer(true);
      var a = sh().account() || {};
      if (!(a.email && a.email.indexOf('@') > 0)) toast(L('Google chưa trả về email, thử lại', 'Google didn’t return an email. Try again.', 'メールを取得できませんでした。もう一度お試しください'));
      render(host);
    }, function (e) { toast(L('Đăng nhập chưa xong: ', 'Sign-in failed: ', 'ログインできません：') + e.message); });
  }
  function googleTap() {
    var acc = (sh().account && sh().account()) || {};
    if (!signedIn() || !(acc.email && acc.email.indexOf('@') > 0)) return doSignIn();
    var o = sheet('<h3>Google</h3><button class="sx-btn btn3d" data-x="in">' + L('Đăng nhập lại', 'Sign in again', '再ログイン') + '</button><button class="sx-btn btn3d ghost" data-x="out">' + L('Đăng xuất', 'Sign out', 'ログアウト') + '</button>');
    o.querySelector('[data-x=in]').onclick = function () { o.remove(); doSignIn(); };
    o.querySelector('[data-x=out]').onclick = function () {
      if (sh().signOut) sh().signOut(); localStorage.removeItem('saleshub.account'); o.remove(); render(host);
    };
  }
  function clean(v) { return v.replace(/[^\x21-\x7E]/g, ''); }
  var KEYS = {
    gemini: { store: KEY_STORE, link: 'https://aistudio.google.com/apikey', get title() { return L('Gemini API Key', 'Gemini API key', 'Gemini APIキー'); },
      get why() { return L('Để app đọc danh thiếp bằng AI khi máy không đọc rõ.', 'Lets the app read business cards with AI when the device can’t.', '端末で読み取れない名刺をAIで読み取ります。'); },
      get steps() { return [L('Chạm nút bên dưới để mở trang lấy khóa, đăng nhập bằng tài khoản Google.', 'Tap the button below to open the key page and sign in with Google.', '下のボタンでキー取得ページを開き、Googleでログインします。'),
        L('Bấm “Create API key” (Tạo khóa API), chọn một project bất kỳ.', 'Tap “Create API key” and pick any project.', '「Create API key」をタップし、プロジェクトを選びます。'),
        L('Chạm “Copy” cạnh khóa vừa tạo (chuỗi dài bắt đầu bằng AIza hoặc AQ.).', 'Tap “Copy” next to the new key (a long text starting with AIza or AQ.).', '作成されたキー（AIzaまたはAQ.で始まる長い文字列）の横の「Copy」をタップします。'),
        L('Quay lại đây, chạm Dán rồi Lưu khóa.', 'Come back here, tap Paste, then Save key.', 'ここに戻り、「貼り付け」→「保存」をタップします。')]; },
      url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', head: function (v) { return { 'x-goog-api-key': v }; } },
    groq: { store: 'saleshub.groqKey', link: 'https://console.groq.com/keys', get title() { return L('Groq API Key', 'Groq API key', 'Groq APIキー'); },
      get why() { return L('Không bắt buộc. Dùng thay khi Gemini đang bận.', 'Optional. Used when Gemini is busy.', '任意です。Geminiが混み合っているときに使います。'); },
      get steps() { return [L('Chạm nút bên dưới để mở trang lấy khóa, đăng nhập (hoặc tạo tài khoản miễn phí).', 'Tap the button below to open the key page and sign in (or create a free account).', '下のボタンでキー取得ページを開き、ログイン（または無料登録）します。'),
        L('Bấm “Create API Key”, đặt tên bất kỳ rồi Submit.', 'Tap “Create API Key”, give it any name and tap Submit.', '「Create API Key」をタップし、名前を付けて送信します。'),
        L('Chạm “Copy” ngay lúc đó. Khóa chỉ hiện một lần.', 'Tap “Copy” right away. The key is shown only once.', 'すぐに「Copy」をタップします。キーは一度しか表示されません。'),
        L('Quay lại đây, chạm Dán rồi Lưu khóa.', 'Come back here, tap Paste, then Save key.', 'ここに戻り、「貼り付け」→「保存」をタップします。')]; }, url: 'https://api.groq.com/openai/v1/models', head: function (v) { return { Authorization: 'Bearer ' + v }; } }
  };
  function keyTap(k) {
    var saved = localStorage.getItem(k.store) || '';
    var o = sheet('<h3>' + k.title + '</h3><p class="sx-note">' + k.why + '</p>' + (k === KEYS.gemini && !saved && signedIn() && sh().aiKey ? sh().aiKey.button() : '') +
      '<details class="sx-guide"' + (saved ? '' : ' open') + '><summary>' + L('Cách lấy khóa', 'How to get a key', 'キーの取得方法') + '</summary><ol class="sx-st">' + k.steps.map(function (t, i) { return '<li><b>' + (i + 1) + '</b><span>' + esc(t) + '</span></li>'; }).join('') + '</ol>' +
      '<a class="sx-btn btn3d ghost sx-open" href="' + k.link + '" target="_blank" rel="noopener">' + L('Mở trang lấy khóa', 'Open the key page', 'キー取得ページを開く') + ' ↗</a></details>' +
      '<div class="sx-pr"><input class="sx-inp" type="password" autocomplete="off" value="' + esc(saved) + '" placeholder="' + L('Dán khóa vào đây', 'Paste key here', 'キーを貼り付け') + '"><button type="button" class="sx-paste">' + L('Dán', 'Paste', '貼り付け') + '</button></div><button class="sx-btn btn3d sx-save"></button><div class="sx-msg"></div>');
    var inp = o.querySelector('input'), btn = o.querySelector('.sx-save'), msg = o.querySelector('.sx-msg:not(.sx-amsg)');
    if (sh().aiKey) sh().aiKey.wire(o, function () { render(host); });
    o.querySelector('.sx-paste').onclick = function () {
      if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { inp.value = clean(t || ''); inp.dispatchEvent(new Event('input')); if (!clean(inp.value)) msg.textContent = L('Chưa có gì để dán, hãy chạm Copy ở trang lấy khóa', 'Nothing to paste yet. Tap Copy on the key page.', '貼り付ける内容がありません。キー取得ページでCopyしてください'); }, function () { inp.focus(); });
      else inp.focus();
    };
    function paint() {
      var same = !!saved && clean(inp.value) === saved;
      btn.disabled = same || (!saved && !clean(inp.value));
      btn.textContent = same ? L('Đã lưu', 'Saved', '保存済み') : L('Lưu khóa', 'Save key', '保存');
    }
    inp.addEventListener('input', function () { msg.textContent = ''; paint(); }); paint();
    btn.onclick = function () {
      var v = clean(inp.value);
      if (!v) { localStorage.setItem(k.store, ''); if (k === KEYS.gemini && sh().aiKey) sh().aiKey.saved(); saved = ''; paint(); render(host); msg.textContent = L('Đã xóa khóa', 'Key removed', '削除しました'); return; }
      msg.textContent = L('Đang kiểm tra khóa…', 'Checking key…', '確認中…'); btn.disabled = true;
      // Khóa gửi qua header, không ghi log. Nhận mọi dạng khóa (AIza… hoặc AQ.…).
      fetch(k.url, { headers: k.head(v) }).then(function (r) {
        if (r.ok) { localStorage.setItem(k.store, v); if (k === KEYS.gemini) { localStorage.removeItem('saleshub.geminiModel'); if (sh().aiKey) sh().aiKey.saved(); } saved = v; inp.value = v; paint(); render(host); msg.textContent = L('Khóa hợp lệ, đã lưu', 'Key is valid and saved', '有効なキーを保存しました'); }
        else { paint(); msg.textContent = L('Khóa không dùng được (mã ', 'Key rejected (code ', 'キーが無効です (コード ') + r.status + ')'; }
      }, function () { paint(); msg.textContent = L('Không kết nối được, thử lại', 'No connection. Try again.', '接続できません。もう一度お試しください'); });
    };
  }

  /* ---------- PIN và Face ID (chỉ lưu trên máy, không vào gói dữ liệu) ---------- */
  function hashPin(pin, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
      .then(function (base) { return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 200000, hash: 'SHA-256' }, base, 256); })
      .then(function (bits) { return Array.prototype.map.call(new Uint8Array(bits), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); });
  }
  function checkPin(v) { var p = jget(SEC_KEY).pin; if (!p || v.length !== (p.len || 4)) return Promise.resolve(false); return hashPin(v, p.salt).then(function (h) { return h === p.hash; }); }
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function rnd(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function faceEnroll() {
    if (!window.PublicKeyCredential) return Promise.reject(new Error('unsupported'));
    return navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: 'MeishiDesk' }, user: { id: rnd(16), name: 'MeishiDesk', displayName: 'MeishiDesk' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000
    } }).then(function (c) { upd(SEC_KEY, function (s) { s.faceCred = b64(c.rawId); }); });
  }
  function faceCheck() {
    var id = jget(SEC_KEY).faceCred; if (!id) return Promise.reject(new Error('off'));
    return navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 } });
  }

  // Bàn phím PIN. opts: {title, face, cancel, onPin(v) -> Promise<string|null> (chuỗi = báo lỗi)}
  function keypad(opts) {
    var o = document.createElement('div'), val = '', busy = false, fails = 0, until = 0;
    o.className = 'sx-lock';
    var letters = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
    o.innerHTML = '<div class="sx-face">' + svg(opts.face ? 'face' : 'lock') + '</div><h2></h2><div class="sx-dots"><i></i><i></i><i></i><i></i></div><div class="sx-err"></div><div class="sx-pad">' +
      letters.map(function (l, i) { return '<button data-d="' + (i + 1) + '">' + (i + 1) + '<small>' + (l || '&nbsp;') + '</small></button>'; }).join('') +
      '<button class="txt" data-d="alt">' + (opts.face ? 'Face ID' : opts.cancel ? L('Hủy', 'Cancel', 'キャンセル') : '') + '</button><button data-d="0">0</button><button class="txt" data-d="del" aria-label="' + L('Xóa', 'Delete', '削除') + '">⌫</button></div>';
    var h = o.querySelector('h2'), err = o.querySelector('.sx-err'), dots = o.querySelectorAll('.sx-dots i');
    var api = { el: o, title: function (t) { h.textContent = t; }, close: function () { o.remove(); }, face: null };
    function paint() { dots.forEach(function (d, i) { d.className = i < val.length ? 'f' : ''; }); }
    api.title(opts.title);
    o.addEventListener('click', function (e) {
      var b = e.target.closest('[data-d]'); if (!b) return;
      var d = b.getAttribute('data-d');
      if (d === 'alt') { if (opts.face && api.face) api.face(); else if (opts.cancel) api.close(); return; }
      if (busy) return;
      if (Date.now() < until) { err.textContent = L('Sai nhiều lần, chờ 30 giây', 'Too many attempts. Wait 30 seconds.', '試行回数が多すぎます。30秒お待ちください'); return; }
      if (d === 'del') val = val.slice(0, -1); else if (val.length < 4) val += d;
      err.textContent = ''; paint();
      if (val.length === 4) {
        busy = true; var v = val;
        setTimeout(function () {
          opts.onPin(v, api).then(function (msg) {
            busy = false; val = ''; paint();
            if (msg) { err.textContent = msg; if (opts.throttle && ++fails >= 5) { fails = 0; until = Date.now() + 30000; } }
          });
        }, 80);
      }
    });
    document.body.appendChild(o);
    return api;
  }
  function wrong() { return L('Sai mã PIN', 'Wrong PIN', 'PINが違います'); }
  // Sau lần lưu thẻ đầu tiên: gợi ý đặt mã PIN, chỉ hỏi một lần
  function offerPin() {
    if (jget(SEC_KEY).pin || localStorage.getItem('saleshub.pinAsk')) return;
    // Đang mở cửa sổ khác hoặc đang gõ thì chờ, không che lên việc đang làm
    if (document.querySelector('.sc-ov,.dc-ov,.sx-lock,.sh-ov,.tr-ov,.sx-ov,.pe,.lk-ov') || document.activeElement.matches('input,textarea')) { setTimeout(offerPin, 5000); return; }
    localStorage.setItem('saleshub.pinAsk', '1');
    var s = sh().sheet('<h2>' + L('Đặt mã PIN cho app?', 'Set a PIN for the app?', 'アプリにPINを設定しますか？') + '</h2><p style="margin:0 0 16px;text-align:center;font-size:15px;color:#5F6675">' + L('Danh bạ đã có thông tin khách hàng.', 'Your contacts now hold customer information.', '連絡先に顧客情報が保存されています。') + '</p><div style="display:flex;gap:10px"><button class="btnp btn3d" style="order:1;flex:1;height:48px;border-radius:14px;font-weight:700;font-size:16px;font-family:inherit" data-y>' + L('Đặt mã PIN', 'Set PIN', 'PINを設定') + '</button><button class="sc-ghost" style="flex:1;height:48px;margin:0;border-radius:14px;font-family:inherit;font-size:16px" data-close>' + L('Để sau', 'Not now', 'あとで') + '</button></div>');
    s.querySelector('[data-y]').onclick = function () { s.close(); setPin(); };
  }
  window.SalesHub = window.SalesHub || {}; window.SalesHub.offerPin = offerPin;
  function setPin() {
    var first = null;
    var pad = keypad({ title: L('Đặt mã PIN mới', 'Set a new PIN', '新しいPINを入力'), cancel: true, onPin: function (v, k) {
      if (first === null) { first = v; k.title(L('Nhập lại mã PIN', 'Repeat the PIN', 'PINを再入力')); return Promise.resolve(null); }
      if (v !== first) { first = null; k.title(L('Đặt mã PIN mới', 'Set a new PIN', '新しいPINを入力')); return Promise.resolve(L('Hai lần không khớp', 'PINs don’t match', 'PINが一致しません')); }
      var salt = 'salesHub:' + b64(rnd(16));
      return hashPin(v, salt).then(function (hash) { upd(SEC_KEY, function (s) { s.pin = { salt: salt, hash: hash, len: 4 }; }); k.close(); if (document.body.classList.contains('sx-on')) render(host); toast(L('Đã đặt PIN', 'PIN set', 'PINを設定しました')); return null; });
    } });
    return pad;
  }
  function verifyThen(fn) {
    keypad({ title: L('Nhập mã PIN hiện tại', 'Enter current PIN', '現在のPINを入力'), cancel: true, throttle: true, onPin: function (v, k) {
      return checkPin(v).then(function (ok) { if (!ok) return wrong(); k.close(); fn(); return null; });
    } });
  }
  function pinTap() {
    if (!jget(SEC_KEY).pin) return setPin();
    var o = sheet('<h3>' + L('Mã PIN', 'PIN code', 'PINコード') + '</h3><button class="sx-btn btn3d" data-x="ch">' + L('Đổi PIN', 'Change PIN', 'PIN変更') + '</button><button class="sx-btn btn3d ghost" data-x="off">' + L('Tắt PIN', 'Turn off PIN', 'PIN解除') + '</button>');
    o.querySelector('[data-x=ch]').onclick = function () { o.remove(); verifyThen(setPin); };
    o.querySelector('[data-x=off]').onclick = function () {
      o.remove(); verifyThen(function () { upd(SEC_KEY, function (s) { delete s.pin; delete s.faceCred; }); render(host); });
    };
  }
  function lockAppTap() {
    if (!lockApp()) { upd(SET_KEY, function (o) { o.lockApp = true; }); return render(host); }
    if (!jget(SEC_KEY).pin) { toast(L('Đặt PIN trước', 'Set a PIN first', '先にPINを設定してください')); return setPin(); }
    verifyThen(function () { upd(SET_KEY, function (o) { o.lockApp = false; }); render(host); });
  }
  function faceTap() {
    var s = jget(SEC_KEY);
    if (s.faceCred) { upd(SEC_KEY, function (x) { delete x.faceCred; }); return render(host); }
    if (!s.pin) { toast(L('Đặt PIN trước, rồi bật Face ID', 'Set a PIN first, then turn on Face ID', '先にPINを設定してください')); return setPin(); }
    faceEnroll().then(function () { render(host); }, function () { toast(L('Chưa bật được Face ID', 'Couldn’t turn on Face ID', 'Face IDを有効にできません')); });
  }

  /* ---------- Quên PIN: xác nhận đúng tài khoản Google đã đăng nhập trên máy, rồi đặt PIN mới ---------- */
  function savedEmail() { var a = sh().account ? sh().account() : null; var m = (a && a.email) || localStorage.getItem('saleshub.account') || ''; return m.indexOf('@') > 0 ? m : ''; }
  function verifyGoogle() {
    return new Promise(function (res, rej) {
      if (!(window.google && google.accounts && google.accounts.oauth2)) { preloadGoogle(); return rej(new Error('loading')); }
      // Phiên riêng, chỉ để biết email. Không lưu, không đổi tài khoản đang dùng.
      google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: 'openid email', hint: savedEmail(),
        callback: function (r) {
          if (r.error) return rej(new Error(r.error));
          fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } })
            .then(function (x) { return x.json(); }).then(function (u) {
              if (u.email && u.email.toLowerCase() === savedEmail().toLowerCase()) res(); else rej(new Error('other'));
            }).catch(rej);
        },
        error_callback: function (e) { rej(new Error((e && e.type) || 'popup')); }
      }).requestAccessToken({ prompt: 'select_account' });
    });
  }
  function forgotPin(open) {
    var o = sheet('<h3>' + L('Quên mã PIN', 'Forgot PIN', 'PINを忘れた') + '</h3><p class="sx-note">' + L('Xác nhận bằng ' + esc(savedEmail()) + ' để đặt PIN mới. Dữ liệu được giữ nguyên.', 'Confirm with ' + esc(savedEmail()) + ' to set a new PIN. Your data is kept.', esc(savedEmail()) + ' で確認して新しいPINを設定します。データはそのまま残ります。') + '</p><button class="sx-btn btn3d" data-x="ok">' + L('Xác nhận bằng Google', 'Confirm with Google', 'Googleで確認') + '</button><button class="sx-btn btn3d ghost" data-close>' + L('Hủy', 'Cancel', 'キャンセル') + '</button><div class="sx-msg"></div>');
    o.style.zIndex = 1100;
    var msg = o.querySelector('.sx-msg');
    o.querySelector('[data-x=ok]').onclick = function () {
      msg.textContent = '';
      verifyGoogle().then(function () {
        upd(SEC_KEY, function (s) { delete s.pin; delete s.faceCred; });
        o.remove(); open(); setPin();
      }, function (e) {
        msg.textContent = e.message === 'other' ? L('Không đúng tài khoản đã đăng nhập', 'That is a different account', 'アカウントが違います')
          : e.message === 'loading' ? L('Đang tải Google, bấm lại', 'Loading Google. Tap again.', 'Googleを読み込み中です。もう一度タップしてください')
          : L('Chưa xác nhận được, cần có mạng', 'Couldn’t confirm. Check your connection.', '確認できません。通信環境を確認してください');
      });
    };
  }

  /* ---------- khóa app ---------- */
  function lock() {
    var s = jget(SEC_KEY); if (!s.pin || lockEl || !lockApp()) return;
    function open() { if (lockEl) { lockEl.close(); lockEl = null; } }
    lockEl = keypad({ title: L('Nhập mã PIN', 'Enter PIN', 'PINを入力'), face: !!s.faceCred, throttle: true, onPin: function (v) {
      return checkPin(v).then(function (ok) { if (!ok) return wrong(); open(); return null; });
    } });
    lockEl.face = function () { faceCheck().then(open, function () { }); };
    if (savedEmail()) {
      preloadGoogle();
      var f = document.createElement('button'); f.className = 'sx-forgot'; f.textContent = L('Quên PIN?', 'Forgot PIN?', 'PINを忘れた？');
      f.onclick = function () { forgotPin(open); }; lockEl.el.appendChild(f);
    }
    if (s.faceCred) lockEl.face();
  }
  /* Khoá riêng cho Ví giấy tờ: PIN và Face ID của Ví tách khỏi khoá app (mở app không hỏi gì, chỉ vào Ví mới hỏi).
   * Lưu trong salesHub.secrets: wpin {salt, hash, len}, wface (id passkey). Không vào gói sao lưu. */
  function wCheck(v) { var p = jget(SEC_KEY).wpin; if (!p || v.length !== (p.len || 4)) return Promise.resolve(false); return hashPin(v, p.salt).then(function (h) { return h === p.hash; }); }
  function wFace() {
    var id = jget(SEC_KEY).wface; if (!id) return Promise.reject(new Error('off'));
    return navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 } });
  }
  function wEnroll() {
    if (!window.PublicKeyCredential) return Promise.reject(new Error('unsupported'));
    return navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: 'MeishiDesk' }, user: { id: rnd(16), name: 'MeishiDesk Wallet', displayName: 'MeishiDesk Wallet' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000
    } }).then(function (c) { upd(SEC_KEY, function (x) { x.wface = b64(c.rawId); }); });
  }
  sh().walletLock = {
    has: function () { return !!jget(SEC_KEY).wpin; },
    face: function () { return !!jget(SEC_KEY).wface; },
    // Hỏi PIN (hoặc Face ID) của Ví. Resolve khi đúng; reject khi huỷ.
    ask: function (title) {
      return new Promise(function (res, rej) {
        var s = jget(SEC_KEY); if (!s.wpin) return res();
        var k = keypad({ title: title, face: !!s.wface, cancel: !s.wface, throttle: true, onPin: function (v) {
          return wCheck(v).then(function (ok) { if (!ok) return wrong(); k.close(); res(); return null; });
        } });
        var x = document.createElement('button'); x.className = 'sx-forgot'; x.textContent = L('Hủy', 'Cancel', 'キャンセル');
        x.onclick = function () { k.close(); rej(new Error('cancel')); }; k.el.appendChild(x);
        // Face ID tự bật ngay khi mở Ví. Nếu iPhone từ chối ngay lập tức (chưa kịp nhận lần chạm), thử lại một lần sau 0,3 giây
        k.face = function (auto) {
          var t0 = Date.now();
          wFace().then(function () { k.close(); res(); }, function () {
            if (auto === true && Date.now() - t0 < 800) setTimeout(function () { if (document.body.contains(k.el)) k.face(false); }, 300);
          });
        };
        if (s.wface) k.face(true);
      });
    },
    // Đặt PIN mới cho Ví (nếu đang có thì phải nhập PIN cũ trước). Resolve khi xong.
    set: function () {
      var cur = this.has() ? this.ask(L('Nhập PIN Ví hiện tại', 'Enter current Wallet PIN', '現在のウォレットPINを入力')) : Promise.resolve();
      return cur.then(function () {
        return new Promise(function (res, rej) {
          var first = null;
          keypad({ title: L('Đặt PIN cho Ví', 'Set a Wallet PIN', 'ウォレットのPINを設定'), cancel: true, onPin: function (v, k) {
            if (first === null) { first = v; k.title(L('Nhập lại mã PIN', 'Repeat the PIN', 'PINを再入力')); return Promise.resolve(null); }
            if (v !== first) { first = null; k.title(L('Đặt PIN cho Ví', 'Set a Wallet PIN', 'ウォレットのPINを設定')); return Promise.resolve(L('Hai lần không khớp', 'PINs don’t match', 'PINが一致しません')); }
            var salt = 'salesHub:' + b64(rnd(16));
            return hashPin(v, salt).then(function (hash) { upd(SEC_KEY, function (x) { x.wpin = { salt: salt, hash: hash, len: 4 }; }); k.close(); res(); return null; });
          } }).el.addEventListener('click', function (e) { var b = e.target.closest('[data-d=alt]'); if (b) rej(new Error('cancel')); });
        });
      });
    },
    setFace: function (on) {
      if (!on) { upd(SEC_KEY, function (x) { delete x.wface; }); return Promise.resolve(); }
      return wEnroll();
    },
    off: function () { var self = this; return this.ask(L('Nhập PIN Ví để tắt khoá', 'Enter Wallet PIN to turn off', 'ロック解除のPINを入力')).then(function () { upd(SEC_KEY, function (x) { delete x.wpin; delete x.wface; }); }); }
  };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= lockSec() * 1000) { hiddenAt = 0; lock(); }
  });

  /* ---------- hiển thị lịch: bật/tắt + kéo ≡ đổi thứ tự ---------- */
  function calHTML() {
    return '<div class="sx-sec">' + L('Lớp lịch', 'Calendars to show', '表示するカレンダー') + '</div><div class="sx-g" id="sxLayers">' + layers().map(function (l) {
      var d = LAYERS[l.id];
      return '<div class="sx-row sx-layer" data-id="' + l.id + '"><span class="sx-ib" style="background:' + d[0] + '">' + svg(d[1]) + '</span><span>' + L(d[2], d[3], d[4]) + '</span><button class="sx-sw" role="switch" aria-checked="' + l.on + '" aria-label="' + esc(L(d[2], d[3], d[4])) + '"><span class="sx-tg"></span></button><span class="sx-grip">≡</span></div>';
    }).join('') + '</div>';
  }
  function wireLayers() {
    var box = host.querySelector('#sxLayers');
    function persist() {
      var on = {}; layers().forEach(function (l) { on[l.id] = l.on; });
      saveLayers(Array.prototype.map.call(box.children, function (r) { return { id: r.dataset.id, on: on[r.dataset.id] }; }));
    }
    box.addEventListener('click', function (e) {
      var sw = e.target.closest('.sx-sw'); if (!sw) return;
      var id = sw.closest('.sx-layer').dataset.id, list = layers();
      list.forEach(function (l) { if (l.id === id) { l.on = !l.on; sw.setAttribute('aria-checked', l.on); } });
      saveLayers(list);
    });
    box.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('.sx-grip'); if (!g) return;
      var r = g.closest('.sx-layer'); e.preventDefault(); r.classList.add('drag');
      try { g.setPointerCapture(e.pointerId); } catch (x) { }
      function move(ev) {
        var rows = Array.prototype.filter.call(box.children, function (c) { return c !== r; });
        var next = rows.filter(function (c) { var b = c.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; })[0] || null;
        if (next !== r.nextElementSibling) { box.insertBefore(r, next); try { g.setPointerCapture(ev.pointerId); } catch (x) { } }
      }
      function up() { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); r.classList.remove('drag'); persist(); }
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
  }


  /* ---------- quản lý menu đáy: Camera + Cài đặt cố định, 4 mục bật/tắt + kéo ≡ đổi thứ tự ---------- */
  var MENU = { contacts: ['sx-blue', 'card', 'Danh bạ', 'Contacts', '連絡先'], calendar: ['sx-orange', 'cal', 'Lịch', 'Calendar', 'カレンダー'], trips: ['sx-green', 'plane2', 'Công tác', 'Trips', '出張'], notes: ['sx-orange', 'note', 'Ghi chú', 'Notes', 'メモ'], pdf: ['sx-red', 'doc', 'Tài liệu PDF', 'PDF documents', 'PDF書類'], files: ['sx-orange', 'fold', 'Kho file', 'Files', 'ファイル'], wallet: ['sx-blue', 'wallet', 'Ví giấy tờ', 'Wallet', '書類ウォレット'], photo: ['sx-purple', 'photo', 'Chỉnh ảnh', 'Edit photos', '写真編集'] };
  function menuHTML() {
    var fix = function (c, i, t) { return '<div class="sx-row sx-fix"><span class="sx-ib ' + c + '">' + svg(i) + '</span><span>' + t + '</span><span class="sx-lk">' + svg('lock') + '</span></div>'; };
    return '<div class="sx-sec">' + L('Cố định', 'Fixed', '固定') + '</div><div class="sx-g">' + fix('sx-red', 'cam', L('Camera', 'Camera', 'カメラ')) + fix('sx-grey', 'gear2', L('Cài đặt', 'Settings', '設定')) + '</div>' +
      '<div class="sx-sec">' + L('Hiển thị trên trang chính', 'Shown in the tab bar', 'タブバーに表示') + '</div><div class="sx-g" id="sxMenu">' + sh().menuTabs().map(function (m) {
        var d = MENU[m.id], t = L(d[2], d[3], d[4]);
        return '<div class="sx-row sx-layer' + (m.on ? '' : ' off') + '" data-id="' + m.id + '"><span class="sx-ib ' + d[0] + '">' + svg(d[1]) + '</span><span>' + t + '</span><button class="sx-sw" role="switch" aria-checked="' + m.on + '" aria-label="' + esc(t) + '"><span class="sx-tg"></span></button><span class="sx-grip">≡</span></div>';
      }).join('') + '</div><div class="sx-g" style="margin-top:12px"><div class="sx-row sx-layer' + (sh().chat.fab().on ? '' : ' off') + '" id="sxFab"><span class="sx-ib" style="background:none">' + sh().chatArt() + '</span><span>' + L('Icon Chat nổi', 'Floating Chat icon', 'チャットのアイコン') + '</span><button class="sx-sw" role="switch" aria-checked="' + sh().chat.fab().on + '" aria-label="' + L('Icon Chat nổi', 'Floating Chat icon', 'チャットのアイコン') + '"><span class="sx-tg"></span></button><span></span></div></div><div class="sx-sec">' + L('Chế độ chụp', 'Camera modes', '撮影モード') + '</div><div class="sx-g" id="sxModes">' + [['card', 'sx-blue', 'card', L('Danh thiếp', 'Cards', '名刺')], ['doc', 'sx-red', 'doc', L('PDF tài liệu', 'Documents', '書類')], ['pt', 'sx-orange', 'people', L('Chân dung', 'ID photo', '証明写真')]].map(function (d) {
        var on = sh().camModes()[d[0]];
        return '<div class="sx-row sx-layer' + (on ? '' : ' off') + '" data-id="' + d[0] + '"><span class="sx-ib ' + d[1] + '">' + svg(d[2]) + '</span><span>' + d[3] + '</span><button class="sx-sw" role="switch" aria-checked="' + on + '" aria-label="' + d[3] + '"><span class="sx-tg"></span></button><span></span></div>';
      }).join('') + '</div>';
  }
  function wireMenu() {
    host.querySelector('#sxFab .sx-sw').onclick = function () { var on = !sh().chat.fab().on; sh().chat.setFab(on); this.setAttribute('aria-checked', on); this.closest('.sx-layer').classList.toggle('off', !on); };
    host.querySelector('#sxModes').addEventListener('click', function (e) {
      var sw = e.target.closest('.sx-sw'); if (!sw) return;
      var on = sw.getAttribute('aria-checked') !== 'true', m = sh().camModes();
      if (!on && Object.keys(m).filter(function (k) { return m[k]; }).length < 2) return toast(L('Cần giữ ít nhất một chế độ', 'Keep at least one mode on', '1つ以上オンにしてください'));
      sw.setAttribute('aria-checked', on); sw.closest('.sx-layer').classList.toggle('off', !on);
      sh().saveCamMode(sw.closest('.sx-layer').dataset.id, on);
    });
    var box = host.querySelector('#sxMenu');
    function read() { return Array.prototype.map.call(box.children, function (r) { return { id: r.dataset.id, on: r.querySelector('.sx-sw').getAttribute('aria-checked') === 'true' }; }); }
    box.addEventListener('click', function (e) {
      var sw = e.target.closest('.sx-sw'); if (!sw) return;
      var on = sw.getAttribute('aria-checked') !== 'true';
      if (on && read().filter(function (m) { return m.on; }).length >= sh().MENU_MAX) return toast(L('Tối đa 5 mục trên thanh menu', 'Up to 5 items on the tab bar', 'タブバーは最大5つまで'));
      sw.setAttribute('aria-checked', on); sw.closest('.sx-layer').classList.toggle('off', !on);
      sh().saveMenuTabs(read()); countBadge();
    });
    // Thanh 7 ô cần đủ 5 mục; đang 4 mục thì báo chọn thêm 1 (Kevin 25/12)
    function countBadge() {
      var n = read().filter(function (m) { return m.on; }).length, h = host.querySelector('#sxMenu').previousElementSibling, b = h.querySelector('[data-cnt]');
      if (!b) { b = document.createElement('b'); b.setAttribute('data-cnt', '1'); h.appendChild(b); }
      b.textContent = n === 4 ? L('4 mục · chọn thêm 1', '4 items · pick 1 more', '4つ · あと1つ選択') : L(n + '/5 trên thanh menu', n + '/5 on the tab bar', n + '/5 タブバー');
      b.className = n === 4 ? 'sx-warn' : 'sx-ok-tag';
    }
    countBadge();
    box.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('.sx-grip'); if (!g) return;
      var r = g.closest('.sx-layer'); e.preventDefault(); r.classList.add('drag');
      try { g.setPointerCapture(e.pointerId); } catch (x) { }
      function move(ev) {
        var rows = Array.prototype.filter.call(box.children, function (c) { return c !== r; });
        var next = rows.filter(function (c) { var b = c.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; })[0] || null;
        if (next !== r.nextElementSibling) { box.insertBefore(r, next); try { g.setPointerCapture(ev.pointerId); } catch (x) { } sh().saveMenuTabs(read()); }
      }
      function up() { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); r.classList.remove('drag'); sh().saveMenuTabs(read()); }
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
  }

  /* ---------- xuất / nhập gói ---------- */
  function items(c, mark) {
    var list = [['sx-red', 'people', L('Danh bạ', 'Contacts', '連絡先'), c.contacts],
      ['sx-green', 'cal', L('Lịch', 'Calendar', 'カレンダー'), (c.leaves || 0) + (c.events || 0)],
      ['sx-orange', 'plane', L('Đợt công tác', 'Business trips', '出張'), c.trips],
      ['sx-blue', 'clock', L('Lịch trình', 'Itinerary items', '行程'), c.tripItems],
      ['sx-purple', 'receipt', L('Chi phí', 'Expenses', '経費'), c.expenses],
      ['sx-blue', 'image', L('Ảnh, file hóa đơn', 'Receipt files', '領収書ファイル'), c.files],
      ['sx-grey', 'gear', L('Cài đặt', 'Settings', '設定'), '']];
    return '<div class="sx-g">' + list.map(function (x) {
      return '<div class="sx-row sx-item"><span class="sx-ib ' + x[0] + '">' + svg(x[1]) + '</span><span>' + x[2] + '</span><span class="sx-v">' + (x[3] === '' ? '' : (x[3] || 0)) + '</span>' + mark + '</div>';
    }).join('') + '</div>';
  }
  function countsOf(data, files) {
    var n = function (k) { return (data[k] || []).length; };
    return { contacts: n('contacts'), leaves: n('leaves'), events: n('events'), trips: n('trips'), tripItems: n('tripItems'), expenses: n('expenses'), files: Object.keys(files || {}).length };
  }
  function sizeText(bytes) { return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB'; }
  // Tạo kho ảnh hóa đơn trước khi đọc/ghi, để lần mở đầu tiên không tạo ra kho rỗng thiếu bảng
  function ensureFileStore() {
    return new Promise(function (res) {
      try {
        var q = indexedDB.open('sh-trips', 1);
        q.onupgradeneeded = function () { q.result.createObjectStore('f'); };
        q.onsuccess = function () { q.result.close(); res(); }; q.onerror = function () { res(); };
      } catch (e) { res(); }
    });
  }
  function collect() {
    if (!sh().backup || !window.CardCalPkg) return Promise.reject(new Error(L('App chưa tải đủ, hãy tải lại trang', 'App not fully loaded. Reload the page.', 'アプリの読み込みが完了していません。再読み込みしてください')));
    return ensureFileStore().then(function () { return sh().backup.collect(); });
  }
  function exportHTML() {
    return '<div id="sxList">' + items({}, '<span class="sx-check">✓</span>') + '</div>' +
      '<div class="sx-g sx-gap">' + row('sx-blue', 'lock', L('Đặt mật khẩu cho gói', 'Protect with password', 'パスワードで保護'), '<span class="sx-tg"></span>', 'data-a="pw" role="switch" aria-checked="false"') + '</div>' +
      '<input class="sx-inp" id="sxPw" type="password" autocomplete="new-password" placeholder="' + L('Mật khẩu', 'Password', 'パスワード') + '" hidden>' +
      '<div class="sx-pk"><span class="sx-pkic">' + svg('box') + '</span><span><b>' + esc(window.CardCalPkg ? CardCalPkg.suggestedFileName() : 'MeishiDesk.cardcal') + '</b><small id="sxSize">…</small></span></div>' +
      '<button class="sx-btn btn3d" id="sxMake">' + svg('up') + L('Tạo gói & chia sẻ', 'Create & share', '作成して共有') + '</button><div class="sx-msg" id="sxMsg"></div>';
  }
  function share(file, msg) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file] }).then(function () { msg.textContent = L('Đã chia sẻ ', 'Shared: ', '共有しました：') + file.name; });
    }
    var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    msg.textContent = L('Đã tải ', 'Downloaded: ', 'ダウンロードしました：') + file.name;
    return Promise.resolve();
  }
  function wireExport() {
    var root = host.querySelector('.sx'), make = root.querySelector('#sxMake'), pw = root.querySelector('#sxPw'), msg = root.querySelector('#sxMsg');
    var label = make.innerHTML; pkgFile = null;
    function reset() { pkgFile = null; make.innerHTML = label; msg.textContent = ''; }
    pw.addEventListener('input', reset);
    collect().then(function (g) {
      if (!root.isConnected) return;
      var size = JSON.stringify(g.data).length + Object.keys(g.files).reduce(function (s, k) { return s + (g.files[k].d || g.files[k]).length; }, 0);
      root.querySelector('#sxList').innerHTML = items(countsOf(g.data, g.files), '<span class="sx-check">✓</span>');
      root.querySelector('#sxSize').textContent = '≈ ' + sizeText(size);
    }, function (e) { msg.textContent = e.message; });
    root.querySelector('[data-a=pw]').addEventListener('click', function (e) {
      var b = e.currentTarget, on = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', on); b.querySelector('.sx-tg').className = 'sx-tg' + (on ? ' on' : ''); pw.hidden = !on; if (!on) pw.value = ''; reset();
    });
    make.addEventListener('click', function () {
      if (pkgFile) { share(pkgFile, msg).catch(function (e) { if (e.name !== 'AbortError') msg.textContent = e.message; }); return; }
      if (!pw.hidden && !pw.value) { msg.textContent = L('Hãy nhập mật khẩu', 'Enter a password', 'パスワードを入力'); return; }
      make.disabled = true; msg.textContent = L('Đang tạo gói…', 'Creating…', '作成中…');
      collect().then(function (g) { return CardCalPkg.pack(g.data, g.files, pw.hidden ? null : pw.value); }).then(function (text) {
        pkgFile = new File([text], CardCalPkg.suggestedFileName(), { type: 'application/json' });
        make.disabled = false; msg.textContent = '';
        root.querySelector('#sxSize').textContent = sizeText(pkgFile.size);
        return share(pkgFile, msg);
      }).catch(function (e) {
        make.disabled = false;
        // iOS có thể từ chối mở bảng chia sẻ sau khi tạo gói lâu: bấm thêm một lần là chia sẻ được
        if (e.name === 'NotAllowedError') { make.textContent = L('Chia sẻ / lưu gói', 'Share / save', '共有・保存'); msg.textContent = L('Gói đã sẵn sàng', 'File ready', 'ファイルの準備ができました'); }
        else if (e.name !== 'AbortError') msg.textContent = L('Lỗi: ', 'Error: ', 'エラー：') + e.message;
      });
    });
  }
  function importHTML() {
    return '<label class="sx-pk" style="margin-top:0;cursor:pointer"><span class="sx-pkic">' + svg('box') + '</span><span><b id="sxName">' + L('Chọn file .cardcal', 'Choose a .cardcal file', '.cardcalファイルを選択') + '</b><small id="sxWhen"></small></span><input type="file" id="sxFile" hidden></label>' +
      '<div id="sxPwBox" hidden><input class="sx-inp" id="sxPw" type="password" autocomplete="off" placeholder="' + L('Mật khẩu của gói', 'File password', 'ファイルのパスワード') + '"><button class="sx-btn btn3d" id="sxOpen">' + L('Mở gói', 'Open', '開く') + '</button></div>' +
      '<div id="sxPrev" style="margin-top:12px"></div><div class="sx-msg" id="sxMsg"></div>';
  }
  function wireImport() {
    var root = host.querySelector('.sx'), file = root.querySelector('#sxFile'), msg = root.querySelector('#sxMsg'), prev = root.querySelector('#sxPrev'), pwBox = root.querySelector('#sxPwBox');
    var text = '', pkg = null;
    function open(pass) {
      msg.textContent = L('Đang đọc gói…', 'Reading…', '読み込み中…');
      CardCalPkg.unpack(text, pass).then(function (r) {
        pkg = r; pwBox.hidden = true;
        msg.textContent = r.missing ? L(r.missing + ' ảnh không có trong gói, phần còn lại vẫn khôi phục được', r.missing + (r.missing === 1 ? ' photo is' : ' photos are') + ' missing from the file. Everything else can be restored.', r.missing + '枚の画像がありません。残りは復元できます') : '';
        root.querySelector('#sxWhen').textContent = r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') + ' · ' + sizeText(text.length) : sizeText(text.length);
        // File chia sẻ vài liên hệ (không phải bản sao lưu): chỉ THÊM vào danh bạ, tuyệt đối không thay dữ liệu đang có
        if (!Object.keys(r.data.settings || {}).length && sh().contacts) {
          var n = r.data.contacts.length;
          prev.innerHTML = '<button class="sx-btn btn3d" id="sxAdd">' + L('Thêm ' + n + ' liên hệ vào Danh bạ', 'Add ' + n + (n === 1 ? ' contact' : ' contacts'), n + '件を連絡先に追加') + '</button>';
          prev.querySelector('#sxAdd').onclick = function () { sh().contacts.importFile(file.files[0]); leave(); sh().show('contacts'); };
          return;
        }
        prev.innerHTML = '<div id="sxList">' + items(countsOf(r.data, r.files), '<span class="sx-ok"></span>') + '</div><div id="sxProg" hidden><div class="sx-pline"><span>' + L('Đang khôi phục', 'Restoring', '復元中') + '</span><span id="sxPct">0%</span></div><div class="sx-prog"><i></i></div></div><button class="sx-btn btn3d" id="sxRestore">' + L('Khôi phục tất cả', 'Restore everything', 'すべて復元') + '</button>';
        prev.querySelector('#sxRestore').onclick = restore;
      }, function (e) { pkg = null; msg.textContent = e.message; });
    }
    function progress(p) { prev.querySelector('.sx-prog i').style.width = p + '%'; prev.querySelector('#sxPct').textContent = p + '%'; }
    function restore() {
      // Ghi đè dữ liệu đang có trên máy này, nên hỏi lại một lần
      var o = sheet('<h3>' + L('Thay toàn bộ dữ liệu trên máy này bằng gói?', 'Replace all data on this device with this file?', 'この端末のデータをすべてこのファイルの内容に置き換えますか？') + '</h3><button class="sx-btn btn3d" data-x="ok">' + L('Khôi phục', 'Restore', '復元') + '</button><button class="sx-btn btn3d ghost" data-close>' + L('Hủy', 'Cancel', 'キャンセル') + '</button>');
      o.querySelector('[data-x=ok]').onclick = function () {
        o.remove(); var btn = prev.querySelector('#sxRestore'); btn.disabled = true;
        prev.querySelector('#sxProg').hidden = false; progress(30);
        ensureFileStore().then(function () { return sh().backup.restore(pkg); }).then(function () {
          progress(100); prev.querySelectorAll('.sx-ok').forEach(function (s) { s.textContent = '✓'; });
          sessionStorage.setItem(DONE, '1'); setTimeout(function () { location.reload(); }, 1200);
        }).catch(function (e) { btn.disabled = false; msg.textContent = L('Lỗi khi khôi phục: ', 'Restore failed: ', '復元できません：') + e.message; });
      };
    }
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return;
      root.querySelector('#sxName').textContent = f.name; root.querySelector('#sxWhen').textContent = ''; prev.innerHTML = ''; pwBox.hidden = true; pkg = null; msg.textContent = '';
      if (!sh().backup || !window.CardCalPkg) { msg.textContent = L('App chưa tải đủ, hãy tải lại trang', 'App not fully loaded. Reload the page.', 'アプリの読み込みが完了していません。再読み込みしてください'); return; }
      f.text().then(function (t) {
        text = t; var env = null; try { env = JSON.parse(t); } catch (e) { }
        if (env && env.format === 'cardcal' && env.encrypted) { pwBox.hidden = false; } else open(null);
      });
    });
    root.querySelector('#sxOpen').addEventListener('click', function () { open(root.querySelector('#sxPw').value); });
  }

  /* ---------- vẽ ---------- */
  function fileCount() {
    var d = sh().files; if (!d || !document.getElementById('sxFlN')) return;
    d.list().then(function (a) { var e = document.getElementById('sxFlN'); if (e) e.textContent = a.length + L(' file ', a.length === 1 ? ' file ' : ' files ', '件 '); }).catch(function () { });
  }
  document.addEventListener('sh:files', fileCount);
  function render(view) {
    if (!view) return;
    host = view; document.body.classList.add('sx-on'); document.body.classList.toggle('sx-sub', screen !== 'main');
    var titles = { ai: L('Tích hợp AI', 'AI setup', 'AI連携'), lock: L('Khóa app', 'App lock', 'アプリロック'), google: L('Sao lưu & Google', 'Backup & Google', 'バックアップとGoogle'), main: L('Cài đặt', 'Settings', '設定'), cal: L('Hiển thị lịch', 'Calendars to show', '表示するカレンダー'), menu: L('Quản lý menu', 'Edit menu', 'メニューを編集'), export: L('Xuất gói dữ liệu', 'Export', 'データ書き出し'), import: L('Nhập gói dữ liệu', 'Import', 'データ読み込み') };
    header(titles[screen], screen !== 'main');
    preloadGoogle();
    view.innerHTML = '<div class="sx">' + (screen === 'cal' ? calHTML() : screen === 'menu' ? menuHTML() : screen === 'export' ? exportHTML() : screen === 'import' ? importHTML() : screen === 'google' ? googleHTML() : screen === 'ai' ? aiHTML() : screen === 'lock' ? lockHTML() : mainHTML()) + '</div>';
    if (screen === 'cal') return wireLayers();
    if (screen === 'menu') return wireMenu();
    if (screen === 'export') return wireExport();
    if (screen === 'google' && sh().drive && signedIn()) sh().drive.scan();
    if (screen === 'import') return wireImport();
    if (screen === 'google') return wireClicks(view);
    if (screen === 'main') { fileCount(); }
    var sel = view.querySelector('#sxLockSel');
    if (sel) sel.addEventListener('change', function () { upd(SET_KEY, function (o) { o.lockSec = Number(sel.value); }); render(host); });
    wireClicks(view);
  }
  function wireClicks(view) {
    view.querySelector('.sx').addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a.indexOf('pset:') === 0) return window.DK && window.DK.A && window.DK.A.pset(a.slice(5));
      if (a === 'google-page') return go('google');
      if (a.indexOf('tab:') === 0) { document.querySelector('#tabs .tab[data-view="' + a.slice(4) + '"]').click(); return; }
      if (a === 'drive-auto') { var x = sh().drive.status(); if (x.auto && x.dirty && !x.live) return sh().drive.resume().catch(function (er) { toast(er.message); }); sh().drive.setAuto(!x.auto); return render(host); }
      if (a === 'drive-pw') return drivePw();
      if (a === 'bk-files') { localStorage.setItem('saleshub.backup.files', localStorage.getItem('saleshub.backup.files') === '1' ? '0' : '1'); return render(host); }
      if (a === 'drive-get') return sh().drive.offer(false);
      if (a === 'chat') { if (sh().chat) sh().chat.open(); return; }
      if (a === 'link') { if (sh().chat) sh().chat.devices(); return; }
      if (a === 'notes') { sh().notes.open(); return; }
      if (a === 'pdf') { sh().docs.openList(); return; }
      if (a === 'inbox') { if (sh().inbox) sh().inbox.open(); return; }
      if (a === 'files') { if (sh().files) sh().files.open(); return; }
      if (a === 'photo') { sh().photoEdit.open(); return; }
      if (a === 'wallet') { if (sh().wallet) sh().wallet.open(); return; }
      if (a === 'syncnow') { if (sh().sync && sh().sync.resume) sh().sync.resume().catch(function (er) { toast(L('Đăng nhập chưa xong: ', 'Sign-in failed: ', 'ログインできません：') + er.message); }); return; }
      if (a === 'google') googleTap(); else if (a === 'gemini') keyTap(KEYS.gemini); else if (a === 'groq') keyTap(KEYS.groq); else if (a === 'face') faceTap(); else if (a === 'lockapp') lockAppTap(); else if (a === 'pin') pinTap();
      else go(a);
    });
  }

  // Rời Cài đặt thì trả lại đầu trang như cũ
  var tabs = document.getElementById('tabs');
  if (tabs) tabs.addEventListener('click', function (e) { if (e.target.closest('button')) leave(); }, true);
  window.renderSettings = render;
  if (sessionStorage.getItem('saleshub.restored')) { sessionStorage.removeItem('saleshub.restored'); setTimeout(function () { toast(L('Đã khôi phục dữ liệu', 'Data restored', '復元しました')); }, 300); }
  lock();
  if (sessionStorage.getItem(DONE)) { sessionStorage.removeItem(DONE); setTimeout(function () { toast(L('Đã khôi phục dữ liệu', 'Data restored', '復元しました')); }, 300); }
})();
