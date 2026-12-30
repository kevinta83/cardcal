/* MeishiDesk — màn Chat và file: danh sách hội thoại, khung trò chuyện, mã QR, ghép máy.
 * Khung trò chuyện (SH.chat.thread) dùng chung cho điện thoại, bản máy tính và cửa sổ Popup. */
(function () {
  'use strict';
  var SH = window.SalesHub, L = SH.link, esc = SH.esc;
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  var P = {
    heart: '<path d="M12 20.500s-7.800-4.800-9.200-9.800C1.900 7.500 3.900 4.800 7 4.800c2 0 3.600 1 5 3 1.400-2 3-3 5-3 3.100 0 5.100 2.700 4.200 5.900-1.400 5-9.200 9.800-9.200 9.800z"/>', reply: '<path d="M10 8V4L3 11l7 7v-4c5.500 0 8.500 1.500 11 5-.8-6-4.500-11-11-11z"/>',
    phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>', pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
    send: '<path d="M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>', clip: '<path d="m20 11-8.200 8.200a5 5 0 0 1-7-7L13 4a3.300 3.300 0 0 1 4.700 4.700l-8.200 8.200a1.700 1.700 0 0 1-2.400-2.400L14.500 7"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>', img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.800"/><path d="m21 16-4.500-4.500L7 20"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.500 1.700-2 3-2s2.500.5 3 2M14 10h4M14 13h3"/>', plane: '<path d="M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>',
    qr: '<rect x="3.500" y="3.500" width="7" height="7" rx="1"/><rect x="13.500" y="3.500" width="7" height="7" rx="1"/><rect x="3.500" y="13.500" width="7" height="7" rx="1"/><path d="M14 14h2.500v2.500H14zM18 18h2.500v2.500H18zM20.500 14h-1M14 20.500h1"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16"/>', more: '<circle cx="5" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="19" cy="12" r="1.200"/>',
    save: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19h14"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.500 6.500 4 4"/>', sign: '<path d="M3 17c3-4 5-9 7-9s-1 9 1 9 3-4 4-4 1 3 3 3"/><path d="M3 21h18"/>', por: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.500 18c.8-2.300 2.400-3.500 4.500-3.500s3.700 1.200 4.500 3.500"/>',
    note: '<path d="M5 4h14v10l-5 6H5z"/><path d="M19 14h-5v6M9 9h6M9 13h3"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6zM12 13v8"/>', fold: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24" class="lk-i">' + P[n] + '</svg>'; }
  function mb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', SH.lang() === 'en' ? '.' : SH.lang() === 'vi' ? ',' : '.') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function hm(t) { var d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function day(t) {
    var d = new Date(t), n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return k === 0 ? T('Hôm nay', 'Today', '今日') : k === 1 ? T('Hôm qua', 'Yesterday', '昨日') : SH.dm ? SH.dm(d) : d.getDate() + '/' + (d.getMonth() + 1);
  }
  function kind(f) { return /\.memo$/i.test(f.name) ? 'note' : /\.cardcal$/i.test(f.name) ? 'card' : /^(MeishiDesk|SalesHub)-.*\.json$/i.test(f.name) ? 'plane' : /^image\//.test(f.type) ? 'img' : 'doc'; }
  function fname(f) { return kind(f) === 'note' ? f.name.replace(/\.memo$/i, '') : kind(f) === 'plane' ? f.name.replace(/^(MeishiDesk|SalesHub)-/, '').replace(/\.json$/i, '').replace(/-/g, ' ') : f.name; }

  // File lịch trình nhỏ vài KB nên hiện số mục cho dễ hiểu
  function what(f) { return kind(f) === 'note' ? T('Ghi chú, ', 'Note, ', 'メモ、') + mb(f.size) : f.n ? T(f.n + ' mục lịch trình', f.n + (f.n === 1 ? ' itinerary item' : ' itinerary items'), '行程' + f.n + '件') : mb(f.size); }

  /* ---------- danh sách hội thoại ---------- */
  function convs() {
    var st = L.state(), o = L.own(), out = [];
    if (o.length) out.push({ id: 'me', name: o.length === 1 ? o[0].name : T('Thiết bị của tôi', 'My devices', '自分の端末'), icon: o.length === 1 ? o[0].k : 'phone', on: o.some(function (d) { return st.on && st.on[d.did]; }), sub: '' });
    L.peers().forEach(function (p) { out.push({ id: p.pub, name: p.nick || p.name, orig: p.name, nick: p.nick || '', on: !!(st.how && st.how[p.pub]), wait: p.st !== 'ok' }); });
    out.forEach(function (c) { var m = L.msgs(c.id).pop(); c.last = m; c.n = L.unread(c.id); });
    return out;
  }
  function status(c) {
    return c.wait ? T('Chờ đồng ý', 'Waiting for approval', '承認待ち') : c.on ? T('Đang kết nối', 'Connected', '接続中') : T('Đang tắt app', 'App closed', 'オフライン');
  }
  function avatar(c) { return '<span class="lk-av' + (c.on ? ' on' : '') + (c.id === 'me' ? ' dev' : '') + '">' + (c.id === 'me' ? ic(c.icon === 'pc' ? 'pc' : 'phone') : esc((c.name || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase())) + '</span>'; }
  function listHTML(sel) {
    return convs().map(function (c) {
      var m = c.last, t = m ? (m.f ? fname(m.f) : m.x) : status(c);
      return '<button class="lk-row' + (c.id === sel ? ' sel' : '') + '" data-conv="' + esc(c.id) + '">' + avatar(c) + '<span class="lk-tx"><b>' + esc(c.name) + '</b><small' + (c.on && !m ? ' class="ok"' : '') + '>' + esc(t) + '</small></span>' +
        '<span class="lk-rt">' + (m ? '<small>' + (day(m.t) === T('Hôm nay', 'Today', '今日') ? hm(m.t) : day(m.t)) + '</small>' : '') + (c.n ? '<i class="lk-bdg">' + c.n + '</i>' : '') + '</span></button>';
    }).join('');
  }

  /* ---------- khung trò chuyện ---------- */
  var urls = {};
  function url(id) { return urls[id] ? Promise.resolve(urls[id]) : L.file(id).then(function (b) { if (b) urls[id] = URL.createObjectURL(b); return urls[id]; }); }
  function thread(el, conv, opts) {
    opts = opts || {}; var has = {}, dead = false, n0 = -1;
    el.classList.add('lk-th');
    el.innerHTML = '<div class="lk-ms" role="log"></div><div class="lk-rp" hidden></div><div class="lk-pf" hidden></div><form class="lk-in">' + SH.add.btns('lk-c') + '<textarea rows="1" placeholder="' + T('Nhắn tin', 'Message', 'メッセージ') + '" aria-label="' + T('Nhắn tin', 'Message', 'メッセージ') + '"></textarea><button class="lk-c red" aria-label="' + T('Gửi', 'Send', '送信') + '">' + ic('send') + '</button></form><div class="ad-half" hidden></div>';
    var ms = el.querySelector('.lk-ms'), ta = el.querySelector('textarea'), rp = el.querySelector('.lk-rp'), rep = null, byId = {}, pf = el.querySelector('.lk-pf'), pend = [], half = el.querySelector('.ad-half'), pan = null, wait = {};
    function stage(a) { a.forEach(function (f) { pend.push(f); }); paint(); }
    // Bấm một ảnh hoặc file trong kho: đưa vào ô nhập, bấm lần nữa thì bỏ ra
    function toggle(r) {
      var i = pend.map(function (f) { return f._k; }).indexOf(r.k); if (i >= 0) { pend.splice(i, 1); return paint(); }
      if (wait[r.k]) return; wait[r.k] = 1;
      SH.files.file(r).then(function (f) { delete wait[r.k]; f = new File([f], f.name, { type: f.type }); f._k = r.k; pend.push(f); paint(); }, function () { delete wait[r.k]; SH.files.gone(); });
    }
    function add(k) {
      var o = { video: true, extra: extras(conv), stage: stage, done: stage, toggle: toggle, has: function (q) { for (var i = 0; i < pend.length; i++) if (pend[i]._k === q) return i + 1; return 0; }, closed: function () { pan = null; btn(); } }, was = pan && pan.kind;
      if (pan) pan.close(); if (was === k) return;
      if (window.DK || !el.closest('.lk-talk') || matchMedia('(orientation:landscape) and (max-height:520px)').matches) return SH.add[k === 'img' ? 'photo' : 'file'](o);
      ta.blur(); var low = ms.scrollHeight - ms.scrollTop - ms.clientHeight < 80; pan = SH.add.panel(half, k, o); btn(); if (low) ms.scrollTop = ms.scrollHeight;
    }
    function btn() { el.querySelectorAll('.lk-in [data-add]').forEach(function (b) { b.classList.toggle('on', !!pan && pan.kind === b.dataset.add); }); }
    ta.addEventListener('focus', function () { if (pan) pan.close(); });
    function paint() {
      if (pan) pan.marks();
      if (!pend.length) { pf.hidden = true; pf.innerHTML = ''; return; }
      pf.hidden = false; pf.innerHTML = pend.map(function (f, i) { return '<div class="lk-pc"><span class="lk-pt">' + (/^image\//.test(f.type) ? '<img alt="" data-i="' + i + '">' : ic('doc')) + '</span><span class="lk-pn"><b>' + esc(f.name) + '</b><small>' + mb(f.size) + '</small></span><button type="button" class="lk-rx" data-i="' + i + '" aria-label="' + T('Bỏ file này', 'Remove file', 'ファイルの取り消し') + '">×</button></div>'; }).join('');
      pf.querySelectorAll('img[data-i]').forEach(function (im) { var f = pend[+im.dataset.i]; im.src = URL.createObjectURL(f); });
    }
    pf.onclick = function (e) { var b = e.target.closest('.lk-rx'); if (b) { pend.splice(+b.dataset.i, 1); paint(); } };
    function conv$() { return convs().filter(function (x) { return x.id === conv; })[0]; }
    function who(m) { var c = conv$(); return L.mine(m) ? (L.state().name || L.name() || T('Tôi', 'Me', '自分')) : (c && c.name || ''); }
    function snip(m) { return m.f ? (kind(m.f) === 'img' ? T('Ảnh', 'Photo', '写真') : fname(m.f)) : String(m.x || '').replace(/\s+/g, ' ').slice(0, 140); }
    function quote(m) {
      var o = byId[m.q.id]; return '<button type="button" class="lk-q" data-q="' + esc(m.q.id) + '"><b>' + esc(o ? who(o) : m.q.n) + '</b><span>' + esc(o ? snip(o) : m.q.x) + '</span></button>';
    }
    function hearts(m) {
      var n = (m.lk & 1 ? 1 : 0) + (m.lk & 2 ? 1 : 0);
      return '<span class="lk-hr">' + (n ? '<span class="lk-n">' + ic('heart') + n + '</span>' : '') + '<button type="button" class="lk-h' + (m.lk & 1 ? ' on' : '') + '" data-lk="' + m.id + '" aria-label="' + T('Thích', 'Like', 'いいね') + '">' + ic('heart') + '</button></span>';
    }
    function bar() {
      if (!rep) { rp.hidden = true; rp.innerHTML = ''; return; }
      rp.hidden = false; rp.innerHTML = '<i></i><span><b>' + esc(rep.n) + '</b><small>' + esc(rep.x) + '</small></span><button type="button" class="lk-rx" aria-label="' + T('Hủy trả lời', 'Cancel reply', '返信のキャンセル') + '">×</button>';
      rp.querySelector('.lk-rx').onclick = function () { rep = null; bar(); };
    }
    function reply(id) { var m = byId[id] || msgById(id); if (!m) return; rep = { id: m.id, n: who(m), x: snip(m) }; bar(); ta.focus(); ms.scrollTop = ms.scrollHeight; }
    function stat(m) { // dòng trạng thái dưới tin của mình
      var pr = (L.state().prog || {})['msg:' + (m.f || {}).id];
      return pr ? T('Đang gửi ', 'Sending ', '送信中 ') + Math.round(pr.p * 100) + '%' : m.ok ? '✓✓ ' + T('Đã nhận', 'Received', '受信済み') : L.boxed(m.id) && !(m.f && m.f.size > 15000) ? '✓ ' + T('Đã gửi', 'Sent', '送信済み') : T('Chờ máy kia mở app', 'Waiting for the other device', '相手の起動待ち');
    }
    function body(m) {
      if (!m.f) return '<div class="lk-b">' + (m.q ? quote(m) : '') + '<span class="lk-t">' + esc(m.x).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>') + '</span><small class="lk-tm">' + hm(m.t) + '</small></div>';
      var k = kind(m.f), pr = (L.state().prog || {})['msg:' + m.f.id], ready = has[m.f.id];
      if (k === 'img' && ready) return '<button class="lk-b pic" data-f="' + m.id + '"><img alt="' + esc(m.f.name) + '" data-src="' + m.f.id + '"></button>';
      return '<button class="lk-b file" data-f="' + m.id + '"><span class="lk-fi">' + ic(k) + '</span><span class="lk-tx"><b>' + esc(fname(m.f)) + '</b><small>' + (pr ? Math.round(pr.p * 100) + '%' : what(m.f) + (ready || L.mine(m) ? '' : ', ' + T('chờ tải', 'waiting', '受信待ち'))) + '</small>' + (pr ? '<i class="lk-pr"><i style="width:' + Math.round(pr.p * 100) + '%"></i></i>' : '') + '</span></button>';
    }
    function draw() {
      if (dead) return; var a = L.msgs(conv), d = '', low = ms.scrollHeight - ms.scrollTop - ms.clientHeight < 80;
      Promise.all(a.filter(function (m) { return m.f && !has[m.f.id]; }).map(function (m) { return L.file(m.f.id).then(function (b) { if (b) has[m.f.id] = 1; }); })).then(function () {
        if (dead) return;
        byId = {}; var lastMine = ''; a.forEach(function (m) { byId[m.id] = m; if (L.mine(m)) lastMine = m.id; });
        ms.innerHTML = a.map(function (m) {
          var x = day(m.t), h = x !== d ? '<div class="lk-day"><span>' + x + '</span></div>' : '', mine = L.mine(m), tail = '';
          d = x; if (mine && (m.id === lastMine || !m.ok)) tail = '<span class="lk-st">' + stat(m) + '</span>'; else if (m.f) tail = '<small class="lk-tm">' + hm(m.t) + '</small>';
          return h + '<div class="lk-m' + (mine ? ' me' : '') + '" data-m="' + m.id + '"><div class="lk-w">' + (m.f && m.q ? quote(m) : '') + body(m) + hearts(m) + '</div>' + tail + '</div>';
        }).join('') || (opts.empty || '');
        ms.querySelectorAll('img[data-src]').forEach(function (i) { url(i.dataset.src).then(function (u) { i.onload = function () { if (low) ms.scrollTop = ms.scrollHeight; }; i.src = u; }); });
        if (low || a.length !== n0 && a.length && L.mine(a[a.length - 1]) || n0 < 0) ms.scrollTop = ms.scrollHeight; n0 = a.length;
        if (!document.hidden) L.read(conv);
      });
    }
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; }
    function go() {
      var x = ta.value.trim(), fs = pend.splice(0); if (!x && !fs.length) return;
      var o = { x: x }; if (x && rep) { o.q = rep; rep = null; bar(); }
      ta.value = ''; grow(); paint();
      var first = fs.length ? files(conv, fs) : Promise.resolve();
      if (x) first.then(function () { return L.act('send', conv, o); }).catch(fail);
    }
    el.querySelector('form').onsubmit = function (e) { e.preventDefault(); go(); ta.focus(); };
    ta.oninput = grow; ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); go(); } };
    ta.onpaste = function (e) { var f = [].slice.call(e.clipboardData.files); if (f.length) { e.preventDefault(); stage(f); } };
    el.querySelectorAll('.lk-in [data-add]').forEach(function (b) { b.onclick = function () { add(b.dataset.add); }; });
    ms.onclick = function (e) {
      var h = e.target.closest('[data-lk]'); if (h) { var o = byId[h.dataset.lk]; if (o) L.act('like', o.id, !(o.lk & 1)).catch(fail); return; }
      var q = e.target.closest('[data-q]'); if (q) { var t = ms.querySelector('[data-m="' + q.dataset.q + '"]'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.add('flash'); setTimeout(function () { t.classList.remove('flash'); }, 1500); } return; }
      var b = e.target.closest('[data-f]'); if (b) fileSheet(conv, b.dataset.f);
    };
    var hold; ms.addEventListener('contextmenu', function (e) { var m = e.target.closest('.lk-m'); if (m) { e.preventDefault(); msgSheet(m.dataset.m, api); } });
    ms.addEventListener('touchstart', function (e) { var m = e.target.closest('.lk-m'); clearTimeout(hold); if (m) hold = setTimeout(function () { msgSheet(m.dataset.m, api); }, 550); }, { passive: true });
    ['touchend', 'touchmove'].forEach(function (n) { ms.addEventListener(n, function () { clearTimeout(hold); }, { passive: true }); });
    el.addEventListener('dragover', function (e) { e.preventDefault(); el.classList.add('drop'); }); el.addEventListener('dragleave', function () { el.classList.remove('drop'); });
    el.addEventListener('drop', function (e) { e.preventDefault(); el.classList.remove('drop'); stage([].slice.call(e.dataTransfer.files)); });
    var evs = ['sh:chat', 'sh:link']; evs.forEach(function (n) { document.addEventListener(n, draw); }); document.addEventListener('visibilitychange', draw); draw();
    var api = { reply: reply, close: function () { dead = true; evs.forEach(function (n) { document.removeEventListener(n, draw); }); document.removeEventListener('visibilitychange', draw); }, focus: function () { ta.focus(); } };
    return api;
  }
  function fail(e) { SH.toast(e && e.message || T('Không gửi được', 'Couldn’t send', '送信できません')); }
  function files(conv, a) { return a.reduce(function (p, f) { return p.then(function () { return L.act('send', conv, { file: f, n: f.items }); }); }, Promise.resolve()).catch(fail); }
  function menu(title, rows) { // rows: [id, icon, chữ, việc]
    var s = SH.sheet((title ? '<h2>' + esc(title) + '</h2>' : '') + '<div class="lk-menu">' + rows.map(function (r, i) { return '<button data-i="' + i + '"' + (r[0] === 'del' ? ' class="del"' : '') + '>' + ic(r[1]) + '<span>' + r[2] + '</span></button>'; }).join('') + '</div>');
    s.querySelector('.lk-menu').onclick = function (e) { var b = e.target.closest('button'); if (b) { s.close(); rows[+b.dataset.i][3](); } }; return s;
  }
  function extras(conv) { // các thứ của app gửi được, nằm trong nút File
    return [
      ['note', 'note', T('Ghi chú', 'Note', 'メモ'), function () { var l = SH.notes.all().filter(function (n) { return !SH.notes.empty(n); }).slice(0, 60); if (!l.length) return SH.toast(T('Chưa có ghi chú', 'No notes yet', 'メモはありません')); menu(T('Gửi ghi chú', 'Send note', 'メモの送信'), l.map(function (n) { return ['n', 'note', esc(SH.notes.name(n)), function () { SH.notes.pack(n.id).then(function (f) { files(conv, [f]); }); }]; })); }],
      ['card', 'card', T('Danh bạ', 'Contacts', '連絡先'), function () { SH.contacts.pick({ title: T('Gửi liên hệ', 'Send contacts', '連絡先の送信') }).then(function (ids) { if (!ids || !ids.length) return; SH.contacts.pack(ids.map(SH.contactStore.byId).filter(Boolean)).then(function (f) { files(conv, [f]); }); }); }],
      ['trip', 'plane', T('Lịch trình', 'Itinerary', '行程'), function () { var l = SH.trips.list().sort(function (a, b) { return a.start < b.start ? 1 : -1; }).slice(0, 30); if (!l.length) return SH.toast(T('Chưa có chuyến công tác', 'No trips yet', '出張がありません')); menu(T('Lịch trình công tác', 'Trip itinerary', '出張行程'), l.map(function (t) { return ['t', 'plane', esc(t.name), function () { files(conv, [SH.trips.pack(t.id)]); }]; })); }]
    ].map(function (r) { return [ic(r[1]), r[2], r[3]]; });
  }
  // Gửi file từ màn khác: chọn người nhận rồi mở hội thoại đó
  function sendText(x) { if (window.DK) return window.DK.sendTo(x); sendTo(x); }
  function sendTo(a) {
    if (window.DK) return window.DK.sendTo(a);
    var l = convs(); if (!l.length) { SH.toast(T('Hãy ghép thiết bị trước', 'Pair a device first', '先に端末をペアリングしてください')); return open(); }
    function run(id) { if (typeof a === 'string') L.act('send', id, { x: a }).catch(fail); else files(id, a); open(id); }
    if (l.length === 1) return run(l[0].id);
    var s = SH.sheet('<h2>' + T('Gửi cho', 'Send to', '送信先') + '</h2><div class="lk-list">' + listHTML() + '</div>');
    s.querySelector('.lk-list').onclick = function (e) { var b = e.target.closest('[data-conv]'); if (b) { s.close(); run(b.dataset.conv); } };
  }
  function msgById(id) { return L.msgs().filter(function (m) { return m.id === id; })[0]; }
  function msgSheet(id, api) {
    var m = msgById(id); if (!m) return; var r = [], mine = L.mine(m);
    if (api && api.reply) r.push(['reply', 'reply', T('Trả lời', 'Reply', '返信'), function () { api.reply(id); }]);
    if (m.x) r.push(['copy', 'doc', T('Sao chép', 'Copy', 'コピー'), function () { navigator.clipboard.writeText(m.x).then(function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); }, function () { }); }]);
    if (m.f) r.push(['save', 'save', matchMedia('(pointer:coarse)').matches ? T('Lưu hoặc chia sẻ', 'Save or share', '保存・共有') : T('Lưu', 'Save', '保存'), function () { L.file(m.f.id).then(function (b) { if (b) save(b, m.f.name); else SH.toast(T('File chưa tải xong', 'Not downloaded yet', 'まだ受信していません')); }); }]);
    if (mine) r.push(['del', 'bin', T('Thu hồi', 'Unsend', '送信取消'), function () {
      menu(T('Thu hồi tin nhắn này?', 'Unsend this message?', 'このメッセージの送信を取り消しますか？'), [['del', 'bin', m.p === 'me' ? T('Thu hồi ở mọi máy của tôi', 'Unsend on all my devices', '自分の全端末で取り消し') : T('Thu hồi ở cả hai bên', 'Unsend for both of us', '双方で取り消し'), function () { L.act('recall', id).catch(fail); }]]);
    }]);
    else r.push(['del', 'bin', T('Xóa ở máy này', 'Delete on this device', 'この端末から削除'), function () { L.act('removeMsg', id); }]);
    menu('', r);
  }
  // Sao chép ảnh vào bộ nhớ tạm: chuyển sang PNG vì Windows và Safari chỉ nhận PNG
  function copyImg(b) {
    var png = createImageBitmap(b).then(function (m) { var c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, 0); return new Promise(function (r) { c.toBlob(r, 'image/png'); }); });
    navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(function () { SH.toast(T('Đã sao chép ảnh', 'Image copied', '画像をコピーしました')); }, function () { SH.toast(T('Không sao chép được', 'Couldn’t copy', 'コピーできません')); });
  }
  function save(b, name) {
    var f = new File([b], name, { type: b.type || 'application/octet-stream' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(function (e) { if (e && e.name === 'NotAllowedError') SH.toast(T('Bấm Chia sẻ lần nữa', 'Tap Share again', 'もう一度「共有」をタップしてください')); });
    var a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 10000);
  }
  function fileSheet(conv, id) {
    var m = msgById(id); if (!m || !m.f) return;
    L.file(m.f.id).then(function (b) {
      if (!b) return SH.toast(T('File chưa tải xong. Mở app ở máy kia để nhận.', 'Not downloaded yet. Open the app on the other device.', 'まだ受信していません。相手の端末でアプリを開いてください'));
      var k = kind(m.f), pdf = m.f.type === 'application/pdf' || /\.pdf$/i.test(m.f.name), r = [];
      if (k === 'note') r.push(['n', 'note', T('Thêm vào Ghi chú', 'Add to Notes', 'メモに追加'), function () { close(); SH.notes.importFile(new File([b], m.f.name)); }]);
      if (k === 'doc' && !pdf && SH.view.can(m.f.name)) r.push(['v', 'eye', T('Mở xem', 'Open', '開く'), function () { SH.view.open(new File([b], m.f.name, { type: b.type })); }]);
      if (k === 'card') r.push(['c', 'card', T('Thêm vào Danh bạ', 'Add to Contacts', '連絡先に追加'), function () { SH.contacts.importFile(new File([b], m.f.name)); }]);
      if (k === 'plane') r.push(['t', 'plane', T('Thêm vào Công tác', 'Add to Trips', '出張に追加'), function () { close(); SH.show('trips'); SH.trips.importFile(new File([b], m.f.name)); }]);
      if (pdf) r.push(['p', 'pen', T('Ký và sửa', 'Sign and edit', '署名・編集'), function () { b.arrayBuffer().then(function (a) { var u = new Uint8Array(a), nm = SH.docs.cleanName(m.f.name); return SH.docs.list().then(function (l) { return l.filter(function (d) { return d.id === 'dc' + m.f.id; })[0] || l.filter(function (d) { return d.name === nm && d.size === b.size; })[0]; }).then(function (d) { return SH.pdfEditor.open({ id: d && d.id, name: nm, bytes: u }); }); }).catch(fail); }]);
      if (k === 'img') r.push(['cp', 'copy', T('Sao chép', 'Copy', 'コピー'), function () { copyImg(b); }]);
      r.push(['s', 'save', matchMedia('(pointer:coarse)').matches ? T('Lưu hoặc chia sẻ', 'Save or share', '保存・共有') : T('Tải về máy', 'Download', 'ダウンロード'), function () { save(b, m.f.name); }]);
      r.push(['del', 'bin', T('Xóa', 'Delete', '削除'), function () { L.act('removeMsg', id); }]);
      var s = menu(fname(m.f), r);
      if (k === 'img') url(m.f.id).then(function (u) { var i = new Image(); i.className = 'lk-big'; i.alt = m.f.name; i.src = u; s.insertBefore(i, s.querySelector('.lk-menu')); });
    });
  }

  /* ---------- mã QR ---------- */
  function qrCanvas(txt) {
    return SH.loadQr().then(function (qrcode) {
      var q = qrcode(0, 'M'); q.addData(txt); q.make(); var n = q.getModuleCount(), S = 8, M = 3, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = (n + 2 * M) * S; c.className = 'lk-qr';
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#111C38'; for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + M) * S, (r + M) * S, S, S); return c;
    });
  }
  function myQr() {
    var s = SH.sheet('<h2>' + T('Mã của tôi', 'My code', 'マイコード') + '</h2><input class="sh-in lk-nm" maxlength="60" aria-label="' + T('Tên hiển thị', 'Display name', '表示名') + '" value="' + esc(L.state().name || L.name()) + '"><div class="lk-qrb"></div>');
    function draw() { L.act('mine').then(qrCanvas).then(function (c) { s.querySelector('.lk-qrb').replaceChildren(c); }, fail); } draw();
    s.querySelector('.lk-nm').onchange = function (e) { if (e.target.value.trim()) L.act('rename', e.target.value).then(draw); };
  }
  function rename() {
    var s = SH.sheet('<h2>' + T('Tên của bạn trong Chat', 'Your name in Chat', 'チャットでの表示名') + '</h2><form><input class="sh-in" maxlength="60" autocomplete="name" aria-label="' + T('Tên hiển thị', 'Display name', '表示名') + '" value="' + esc(L.state().name || L.name()) + '"><button class="btnp btn3d" style="margin-top:12px;width:100%;height:50px">' + T('Lưu', 'Save', '保存') + '</button></form>'), i = s.querySelector('input');
    s.querySelector('form').onsubmit = function (e) { e.preventDefault(); var n = i.value.trim(); if (!n) return i.focus(); L.act('rename', n).then(function () { s.close(); SH.toast(T('Đã đổi tên', 'Name changed', '名前を変更しました')); document.dispatchEvent(new CustomEvent('sh:chat')); }, fail); };
    i.focus(); i.select();
  }
  function nick(id) { // đặt tên hiển thị riêng cho người chat cùng (chỉ thấy trên máy của mình)
    var c = convs().filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var s = SH.sheet('<h2>' + T('Tên hiển thị của người này', 'Display name for this person', '相手の表示名') + '</h2><form><input class="sh-in" maxlength="60" aria-label="' + T('Tên hiển thị', 'Display name', '表示名') + '" placeholder="' + esc(c.orig) + '" value="' + esc(c.nick) + '"><button class="btnp btn3d" style="margin-top:12px;width:100%;height:50px">' + T('Lưu', 'Save', '保存') + '</button>' + (c.nick ? '<button type="button" class="sc-ghost" data-a="reset" style="margin-top:10px;width:100%;height:46px">' + T('Dùng tên gốc: ', 'Use original name: ', '元の名前に戻す：') + esc(c.orig) + '</button>' : '') + '</form>'), i = s.querySelector('input');
    function save(n) { L.act('nick', id, n).then(function () { s.close(); document.dispatchEvent(new CustomEvent('sh:chat')); }, fail); }
    s.querySelector('form').onsubmit = function (e) { e.preventDefault(); save(i.value.trim() === c.orig ? '' : i.value); };
    var r = s.querySelector('[data-a=reset]'); if (r) r.onclick = function () { save(''); };
    i.focus(); i.select();
  }
  function askNick(pub) { // sau khi quét QR: hỏi có muốn đặt tên hiển thị khác không, nếu không mới dùng tên app lấy từ tài khoản kia
    var p = L.peers().filter(function (x) { return x.pub === pub; })[0]; if (!p) return;
    var nm = p.name || '';
    var s = SH.sheet('<h2>' + T('Đổi tên hiển thị cho tài khoản này?', 'Rename this account?', 'このアカウントの表示名を変更しますか？') + '</h2><form><input class="sh-in" maxlength="60" aria-label="' + T('Tên hiển thị', 'Display name', '表示名') + '" value="' + esc(nm) + '"><button class="btnp btn3d" style="margin-top:12px;width:100%;height:50px">' + T('Lưu tên', 'Save name', '名前の保存') + '</button><button type="button" class="sc-ghost" data-close style="width:100%;margin-top:8px">' + T('Dùng tên “' + esc(nm) + '”', 'Keep “' + esc(nm) + '”', '「' + esc(nm) + '」のまま使用') + '</button></form>');
    var i = s.querySelector('input');
    s.querySelector('form').onsubmit = function (e) { e.preventDefault(); var v = i.value.trim(); L.act('nick', pub, !v || v === nm ? '' : v).then(function () { s.close(); document.dispatchEvent(new CustomEvent('sh:chat')); }, fail); };
    i.focus(); i.select();
  }
  function noRelay() { if (L.state().relay) return false; SH.toast(T('Chưa có trạm kết nối', 'The connection relay isn’t set up yet', '中継サーバーが未設定です')); return true; }
  function pair() { // hiện mã dùng một lần để máy khác của mình quét
    if (noRelay()) return;
    var s = SH.sheet('<h2>' + T('Ghép thiết bị', 'Pair a device', '端末のペアリング') + '</h2><div class="lk-qrb"></div><p class="lk-p">' + T('Trên máy kia mở MeishiDesk, vào Chat rồi chọn Quét mã.', 'On the other device open MeishiDesk, go to Chat and tap Scan.', 'もう一方の端末でMeishiDeskのチャットを開き、「読み取り」を選んでください。') + '</p>', { onClose: function () { document.removeEventListener('sh:paired', done); } });
    function done() { s.close(); SH.toast(T('Đã ghép thiết bị', 'Device paired', 'ペアリングしました')); }
    document.addEventListener('sh:paired', done);
    L.act('invite').then(qrCanvas).then(function (c) { s.querySelector('.lk-qrb').replaceChildren(c); }, fail);
  }
  function accept(txt) {
    if (noRelay()) return Promise.resolve();
    return L.act('accept', txt).then(function (k) {
      if (k === 'device') { SH.toast(T('Đang ghép…', 'Pairing…', 'ペアリング中…')); document.addEventListener('sh:paired', function f() { document.removeEventListener('sh:paired', f); SH.toast(T('Đã ghép thiết bị', 'Device paired', 'ペアリングしました')); }); }
      else {
        SH.toast(T('Đã gửi lời mời kết nối', 'Request sent', '接続をリクエストしました'));
        var pm = /link=p\.([\w-]+)/.exec(String(txt)); if (pm) askNick(pm[1]);
      }
      if (ov) list();
    }).catch(fail);
  }
  function jsqr() { return window.jsQR ? Promise.resolve(window.jsQR) : new Promise(function (res, rej) { var s = document.createElement('script'); s.src = new URL('lib/qr-2/jsQR.js', document.baseURI).href; s.onload = function () { res(window.jsQR); }; s.onerror = function () { rej(new Error(T('Không tải được bộ đọc mã QR', 'Couldn’t load the QR reader', 'QRリーダーを読み込めません'))); }; document.head.appendChild(s); }); }
  function readFrom(src, w, h, jq) { var k = Math.min(1, 900 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); var d = g.getImageData(0, 0, c.width, c.height), r = jq(d.data, c.width, c.height); return r && r.data; }
  function scan() {
    var o = document.createElement('div'), stream, live = true; o.className = 'sc-ov lk-scan';
    o.innerHTML = '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><b>' + T('Quét mã', 'Scan code', 'コードの読み取り') + '</b><span></span></div><div class="sc-bd"><video playsinline muted></video><i class="lk-fr"></i></div><div class="sc-ft"><button class="sc-ghost">' + T('Chọn ảnh có mã QR', 'Choose a photo of the code', 'QRコード写真の選択') + '</button></div>';
    function end() { live = false; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); o.remove(); }
    document.body.appendChild(o); o.querySelector('.sc-x').onclick = end; var v = o.querySelector('video');
    jsqr().then(function (jq) {
      function hit(x) { if (!live || !/link=[po]\./.test(x || '')) return false; end(); accept(x); return true; }
      o.querySelector('.sc-ghost').onclick = function () { SH.add.photo({ camera: false, multi: false, done: function (a) { createImageBitmap(a[0]).then(function (b) { if (!hit(readFrom(b, b.width, b.height, jq))) SH.toast(T('Không thấy mã MeishiDesk trong ảnh', 'No MeishiDesk code found in this photo', '写真にMeishiDeskのコードがありません')); }); } }); };
      if (!navigator.mediaDevices) return;
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).then(function (s) {
        stream = s; if (!live) return end(); v.srcObject = s; v.play();
        (function tick() { if (!live) return; if (v.videoWidth) { try { if (hit(readFrom(v, v.videoWidth, v.videoHeight, jq))) return; } catch (e) { } } setTimeout(tick, 180); })();
      }, function () { SH.toast(T('Chưa mở được camera. Hãy chọn ảnh có mã QR.', 'Camera unavailable. Choose a photo of the code.', 'カメラを開けません。QRコードの写真を選んでください'), 4000); });
    }).catch(fail);
  }

  /* ---------- màn trên điện thoại ---------- */
  var ov = null, th = null, at = '';
  function close() { if (th) th.close(); th = null; at = ''; talkOff(); if (ov) { ov.remove(); ov = null; document.removeEventListener('sh:chat', list); document.removeEventListener('sh:link', list); } }
  function shell() {
    if (ov) return; ov = document.createElement('div'); ov.className = 'sc-ov lk-ov'; document.body.appendChild(ov);
    document.addEventListener('sh:chat', list); document.addEventListener('sh:link', list);
  }
  function head(t, sub, right) { return '<div class="sc-hd"><button class="sc-x" aria-label="' + T('Quay lại', 'Back', '戻る') + '">‹</button><span class="lk-ht"><b>' + esc(t) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (right || '<span></span>') + '</div>'; }
  function list() {
    if (!ov) return;
    if (at) { var c = convs().filter(function (x) { return x.id === at; })[0], h = ov.querySelector('.lk-ht small'); if (c && h) h.textContent = status(c); var hb = ov.querySelector('.lk-ht b'); if (c && hb && hb.firstChild && hb.firstChild.nodeValue !== c.name) hb.firstChild.nodeValue = c.name; return; }
    ov.innerHTML = head(T('Chat và file', 'Chat and files', 'チャットとファイル'), L.state().name || L.name(), '<button class="sc-x" data-a="name" aria-label="' + T('Đổi tên', 'Change name', '名前の変更') + '">' + ic('pen') + '</button>') + '<div class="sc-bd"><div class="lk-list">' + (listHTML() || '<div class="lk-none">' + ic('qr') + '<b>' + T('Chưa có ai để nhắn', 'No one to message yet', 'まだ接続相手がいません') + '</b><span>' + T('Quét mã trên máy tính hoặc mã của đồng nghiệp để bắt đầu.', 'Scan the code on your computer or a colleague’s code to start.', 'パソコンや同僚のコードを読み取って始めましょう。') + '</span></div>') + '</div></div>' +
      '<div class="sc-ft"><div class="lk-ft"><button class="sc-ghost" data-a="my">' + ic('qr') + T('Mã của tôi', 'My code', 'マイコード') + '</button><button class="btnp btn3d" data-a="scan">' + ic('scan') + T('Quét mã', 'Scan code', '読み取り') + '</button></div></div>';
    ov.querySelector('.sc-x').onclick = close; ov.querySelector('[data-a=name]').onclick = rename; ov.querySelector('[data-a=my]').onclick = myQr; ov.querySelector('[data-a=scan]').onclick = scan;
    ov.querySelector('.lk-list').onclick = function (e) { var b = e.target.closest('[data-conv]'); if (b) talk(b.dataset.conv); };
  }
  // Khung chat theo vùng nhìn thấy thật (bàn phím iPhone đẩy trang lên): luôn thấy đầu khung và ô nhập, tin mới nhất sát ô nhập
  var vvFit = null;
  function talkOn() {
    ov.classList.add('lk-talk'); var v = window.visualViewport; if (!v || vvFit) return;
    var foc = false; // iPhone: bàn phím có thể làm cả trang co lại, nên còn xét ô gõ đang được chọn
    ov.addEventListener('focusin', function (e) { if (e.target.tagName === 'TEXTAREA' && matchMedia('(pointer:coarse)').matches) { foc = true; vvFit && vvFit(); } });
    ov.addEventListener('focusout', function (e) { if (e.target.tagName === 'TEXTAREA') setTimeout(function () { foc = ov && ov.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA'; vvFit && vvFit(); }, 60); });
    vvFit = function () {
      if (!ov) return; var kb = foc || innerHeight - v.height > 120;
      ov.style.setProperty('--vh', Math.round(v.height) + 'px'); ov.style.setProperty('--vt', Math.round(v.offsetTop) + 'px'); ov.classList.toggle('kb', kb);
      var ms = ov.querySelector('.lk-ms'); if (ms) ms.scrollTop = ms.scrollHeight;
    };
    v.addEventListener('resize', vvFit); v.addEventListener('scroll', vvFit); vvFit();
  }
  function talkOff() {
    var v = window.visualViewport; if (v && vvFit) { v.removeEventListener('resize', vvFit); v.removeEventListener('scroll', vvFit); } vvFit = null;
    if (ov) { ov.classList.remove('lk-talk', 'kb'); ov.style.removeProperty('--vh'); ov.style.removeProperty('--vt'); }
  }
  function talk(id) {
    var c = convs().filter(function (x) { return x.id === id; })[0]; if (!c) return; at = id; talkOn();
    ov.innerHTML = head(c.name, status(c), '<button class="sc-x" data-a="more" aria-label="' + T('Tùy chọn', 'Options', 'オプション') + '">' + ic('more') + '</button>') + '<div class="lk-body"></div>';
    th = thread(ov.querySelector('.lk-body'), id);
    if (id !== 'me') { var hb = ov.querySelector('.lk-ht b'); hb.classList.add('lk-nk'); hb.insertAdjacentHTML('beforeend', ic('pen')); hb.onclick = function () { nick(id); }; }
    ov.querySelector('.sc-x').onclick = function () { th.close(); th = null; at = ''; talkOff(); list(); };
    ov.querySelector('[data-a=more]').onclick = function () { convMenu(id); };
  }
  function convMenu(id) { if (id === 'me') return devices(); menu(convs().filter(function (x) { return x.id === id; })[0].name, [['del', 'bin', T('Gỡ kết nối', 'Disconnect', '接続の解除'), function () { L.act('removePeer', id).then(function () { if (at === id) { if (th) th.close(); th = null; at = ''; talkOff(); } list(); }); }]]); }
  function open(id) {
    if (window.DK) return window.DKP ? window.DKP.open('chat', id) : (id && (window.DK.st.conv = id), window.DK.go('chat')); // bản máy tính có màn chat riêng
    shell(); at = ''; list(); if (id && convs().some(function (c) { return c.id === id; })) talk(id); }
  function devices() {
    var s = SH.sheet('<h2>' + T('Thiết bị của tôi', 'My devices', '自分の端末') + '</h2><div class="lk-dv"></div><div class="lk-ft"><button class="sc-ghost" data-a="show">' + ic('qr') + T('Hiện mã', 'Show code', 'コードの表示') + '</button><button class="btnp btn3d" data-a="scan">' + ic('scan') + T('Quét mã', 'Scan code', '読み取り') + '</button></div>', { onClose: function () { document.removeEventListener('sh:link', draw); document.removeEventListener('sh:chat', draw); } });
    function draw() {
      var st = L.state(), a = L.devices(); if (!a.length) a = [{ did: L.did, name: T('Máy này', 'This device', 'この端末'), k: 'phone' }]; if (s.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
      s.querySelector('.lk-dv').innerHTML = a.map(function (d) { var me = d.did === L.did, on = st.on && st.on[d.did]; return '<div class="lk-row" data-d="' + esc(d.did) + '"><span class="lk-av dev' + (me || on ? ' on' : '') + '">' + ic(d.k === 'pc' ? 'pc' : 'phone') + '</span><span class="lk-tx"><input value="' + esc(d.name) + '" maxlength="40" aria-label="' + T('Tên thiết bị', 'Device name', '端末名') + '"' + (L.own().length ? '' : ' disabled') + '><small' + (on ? ' class="ok"' : '') + '>' + (me ? T('Máy này', 'This device', 'この端末') : on ? T('Đang kết nối', 'Connected', '接続中') : T('Đang tắt app', 'App closed', 'オフライン')) + '</small></span>' + (me ? '<span></span>' : '<button class="lk-x" aria-label="' + T('Gỡ', 'Remove', '解除') + '">' + ic('bin') + '</button>') + '</div>'; }).join('') +
        (st.at ? '<p class="lk-p">' + T('Đồng bộ lần cuối ', 'Last synced ', '最終同期 ') + hm(st.at) + (day(st.at) === day(Date.now()) ? '' : ', ' + day(st.at)) + '</p>' : '');
    }
    s.querySelector('.lk-dv').addEventListener('change', function (e) { L.act('renameDev', e.target.closest('[data-d]').dataset.d, e.target.value); });
    s.querySelector('.lk-dv').addEventListener('click', function (e) { var b = e.target.closest('.lk-x'); if (b) { var id = b.closest('[data-d]').dataset.d; menu('', [['del', 'bin', T('Gỡ thiết bị này', 'Remove this device', 'この端末の登録解除'), function () { L.act('removeDev', id); }]]); } });
    s.querySelector('[data-a=show]').onclick = function () { s.close(); pair(); }; s.querySelector('[data-a=scan]').onclick = function () { s.close(); scan(); };
    document.addEventListener('sh:link', draw); document.addEventListener('sh:chat', draw); draw();
  }

  /* ---------- huy hiệu chưa đọc và báo tin mới ---------- */
  function badge() {
    var n = L.unread(); document.querySelectorAll('[data-unread]').forEach(function (e) { e.innerHTML = n ? '<i class="lk-bdg">' + n + '</i>' : ''; });
    document.querySelectorAll('[data-devs]').forEach(function (e) { e.textContent = L.own().length ? L.own().length + 1 : ''; });
    ['chat', 'more'].forEach(function (v) {
      var b = document.querySelector('#tabs .tab[data-view=' + v + ']'); if (!b) return; var x = b.querySelector('.lk-bdg'), chat = document.querySelector('#tabs .tab[data-view=chat]');
      var show = n && (v === 'chat' || chat && chat.hidden); if (!show) { if (x) x.remove(); return; } if (!x) { x = document.createElement('i'); x.className = 'lk-bdg'; b.appendChild(x); } x.textContent = n;
    });
  }
  ['sh:chat', 'sh:unread', 'sh:link', 'sh:lang', 'sh:settings'].forEach(function (n) { document.addEventListener(n, badge); });

  /* ---------- icon Chat nổi trên điện thoại: chạm để mở, kéo để đổi chỗ, luôn nép về cạnh trái hoặc phải ---------- */
  var FAB = 'saleshub.chatfab', fb = null;
  function fabGet() { return Object.assign({ on: true, side: 'right', y: 0 }, SH.jget(FAB, {})); } // y: khoảng cách tính từ thanh menu lên, theo phần của chiều cao
  function fabSet(o) { localStorage.setItem(FAB, JSON.stringify(Object.assign(fabGet(), o))); fab(); }
  function fab() {
    if (window.DKS || !document.getElementById('tabs')) return; var s = fabGet(), tb = document.querySelector('#tabs .tab[data-view=chat]');
    if (!fb) { fb = document.createElement('button'); fb.id = 'chFab'; fb.innerHTML = SH.chatArt() + '<span data-unread></span>'; document.querySelector('.app').appendChild(fb); fabDrag(); }
    fb.hidden = !s.on || tb && !tb.hidden; fb.className = s.side; fb.style.setProperty('--y', s.y); fb.setAttribute('aria-label', T('Chat và file', 'Chat and files', 'チャットとファイル'));
  }
  function fabDrag() {
    var moved = false; fb.onclick = function () { if (!moved) open(); };
    fb.onpointerdown = function (d) {
      var r = fb.getBoundingClientRect(), a = document.querySelector('.app').getBoundingClientRect(); moved = false; fb.setPointerCapture(d.pointerId);
      fb.onpointermove = function (v) { var dx = v.clientX - d.clientX, dy = v.clientY - d.clientY; if (!moved && Math.hypot(dx, dy) < 8) return; moved = true; fb.classList.add('dg'); fb.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; };
      fb.onpointerup = fb.onpointercancel = function (v) {
        fb.onpointermove = fb.onpointerup = fb.onpointercancel = null; if (!moved) return; fb.style.transform = ''; fb.classList.remove('dg');
        // room giống công thức trong chat.css; base = mép trên của icon khi ở vị trí thấp nhất (tính cả vùng an toàn của iPhone)
        var room = innerHeight - parseFloat(getComputedStyle(fb).getPropertyValue('--b0')) - 156, base = r.top + fabGet().y * room, y = r.top + v.clientY - d.clientY; fabSet({ side: v.clientX < a.left + a.width / 2 ? 'left' : 'right', y: Math.max(0, Math.min(1, (base - y) / Math.max(1, room))) }); setTimeout(function () { moved = false; }, 0);
      };
    };
  }
  document.addEventListener('DOMContentLoaded', fab); ['sh:lang', 'sh:menu'].forEach(function (n) { document.addEventListener(n, fab); });
  document.addEventListener('sh:msg', function (e) {
    var m = e.detail; if (at === m.p && !document.hidden || L.mine(m) || document.body.classList.contains('dk')) return;
    var c = convs().filter(function (x) { return x.id === m.p; })[0]; if (c) SH.toast(c.name + ': ' + (m.f ? fname(m.f) : m.x.slice(0, 80)));
  });
  L.ready.then(function () { badge(); if (window.SH_LINK && /link=[po]\./.test(window.SH_LINK)) {
    // iPhone mở mã bằng Safari thì dữ liệu nằm ngoài app đã cài: chỉ dẫn vào app để quét
    if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone) SH.sheet('<h2>' + T('Mở MeishiDesk từ màn hình chính', 'Open MeishiDesk from your Home Screen', 'ホーム画面からMeishiDeskを開いてください') + '</h2><p class="lk-p">' + T('Vào Chat, chọn Quét mã rồi quét lại mã này.', 'Go to Chat, tap Scan code and scan this code again.', 'チャットの「読み取り」で、このコードをもう一度読み取ってください。') + '</p>');
    else setTimeout(function () { accept(window.SH_LINK); }, 800);
  } });

  SH.chat = { nick: nick, askNick: askNick, fab: fabGet, setFab: function (v) { fabSet({ on: !!v }); }, sendText: sendText, open: open, rename: rename, sendTo: sendTo, what: what, close: close, devices: devices, thread: thread, convs: convs, status: status, listHTML: listHTML, avatar: avatar, convMenu: convMenu, files: files, fileSheet: fileSheet, save: save, kind: kind, fname: fname, mb: mb, day: day, hm: hm, ic: ic, myQr: myQr, pair: pair, scan: scan, accept: accept, badge: badge };
})();
