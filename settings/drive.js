// Sao lưu gói dữ liệu lên Google Drive của người dùng (quyền drive.file: app chỉ thấy file do chính app tạo).
// KHÔNG BAO GIỜ tự mở cửa sổ Google: hết phiên thì chỉ hiện chấm đỏ cạnh tiêu đề Lịch / Công tác.
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var STATE = 'saleshub.drive', PW = 'saleshub.drivePw', TOK = 'saleshub.tok';
  var NAME = 'SalesHub-backup.cardcal', API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  var EVERY = 3; // cứ 3 lần vào app mới quét thay đổi
  var busy = false, err = '';
  var changed = false; // dữ liệu vừa sửa sau lần lưu/quét gần nhất: ẩn chấm xanh lá cho tới lần quét sau
  var DATA = ['calData', 'sh.trips.v1', 'saleshub.contacts'];
  var setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    var diff = this === window.localStorage && DATA.indexOf(k) >= 0 && this.getItem(k) !== String(v);
    setItem.call(this, k, v);
    if (diff) { changed = true; setTimeout(paint, 0); }
  };

  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function st() { return jget(STATE, {}); }
  function set(o) { var s = st(); Object.keys(o).forEach(function (k) { s[k] = o[k]; }); localStorage.setItem(STATE, JSON.stringify(s)); emit(); }
  function emit() { paint(); document.dispatchEvent(new CustomEvent('sh:drive')); }
  function L(vi, en, ja) { var l = SH.lang ? SH.lang() : 'vi'; return l === 'en' ? en : l === 'ja' ? ja : vi; }
  function account() { return SH.account ? SH.account() : null; }
  function email() { var a = account(); return (a && a.email) || ''; }
  function token() { var t = jget(TOK, null); return t && t.exp > Date.now() + 60000 ? t.v : null; }
  function auto() { return st().auto !== false; }
  // Máy này đã từng lưu lên / khôi phục từ đúng file đó thì mới được ghi đè
  function linked(file) { var s = st(); return !!file && s.fileId === file.id && s.email === email(); }

  /* ---------- gói dữ liệu ---------- */
  function fileStore() {
    return new Promise(function (res) {
      try {
        var q = indexedDB.open('sh-trips', 1);
        q.onupgradeneeded = function () { q.result.createObjectStore('f'); };
        q.onsuccess = function () { q.result.close(); res(); }; q.onerror = function () { res(); };
      } catch (e) { res(); }
    });
  }
  function collect() {
    if (!SH.backup || !window.CardCalPkg) return Promise.reject(new Error('loading'));
    return fileStore().then(function () { return SH.backup.collect(); }).then(function (g) {
      var str = JSON.stringify(g.data) + Object.keys(g.files).sort().map(function (k) { var f = g.files[k]; return k + ':' + (f.d || f).length; }).join();
      var h = 5381; for (var i = 0; i < str.length; i++) h = (h * 33 ^ str.charCodeAt(i)) >>> 0;
      g.hash = h + ':' + str.length;
      var d = g.data;
      g.empty = !(d.contacts.length || d.leaves.length || d.events.length || d.trips.length || d.expenses.length);
      return g;
    });
  }

  /* ---------- Drive ---------- */
  function req(tok, url, opt) {
    opt = opt || {}; opt.headers = opt.headers || {}; opt.headers.Authorization = 'Bearer ' + tok;
    return fetch(url, opt).then(function (r) {
      if (!r.ok) { if (r.status === 401) localStorage.removeItem(TOK); var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r;
    });
  }
  function find(tok) {
    var q = encodeURIComponent("name='" + NAME + "' and trashed=false");
    return req(tok, API + '?q=' + q + '&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id,modifiedTime,size)')
      .then(function (r) { return r.json(); }).then(function (j) { return (j.files || [])[0] || null; });
  }
  function upload(tok, id, text) {
    var meta = id ? {} : { name: NAME, mimeType: 'application/json' };
    return req(tok, UP + (id ? '/' + encodeURIComponent(id) : '') + '?uploadType=resumable&fields=id', { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(meta) })
      .then(function (r) { return req(tok, r.headers.get('Location'), { method: 'PUT', body: new Blob([text], { type: 'application/json' }) }); })
      .then(function (r) { return r.json(); });
  }

  // Lưu nếu có thay đổi. Chỉ chạy khi phiên còn hạn.
  function save(force) {
    var tok = token();
    if (busy || !account() || !tok) return Promise.resolve();
    busy = true; err = ''; emit();
    return collect().then(function (g) {
      changed = false;
      return find(tok).then(function (file) {
        if (file && !linked(file)) { set({ blocked: true, dirty: false }); return; }
        if (!file && g.empty) { set({ blocked: false, dirty: false }); return; }
        if (file && !force && st().hash === g.hash) { set({ blocked: false, dirty: false }); return; }
        return CardCalPkg.pack(g.data, g.files, localStorage.getItem(PW) || null)
          .then(function (text) { return upload(tok, file && file.id, text); })
          .then(function (j) { set({ fileId: j.id, email: email(), hash: g.hash, at: Date.now(), dirty: false, blocked: false }); });
      });
    }).catch(function (e) { err = e.status ? String(e.status) : 'net'; }).then(function () { busy = false; emit(); });
  }

  // Quét thay đổi (chỉ đọc dữ liệu trong máy, không cần Google)
  function scan() {
    if (!account() || !auto()) return Promise.resolve();
    if (token()) return save();
    if (st().blocked) return Promise.resolve();
    return collect().then(function (g) { changed = false; set({ dirty: !g.empty && g.hash !== st().hash }); }, function () { });
  }
  function opened() {
    var n = (Number(st().opens) || 0) + 1; set({ opens: n });
    if (n % EVERY === 0 || !st().at) scan();
  }

  // Chạm vào chấm đỏ / dòng Tạm dừng: đây là thao tác chủ động nên được mở Google một lần
  function resume() {
    if (!SH.signIn) return Promise.reject(new Error('loading'));
    var go = token() ? Promise.resolve() : SH.signIn(false);
    return go.then(function () { if (SH.sync) SH.sync.tick(); return save(); }, function (e) { emit(); throw e; });
  }

  function status() {
    var s = st();
    return { signed: !!account(), auto: auto(), at: s.at || 0, busy: busy, err: err, blocked: !!s.blocked, dirty: !!s.dirty, live: !!token(), pw: !!localStorage.getItem(PW) };
  }

  /* ---------- khôi phục ---------- */
  function sheet(html) {
    var o = document.createElement('div'); o.className = 'sx-ov'; o.innerHTML = '<div class="sx-sheet">' + html + '</div>';
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('[data-close]')) o.remove(); });
    document.body.appendChild(o); return o;
  }
  function when(iso) { var d = new Date(iso); function z(n) { return (n < 10 ? '0' : '') + n; } return SalesHub.dm(d) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function toast(m) { if (SH.toast) SH.toast(m); }
  // quiet = true: chỉ hiện khi máy này chưa từng liên kết và Drive có bản lưu
  function offer(quiet) {
    var run = token() ? Promise.resolve(token()) : SH.signIn(false);
    return run.then(function (tok) {
      return find(tok).then(function (file) {
        if (!file) { if (!quiet) toast(L('Chưa có bản lưu trên Drive', 'No backup on Drive yet', 'ドライブにバックアップがありません')); return save(); }
        if (quiet && linked(file)) return save();
        if (quiet) set({ blocked: true });
        var o = sheet('<h3>' + L('Tìm thấy bản lưu trên Drive', 'Backup found on Drive', 'ドライブにバックアップがあります') + '</h3><p class="sx-note">' + when(file.modifiedTime) + ' · ' + (file.size / 1048576).toFixed(1) + ' MB<br>' +
          L('Khôi phục sẽ thay toàn bộ dữ liệu trên máy này.', 'Restoring replaces all data on this device.', '復元するとこの端末のデータは置き換わります。') + '</p>' +
          '<input class="sx-inp" type="password" autocomplete="off" placeholder="' + L('Mật khẩu của gói', 'File password', 'ファイルのパスワード') + '" hidden>' +
          '<button class="sx-btn btn3d" data-x="ok">' + L('Khôi phục ngay', 'Restore now', '今すぐ復元') + '</button><button class="sx-btn btn3d ghost" data-close>' + L('Để sau', 'Later', 'あとで') + '</button><div class="sx-msg"></div>');
        var ok = o.querySelector('[data-x=ok]'), pw = o.querySelector('input'), msg = o.querySelector('.sx-msg'), text = null;
        ok.onclick = function () {
          ok.disabled = true; msg.textContent = L('Đang tải…', 'Downloading…', 'ダウンロード中…');
          (text ? Promise.resolve(text) : req(tok, API + '/' + encodeURIComponent(file.id) + '?alt=media').then(function (r) { return r.text(); })).then(function (t) {
            text = t; var env = JSON.parse(t);
            if (env.encrypted && !pw.value) { pw.hidden = false; ok.disabled = false; msg.textContent = L('Nhập mật khẩu rồi bấm lại', 'Enter the password and tap again', 'パスワードを入力してください'); return; }
            return CardCalPkg.unpack(t, env.encrypted ? pw.value : null).then(function (pkg) {
              return fileStore().then(function () { return SH.backup.restore(pkg); }).then(function () {
                if (env.encrypted) localStorage.setItem(PW, pw.value);
                set({ fileId: file.id, email: email(), at: Date.parse(file.modifiedTime), hash: '', blocked: false, dirty: false });
                sessionStorage.setItem('saleshub.restored', '1'); setTimeout(function () { location.reload(); }, 800);
              });
            });
          }).catch(function (e) { ok.disabled = false; msg.textContent = e.message; });
        };
      });
    }).catch(function (e) { if (!quiet) toast(L('Chưa làm được: ', 'Failed: ', '失敗しました：') + e.message); });
  }

  /* ---------- chấm nhắc cạnh tiêu đề Lịch / Công tác (nền đầu trang màu đỏ nên chấm màu trắng) ---------- */
  function paint() {
    var dot = document.getElementById('syncDot'); if (!dot) return;
    var v = document.body.dataset.view, s = st();
    var wait = !!s.dirty && (!token() || busy), done = !s.dirty && !s.blocked && !!s.at && !changed;
    dot.hidden = !((v === 'calendar' || v === 'trips') && account() && auto() && (wait || done));
    dot.className = wait ? '' : 'ok';
    dot.setAttribute('aria-label', wait ? L('Chưa sao lưu, chạm để lưu', 'Not backed up, tap to back up', '未バックアップ、タップしてバックアップ') : L('Đã sao lưu', 'Backed up', 'バックアップ済み'));
  }
  function mount() {
    var t = document.getElementById('title'); if (!t) return;
    var css = document.createElement('style');
    // vùng chạm 44px: nút trắng hình đám mây (chưa lưu) / dấu tích xanh lá (đã lưu), cạnh chữ tiêu đề
    css.textContent = '#syncDot{position:absolute;width:44px;height:44px;margin:0 0 0 14px;padding:0;border:0;background:none;z-index:3;cursor:pointer}#syncDot[hidden]{display:none}#syncDot::after{content:"";position:absolute;left:9px;top:9px;width:26px;height:26px;border-radius:50%;background:#fff url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27%23C4161C%27%20stroke-width%3D%272.6%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M7%2018a4.5%204.5%200%200%201-.6-9%206%206%200%200%201%2011.5%201.5A3.8%203.8%200%200%201%2017.5%2018%27%2F%3E%3Cpath%20d%3D%27M12%2020v-8M9%2014.5l3-3%203%203%27%2F%3E%3C%2Fsvg%3E") center/19px no-repeat;box-shadow:0 1px 6px rgba(0,0,0,.35)}#syncDot.ok::after{left:12px;top:12px;width:20px;height:20px;background:#16A34A url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27%23fff%27%20stroke-width%3D%273.6%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M6%2012.5l4%204%208-9%27%2F%3E%3C%2Fsvg%3E") center/14px no-repeat;box-shadow:0 0 0 2px #fff,0 1px 6px rgba(0,0,0,.35)}';
    document.head.appendChild(css);
    var b = document.createElement('button'); b.id = 'syncDot'; b.hidden = true;
    t.parentNode.appendChild(b);
    t.parentNode.style.position = 'relative';
    function place() {
      paint(); if (b.hidden) return;
      var r = document.createRange(); r.selectNodeContents(t);
      var tr = r.getBoundingClientRect(), pr = t.parentNode.getBoundingClientRect();
      b.style.left = (tr.right - pr.left + 5 - 22) + 'px'; b.style.top = (tr.top - pr.top + 10 - 22) + 'px';
    }
    b.addEventListener('click', function () {
      // chấm xanh lá: chỉ báo giờ lưu, không mở Google
      if (b.className === 'ok') { toast(L('Đã sao lưu lúc ', 'Backed up at ', 'バックアップ完了 ') + when(st().at)); return; }
      resume().then(place, function (e) { toast(L('Đăng nhập chưa xong: ', 'Sign-in failed: ', 'ログインできません：') + e.message); }); });
    new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
    new MutationObserver(place).observe(t, { childList: true, characterData: true, subtree: true });
    document.addEventListener('sh:drive', function () { setTimeout(place, 0); });
    document.addEventListener('sh:rotate', place);
    window.addEventListener('resize', place);
    place();
  }

  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 60000) opened();
  });
  setInterval(function () { if (token() && st().dirty && auto()) save(); paint(); }, 20000);
  setTimeout(function () { mount(); opened(); }, 1800);

  SH.drive = {
    status: status, save: save, scan: scan, resume: resume, offer: offer,
    setAuto: function (on) { set({ auto: !!on, dirty: false }); if (on) scan(); },
    setPassword: function (v) { if (v) localStorage.setItem(PW, v); else localStorage.removeItem(PW); set({ hash: '' }); if (token()) save(true); else set({ dirty: true }); }
  };
})();
