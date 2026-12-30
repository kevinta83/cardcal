/* MeishiDesk bản máy tính — vẽ cửa sổ lớn, việc của các nút, kéo thả, phím, nhắc giờ. */
(function () {
  'use strict';
  var D = window.DK, S = window.DKS, SH = window.SalesHub, K = SH.calendar.kit, TR = SH.trips.kit, CK = SH.contacts.kit, C = SH.chat, esc = SH.esc;
  var T = D.T, ic = D.ic, $ = D.$, today = D.today, V = D.V, P = D.P, st = D.st, A = D.A, page = 'home', timer;
  var NAV = D.NAV = function () { return { home: ['home', T('Tổng quan', 'Overview', 'ホーム')], lich: ['cal', T('Lịch', 'Calendar', 'カレンダー')], trip: ['trip', T('Công tác', 'Trips', '出張')], con: ['card', T('Danh bạ', 'Contacts', '連絡先')], note: ['note', T('Ghi chú', 'Notes', 'メモ')], files: ['fold', T('Kho file', 'Files', 'ファイル')], photo: ['pedit', T('Chỉnh ảnh', 'Edit photos', '写真編集')], wallet: ['wlt', T('Ví giấy tờ', 'Wallet', '書類ウォレット')], doc: ['doc', T('Tài liệu PDF', 'PDF documents', 'PDF書類')], set: ['set', T('Cài đặt', 'Settings', '設定')] }; };
  // Thứ tự và mục bật tắt do người dùng đặt trong Cài đặt; Cài đặt luôn hiện
  function nav() { var g = S.get(), n = NAV(); return g.nav.filter(function (k) { return g.off.indexOf(k) < 0; }).concat('set').map(function (k) { return [k].concat(n[k]); }); }
  function draw() {
    if (S.popup) return window.DKP && window.DKP.draw();
    var s = $('#dkSet'), y = [], same = $('#dk').dataset.p === page, f = P[page]; s.hidden = true; if (D.thread) { D.thread.close(); D.thread = null; }
    if (same) document.querySelectorAll('#dk .y,#dk .scr').forEach(function (e) { y.push(e.scrollTop); });
    K.refresh(); D.syncMonth();
    $('#dk').innerHTML = '<div class="win0 s-' + page + '"><nav class="sb"><div class="br"><img alt="" src="icons/icon-192.png">MeishiDesk</div>' + nav().map(function (n) { var on = n[0] === page || page === 'pick' && n[0] === 'home'; return '<a href="' + location.pathname + '#' + n[0] + '" data-a="go:' + n[0] + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + ' title="' + n[2] + '">' + ic(n[1]) + '<span>' + n[2] + '</span></a>'; }).join('') + '<div class="sp"><button data-a="popfull" title="' + T('Mở Popup đủ', 'Open the full popup', 'ポップアップの表示') + '">' + ic('pop') + '<span>Popup</span></button><button data-a="poptuck" title="' + T('Mở Popup Mini (cái lưỡi ở mép phải)', 'Open Popup Mini (tab on the edge)', 'Popup Miniの表示') + '">' + ic('mini') + '<span>Popup Mini</span></button></div></nav>' + f() + '</div>';
    $('#dk').dataset.p = page; D.fillCal(); if (f.after) f.after();
    document.querySelectorAll('#dk .y,#dk .scr').forEach(function (e, i) { e.scrollTop = y[i] || 0; }); D.bubble(); C.badge();
  }
  function go(p) { if (page === 'set' && p !== 'set') SH.show('calendar'); page = P[p] ? p : 'home'; st.rec = ''; if (!S.popup) history.replaceState(null, '', location.pathname + location.search + '#' + page); draw(); }
  // Vẽ lại khi dữ liệu đổi; đang gõ hay đang chat thì chỉ làm mới phần danh sách
  function changed() { if (D.hushed()) return; document.dispatchEvent(new CustomEvent('dk:data')); if (S.popup) return; clearTimeout(timer); timer = setTimeout(soft, 120); }
  function soft() {
    var a = document.activeElement, typing = a && a.closest && a.closest('#dk') && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
    if (page === 'chat' && D.thread) { var c = C.convs().filter(function (x) { return x.id === st.conv; })[0]; if (!c) return draw(); $('#cvL').innerHTML = C.listHTML(st.conv); $('#cvS').textContent = C.status(c); $('#cvF').innerHTML = D.gotFiles(); return C.badge(); }
    if (bub.open) D.bubble(); if (page === 'set') return C.badge();
    if (P[page].soft && P[page].soft()) return C.badge();
    if (typing) { if (page === 'note') D.fillNotes(); if (page === 'con') $('#conL').innerHTML = D.conList(); return D.fillCal(); }
    draw();
  }
  /* ---------- Popup và logo Chat nổi ---------- */
  var wire = window.BroadcastChannel ? new BroadcastChannel('sh-desk') : null, pw;
  function popup(m, min) { // cửa sổ Popup tự đổi dạng khi nhận lệnh; mở bằng trình duyệt thì mở cửa sổ mới
    if (S.popup) return m === 'tuck' ? A.ptuck() : A.untuck();
    if (S.native) { S.call(m === 'tuck' ? 'tuck' : 'show_popup', m === 'tuck' ? { on: true, min: !!min } : { tab: 'open', min: !!min }).then(function () { wire.postMessage(m); }, function (e) { S.fail(m === 'tuck' ? 'tuck' : 'show_popup', e); wire.postMessage(m); }); return; }
    pw = window.open('desktop/index.html?popup' + (m === 'tuck' ? '&tuck' : ''), 'saleshub-popup', m === 'tuck' ? 'width=62,height=210' : 'width=424,height=764'); if (pw) pw.focus();
  }
  var bub = { open: false, list: false, th: null, id: '' };
  D.bubble = function (force) {
    var e = $('#dkBub'); if (S.popup) return;
    if (!e) { e = document.createElement('div'); e.id = 'dkBub'; e.innerHTML = '<div class="bw" hidden></div><button class="bb" data-drop="me">' + SH.chatArt() + '<span data-unread></span></button>'; document.body.appendChild(e); grab(e, e.querySelector('.bb')); }
    e.hidden = page === 'chat'; e.classList.toggle('on', bub.open); var b = e.querySelector('.bb'), w = e.querySelector('.bw'), l = T('Chat và file', 'Chat and files', 'チャットとファイル'); b.title = l; b.setAttribute('aria-label', l); b.setAttribute('aria-expanded', bub.open); seat(e);
    if (!bub.open || e.hidden) { if (bub.th) { bub.th.close(); bub.th = null; } bub.id = ''; w.hidden = true; w.innerHTML = ''; return; }
    var cs = C.convs(), c = cs.filter(function (x) { return x.id === st.conv; })[0]; if (!c && cs.length && !(bub.list && cs.length > 1)) c = cs[0]; if (c && bub.list && cs.length > 1 && !st.conv) c = null;
    if (c && bub.id === c.id && !force) { w.querySelector('.bh small').textContent = C.status(c); return; }
    if (bub.th) { bub.th.close(); bub.th = null; } bub.id = c ? c.id : ''; w.hidden = false;
    function n(i, a, t) { return '<button class="bn" data-a="' + a + '" title="' + t + '" aria-label="' + t + '">' + ic(i) + '</button>'; }
    w.innerHTML = '<header class="bh">' + (c && cs.length > 1 ? n('l', 'bubl', T('Danh sách', 'All chats', '一覧')) : '') + '<div><b>' + esc(c ? c.name : l) + '</b><small>' + (c ? C.status(c) : '') + '</small></div>' + (c ? n('dots', 'bubm', T('Tùy chọn', 'Options', 'オプション')) : '') + n('exp', 'bubx', T('Mở màn Chat lớn', 'Open the full chat page', '拡大表示')) + n('x', 'bub', T('Đóng', 'Close', '閉じる')) + '</header><div class="bt">' +
      (c ? '' : cs.length ? '<div class="lk-list">' + C.listHTML() + '</div>' : '<div class="b0">' + ic('phn') + '<b>' + T('Ghép thiết bị với máy tính này', 'Pair a device with this computer', '端末のペアリング') + '</b><button class="btnp btn3d" data-a="pair">' + T('Hiện mã để ghép', 'Show pairing code', 'コードの表示') + '</button></div>') + '</div>';
    if (c) { st.conv = c.id; bub.list = false; bub.th = C.thread(w.querySelector('.bt'), c.id); if (force) bub.th.focus(); }
  };
  // Mở khung chat thì vào thẳng người vừa nhắn; nhiều người nhắn thì hiện danh sách; không ai nhắn thì vào người nói chuyện gần nhất
  function unreadFirst() {
    var l = C.convs(), a = l.filter(function (c) { return c.n; });
    if (!a.length && !st.conv && !bub.list) a = l.filter(function (c) { return c.last; }).sort(function (x, y) { return y.last.t - x.last.t; }).slice(0, 1);
    if (a.length > 1) { st.conv = ''; bub.list = true; } else if (a.length) { st.conv = a[0].id; bub.list = false; }
  }
  // Logo nằm ở góc dưới bên phải, kéo đi chỗ khác thì nhớ chỗ mới; khung chat mở về phía còn trống
  function seat(e) { var p = S.get().bub || [22, 22], x = Math.max(8, Math.min(innerWidth - 82, p[0])), y = Math.max(8, Math.min(innerHeight - 82, p[1])); e.style.right = x + 'px'; e.style.bottom = y + 'px'; e.classList.toggle('lf', x > innerWidth - 420); e.classList.toggle('dn', y > innerHeight - 420); }
  function grab(e, b) {
    b.onpointerdown = function (d) {
      var r = e.getBoundingClientRect(), mv = false, p; b.setPointerCapture(d.pointerId);
      b.onpointermove = function (v) { var dx = v.clientX - d.clientX, dy = v.clientY - d.clientY; if (!mv && Math.abs(dx) + Math.abs(dy) < 6) return; mv = true; p = [innerWidth - r.right - dx, innerHeight - r.bottom - dy]; e.style.right = p[0] + 'px'; e.style.bottom = p[1] + 'px'; };
      b.onpointerup = b.onpointercancel = function () { b.onpointermove = b.onpointerup = b.onpointercancel = null; if (!mv) return A.bub(); D.quietly(function () { S.set({ bub: p.map(Math.round) }); }); seat(e); };
    };
    b.onkeydown = function (k) { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); A.bub(); } };
  }
  // Đổi nút đang chọn mà không vẽ lại, để chữ đang gõ không mất
  function segOn(a, v) { document.querySelectorAll('#dk [data-a^="' + a + ':"]').forEach(function (b) { var on = b.dataset.a === a + ':' + v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
  function step(n) { var d = D.dt(V.d); V.d = V.view === 'day' ? D.add(V.d, n) : V.view === 'week' ? D.add(V.d, 7 * n) : D.ymd(new Date(d.getFullYear() + (V.view === 'year' ? n : 0), d.getMonth() + (V.view === 'year' ? 0 : n), 1)); draw(); }

  /* ---------- file vào và ra ---------- */
  function pickFile(accept, multi, cb) { var i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multi; i.style.display = 'none'; document.body.appendChild(i); i.onchange = function () { var a = [].slice.call(i.files); i.remove(); if (a.length) cb(a); }; i.addEventListener('cancel', function () { i.remove(); }); i.click(); }
  function toConv(cb) { // chọn người nhận
    var c = C.convs(); if (!c.length) { SH.toast(T('Hãy ghép thiết bị trước', 'Pair a device first', '先に端末をペアリングしてください')); return S.popup ? window.DKP.open('chat') : go('chat'); }
    function run(id) { cb(id); st.conv = id; if (S.popup) window.DKP.open('chat', id); else go('chat'); } if (c.length === 1) return run(c[0].id);
    var s = SH.sheet('<h2>' + T('Gửi cho', 'Send to', '送信先') + '</h2><div class="lk-list">' + C.listHTML() + '</div>'); s.querySelector('.lk-list').onclick = function (e) { var b = e.target.closest('[data-conv]'); if (b) { s.close(); run(b.dataset.conv); } };
  }
  function sendTo(files) { toConv(function (id) { if (typeof files === 'string') SH.link.act('send', id, { x: files }); else C.files(id, files); }); }
  function isImg(f) { return /^image\//.test(f.type); }
  function isPdf(f) { return f.type === 'application/pdf' || /\.pdf$/i.test(f.name); }
  function takeDocs(fs) {
    var im = fs.filter(isImg);
    if (im.length) SH.docscan.fromFiles(im);
    return fs.filter(isPdf).reduce(function (p, f) { return p.then(function () { return f.arrayBuffer(); }).then(function (b) { return SH.docs.save({ name: f.name, bytes: new Uint8Array(b) }); }).then(function (id) { st.doc = id; }); }, Promise.resolve()).catch(function (e) { if (!e || !e.cancel) SH.toast(T('Không lưu được file này', 'Couldn’t save this file', 'ファイルを保存できません')); });
  }
  function addFiles(fs) { SH.files.add(fs).then(function (k) { st.file = k; st.fk = ''; if (D.fPlace) D.fPlace(); SH.toast(T('Đã thêm vào Kho file', 'Added to Files', 'ファイルに追加しました')); }, function () { SH.toast(T('Không lưu được file này', 'Couldn’t save this file', 'ファイルを保存できません')); }); }
  function takePor(fs) { var f = fs.filter(isImg)[0], i = new Image(); if (!f) return; var u = URL.createObjectURL(f); i.onload = function () { SH.portrait.preload(); SH.portrait.prep(i); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }; i.onerror = function () { SH.toast(T('Không mở được ảnh này', 'Can’t open this image', '画像を開けません')); }; i.src = u; }
  function takePhoto(fs) { fs = fs.filter(isImg); if (st.pfo === 'por') return takePor(fs); if (fs.length) SH.photoEdit.take(fs, st.pfo || ''); }
  function addMemo(id, fs) { return SH.notes.add(id, fs).then(function () { st.note = id; draw(); }, function () { }); }
  function newMemo(fs) { var n; D.quietly(function () { n = D.putNote(D.newNote({ t: fs[0].name.replace(/\.[^.]+$/, '').slice(0, 120) })); }); st.note = n.id; st.noteF = 'all'; st.noteQ = ''; return addMemo(n.id, fs); }
  function dropped(where, fs) {
    if (!fs.length) return; if (where === 'wallet' && SH.walletPC) return SH.walletPC.drop(fs); if (/\.memo$/i.test(fs[0].name)) return SH.notes.importFile(fs[0]); if (where.slice(0, 5) === 'memo:') return addMemo(where.slice(5), fs); if (where === 'newmemo') return newMemo(fs); if (where === 'conv') return C.files(st.conv, fs); if (where === 'me') return sendTo(fs); if (where === 'doc') return takeDocs(fs); if (where === 'files') return addFiles(fs); if (where === 'por') return takePor(fs); if (where === 'photo') return takePhoto(fs);
    if (page === 'trip' && st.trip && (isImg(fs[0]) || isPdf(fs[0]))) return TR.read(st.trip, fs[0], st.tday);
    if (/\.cardcal$/i.test(fs[0].name)) return SH.contacts.importFile(fs[0]); if (/\.json$/i.test(fs[0].name)) return SH.trips.importFile(fs[0]);
    if (fs.every(isImg)) return SH.scan.fromFiles(fs); go('files'); addFiles(fs);
  }
  function picked() { return Object.keys(st.conS || {}).map(function (i) { return SH.contactStore.byId(i); }).filter(Boolean); }
  function theDoc(cb) { SH.docs.get(st.doc).then(cb); }
  function pdfName(n) { return /\.pdf$/i.test(n) ? n : n + '.pdf'; }
  function photoFile(b, i) { return new File([b], (SH.contactName(con()) || 'card').replace(/[\\/:*?"<>|]+/g, ' ').trim() + ' ' + (i + 1) + (b.type === 'image/png' ? '.png' : '.jpg'), { type: b.type || 'image/jpeg' }); }
  function photos() { return Promise.all((con().images || []).map(function (k) { return SH.cardFiles.get(k); })).then(function (a) { return a.map(function (b, i) { return b && photoFile(b, i); }).filter(Boolean); }); }
  // Bộ nhớ tạm của Windows chỉ nhận PNG
  function copyImg(b) {
    var png = createImageBitmap(b).then(function (m) { var c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, 0); return new Promise(function (r) { c.toBlob(r, 'image/png'); }); });
    navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(function () { SH.toast(T('Đã sao chép ảnh', 'Image copied', '画像をコピーしました')); }, function () { SH.toast(T('Không sao chép được', 'Couldn’t copy', 'コピーできません')); });
  }
  function con() { return SH.contactStore.byId(st.con); }
  // Các module dùng chung gọi "mở Danh bạ", "mở Công tác" của điện thoại: trên máy tính dẫn tới màn tương ứng
  function openCon(id) { if (S.popup) return S.quiet('show_full', { page: 'con:' + (id || '') }); if (id) st.con = id; go('con'); }
  function openTrip(id) { if (S.popup) return S.quiet('show_full', { page: 'trip:' + (id || '') }); if (id) { st.trip = id; st.tday = ''; } go('trip'); }
  var show0 = SH.show; SH.show = function (v, o) { if (v === 'contacts') return o && o.keepScroll ? changed() : openCon(); if (v === 'trips') return openTrip(); return show0(v, o); };
  SH.contacts.open = openCon; SH.trips.open = openTrip;
  document.addEventListener('sh:trip', function (e) { if (!S.popup) openTrip(e.detail); });
  D.go = go; D.draw = draw; D.sendTo = sendTo; D.changed = changed;

  Object.assign(A, {
    go: go, prev: function () { step(-1); }, next: function () { step(1); }, now: function () { V.d = today(); draw(); }, view: function (v) { V.view = v; draw(); }, month: function (m) { V.d = m + '-01'; V.view = 'month'; draw(); }, layer: function (id) { K.toggle(id); draw(); },
    day: function (s) { K.info(s); }, ev: function (id) { SH.meet.open(id); }, trip: function (id) { st.trip = id; st.tday = ''; go('trip'); }, gear: function () { K.gear(); }, work: function () { K.work(); },
    add: function () { SH.calendar.openDlg(V.d.slice(0, 7) === today().slice(0, 7) ? today() : V.d, 'event'); }, newkind: function (k) { st.qk = k; draw(); }, qtype: function (v) { st.qtype = v; segOn('qtype', v); }, qpart: function (v) { st.qpart = v; segOn('qpart', v); },
    gcal: function () { var on = K.gcal.on(); K.gcal.set(!on || !K.gcal.ready()).then(function () { if (K.gcal.on() && K.gcal.error() && K.gcal.error() !== 'popup_closed') SH.toast(T('Chưa đăng nhập được Google: ', 'Couldn’t sign in to Google: ', 'Googleにログインできません：') + K.gcal.error(), 4000); draw(); }); draw(); }, qasave: function () { if (st.qa && st.qa.save()) { document.activeElement.blur(); SH.toast(T('Đã lưu', 'Saved', '保存しました')); draw(); } },
    find: function () {
      var o = $('.res'), l = [], i; if (o) return o.remove(); o = document.createElement('div'); o.className = 'res'; o.innerHTML = '<input type="search" placeholder="' + T('Tìm trong lịch', 'Search the calendar', '予定の検索') + '"><div></div>'; $('#calP').appendChild(o); i = o.firstChild; i.focus();
      i.oninput = function () { l = i.value.trim() ? SH.search.calendar(i.value).slice(0, 20) : []; o.lastChild.innerHTML = l.map(function (r, k) { return '<button data-r="' + k + '"><b>' + esc(r.title) + '</b><small>' + esc(r.sub || '') + '</small></button>'; }).join('') || (i.value.trim() ? D.none(T('Không tìm thấy', 'No matches', '見つかりません')) : ''); };
      i.onkeydown = function (e) { if (e.key === 'Escape') { e.stopPropagation(); o.remove(); } };
      o.onclick = function (e) { var b = e.target.closest('[data-r]'), r = b && l[+b.dataset.r]; if (!r) return; o.remove(); if (r.d) { V.d = r.d; draw(); K.info(r.d); } else r.go(); };
    },
    slot: function (i) { st.slot = +i; go('pick'); }, gal: function (g) { st.gal = g; draw(); }, block: function (k) { var s = S.get().slots.slice(), o = s.indexOf(k); if (o >= 0) s[o] = s[st.slot]; s[st.slot] = k; S.set({ slots: s }); }, slotdef: function () { S.set({ slots: S.DEF.slots }); },
    tick: function (id, i) { var n = D.noteOf(id); if (!n || !n.k[i]) return; n.k[i].d = n.k[i].d ? 0 : 1; D.quietly(function () { D.putNote(n); }); draw(); },
    note: function (id) { st.note = id; if (S.popup) return window.DKP.note(id); go('note'); },
    newnote: function () { var n; D.quietly(function () { n = D.notes().filter(function (x) { return SH.notes.empty(x) && !(x.k || []).length; })[0] || D.putNote(D.newNote()); }); st.note = n.id; st.noteF = 'all'; st.noteQ = ''; if (S.popup) window.DKP.note(n.id); else go('note'); var t = $('#dk .ti'); if (t) t.focus(); },
    nfull: function () { st.noteFull = !st.noteFull; D.fillNotes(); }, notef: function (f) { st.noteF = f; draw(); }, ncol: function (c) { var n = D.noteOf(st.note); n.c = c; D.putNote(n); draw(); }, npin: function () { var n = D.noteOf(st.note); n.pin = !n.pin; D.putNote(n); draw(); },
    nkadd: function () { var n = D.noteOf(st.note); n.k = (n.k || []).concat({ x: '', d: 0 }); D.quietly(function () { D.putNote(n); }); draw(); var l = document.querySelectorAll('#dk .ed [data-k]'); l[l.length - 1].focus(); }, nkdel: function (i) { var n = D.noteOf(st.note); n.k.splice(+i, 1); D.quietly(function () { D.putNote(n); }); draw(); },
    ndel: function () { var n = D.noteOf(st.note); if (!SH.notes.askDel(n)) return; st.note = ''; D.delNote(n.id); draw(); },
    nchat: function () { SH.notes.send(st.note); }, nfile: function (id, f) { SH.notes.show(id, f); }, nfadd: function () { var id = st.note; SH.add.any({ done: function (l) { addMemo(id, l); } }); }, nfdel: function (id, f) { D.quietly(function () { SH.notes.drop(id, f); }); draw(); },
    rfile: function (eid) { D.rc.pick(eid); }, rview: function (eid, aid) { D.rc.view(aid); }, tfl: function (m) { st.tfl = m; draw(); }, tpin: function (id) { st.tpin = st.tpin || {}; st.tpin[id] = !st.tpin[id]; draw(); },
    tshare: function () { SH.share.open(st.trip); }, tnote: function () { TR.note(st.trip); }, thist: function () { SH.share.history(st.trip); }, tsel: function (id) { st.trip = id; st.tday = ''; draw(); }, tday: function (s) { st.tday = s; draw(); }, tlm: function (m) { st.tlm = m; draw(); }, tgc: function () { TR.gToggle(st.trip); draw(); }, tgr: function () { TR.gRetry(st.trip); draw(); }, titem: function () { TR.item(st.trip, null, st.tday); }, texp: function (d) { TR.exp(st.trip, null, d || st.tday); }, exp: function (id) { var e = TR.exps(st.trip).filter(function (x) { return x.id === id; })[0]; if (e) TR.exp(st.trip, e); }, txls: function () { TR.excel(st.trip); }, trcp: function () { TR.receipts(st.trip); }, tripnew: function () { TR.create(); }, vna: function () { SH.vna.open(); }, tripai: function () { TR.photo(); }, tripin: function () { TR.receive(); }, tripedit: function () { TR.trip(st.trip); }, tripshare: function () { TR.share(st.trip); }, tripdel: function () { TR.remove(st.trip); }, tripchat: function () { sendTo([SH.trips.pack(st.trip)]); },
    csel: function (id) { if (st.conS) { if (st.conS[id]) delete st.conS[id]; else st.conS[id] = 1; } else st.con = id; draw(); },
    cpick: function () { st.conS = st.conS ? null : {}; draw(); }, cpall: function () { var a = st.conQ ? CK.search(st.conQ) : SH.contactStore.all(), full = a.every(function (c) { return st.conS[c.id]; }); a.forEach(function (c) { if (full) delete st.conS[c.id]; else st.conS[c.id] = 1; }); draw(); },
    cpshare: function () { var l = picked(); if (l.length) CK.share(l); }, cpdel: function () { var l = picked(); if (l.length) CK.del(l, function () { st.conS = null; draw(); }); },
    cshare: function () { CK.share([con()]); }, cdel: function () { CK.del([con()], function () { st.con = ''; draw(); }); }, conm: function (m) { st.conM = m; draw(); }, conin: function () { pickFile('.cardcal,application/json', false, function (a) { SH.contacts.importFile(a[0]); }); }, addcard: function () { SH.add.any({ accept: 'img', done: SH.scan.fromFiles }); }, cedit: function () { SH.scan.edit(st.con); }, cqr: function () { CK.qr([con()]); }, cmap: function () { window.open(CK.map(CK.pick(CK.addr(con()).a)), '_blank', 'noopener'); }, cchat: function () { SH.contacts.pack([con()]).then(function (f) { sendTo([f]); }); }, cmeet: function () { SH.meet.edit({ date: today(), title: '', contactIds: [st.con] }); },
    cimg: function (k) {
      SH.cardFiles.get(k).then(function (b) {
        if (!b) return; var f = photoFile(b, con().images.indexOf(k)), u = URL.createObjectURL(b);
        var s = SH.sheet('<img alt="" src="' + u + '" style="width:100%;max-height:60vh;object-fit:contain;border-radius:12px;display:block"><div class="lk-menu" style="margin-top:12px">' + [['s', 'save', T('Tải về máy', 'Download', 'ダウンロード')], ['p', 'doc', T('Sao chép ảnh', 'Copy image', '画像のコピー')], ['c', 'send', T('Gửi qua chat', 'Send in chat', 'チャットで送信')]].map(function (r) { return '<button data-x="' + r[0] + '">' + C.ic(r[1]) + '<span>' + r[2] + '</span></button>'; }).join('') + '</div>', { onClose: function () { URL.revokeObjectURL(u); } });
        s.querySelector('.lk-menu').onclick = function (e) { var x = e.target.closest('button'); if (!x) return; x = x.dataset.x; if (x === 'p') return copyImg(b); s.close(); if (x === 's') C.save(b, f.name); else sendTo([f]); };
      });
    }, cimgdown: function () { photos().then(function (l) { l.forEach(function (f, i) { setTimeout(function () { C.save(f, f.name); }, i * 300); }); }); }, cimgchat: function () { photos().then(function (l) { if (l.length) sendTo(l); }); }, copy: function () { navigator.clipboard.writeText([].slice.call(arguments).join(':')).then(function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); }); }, copymom: function (id) { A.copy(SH.meet.find(id).mom); }, link: function () { location.href = [].slice.call(arguments).join(':'); },
    rc: function () { if (SH.receipts) SH.receipts.open(); }, doc: function (id) { st.doc = id; go('doc'); }, docin: function (then) { SH.add.any({ accept: then ? 'pdf' : 'doc', multi: !then, done: !then ? takeDocs : function (l) { Promise.resolve(takeDocs(l)).then(function () { A['doc' + then](); }); } }); }, docimg: function () { SH.add.any({ accept: 'img', done: SH.docscan.fromFiles }); }, docedit: function () { theDoc(function (r) { SH.pdfEditor.open({ id: r.id, name: r.name, bytes: r.bytes }); }); }, docsign: function () { theDoc(function (r) { SH.pdfEditor.open({ id: r.id, name: r.name, bytes: r.bytes, tab: 'sign' }); }); }, docchat: function () { theDoc(function (r) { sendTo([new File([r.bytes], pdfName(r.name), { type: 'application/pdf' })]); }); }, docsave: function () { theDoc(function (r) { C.save(new Blob([r.bytes], { type: 'application/pdf' }), pdfName(r.name)); }); }, docpin: function () { var d = st.docs.filter(function (x) { return x.id === st.doc; })[0]; SH.docs.pin(d.id, !d.pin); }, docdel: function () { if (confirm(T('Xóa tài liệu này khỏi máy tính?', 'Delete this document from this computer?', 'この書類をパソコンから削除しますか？'))) SH.docs.remove(st.doc); },
    porin: function () { SH.add.any({ accept: 'img', multi: false, done: takePor }); }, phin: function () { SH.add.any({ accept: 'img', done: takePhoto }); }, pfo: function () { st.pfo = [].join.call(arguments, ':'); draw(); }, pfn: function () { SH.photoEdit.newFolder(st.pfo || ''); }, phv: function () { SH.photoEdit.view([].join.call(arguments, ':')); }, pov: function (id) { SH.portraits.view(id); },
    fk: function (k) { st.fk = st.fk === k ? '' : k; st.fpor = ''; st.fmax = 0; draw(); }, fpor: function (v) { st.fpor = v; draw(); }, fsel: function () { var k = [].join.call(arguments, ':'); st.file = st.file === k ? '' : k; draw(); }, fmore: function () { st.fmax = (st.fmax || 60) + 60; draw(); }, fadd: function () { pickFile('', true, addFiles); },
    fact: function (k) { var r = D.fileOf(st.file), a = r && SH.files.acts(r).filter(function (x) { return x[0] === k; })[0]; if (a) a[3](); },
    popfull: function () { popup('open', true); }, poptuck: function () { popup('tuck', true); }, navt: function (k) { var o = S.get().off, i = o.indexOf(k); if (i < 0) o.push(k); else o.splice(i, 1); S.set({ off: o }); draw(); },
    bub: function () { bub.open = !bub.open; if (bub.open) unreadFirst(); D.bubble(true); }, bubx: function () { bub.open = false; go('chat'); }, bubl: function () { st.conv = ''; bub.list = true; D.bubble(true); }, bubm: function () { C.convMenu(st.conv); }, cname: function () { C.rename(); },
    myqr: function () { C.myQr(); }, pair: function () { C.pair(); }, scan: function () { C.scan(); }, devs: function () { C.devices(); }, cvmenu: function () { C.convMenu(st.conv); }, clip: function () { SH.add.any({ done: function (a) { C.files(st.conv, a); } }); }, sendme: function () { SH.add.any({ done: sendTo }); }, file: function (id) { C.fileSheet(st.conv, id); },
    lang: function (l) { SH.setLang(l); }, pset: function (k) { st.pset = k; draw(); }, cfg: function (k) { var o = {}; o[k] = !S.get()[k]; if (k === 'notify' && o[k] && !S.native && window.Notification) Notification.requestPermission(); S.set(o); draw(); }, side: function (v) { S.set({ side: v }); draw(); }, h24: function (v) { S.set({ h24: !!v }); draw(); }, key: function (k) { st.rec = st.rec === k ? '' : k; draw(); }, keydef: function () { S.set({ keys: S.DEF.keys }); draw(); },
    update: function () { function say(t) { st.up = t; draw(); } say(T('Đang kiểm tra', 'Checking', '確認中')); S.call('update').then(function (v) { say(v ? T('Đang cài bản ' + v, 'Installing ' + v, v + 'をインストール中') : T('Đang dùng bản mới nhất', 'You’re up to date', '最新版です')); }, function (e) { var m = em(e); say(T('Chưa kiểm tra được: ' + m, 'Couldn’t check: ' + m, '確認できません: ' + m)); }); }
  });

  /* ---------- chuột, phím, kéo thả ---------- */
  function act(e) { var b = e.target.closest && e.target.closest('#dk [data-a],#dkBub [data-a],#dkSet .ver [data-a]'); if (!b || b.disabled) return; e.preventDefault(); var p = b.dataset.a.split(':'), f = A[p[0]]; if (f) f.apply(null, p.slice(1)); }
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return; var r = $('.res'); if (r && !r.contains(e.target) && !e.target.closest('[data-a=find]')) r.remove();
    if (e.target.closest('#dk a[target],#dk a[href^=tel],#dk a[href^=mailto]')) return; var c = e.target.closest('#dk .lk-list [data-conv],#dkBub .lk-list [data-conv]'); if (c) { st.conv = c.dataset.conv; if (c.closest('#dkBub')) { bub.list = false; return D.bubble(true); } return draw(); } act(e);
  });
  document.addEventListener('dblclick', function (e) { var h = e.target.closest && e.target.closest('#dk [data-new]'); if (!h) return; var m = Math.floor((e.clientY - h.getBoundingClientRect().top) / D.H * 2) / 2, f = function (x) { return D.p2(Math.floor(x)) + ':' + (x % 1 ? '30' : '00'); }; SH.meet.edit({ date: h.dataset.new, title: '', start: f(m), end: f(Math.min(23.5, m + 1)) }); });
  function combo(e) { return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code.replace(/^Key|^Digit/, '')].filter(Boolean).join('+'); }
  D.key = function (k) {
    if (k === 'popup') popup('open'); else if (k === 'tuck') popup('tuck'); else if (k === 'full') { if (S.popup) A.pfull(); } else if (k === 'top') { S.set({ top: !S.get().top }); draw(); }
    else if (S.popup) { if (k === 'note') A.newnote(); else window.DKP.open(k === 'find' ? 'con' : k); } else if (k === 'chat') { if (page !== 'chat') A.bub(); } else if (k === 'note') A.newnote(); else { go('con'); var q = $('#conQ'); if (q) q.focus(); }
  };
  function record(e) { // đặt phím tắt mới
    e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { st.rec = ''; return draw(); } if (/^(Control|Alt|Shift|Meta)$/.test(e.key)) return;
    var nm = combo(e), ks = S.get().keys;
    if (Object.keys(ks).some(function (x) { return x !== st.rec && ks[x] === nm; })) return SH.toast(T('Phím này đã dùng cho việc khác', 'These keys are already used', 'このキーは使用中です'));
    if (!e.ctrlKey && !e.altKey && !/^F\d+$/.test(e.code)) return SH.toast(e.shiftKey ? T('Shift ' + e.key + ' dùng để gõ chữ. Hãy thêm Ctrl hoặc Alt.', 'Shift ' + e.key + ' types a character. Add Ctrl or Alt.', 'Shift＋' + e.key + 'は文字入力に使います。CtrlかAltを加えてください') : T('Hãy thêm Ctrl hoặc Alt', 'Add Ctrl or Alt', 'CtrlかAltを加えてください'), 4000);
    ks[st.rec] = nm; st.rec = ''; S.set({ keys: ks }); draw();
  }
  document.addEventListener('keydown', function (e) {
    if (st.rec) return record(e);
    // Phím tắt đã đăng ký thì Windows xử lý trước; tới được đây là khi app khác giữ phím hoặc đang mở bằng trình duyệt
    if ((e.ctrlKey || e.altKey || /^F\d+$/.test(e.code)) && !e.repeat) { var nm = combo(e), ks = S.get().keys, hit = Object.keys(ks).filter(function (k) { return ks[k] === nm; })[0]; if (hit) { e.preventDefault(); return D.key(hit); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('#dk [role=button][data-a],#dk [role=checkbox][data-a]')) return act(e);
    if (e.key === 'Escape') { var o = [].slice.call(document.querySelectorAll('.sh-ov,.tr-ov,.sx-ov,.ct-qrov')).pop(), v = $('#ov'), g = $('#edOv'); if (o) (o.querySelector('[data-q=close]') || o).click(); else if (g) g.click(); else if (v && !v.hidden) v.click(); }
  }, true);
  ['dragover', 'dragleave', 'drop'].forEach(function (n) { document.addEventListener(n, function (e) { if (!e.dataTransfer || [].indexOf.call(e.dataTransfer.types, 'Files') < 0 || e.target.closest && (e.target.closest('.lk-th') || e.target.closest('.xq [data-ex]'))) return; e.preventDefault(); if (document.querySelector('.tr-ov,.sh-ov,.sx-ov,.sc-ov,.ad-ov,.pe') || $('#dlg') && !$('#dlg').hidden) return; var z = e.target.closest && e.target.closest('.nbd .nt,.bd .nt,[data-drop]'), w = z && (z.dataset.drop || 'memo:' + z.dataset.nid); document.querySelectorAll('#dk .over').forEach(function (x) { x.classList.remove('over'); }); if (n === 'dragover' && z) z.classList.add('over'); if (n === 'drop') dropped(w || '', [].slice.call(e.dataTransfer.files)); }); });
  document.addEventListener('paste', function (e) { var a = document.activeElement, f = [].slice.call(e.clipboardData.files); if (!f.length || document.querySelector('.vw')) return; var ed = $('#noteE,#pn'); if (ed && (!a || !/INPUT|TEXTAREA/.test(a.tagName) || ed.contains(a) && !e.clipboardData.getData('text/plain'))) { e.preventDefault(); return addMemo(st.note, f); } if (a && /INPUT|TEXTAREA/.test(a.tagName)) return; e.preventDefault(); dropped(st.conv && (page === 'chat' || bub.open) ? 'conv' : { doc: 'doc', files: 'files' }[page] || '', f); });

  /* ---------- theo dõi dữ liệu ---------- */
  // Mọi nơi lưu dữ liệu đều đi qua localStorage: nghe ở đây để màn đang xem luôn mới
  var put = Storage.prototype.setItem, WATCH = /^(calData|sh\.trips\.v1|salesHub\.settings|saleshub\.(contacts|notes|cal\.|desk$|link\.(peers|devs)$))/;
  Storage.prototype.setItem = function (k, v) { put.call(this, k, v); if (WATCH.test(k)) changed(); };
  window.addEventListener('storage', function (e) { if (WATCH.test(e.key || '')) { if (e.key === 'saleshub.desk' && S.popup) window.DKP.draw(); changed(); } });
  document.addEventListener('sh:blob', function (e) { if (/^note:/.test(e.detail || '') && $('#noteL')) { D.fillNotes(true); SH.notes.fill($('#noteE')); } });
  ['sh:chat', 'sh:link', 'sh:data', 'sh:paired', 'sh:gcal', 'sh:share'].forEach(function (n) { document.addEventListener(n, changed); }); document.addEventListener('sh:lang', function () { S.set({ lang: SH.lang() }); draw(); });
  function load(src, key) { return src.list().then(function (a) { st[key] = a; changed(); }, function () { }); }
document.addEventListener('sh:docs', function (e) { if (e.detail) st.doc = e.detail; Object.keys(D.pages).forEach(function (k) { delete D.pages[k]; }); load(SH.docs, 'docs'); }); document.addEventListener('sh:files', function () { clearTimeout(ft); ft = setTimeout(load, 200, SH.files, 'files'); }); var ft;
  window.addEventListener('hashchange', function () { if (!S.popup) go(location.hash.slice(1)); });
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (page === 'trip') draw(); else if (page === 'note') D.fillNotes(); else { D.fillCal(); D.placeSet(); } D.bubble(); }, 150); });
  setInterval(function () { document.querySelectorAll('#dk [data-tz]').forEach(function (e) { e.textContent = D.clockAt(e.dataset.tz); }); }, 5000);
  var day0 = today(); setInterval(function () { if (today() === day0) return; if (V.d === day0) V.d = today(); day0 = today(); changed(); }, 30000);

  /* ---------- nhắc giờ và báo tin nhắn: chỉ một cửa sổ lên tiếng ---------- */
  function remind() {
    var t = Date.now(), done = SH.jget('saleshub.desk.told', {}), n = 0;
    function at(k, ms, a, b) { if (!(ms <= t && t - ms < 5 * 60000) || done[k]) return; done[k] = t; n++; S.notify(a, b); }
    D.events().concat(K.items()).forEach(function (e) { if (e.start && e.alarm >= 0) at(e.id + e.date + e.start + e.alarm, new Date(e.date + 'T' + e.start).getTime() - e.alarm * 60000, e.title, D.dm(e.date) + ' ' + e.start + (e.loc ? ', ' + e.loc : '')); });
    D.notes().forEach(function (x) { if (x.at) at(x.id + x.at, new Date(x.at).getTime(), x.t || T('Ghi chú', 'Note', 'メモ'), (x.b || '').slice(0, 120)); });
    if (n) { Object.keys(done).forEach(function (k) { if (t - done[k] > 3 * 864e5) delete done[k]; }); localStorage.setItem('saleshub.desk.told', JSON.stringify(done)); }
  }
  function boss() {
    setInterval(remind, 20000); remind();
    document.addEventListener('sh:msg', function (e) { var m = e.detail; if (!m || SH.link.mine(m) || document.hasFocus() && (page === 'chat' || bub.open) && st.conv === m.p) return; var c = C.convs().filter(function (x) { return x.id === m.p; })[0]; S.notify(c ? c.name : 'MeishiDesk', m.f ? C.fname(m.f) + ', ' + C.what(m.f) : String(m.x).slice(0, 140), function () { st.conv = m.p; go('chat'); }); });
  }
  if (navigator.locks) navigator.locks.request('sh-desk-notify', function () { boss(); return new Promise(function () { }); }); else boss();

  // Lệnh từ khay hệ thống và phím tắt gửi tới cửa sổ lớn
  S.on('go', function (p) { if (S.popup) return; var x = String(p).split(':'); if (x[0] === 'trip' && x[1]) return A.trip(x[1]); if (x[0] === 'con' && x[1]) return openCon(x[1]); if (x[0] === 'newnote') return A.newnote(); if (x[0]) go(x[0]); });
  S.on('update', function (v) { st.up = String(v); if (page === 'set') draw(); });

  function em(e) { return String((e && e.message) || e || '?').slice(0, 140); }
  // Phần Windows (exe) tự cập nhật: lệnh cũ thiếu thì cũng cập nhật ngay, để các sửa lỗi cửa sổ tới được máy này
  function autoShell() {
    if (!S.native) return;
    S.call('info').then(function (i) { st.up = T('Windows ', 'Windows ', 'Windows ') + i.version; if (page === 'set') draw(); },
        function (e) {
          var m = em(e), v = window.__MD_SHELL;
          // Mọi bản Windows tới 1.0.7 đều bị chặn lệnh (kể cả lệnh tự cập nhật), nên phải cài 1.0.8 bằng tay một lần
          st.up = /ACL|not allowed/i.test(m) && (!v || v === '1.0.7') ? T('Bản Windows ' + (v || 'này') + ' có lỗi chặn nút. Cài 1.0.8 từ file zip', 'This Windows version' + (v ? ' (' + v + ')' : '') + ' blocks its own buttons. Install 1.0.8 from the zip', 'このWindows版' + (v ? '（' + v + '）' : '') + 'はボタンが使えない不具合があります。zipから1.0.8を入れてください')
            : T('Windows ' + (v || '') + ' báo lỗi: ' + m, 'Windows ' + (v || '') + ' error: ' + m, 'Windows ' + (v || '') + ' エラー: ' + m);
          if (page === 'set') draw();
        });
      setTimeout(function () { update(); }, 8000);
      function update() {
      var k = 'saleshub.desk.upd', last = Number(localStorage.getItem(k)) || 0;
      if (Date.now() - last < 6 * 36e5) return;
      localStorage.setItem(k, String(Date.now()));
      S.call('update').then(function (v) { if (v) SH.toast(T('Đang cập nhật MeishiDesk cho Windows lên ' + v + ', app sẽ tự mở lại', 'Updating MeishiDesk for Windows to ' + v + ', it will reopen by itself', 'MeishiDesk for Windowsを' + v + 'に更新中です。自動で再起動します'), 8000); }, function () { });
      }
  }
  D.start = function () { SH.show('calendar'); load(SH.docs, 'docs'); load(SH.files, 'files'); if (S.popup) S.set({ lang: SH.lang() }); if (S.popup) return; autoShell(); var h = S.hash.split(':')[0]; if (h === 'trip' || h === 'con') st[h] = S.hash.split(':')[1] || ''; page = P[h] && h !== 'pick' ? h : 'home'; history.replaceState(null, '', location.pathname + location.search + '#' + page); draw(); if (document.fonts) document.fonts.ready.then(changed); };
})();
