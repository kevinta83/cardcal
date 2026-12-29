/* MeishiDesk — khóa Gemini theo tài khoản Google.
 * 1) Đã có khóa: giữ một bản trong Drive của chính người dùng (drive.file), máy mới đăng nhập Google là có ngay.
 * 2) Chưa có: người dùng bấm một nút, app xin quyền Google Cloud đúng một lần rồi tạo project MeishiDesk và khóa chỉ dùng cho Gemini.
 *    Quyền này rộng nên token chỉ nằm trong bộ nhớ, dùng xong là bỏ, không bao giờ lưu xuống máy.
 * Không ghi khóa hay token ra log. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var KEY = 'saleshub.geminiKey', MINE = 'saleshub.geminiKeyNew', ASKED = 'saleshub.aiKeyAsked', NAME = 'MeishiDesk-AI.json';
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
  // null = máy này chưa từng có khóa thì lấy về; '' = người dùng đã tự xóa thì tôn trọng, không lấy lại
  function sync(tok) {
    if (running) return running;
    var before = localStorage.getItem(KEY);
    return (running = find(tok).then(function (f) {
      if (before) return !f || localStorage.getItem(MINE) ? put(tok, f && f.id) : null;
      if (!f) return null;
      if (before === '') return localStorage.getItem(MINE) ? api(tok, DRIVE + '/' + encodeURIComponent(f.id), null, 'DELETE').then(function () { localStorage.removeItem(MINE); }) : null;
      return api(tok, DRIVE + '/' + encodeURIComponent(f.id) + '?alt=media').then(function (j) { if (j.gemini && localStorage.getItem(KEY) === null) store(j.gemini); });
    }).then(function () { running = null; }, function (e) { running = null; throw e; }));
  }
  function store(k) { localStorage.setItem(KEY, k); localStorage.removeItem('saleshub.geminiModel'); document.dispatchEvent(new CustomEvent('sh:aikey')); }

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
      tos: T('Tài khoản này chưa từng đồng ý điều khoản Google Cloud. Hãy lấy khóa một lần theo hướng dẫn trong Cài đặt, mục Tích hợp AI.', 'This account hasn’t accepted the Google Cloud terms yet. Get the key once with the steps in Settings, AI setup.', 'このアカウントはGoogle Cloudの規約に未同意です。設定の「AI連携」の手順で一度だけキーを取得してください。'),
      setup: T('App chưa được bật quyền tạo khóa trên Google Cloud.', 'Key creation isn’t enabled for the app on Google Cloud yet.', 'アプリのキー作成機能がGoogle Cloudで有効になっていません。'),
      denied: T('Tài khoản này không được phép tạo khóa (thường do công ty chặn). Hãy dùng Gmail cá nhân.', 'This account isn’t allowed to create keys, often a company rule. Try a personal Gmail.', 'このアカウントではキーを作成できません（会社の制限など）。個人のGmailをお試しください。'),
      slow: T('Google xử lý lâu hơn bình thường. Thử lại sau ít phút.', 'Google is taking longer than usual. Try again in a few minutes.', '処理に時間がかかっています。数分後にお試しください。')
    };
    return m[e.why] || T('Chưa tạo được khóa: ', 'Couldn’t create the key: ', 'キーを作成できません：') + e.message;
  }
  // Phải gọi thẳng từ một lần chạm, nếu không trình duyệt chặn cửa sổ Google
  function auto(onStep) {
    return SH.cloudToken().then(function (tok) { onStep(); return make(tok); }).then(function (k) {
      localStorage.setItem(MINE, '1'); store(k);
      var t = SH.jget('saleshub.tok', null); if (t && t.exp > Date.now() + 60000) sync(t.v).catch(function () { });
    });
  }
  function button() { return '<button class="sx-btn btn3d sx-auto">' + T('Tạo khóa tự động', 'Create key automatically', 'キーを自動作成') + '</button><div class="sx-msg sx-amsg" role="status"></div>'; }
  function wire(o, ok) {
    var b = o.querySelector('.sx-auto'), m = o.querySelector('.sx-amsg'); if (!b) return;
    b.onclick = function () {
      b.disabled = true; m.textContent = '';
      auto(function () { m.textContent = T('Đang tạo khóa, khoảng một phút…', 'Creating your key, about a minute…', 'キーを作成中です（約1分）…'); }).then(function () {
        SH.toast(T('Đã có khóa Gemini', 'Gemini key is ready', 'Geminiキーを設定しました')); o.remove(); if (ok) ok();
      }, function (e) { b.disabled = false; m.textContent = why(e); });
    };
  }
  // Ngay sau khi đăng nhập: Drive không có khóa thì mời tạo, mỗi máy chỉ mời một lần
  function offer() {
    if (localStorage.getItem(KEY) !== null || localStorage.getItem(ASKED)) return;
    if (document.querySelector('.sx-ov,.sh-ov')) { setTimeout(offer, 1500); return; } // đang có bảng khác (khôi phục bản sao lưu) thì đợi
    localStorage.setItem(ASKED, '1');
    var o = document.createElement('div'); o.className = 'sx-ov';
    o.innerHTML = '<div class="sx-sheet"><h3>' + T('Bật AI cho MeishiDesk', 'Turn on AI for MeishiDesk', 'MeishiDeskのAIを有効にする') + '</h3>' + button() + '<button class="sx-btn btn3d ghost" data-close>' + T('Để sau', 'Later', 'あとで') + '</button></div>';
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('[data-close]')) o.remove(); });
    document.body.appendChild(o); wire(o);
  }
  document.addEventListener('sh:signin', function (e) {
    sync(e.detail.token).then(function () { if (e.detail.first) offer(); }, function () { }); // không đọc được Drive thì không mời, tránh tạo khóa thừa
  });
  SH.aiKey = { sync: sync, button: button, wire: wire, saved: function () { localStorage.setItem(MINE, '1'); var t = SH.jget('saleshub.tok', null); if (t && t.exp > Date.now() + 60000) sync(t.v).catch(function () { }); }, _step: function (ms) { STEP = ms; } };
})();
