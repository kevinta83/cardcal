/* MeishiDesk — khóa Gemini theo tài khoản Google, không có bước dán khóa.
 * Đăng nhập Google một lần: đã có khóa trong Drive của người dùng thì lấy về; chưa có thì tạo project MeishiDesk và khóa chỉ dùng cho Gemini.
 * Quyền Google Cloud được xin cùng lúc đăng nhập (khi máy chưa có khóa); token đó chỉ nằm trong bộ nhớ (js/core.js).
 * Không ghi khóa hay token ra log. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var KEY = 'saleshub.geminiKey', MINE = 'saleshub.geminiKeyNew', BAD = 'saleshub.geminiBad', NAME = 'MeishiDesk-AI.json';
  var DRIVE = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  var CRM = 'https://cloudresourcemanager.googleapis.com/v3/', SU = 'https://serviceusage.googleapis.com/v1/', AK = 'https://apikeys.googleapis.com/v2/', GEM = 'generativelanguage.googleapis.com';
  var STEP = 2000, running = null;
  function T(vi, en, ja) { return SH.t('', vi, en, ja); }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function api(tok, url, body, method) {
    return fetch(url, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ Authorization: 'Bearer ' + tok }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = {}; try { j = JSON.parse(t); } catch (e) { }
          if (r.ok) return j;
          var g = j.error || {}, e = new Error(g.message || 'HTTP ' + r.status); e.status = r.status;
          e.why = /terms of service/i.test(e.message) ? 'tos' : /has not been used in project|SERVICE_DISABLED/i.test(t) ? 'setup' : r.status === 403 ? 'denied' : 'google'; throw e;
        });
      });
  }

  /* ---------- bản giữ trong Drive ---------- */
  function find(tok) { return api(tok, DRIVE + '?q=' + encodeURIComponent("name='" + NAME + "' and trashed=false") + '&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id)').then(function (j) { return (j.files || [])[0] || null; }); }
  function put(tok, id) {
    var write = function (fid) { return api(tok, UP + '/' + encodeURIComponent(fid) + '?uploadType=media', { gemini: localStorage.getItem(KEY) }, 'PATCH'); };
    return (id ? Promise.resolve(id) : api(tok, DRIVE + '?fields=id', { name: NAME, mimeType: 'application/json' }).then(function (j) { return j.id; })).then(write).then(function () { localStorage.removeItem(MINE); });
  }
  function mine() { return localStorage.getItem(BAD) ? '' : localStorage.getItem(KEY) || ''; } // khóa đang dùng được
  function sync(tok) {
    if (running) return running;
    return (running = find(tok).then(function (f) {
      if (mine()) return !f || localStorage.getItem(MINE) ? put(tok, f && f.id) : null;
      if (!f) return null;
      return api(tok, DRIVE + '/' + encodeURIComponent(f.id) + '?alt=media').then(function (j) { if (j.gemini && !mine() && !(localStorage.getItem(BAD) && j.gemini === localStorage.getItem(KEY))) store(j.gemini); });
    }).then(function () { running = null; }, function (e) { running = null; throw e; }));
  }
  function store(k) { localStorage.setItem(KEY, k); localStorage.removeItem(BAD); localStorage.removeItem('saleshub.geminiModel'); }

  /* ---------- tự tạo khóa ---------- */
  function done(tok, root, op) { // chờ thao tác của Google chạy xong
    var n = 0;
    function look(o) {
      if (o.error) { var e = new Error(o.error.message || 'operation'); e.why = /terms of service/i.test(e.message) ? 'tos' : 'google'; throw e; }
      if (o.done) return o.response || {};
      if (++n > 45) { var t = new Error('timeout'); t.why = 'slow'; throw t; }
      return wait(STEP).then(function () { return api(tok, root + o.name); }).then(look);
    }
    return Promise.resolve(op).then(look);
  }
  function works(key, n) { // khóa mới có thể mất một lúc mới dùng được
    return fetch('https://' + GEM + '/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': key } }).then(function (r) { return r.ok; }, function () { return false; }).then(function (ok) {
      if (ok) return key;
      if (n <= 0) { var e = new Error('key'); e.why = 'slow'; throw e; }
      return wait(STEP).then(function () { return works(key, n - 1); });
    });
  }
  function make(tok) {
    var pid;
    // Lần trước đã tạo project MeishiDesk thì dùng lại, không tạo thêm
    return api(tok, CRM + 'projects:search?query=' + encodeURIComponent('id:meishidesk-*')).then(function (j) {
      var p = (j.projects || []).filter(function (x) { return x.state === 'ACTIVE' && /^meishidesk-/.test(x.projectId); })[0];
      if (p) { pid = p.projectId; return; }
      pid = 'meishidesk-' + Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(5)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return api(tok, CRM + 'projects', { projectId: pid, displayName: 'MeishiDesk' }).then(function (o) { return done(tok, CRM, o); });
    }).then(function () { return api(tok, SU + 'projects/' + pid + '/services/' + GEM + ':enable', {}); }).then(function (o) { return done(tok, SU, o); })
      .then(function () { return api(tok, AK + 'projects/' + pid + '/locations/global/keys'); })
      .then(function (j) {
        var k = (j.keys || []).filter(function (x) { return x.displayName === 'MeishiDesk'; })[0];
        return k || api(tok, AK + 'projects/' + pid + '/locations/global/keys', { displayName: 'MeishiDesk', restrictions: { apiTargets: [{ service: GEM }] } }).then(function (o) { return done(tok, AK, o); });
      }).then(function (k) { return api(tok, AK + k.name + '/keyString'); }).then(function (j) { return works(j.keyString, 45); });
  }
  function why(e) {
    var m = {
      tos: T('Tài khoản này chưa từng đồng ý điều khoản Google Cloud. Mở Google Cloud, đồng ý điều khoản rồi bấm Thử lại.', 'This account hasn’t accepted the Google Cloud terms yet. Open Google Cloud, accept the terms, then tap Try again.', 'このアカウントはGoogle Cloudの規約に未同意です。Google Cloudを開いて規約に同意し、「再試行」をタップしてください。'),
      setup: T('App chưa được bật quyền tạo khóa trên Google Cloud.', 'Key creation isn’t enabled for the app on Google Cloud yet.', 'アプリのキー作成機能がGoogle Cloudで有効になっていません。'),
      denied: T('Tài khoản này không được phép tạo khóa (thường do công ty chặn). Hãy dùng Gmail cá nhân.', 'This account isn’t allowed to create keys, often a company rule. Try a personal Gmail.', 'このアカウントではキーを作成できません（会社の制限など）。個人のGmailをお試しください。'),
      slow: T('Google xử lý lâu hơn bình thường. Thử lại sau ít phút.', 'Google is taking longer than usual. Try again in a few minutes.', '処理に時間がかかっています。数分後にお試しください。')
    };
    return m[e.why] || T('Chưa tạo được khóa: ', 'Couldn’t create the key: ', 'キーを作成できません：') + e.message;
  }
  /* ---------- bước "Bật AI" nối tiếp đăng nhập ---------- */
  var box = null, busy = false;
  function sheet(html) {
    if (!box) {
      box = document.createElement('div'); box.className = 'sx-ov';
      box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('[data-close]')) { box.remove(); box = null; } });
    }
    if (!box.isConnected) document.body.appendChild(box);
    box.innerHTML = '<div class="sx-sheet"><h3>' + T('Bật AI cho MeishiDesk', 'Turning on AI', 'AIを有効にしています') + '</h3>' + html + '</div>';
    return box;
  }
  function close() { if (box) { box.remove(); box = null; } }
  function later() { return '<button class="sx-btn btn3d ghost" data-close>' + T('Để sau', 'Later', 'あとで') + '</button>'; }
  function fail(msg, again, label, terms) {
    sheet('<div class="sx-msg sx-amsg" role="status"></div>' + (terms ? '<a class="sx-btn btn3d ghost sx-open" href="https://console.cloud.google.com/" target="_blank" rel="noopener">' + T('Mở Google Cloud', 'Open Google Cloud', 'Google Cloudを開く') + ' ↗</a>' : '') + '<button class="sx-btn btn3d sx-auto">' + label + '</button>' + later());
    box.querySelector('.sx-amsg').textContent = msg;
    box.querySelector('.sx-auto').onclick = again;
  }
  function create(tok) {
    if (busy) return; busy = true;
    sheet('<div class="sx-msg sx-amsg" role="status">' + T('Đang tạo khóa Gemini, khoảng một phút…', 'Creating your Gemini key, about a minute…', 'Geminiキーを作成中です（約1分）…') + '</div>');
    return make(tok).then(function (k) {
      busy = false; localStorage.setItem(MINE, '1'); store(k); close();
      SH.toast(T('AI đã sẵn sàng', 'AI is ready', 'AIの準備ができました'));
      sync(tok).catch(function () { });
    }, function (e) {
      busy = false;
      fail(why(e), function () { create(tok); }, T('Thử lại', 'Try again', '再試行'), e.why === 'tos');
    });
  }
  // Người dùng bỏ chọn quyền Google Cloud: xin lại, phải gọi thẳng từ một lần chạm
  function allow() {
    fail(T('Chưa được cấp quyền tạo khóa nên AI chưa bật.', 'AI is off because key creation wasn’t allowed.', 'キー作成が許可されていないため、AIは無効です。'),
      function () { SH.cloudToken().then(create, function () { }); }, T('Cho phép', 'Allow', '許可する'));
  }
  document.addEventListener('sh:signin', function (e) {
    var d = e.detail;
    sync(d.token).then(function () {
      if (mine()) return;
      if (d.cloud) create(d.token); else if (d.first) allow();
    }, function () { }); // không đọc được Drive thì thôi, tránh tạo khóa thừa
  });
  SH.aiKey = { sync: sync, _step: function (ms) { STEP = ms; } };
})();
