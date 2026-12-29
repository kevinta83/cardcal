/* MeishiDesk — Hóa đơn VAT vé máy bay Vietnam Airlines.
 * Đọc số vé từ lớp chữ của PDF (không dùng AI), rồi nhờ trạm relay-vna thao tác trên trang của hãng.
 * Email mua vé, mã số thuế, tên và địa chỉ công ty chỉ lưu trên máy (saleshub.vna). */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, KEY = 'saleshub.vna', SEEN = 'saleshub.vnaSeen';
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function esc(s) { return SH.esc(String(s == null ? '' : s)); }
  function cfg() { return SH.jget(KEY, {}); }
  var DAY = 864e5; // hãng chỉ cho xuất trong 24 giờ kể từ lúc mua
  function pend() { // vé chưa thấy trên trang hãng: tự bỏ sau 24 giờ
    var all = cfg().pending || [], now = Date.now(), keep = all.filter(function (p) { return now - p.at < DAY; });
    if (keep.length !== all.length) keep_({ pending: keep });
    return keep;
  }
  function keep_(o) { SH.jset(KEY, Object.assign(cfg(), o)); }
  function addPending(t, email) {
    var old = pend().filter(function (p) { return p.ticket === t.ticket; })[0], l = pend().filter(function (p) { return p.ticket !== t.ticket; });
    l.push({ ticket: t.ticket, name: t.name || '', email: email, at: old ? old.at : Date.now(), last: Date.now() });
    keep_({ pending: l }); badge();
  }
  function donePending(ticket) { keep_({ pending: pend().filter(function (p) { return p.ticket !== ticket; }) }); badge(); }
  // Số vé đang chờ hiện trên mọi nút Hóa đơn VAT VMB (điện thoại và máy tính)
  function badge() {
    var n = pend().length;
    Array.prototype.forEach.call(document.querySelectorAll('[data-a=vna]'), function (b) {
      var o = b.querySelector('.vn-n');
      if (!n) { if (o) o.remove(); return; }
      if (!o) { o = document.createElement('span'); o.className = 'vn-n'; b.appendChild(o); }
      if (o.textContent !== String(n)) o.textContent = n;
    });
  }
  var queued = 0;
  new MutationObserver(function () { if (queued) return; queued = setTimeout(function () { queued = 0; badge(); }, 100); }).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(badge, 60000);
  function keep(o) { SH.jset(KEY, Object.assign(cfg(), o)); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/\b(mr|mrs|ms|mstr|miss)\b\.?|\(.*?\)/gi, ' ').replace(/[^a-z]/gi, '').toLowerCase(); }

  /* ---------- đọc vé ---------- */
  function lib() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise(function (ok, no) {
      var s = document.createElement('script'), at = window.__ASSET || function (h) { return h; };
      s.src = at('lib/pdf/pdf.min.js'); s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = at('lib/pdf/pdf.worker.min.js'); ok(window.pdfjsLib); };
      s.onerror = function () { no(new Error('pdf')); }; document.head.appendChild(s);
    });
  }
  // Chỉ đọc chữ trang đầu; không có "Số vé: 738..." thì không phải vé
  function parse(text) {
    var t = text.replace(/\s+/g, ' '), no = /(?:S[ốo] v[ée]|Ticket (?:number|No\.?))\s*:?\s*(738)\s?(\d{10})/i.exec(t);
    if (!no) return null;
    var who = /(?:Hành khách|Passenger)\s*:\s*(.+?)\s*(?:\((?:ADT|CHD|INF)\)|Mã đặt chỗ|Booking|Nơi xuất|Số vé)/i.exec(t);
    return { ticket: no[1] + no[2], name: who ? who[1].replace(/\s+(Mr|Mrs|Ms|Mstr|Miss)\.?$/i, '') : '' };
  }
  function read(blob) {
    return lib().then(function (L) {
      return blob.arrayBuffer().then(function (a) { return L.getDocument({ data: new Uint8Array(a) }).promise; })
        .then(function (d) { return d.getPage(1).then(function (p) { return p.getTextContent(); }).then(function (c) { d.destroy(); return parse(c.items.map(function (i) { return i.str; }).join(' ')); }); });
    });
  }
  // Mỗi file chỉ đọc một lần rồi nhớ kết quả
  function readOnce(c) {
    var seen = SH.jget(SEEN, {});
    if (c.key in seen) return Promise.resolve(seen[c.key]);
    return c.blob().then(function (b) { return b ? read(b) : null; }).then(function (r) { var s = SH.jget(SEEN, {}); s[c.key] = r; SH.jset(SEEN, s); return r; }, function () { return null; });
  }
  function isPdf(n, t) { return t === 'application/pdf' || /\.pdf$/i.test(n || ''); }
  function receipts() { // PDF đính kèm trong chi phí công tác
    var k = SH.trips && SH.trips.kit, out = [];
    if (k) (SH.trips.data().exps || []).forEach(function (e) { (e.att || []).forEach(function (f) { if (isPdf(f.name, f.type)) out.push({ key: 't:' + f.id, name: f.name, created: e.ts || 0, from: 'trip', blob: function () { return k.blob(f.id); } }); }); });
    return out;
  }
  function stored() {
    if (!SH.files) return Promise.resolve([]);
    return SH.files.list().then(function (l) { return l.filter(function (r) { return isPdf(r.name, r.type); }).map(function (r) { return { key: r.k, name: r.name, created: r.created, from: 'file', blob: function () { return SH.files.file(r); } }; }); });
  }
  function all() { return stored().then(function (s) { return receipts().concat(s).sort(function (a, b) { return b.created - a.created; }); }); }
  function recent() { // vé phải xuất trong 24 giờ: chỉ quét file thêm hôm qua và hôm nay
    var from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 1);
    return all().then(function (l) {
      var out = [], got = {};
      return l.filter(function (c) { return c.created >= from.getTime(); }).reduce(function (p, c) {
        return p.then(function () { return readOnce(c); }).then(function (r) { if (r && !got[r.ticket]) { got[r.ticket] = 1; out.push(r); } });
      }, Promise.resolve()).then(function () { return out; });
    });
  }

  /* ---------- trạm ---------- */
  var ERR = {
    notfound: ['Chưa thấy vé trên trang hãng. Kiểm tra email mua vé, rồi thử lại sau 15–30 phút (vé mới mua đôi khi lên chậm).', 'The airline site doesn’t show this ticket yet. Check the purchase email and try again in 15–30 minutes.', 'まだ航空会社のサイトに表示されていません。購入時のメールを確認し、15〜30分後にもう一度お試しください。'],
    registered: ['Vé này đã đăng ký hóa đơn.', 'An invoice is already registered for this ticket.', 'この航空券は登録済みです。'],
    currency: ['Hãng chỉ xuất hóa đơn cho vé thanh toán bằng VND.', 'Invoices are only issued for tickets paid in VND.', 'VND払いの航空券のみ発行できます。'],
    notax: ['Trang không tìm thấy mã số thuế này.', 'The site found no company for this tax code.', 'この税コードの会社が見つかりません。'],
    mismatch: ['Thông tin công ty trên trang đã khác. Chưa đăng ký.', 'The company details changed. Nothing was registered.', '会社情報が異なるため、登録していません。'],
    quota: ['Hết lượt trình duyệt hôm nay.', 'Today’s browser time is used up.', '本日の利用枠を使い切りました。'],
    offline: ['Chưa kết nối được trạm xuất hóa đơn.', 'Couldn’t reach the invoice service.', '請求書サービスに接続できません。'],
    site: ['Chưa làm được trên trang của hãng.', 'Couldn’t complete this on the airline site.', '航空会社のサイトで処理できませんでした。']
  };
  function call(path, body) {
    var url = (localStorage.getItem('saleshub.vnaUrl') || window.SH_VNA || '').replace(/\/$/, '');
    var ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, 90000);
    return fetch(url + '/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal })
      .then(function (r) { return r.json(); })
      .then(function (j) { clearTimeout(t); if (j.error) throw j; return j; }, function () { clearTimeout(t); throw { error: 'offline' }; });
  }

  /* ---------- màn hình ---------- */
  var box = null, st = null;
  function close() { if (box) box.close(); }
  function frame(step, html) {
    if (!box) box = SH.sheet('', { onClose: function () { box = null; st = null; } });
    var steps = [T('Vé', 'Ticket', '航空券'), T('Công ty', 'Company', '会社'), T('Đăng ký', 'Register', '登録')];
    box.innerHTML = '<div class="sh-grab"></div><div class="vn"><div class="vn-h"><h2>' + T('Hóa đơn VAT VMB', 'Flight VAT invoice', '航空券VAT請求書') + '</h2><button data-close aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button></div>' +
      (step == null ? '' : '<div class="vn-st">' + steps.map(function (s, i) { return '<span class="' + (i < step ? 'ok' : i === step ? 'on' : '') + '">' + (i < step ? '✓ ' : '') + s + '</span>'; }).join('') + '</div>') + html + '</div>';
    return box;
  }
  function $(s) { return box.querySelector(s); }
  function on(sel, fn) { Array.prototype.forEach.call(box.querySelectorAll(sel), function (b) { b.onclick = function () { fn(b); }; }); }
  function go(label, a) { return '<button class="tr-btn vn-go" data-a="' + (a || 'go') + '">' + label + '</button>'; }
  function web() { return st.shot ? '<button class="vn-web" data-a="web">' + T('Xem ảnh chụp trang web', 'View web screenshot', 'ウェブ画面を見る') + '</button>' : ''; }
  function row(k, v, extra) { return '<div class="vn-r"><small>' + k + '</small><span><b>' + esc(v) + '</b>' + (extra || '') + '</span></div>'; }
  function mark(ok) { return ok ? '<span class="vn-ok">✓ ' + T('Khớp', 'Match', '一致') + '</span>' : '<span class="vn-no">' + T('Không khớp', 'Differs', '不一致') + '</span>'; }
  function showShot(src) {
    var o = SH.sheet('<h2>' + T('Ảnh chụp trang web', 'Web screenshot', 'ウェブ画面') + '</h2><img class="vn-shot" alt="" src="' + src + '"><button class="vn-web" data-close style="width:100%;margin-top:10px">' + T('Đóng', 'Close', '閉じる') + '</button>');
    return o;
  }
  // Chạy một bước trên trạm: khoá nút trong lúc chờ, lỗi thì báo và cho xem ảnh trang
  function run(btn, path, body, then, miss) {
    var me = st, txt = btn.innerHTML; btn.disabled = true; btn.textContent = T('Đang làm trên trang của hãng…', 'Working on the airline site…', '航空会社のサイトで処理中…');
    call(path, body).then(function (j) { if (st === me) then(j); }, function (e) {
      if (st !== me) return;
      btn.disabled = false; btn.innerHTML = txt;
      if (e.error === 'notfound' && miss) miss();
      var m = ERR[e.error] || ERR.site; SH.toast(T(m[0], m[1], m[2]) + (e.message ? ' ' + e.message : ''), 6000, true);
      if (e.shot) showShot(e.shot);
    });
  }

  function choose(list) {
    var sel = 0, done = cfg().done || {};
    st = { list: list };
    function draw() {
      var wait = pend();
      frame(null, (wait.length ? '<div class="vn-lb">' + T('Đang chờ hãng', 'Waiting for the airline', '航空会社の反映待ち') + '</div><div class="vn-c">' + wait.map(function (p, i) {
        return '<div class="vn-r"><span><b>' + esc(p.name || p.ticket) + '</b><small>' + p.ticket + ' · ' + T('tra cứu lúc ', 'checked at ', '確認 ') + new Date(p.last || p.at).toTimeString().slice(0, 5) + '</small></span><button class="vn-web vn-again" data-w="' + i + '">' + T('Kiểm tra lại', 'Check again', '再確認') + '</button></div>';
      }).join('') + '</div>' : '') + (list.length ? '<div class="vn-lb">' + T('Vé tìm thấy (2 ngày gần nhất)', 'Tickets found (last 2 days)', '見つかった航空券（直近2日）') + '</div><div class="vn-c">' + list.map(function (r, i) {
        return '<button class="vn-r' + (i === sel ? ' on' : '') + '" data-i="' + i + '"><span><b>' + esc(r.name || r.ticket) + '</b><small>' + r.ticket + '</small></span>' + (done[r.ticket] ? '<span class="vn-ok">' + T('Đã đăng ký', 'Registered', '登録済み') + '</span>' : '') + '</button>';
      }).join('') + '</div>' : '') +
        '<div class="vn-lb">' + T('Chọn file khác', 'Choose another file', '別のファイルを選ぶ') + '</div><div class="vn-c"><button class="vn-r" data-src="trip"><b>🧾 ' + T('Chứng từ công tác', 'Trip receipts', '出張の領収書') + '</b>›</button><button class="vn-r" data-src="file"><b>🗂️ ' + T('Kho file', 'Files', 'ファイル') + '</b>›</button><label class="vn-r"><b>💻 ' + T('File trên thiết bị', 'File on this device', '端末のファイル') + '</b>›<input type="file" accept="application/pdf" hidden></label></div>' +
        (list.length ? go(T('Tiếp tục', 'Continue', '次へ')) : ''));
      on('[data-i]', function (b) { sel = +b.dataset.i; draw(); });
      on('[data-w]', function (b) { again(b, wait[+b.dataset.w]); });
      on('[data-src]', function (b) { pickFrom(b.dataset.src); });
      on('[data-a=go]', function () { ask(list[sel]); });
      $('input[type=file]').onchange = function (e) { var f = e.target.files[0]; if (f) use(read(f)); };
    }
    draw();
  }
  function again(btn, p) { // tra cứu lại vé đang chờ, không phải nhập gì thêm
    var list = st.list, t = { ticket: p.ticket, name: p.name };
    st = { list: list, t: t, email: p.email };
    run(btn, 'search', { ticket: p.ticket, email: p.email }, function (j) { donePending(p.ticket); st.row = j.row; st.shot = j.shot; result(); }, function () { addPending(t, p.email); });
  }
  function use(p) {
    var me = st;
    p.then(function (r) { if (st !== me) return; if (r) ask(r); else SH.toast(T('File này không phải vé Vietnam Airlines', 'This file isn’t a Vietnam Airlines ticket', 'ベトナム航空の航空券ではありません'), 4000, true); },
      function () { SH.toast(T('Không đọc được file', 'Couldn’t read the file', 'ファイルを読み込めません'), 4000, true); });
  }
  function pickFrom(src) {
    var me = st;
    (src === 'trip' ? Promise.resolve(receipts().sort(function (a, b) { return b.created - a.created; })) : stored()).then(function (l) {
      if (st !== me) return;
      frame(null, l.length ? '<div class="vn-c">' + l.slice(0, 40).map(function (c, i) { return '<button class="vn-r" data-i="' + i + '"><span><b>' + esc(c.name) + '</b><small>' + SH.dm(new Date(c.created)) + '</small></span>›</button>'; }).join('') + '</div>' : '<div class="vn-lb">' + T('Không có file PDF', 'No PDF files', 'PDFがありません') + '</div>');
      on('[data-i]', function (b) { var c = l[+b.dataset.i]; use(c.blob().then(read)); });
    });
  }
  function ask(t) { // email mua vé
    var saved = t.email || cfg().email || '';
    st = { t: t };
    frame(0, '<div class="vn-c"><div class="vn-t"><small>' + T('Hành khách', 'Passenger', '搭乗者') + '</small><b>' + esc(t.name) + '</b></div>' + row(T('Số vé', 'Ticket number', '航空券番号'), t.ticket) + '</div>' +
      '<div class="vn-lb">' + T('Email mua vé', 'Purchase email', '購入時のメール') + '</div><input class="vn-in" type="email" autocomplete="email" value="' + esc(saved) + '">' +
      '<div class="vn-c"><label class="vn-r"><b>' + T('Lưu làm email mặc định', 'Save as default email', '既定のメールにする') + '</b><input type="checkbox" class="vn-sw"' + (saved ? '' : ' checked') + '></label></div>' + go(T('Tra cứu', 'Search', '検索')));
    on('[data-a=go]', function (b) {
      var email = $('.vn-in').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { SH.toast(T('Nhập email mua vé', 'Enter the purchase email', '購入時のメールを入力してください'), 3000, true); return; }
      if ($('.vn-sw').checked) keep({ email: email });
      st.email = email;
      run(b, 'search', { ticket: t.ticket, email: email }, function (j) { donePending(t.ticket); st.row = j.row; st.shot = j.shot; result(); }, function () { addPending(t, email); });
    });
  }
  function passenger() { return (st.row.last + ' ' + st.row.first).trim(); }
  function head() { return '<div class="vn-c"><div class="vn-t"><b>' + esc(passenger()) + '</b><small>' + esc(st.t.ticket) + ' · ' + esc(st.row.date) + '</small></div></div>'; }
  function result() {
    var match = !!norm(st.t.name) && norm(passenger()) === norm(st.t.name), usable = !st.row.registered && st.row.cur === 'VND';
    frame(0, '<div class="vn-c"><div class="vn-t"><small>' + T('Hành khách', 'Passenger', '搭乗者') + '</small><b>' + esc(passenger()) + '</b></div>' + row(T('Số vé', 'Ticket number', '航空券番号'), st.t.ticket) + row(T('Tên trên vé PDF', 'Name on PDF', 'PDFの氏名'), st.t.name, mark(match)) +
      row(T('Ngày xuất vé', 'Issue date', '発券日'), st.row.date) + row(T('Loại tiền', 'Currency', '通貨'), st.row.cur) + row(T('Email mua vé', 'Purchase email', '購入時のメール'), st.email) + '</div>' +
      (st.row.registered ? '<span class="vn-ok">' + T('Đã đăng ký', 'Registered', '登録済み') + '</span>' : '') + web() +
      (usable && match ? go(T('Nhập thông tin xuất hóa đơn', 'Enter invoice details', '請求書情報を入力')) : ''));
    on('[data-a=web]', function () { showShot(st.shot); });
    on('[data-a=go]', function (b) { if (cfg().tax) lookup(b); else taxForm(); });
  }
  function taxForm() {
    frame(1, head() + '<div class="vn-lb">' + T('Mã số thuế', 'Tax code', '税コード') + '</div><input class="vn-in" inputmode="numeric" value="' + esc(cfg().tax || '') + '">' + go(T('Nhập thông tin xuất hóa đơn', 'Enter invoice details', '請求書情報を入力')));
    on('[data-a=go]', function (b) { var v = $('.vn-in').value.trim(); if (!/^\d{10}(-?\d{3})?$/.test(v)) { SH.toast(T('Mã số thuế chưa đúng', 'Check the tax code', '税コードを確認してください'), 3000, true); return; } st.tax = v; lookup(b); });
  }
  function lookup(b) {
    var tax = st.tax || cfg().tax;
    run(b, 'company', { ticket: st.t.ticket, email: st.email, tax: tax }, function (j) { st.tax = tax; st.co = { name: j.name, address: j.address }; st.shot = j.shot; companyStep(); });
  }
  // Lần đầu: người dùng tự xác nhận rồi app nhớ; các lần sau app đối chiếu với bản đã nhớ
  function known() { var c = cfg(); return c.tax === st.tax && c.name ? c : null; }
  function coCard() {
    var k = known();
    return '<div class="vn-c"><div class="vn-r col"><small>' + T('Mã số thuế', 'Tax code', '税コード') + '</small><b>' + esc(st.tax) + '</b></div><div class="vn-r col"><small>' + T('Tên công ty', 'Company name', '会社名') + (k ? mark(norm(k.name) === norm(st.co.name)) : '') + '</small><b>' + esc(st.co.name) + '</b></div><div class="vn-r col"><small>' + T('Địa chỉ', 'Address', '住所') + (k ? mark(norm(k.address) === norm(st.co.address)) : '') + '</small><b>' + esc(st.co.address) + '</b></div></div>';
  }
  function companyStep() {
    frame(1, head() + coCard() + web() + go(T('Xác nhận', 'Confirm', '確認')) + '<button class="vn-web" data-a="tax">' + T('Đổi mã số thuế', 'Change tax code', '税コードを変更') + '</button>');
    on('[data-a=web]', function () { showShot(st.shot); });
    on('[data-a=tax]', taxForm);
    on('[data-a=go]', function () { keep({ tax: st.tax, name: st.co.name, address: st.co.address }); confirmStep(); });
  }
  function remindDate() { var d = new Date(Date.now() + 864e5); return d; }
  function remindRow() {
    var d = remindDate();
    return '<div class="vn-c"><label class="vn-r"><span><b>' + T('Nhắc kiểm tra hóa đơn', 'Remind me to check', '確認リマインダー') + '</b><small>' + SH.dm(d) + ' ' + d.toTimeString().slice(0, 5) + ' · Google Calendar</small></span><input type="checkbox" class="vn-sw"' + (st.remind ? ' checked' : '') + '></label></div>';
  }
  function confirmStep() {
    if (st.remind == null) st.remind = !!SH.gcal;
    frame(2, head() + coCard() + row2() + remindRow() + web() + go(T('Đăng ký', 'Register', '登録する')));
    $('.vn-sw').onchange = function (e) { st.remind = e.target.checked; };
    on('[data-a=web]', function () { showShot(st.shot); });
    on('[data-a=go]', function (b) {
      run(b, 'register', { ticket: st.t.ticket, email: st.email, tax: st.tax, name: st.co.name, address: st.co.address }, function (j) {
        var done = cfg().done || {}; done[st.t.ticket] = Date.now(); keep({ done: done });
        st.row = j.row; st.shot = j.shot; remind(); doneStep();
      });
    });
  }
  function row2() { return '<div class="vn-c">' + row(T('Email mua vé', 'Purchase email', '購入時のメール'), st.email) + '</div>'; }
  function remind() {
    if (!st.remind || !SH.gcal) return;
    var d = remindDate(), start = d.toTimeString().slice(0, 5);
    SH.gcal.upsertEvent({ title: T('Kiểm tra hóa đơn vé ', 'Check flight invoice ', '航空券の請求書を確認 ') + st.t.ticket, date: d.toLocaleDateString('sv'), start: start, alarm: 0 })
      .then(function () { SH.toast(T('Đã thêm nhắc vào Google Calendar', 'Reminder added to Google Calendar', 'Googleカレンダーに追加しました')); }, function (e) { SH.toast((e && e.message) || T('Chưa tạo được nhắc lịch', 'Couldn’t add the reminder', 'リマインダーを追加できません'), 5000, true); });
  }
  function doneStep() {
    frame(3, '<div class="vn-done"><i>✓</i><b>' + T('Đã đăng ký', 'Registered', '登録しました') + '</b></div>' + head() + (st.shot ? '<div class="vn-lb">' + T('Tra cứu lại trên trang web', 'Checked again on the website', 'ウェブで再確認') + '</div><img class="vn-shot" alt="" src="' + st.shot + '">' : '') + go(T('Xong', 'Done', '完了')));
    on('[data-a=go]', close);
  }

  SH.vna = {
    parse: parse,
    open: function () {
      st = {}; var me = st;
      frame(null, '<div class="vn-lb">' + T('Đang tìm vé mới…', 'Looking for new tickets…', '新しい航空券を検索中…') + '</div>');
      var drop = function (l) { var w = {}; pend().forEach(function (p) { w[p.ticket] = 1; }); return l.filter(function (r) { return !w[r.ticket]; }); }; // vé đang chờ đã có mục riêng
      recent().then(function (l) { if (st === me) choose(drop(l)); }, function () { if (st === me) choose([]); });
    },
    openExpense: function (att) { // nút trong khoản chi Vé máy bay: đọc các PDF của khoản đó, dừng ở vé đầu tiên
      var k = SH.trips.kit;
      st = {}; var me = st;
      frame(null, '<div class="vn-lb">' + T('Đang đọc vé…', 'Reading the ticket…', '航空券を読み取り中…') + '</div>');
      att.filter(function (f) { return isPdf(f.name, f.type); }).reduce(function (p, f) {
        return p.then(function (r) { return r || readOnce({ key: 't:' + f.id, blob: function () { return k.blob(f.id); } }); });
      }, Promise.resolve(null)).then(function (r) { if (st !== me) return; if (r) ask(r); else choose([]); });
    }
  };
})();
