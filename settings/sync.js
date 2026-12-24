// Tự đồng bộ một chiều: app -> Google Sheet riêng của người dùng. Chỉ có chữ, không có ảnh.
// KHÔNG đưa lên: MOM, ghi chú riêng của danh bạ / lịch trình / sự kiện (có thể chứa giá, thông tin khách).
// Không chứa khóa hay dữ liệu cá nhân trong file này.
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var STATE = 'saleshub.sync', TOK = 'saleshub.tok';
  var API = 'https://sheets.googleapis.com/v4/spreadsheets';
  var TABS = ['Danh bạ', 'Lịch', 'Công tác', 'Chi phí'];
  var busy = false, tried = false, err = '', errAt = 0;

  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function account() { return SH.account ? SH.account() : null; }
  function token() { var t = jget(TOK, null); return t && t.exp > Date.now() + 60000 ? t.v : null; }
  function s(v) { v = String(v == null ? '' : v); return v.length > 45000 ? v.slice(0, 45000) : v; }

  /* ---------- gom dữ liệu thành các bảng ---------- */
  function build() {
    var contacts = jget('saleshub.contacts', []), cal = jget('calData', {}), tr = jget('sh.trips.v1', {});
    var trips = tr.trips || [], items = tr.items || [], exps = tr.exps || [], cats = (tr.icons && tr.icons.cats) || [];
    function ml(o, k) { return o && typeof o === 'object' ? o[k] || '' : k === 'vi' ? o || '' : ''; }
    function list(a) { return (a || []).filter(Boolean).join('; '); }
    function any(o) { return ml(o, 'vi') || ml(o, 'en') || ml(o, 'ja'); }
    var book = [['Tên (VI)', 'Tên (EN)', 'Tên (JA)', 'Chức danh', 'Công ty (VI)', 'Công ty (EN)', 'Công ty (JA)', 'Điện thoại', 'Email', 'Mã số thuế', 'Website', 'Địa chỉ', 'Chứng chỉ', 'Nhóm công ty']]
      .concat(contacts.map(function (c) {
        return [ml(c.name, 'vi'), ml(c.name, 'en'), ml(c.name, 'ja'), any(c.title), ml(c.company, 'vi'), ml(c.company, 'en'), ml(c.company, 'ja'),
          list(c.phones), list(c.emails), c.tax, c.website, list((c.addresses || []).map(any)), list(c.cert ? [c.cert.vi, c.cert.en, c.cert.ja] : []), c.group || ''];
      }));
    var days = (cal.leaves || []).map(function (l) {
      return [l.date, 'Nghỉ ' + (l.type === 'paid' ? 'có phép' : 'không phép') + (l.part === 'am' ? ' (sáng)' : l.part === 'pm' ? ' (chiều)' : ''), l.note, '', '', ''];
    }).concat((cal.events || []).map(function (e) { return [e.date, 'Sự kiện', e.title, e.start, e.end, e.loc]; }));
    days.sort(function (a, b) { return String(a[0]).localeCompare(String(b[0])); });
    var work = [['Chuyến', 'Từ ngày', 'Đến ngày', 'Ngày', 'Bắt đầu', 'Kết thúc', 'Lịch trình', 'Địa điểm']], money = [['Chuyến', 'Ngày', 'Loại', 'Số tiền', 'Tiền tệ', 'Người trả', 'Nội dung', 'Số file']];
    trips.forEach(function (t) {
      var its = items.filter(function (i) { return i.tripId === t.id; }).sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); });
      if (!its.length) work.push([t.name, t.start, t.end, '', '', '', '', '']);
      its.forEach(function (i) { work.push([t.name, t.start, t.end, i.date, i.start, i.end, i.title, i.loc]); });
      exps.filter(function (e) { return e.tripId === t.id; }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).forEach(function (e) {
        var c = cats.filter(function (x) { return x.k === e.cat; })[0];
        money.push([t.name, e.date, c ? c.n : e.cat, Number(e.amount) || 0, e.cur, e.payer === 'co' ? 'Công ty' : 'Cá nhân', e.note, (e.att || []).length]);
      });
    });
    return [book, [['Ngày', 'Loại', 'Nội dung', 'Bắt đầu', 'Kết thúc', 'Địa điểm']].concat(days), work, money]
      .map(function (rows) { return rows.map(function (r) { return r.map(function (v) { return typeof v === 'number' ? v : s(v); }); }); });
  }
  function hash(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = (h * 33 ^ str.charCodeAt(i)) >>> 0; return h + ':' + str.length; }
  function email() { var a = account(); return (a && a.email) || ''; }
  function snapshot() {
    var rows = build(), st = jget(STATE, {}), h = hash(JSON.stringify(rows));
    var empty = rows.every(function (r) { return r.length < 2; });
    var mine = st.id && st.email === email();
    // Chưa có Sheet và chưa có dữ liệu thì chưa cần tạo gì
    return { rows: rows, h: h, st: st, pending: mine ? st.h !== h : !empty };
  }

  function status() {
    var x = snapshot(), mine = x.st.id && x.st.email === email();
    return { signed: !!account(), state: busy ? 'busy' : err && x.pending ? 'err' : x.pending ? 'wait' : mine ? 'ok' : 'empty',
      at: mine ? x.st.at : 0, url: mine ? 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(x.st.id) : '', err: err };
  }
  function emit() { document.dispatchEvent(new CustomEvent('sh:sync')); }

  /* ---------- ghi lên Sheet ---------- */
  function call(tok, url, body) {
    return fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) {
        if (!r.ok) { if (r.status === 401) localStorage.removeItem(TOK); var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
        return r.json();
      });
  }
  function create(tok) {
    var d = new Date();
    return call(tok, API, { properties: { title: 'SalesHub dữ liệu (' + d.getDate() + '-' + (d.getMonth() + 1) + '-' + d.getFullYear() + ')' },
      sheets: TABS.map(function (t) { return { properties: { title: t, gridProperties: { frozenRowCount: 1 } } }; }) })
      .then(function (j) { var st = { id: j.spreadsheetId, email: email() }; localStorage.setItem(STATE, JSON.stringify(st)); return st; });
  }
  function write(tok, id, rows) {
    return call(tok, API + '/' + encodeURIComponent(id) + '/values:batchClear', { ranges: TABS.map(function (t) { return "'" + t + "'"; }) })
      .then(function () {
        // RAW: chữ bắt đầu bằng "=" vẫn là chữ, không thành công thức
        return call(tok, API + '/' + encodeURIComponent(id) + '/values:batchUpdate', { valueInputOption: 'RAW',
          data: TABS.map(function (t, i) { return { range: "'" + t + "'!A1", values: rows[i] }; }) });
      });
  }
  function tick() {
    var tok = token();
    if (busy || !account() || !tok || (err && Date.now() - errAt < 60000)) return Promise.resolve();
    var x = snapshot();
    if (!x.pending) return Promise.resolve();
    busy = true; emit();
    var mine = x.st.id && x.st.email === email();
    function push(st) { return write(tok, st.id, x.rows).then(function () { return st; }); }
    return (mine ? push(x.st).catch(function (e) { if (e.status !== 404) throw e; return create(tok).then(push); }) : create(tok).then(push))
      .then(function (st) { err = ''; localStorage.setItem(STATE, JSON.stringify({ id: st.id, email: st.email, h: x.h, at: Date.now() })); },
        function (e) { errAt = Date.now(); err = e.status === 403 ? 'perm' : e.status === 401 ? '' : e.status ? String(e.status) : 'net'; })
      .then(function () { busy = false; emit(); });
  }

  /* ---------- phiên Google hết hạn: xin phiên mới bằng cú chạm đầu tiên sau khi mở app ---------- */
  document.addEventListener('click', function (e) {
    if (tried || busy || !account() || token() || !(window.google && google.accounts && google.accounts.oauth2)) return;
    if (document.querySelector('.sx-lock, .sc-ov, .sx-ov, .sh-ov')) return;
    // Không chen vào các nút đang cần cú chạm cho việc khác (máy ảnh, chọn file, chia sẻ, đăng nhập)
    var b = e.target.closest('button, input, textarea, select, label, a, [data-a]');
    if (b && !b.classList.contains('tab')) return;
    if (!snapshot().pending) return;
    tried = true; // mỗi lần mở app chỉ hỏi một lần, không hỏi dồn
    SH.signIn(false).then(function () { errAt = 0; tick(); }, function () { emit(); });
  }, true);

  function preload() {
    if (!account() || (window.google && google.accounts) || document.querySelector('script[src="https://accounts.google.com/gsi/client"]')) return;
    var g = document.createElement('script'); g.src = 'https://accounts.google.com/gsi/client'; g.async = true; document.head.appendChild(g);
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { tried = false; preload(); } tick(); });
  setInterval(tick, 15000);
  setTimeout(function () { preload(); tick(); }, 1500);

  SH.sync = { tick: tick, status: status, build: build };
})();
