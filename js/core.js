/* MeishiDesk — phần dùng chung cho mọi tab: thông báo nhỏ, bảng trượt, ngôn ngữ,
 * đăng nhập Google (token), gọi Gemini, Google Calendar, sao lưu/khôi phục toàn bộ dữ liệu.
 * Không chứa khóa hay dữ liệu cá nhân. Khóa Gemini và token chỉ nằm trên máy người dùng. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var CLIENT_ID = '1018332426359-c38vsknch0hc3ps224uf0c4rfhe30kl7.apps.googleusercontent.com';
  var SCOPES = 'openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.events';
  var K = { key: 'saleshub.geminiKey', acct: 'saleshub.account', tok: 'saleshub.tok', lang: 'saleshub.lang', model: 'saleshub.geminiModel' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function jset(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  SH.esc = esc; SH.jget = jget; SH.jset = jset;

  /* ---------- thông báo nhỏ + bảng trượt từ dưới lên ---------- */
  // Thẻ thông báo nền xanh đêm: biểu tượng, tiêu đề, dòng phụ (phần sau dấu ":"), vạch đếm thời gian
  var TOAST_BAD = /^(chưa|không|mất|lỗi)|chưa .*được|không (mở|đọc|lưu|sao|được)|thất bại|hết chỗ|tối đa|lần nữa|^chọn (ngày|loại chi phí)|^duyệt xong|couldn|can[’']t|cannot|fail|error|not found|is gone|again|ません|できない|失敗|まで|選んでください|確認してください/i;
  // Chỗ hiện thông báo: ngay dưới vùng đỏ trên đầu app (Kevin 27/12, phương án 1).
  // Vùng đỏ bị che (màn quét, bảng trượt...) hoặc không có thì sát dưới tai thỏ.
  var satProbe;
  SH.toastTop = function () {
    if (document.body.classList.contains('dk')) return 0; // bản máy tính giữ ở dưới
    if (!satProbe) { satProbe = document.createElement('div'); satProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none'; document.body.appendChild(satProbe); }
    var top = satProbe.offsetHeight + 12, h = document.querySelector('.app > .hero');
    if (h) {
      var r = h.getBoundingClientRect();
      if (r.height > 20 && r.bottom > 0 && r.bottom < innerHeight / 2) {
        var at = document.elementFromPoint(r.left + r.width / 2, r.bottom - 6);
        if (at && h.contains(at)) top = Math.round(r.bottom) + 10;
      }
    }
    return top;
  };
  SH.toast = function (m, ms, bad) {
    m = String(m == null ? '' : m); ms = ms || 2800;
    if (bad == null) bad = TOAST_BAD.test(m);
    var cut = m.match(/^(.{2,60}?)(?::\s+|：)(.+)$/), title = cut ? cut[1] : m, sub = cut ? cut[2] : '';
    var t = document.createElement('div'); t.className = 'sh-toast' + (bad ? ' bad' : ''); t.setAttribute('role', bad ? 'alert' : 'status');
    t.innerHTML = '<i><svg viewBox="0 0 24 24"><path d="' + (bad ? 'M12 6v8M12 18h.01' : 'M5 12.5l4.5 4.5L19 7.5') + '"/></svg></i><div><b></b><small></small></div><u></u>';
    t.querySelector('b').textContent = title;
    if (sub) t.querySelector('small').textContent = sub; else t.querySelector('small').remove();
    t.querySelector('u').style.animationDuration = ms + 'ms';
    document.querySelectorAll('.sh-toast').forEach(function (n) { n.remove(); });
    var tp = SH.toastTop(); if (tp) { t.style.top = tp + 'px'; t.classList.add('top'); }
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms);
  };
  SH.sheet = function (html, opts) {
    var o = document.createElement('div'); o.className = 'sh-ov';
    o.innerHTML = '<div class="sh-sheet' + (opts && opts.full ? ' full' : '') + '"><div class="sh-grab"></div>' + html + '</div>';
    function close() { o.remove(); if (opts && opts.onClose) opts.onClose(); }
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(o);
    var s = o.querySelector('.sh-sheet'); s.close = close; return s;
  };

  /* ---------- vuốt từ mép trái để quay lại ----------
   * Một bộ xử lý duy nhất cho cả app. Màn đang mở trượt theo ngón tay; thả ra khi đã kéo quá 1/3 màn
   * hoặc hất nhanh thì quay lại, nếu không thì trượt về chỗ cũ.
   * Màn không phải lớp phủ (chi tiết công tác, trang con Cài đặt) đăng ký bằng SH.backPage(fn). */
  var backPages = [];
  SH.backPage = function (fn) { backPages.push(fn); };
  // [lớp phủ, phần được kéo, nút quay lại (thử lần lượt)]
  var LAYERS = [
    ['.ad-ov', null, ['[data-a=close]']],
    ['.sh-ov', '.sh-sheet', null], ['.tr-ov', '.tr-sh', null], ['.sx-ov', '.sx-sheet', null], ['.ct-qrov', '.ct-qrsheet', null],
    ['.sc-ov', null, ['.dc-ft-back', '.dc-back', '[data-a="back"]', '.sc-x']],
    ['.pe-new', null, ['[data-x="back"]']], ['.pe', null, ['.pe-split [data-q="no"]', '[data-a="close"]']],
    ['.vw', null, ['[data-v="x"]']], ['.xv-full', null, ['button']],
    ['.sc-lightbox', null, ['.sc-prev-x']], ['.mt-wh', '.mt-whbox', ['[data-no]']]
  ];
  function backTarget() {
    if (document.querySelector('.sx-lock')) return null; // đang hỏi PIN: không cho vuốt điều khiển màn bên dưới
    var best = null, bz = -1;
    Array.prototype.forEach.call(document.body.children, function (n) {
      if (!n.classList) return;
      for (var i = 0; i < LAYERS.length; i++) if (n.matches(LAYERS[i][0])) {
        var z = +getComputedStyle(n).zIndex || 0;
        if (z >= bz && n.offsetHeight) { bz = z; best = { layer: n, def: LAYERS[i] }; }
        break;
      }
    });
    if (best) {
      var layer = best.layer, part = best.def[1], btns = best.def[2];
      return {
        el: (part && layer.querySelector(part)) || layer,
        dim: part ? layer : null,
        back: function () {
          if (btns) { for (var i = 0; i < btns.length; i++) { var b = layer.querySelector(btns[i]); if (b) { b.click(); return; } } return; }
          var sh = layer.querySelector('.sh-sheet'); if (sh && sh.close) sh.close(); else layer.click(); // bảng đáy: chạm ra ngoài = đóng
        }
      };
    }
    for (var k = 0; k < backPages.length; k++) { var t = backPages[k](); if (t) return t; }
    return null;
  }
  var drag = null;
  function paint(d, x, ms) {
    var tr = ms ? 'transform ' + ms + 'ms cubic-bezier(.2,.8,.3,1)' : 'none';
    d.t.el.style.transition = tr; d.t.el.style.transform = x ? 'translate3d(' + x + 'px,0,0)' : (ms ? 'translate3d(0,0,0)' : '');
    if (d.t.dim) { d.t.dim.style.transition = ms ? 'background-color ' + ms + 'ms' : 'none'; d.t.dim.style.backgroundColor = 'rgba(20,8,8,' + (0.45 * Math.max(0, 1 - x / d.w)).toFixed(3) + ')'; }
  }
  function clean(d) {
    d.t.el.style.transition = ''; d.t.el.style.transform = ''; d.t.el.style.boxShadow = '';
    if (d.t.dim) { d.t.dim.style.transition = ''; d.t.dim.style.backgroundColor = ''; }
  }
  function finish(d, go) {
    d.done = true;
    paint(d, go ? d.w : 0, go ? 180 : 200);
    setTimeout(function () { if (go) d.t.back(); clean(d); drag = null; }, go ? 180 : 200);
  }
  window.addEventListener('touchstart', function (e) {
    if (drag && drag.done) return;
    if (drag) { if (drag.on) finish(drag, false); else drag = null; return; }
    var p = e.touches[0];
    if (e.touches.length !== 1 || p.clientX > 28) return;
    // đang viết tay, ký tên, kéo góc ảnh: nét vẽ sát mép không được hiểu là quay lại
    if (e.target.closest && e.target.closest('.ne.pen,.pe-pad,.pe-photo,.sc-h,input[type=range]')) return;
    var t = backTarget(); if (!t) return;
    drag = { t: t, x: p.clientX, y: p.clientY, dx: 0, on: false, v: 0, at: e.timeStamp, w: innerWidth };
  }, { capture: true, passive: true });
  window.addEventListener('touchmove', function (e) {
    var d = drag; if (!d || d.done) return;
    var p = e.touches[0], dx = p.clientX - d.x, dy = p.clientY - d.y;
    if (!d.on) {
      // Chặn cuộn ngay từ nhịp đầu nếu đang đi ngang, nếu không iOS giành mất cử chỉ
      if (dx > 0 && dx >= Math.abs(dy) && e.cancelable) e.preventDefault();
      if (Math.abs(dy) > 10 && Math.abs(dy) > dx) { drag = null; return; }
      if (dx < 8) return;
      d.on = true; d.t.el.style.animation = 'none'; d.t.el.style.boxShadow = '-12px 0 30px rgba(0,0,0,.22)';
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    var x = Math.max(0, dx), dt = e.timeStamp - d.at;
    if (dt > 0) d.v = (x - d.dx) / dt;
    d.dx = x; d.at = e.timeStamp;
    paint(d, x, 0);
  }, { capture: true, passive: false });
  function release(e, cancel) {
    var d = drag; if (!d || d.done) return;
    if (!d.on) { drag = null; return; }
    e.stopPropagation(); if (!cancel && e.cancelable) e.preventDefault();
    var quick = d.v > 0.35 && d.dx > 30 && e.timeStamp - d.at < 90;
    var turnedBack = d.v < -0.2;
    finish(d, !cancel && !turnedBack && (quick || d.dx > Math.min(d.w * 0.33, 200)));
  }
  window.addEventListener('touchend', function (e) { release(e, false); }, { capture: true, passive: false });
  window.addEventListener('touchcancel', function (e) { release(e, true); }, { capture: true, passive: false });

  /* ---------- ngôn ngữ (VI / EN / JA) ---------- */
  var DICT = {
    vi: { contacts: 'Danh bạ', calendar: 'Lịch', trips: 'Công tác', more: 'Thêm', settings: 'Cài đặt', pdf: 'PDF', notes: 'Ghi chú', chat: 'Chat', files: 'Kho file', wallet: 'Ví', photo: 'Chỉnh ảnh', scan: 'Quét thẻ', search: 'Tìm kiếm' },
    en: { contacts: 'Contacts', calendar: 'Calendar', trips: 'Trips', more: 'More', settings: 'Settings', pdf: 'PDF', notes: 'Notes', chat: 'Chat', files: 'Files', wallet: 'Wallet', photo: 'Edit photos', scan: 'Scan card', search: 'Search' },
    ja: { contacts: '連絡先', calendar: 'カレンダー', trips: '出張', more: 'その他', settings: '設定', pdf: 'PDF', notes: 'メモ', chat: 'Chat', files: 'ファイル', wallet: 'ウォレット', photo: '写真編集', scan: '名刺スキャン', search: '検索' }
  };
  SH.lang = function () { return localStorage.getItem(K.lang) || 'vi'; };
  SH.setLang = function (l) { localStorage.setItem(K.lang, l); document.documentElement.lang = l; document.dispatchEvent(new CustomEvent('sh:lang')); };
  SH.t = function (k, vi, en, ja) {
    var l = SH.lang();
    if (vi !== undefined) return l === 'en' && en ? en : l === 'ja' && ja ? ja : vi;
    return (DICT[l] && DICT[l][k]) || DICT.vi[k] || k;
  };

  // Ngày theo ngôn ngữ app: 24/12 · 24 Dec · 12/24 (full = kèm năm)
  SH.dm = function (d, full) {
    var l = SH.lang(), z = function (n) { return (n < 10 ? '0' : '') + n; }, y = d.getFullYear();
    if (l === 'ja') return (full ? y + '/' : '') + z(d.getMonth() + 1) + '/' + z(d.getDate());
    if (l === 'en') return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + (full ? ' ' + y : '');
    return z(d.getDate()) + '/' + z(d.getMonth() + 1) + (full ? '/' + y : '');
  };

  /* ---------- Google: đăng nhập một lần, token dùng lại trong 55 phút ---------- */
  function loadGIS() {
    return new Promise(function (res, rej) {
      if (window.google && google.accounts && google.accounts.oauth2) return res();
      var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error(SH.t('', 'Không tải được Google, kiểm tra mạng', 'Couldn’t load Google. Check your connection.', 'Googleを読み込めません。通信環境を確認してください。'))); };
      document.head.appendChild(s);
    });
  }
  SH.account = function () { return jget(K.acct + '.v2', null) || (localStorage.getItem(K.acct) ? { email: localStorage.getItem(K.acct) } : null); };
  var CLOUD = 'https://www.googleapis.com/auth/cloud-platform', memTok = null; // token có quyền Google Cloud không bao giờ ghi xuống máy
  function tokenValid() { var t = memTok || jget(K.tok, null); return t && t.exp > Date.now() + 60000 ? t.v : null; }
  SH.peekToken = tokenValid;
  SH.dropToken = function () { memTok = null; localStorage.removeItem(K.tok); };
  SH.signIn = function (consent) {
    return loadGIS().then(function () {
      return new Promise(function (res, rej) {
        var acct = SH.account();
        // Chưa có khóa Gemini: xin luôn quyền tạo khóa trong cùng một lần đồng ý (chỉ khi người dùng chủ động đăng nhập)
        var need = (consent || !acct) && (!localStorage.getItem(K.key) || !!localStorage.getItem('saleshub.geminiBad'));
        var tc = google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID, scope: need ? SCOPES + ' ' + CLOUD : SCOPES, include_granted_scopes: false, hint: acct && acct.email && acct.email.indexOf('@') > 0 ? acct.email : undefined,
          callback: function (r) {
            if (r.error) return rej(new Error(r.error));
            var got = { v: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }, cloud = (' ' + (r.scope || '') + ' ').indexOf(' ' + CLOUD + ' ') >= 0;
            if (cloud) { memTok = got; localStorage.removeItem(K.tok); } else { memTok = null; jset(K.tok, got); }
            fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } })
              .then(function (x) { return x.json(); }).catch(function () { return {}; })
              .then(function (u) {
                var a = { email: u.email || (acct && acct.email) || '', name: u.name || '', picture: u.picture || '' };
                jset(K.acct + '.v2', a); if (a.email) localStorage.setItem(K.acct, a.email);
                res(r.access_token); SH.gcal.flush();
                document.dispatchEvent(new CustomEvent('sh:signin', { detail: { token: r.access_token, first: !!consent, cloud: cloud } }));
              });
          },
          error_callback: function (e) { rej(new Error((e && e.type) || 'popup')); }
        });
        tc.requestAccessToken({ prompt: consent ? 'consent' : '' });
      });
    });
  };
  // Quyền Google Cloud: chỉ xin khi tạo khóa Gemini (settings/aikey.js). Không lưu token này.
  SH.cloudToken = function () {
    return loadGIS().then(function () {
      return new Promise(function (res, rej) {
        var a = SH.account();
        google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID, scope: 'https://www.googleapis.com/auth/cloud-platform', include_granted_scopes: false, hint: (a && a.email) || undefined,
          callback: function (r) { if (r.error) rej(new Error(r.error)); else res(r.access_token); },
          error_callback: function (e) { rej(new Error((e && e.type) || 'popup')); }
        }).requestAccessToken({ prompt: '' });
      });
    });
  };
  SH.signOut = function () {
    var t = tokenValid();
    SH.dropToken(); localStorage.removeItem(K.acct + '.v2'); localStorage.removeItem(K.acct);
    try { if (t && window.google && google.accounts) google.accounts.oauth2.revoke(t, function () { }); } catch (e) { }
  };
  SH.token = function () { var t = tokenValid(); return t ? Promise.resolve(t) : SH.signIn(false); };

  /* ---------- Gemini: tự chọn model Flash mới nhất mà khóa dùng được ---------- */
  SH.geminiKey = function () { return localStorage.getItem(K.key) || ''; };
  function pickModel(key) {
    var c = jget(K.model, null);
    if (c && c.at > Date.now() - 7 * 864e5) return Promise.resolve(c.name);
    return fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } })
      .then(function (r) { if (!r.ok) { var e = new Error(SH.t('', 'Khóa Gemini không dùng được (mã ' + r.status + ')', 'Gemini key doesn’t work (code ' + r.status + ')', 'Geminiキーが使えません（コード ' + r.status + '）')); e.busy = isBusy(r.status); throw e; } return r.json(); })
      .then(function (j) {
        var ms = (j.models || []).filter(function (m) {
          return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 && /flash/.test(m.name) && !/lite|tts|image|live|audio|embed|thinking|exp/.test(m.name);
        }).map(function (m) { var v = parseFloat((m.name.match(/gemini-(\d+(\.\d+)?)/) || [])[1] || 0); return { n: m.name, v: v, p: /preview/.test(m.name) ? 1 : 0 }; });
        ms.sort(function (a, b) { return a.p - b.p || b.v - a.v; });
        var name = ms.length ? ms[0].n : 'models/gemini-2.5-flash';
        jset(K.model, { name: name, at: Date.now() }); return name;
      });
  }
  function fileB64(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1]); }; r.onerror = rej; r.readAsDataURL(file); });
  }
  /* Gemini: file có thể là 1 ảnh hoặc mảng ảnh. Máy chủ quá tải (429/500/503) thì tự thử lại,
   * lần cuối đổi sang model Flash dự phòng. opts.onRetry(n) để báo người dùng. */
  var FALLBACK = ['models/gemini-2.5-flash', 'models/gemini-flash-latest', 'models/gemini-2.0-flash'];
  // Đọc danh thiếp: model nhanh nhất, tắt suy nghĩ (Gemini 3 dùng thinkingLevel minimal, 2.5 dùng thinkingBudget 0)
  var FAST = ['models/gemini-3.5-flash-lite', 'models/gemini-2.5-flash-lite', 'models/gemini-2.5-flash'];
  var WAIT = [1500, 4000, 8000];
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function isBusy(status) { return status === 429 || status === 500 || status === 502 || status === 503 || status === 504; }

  /* ---------- Groq: AI dự phòng khi Gemini quá tải (anh Kevin xác nhận IT chấp nhận, 23/12) ---------- */
  var GROQ_MODEL = 'qwen/qwen3.8-27b', GROQ_MAX = 3;
  SH.groqKey = function () { return ''; }; // đã bỏ Groq (Kevin 29/12)
  // Thu ảnh về tối đa 1600px để gói gửi đi không quá lớn
  function smallB64(file) {
    if (!window.createImageBitmap) return fileB64(file).then(function (d) { return { t: file.type || 'image/jpeg', d: d }; });
    return createImageBitmap(file).then(function (bm) {
      var k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
      c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      return { t: 'image/jpeg', d: c.toDataURL('image/jpeg', 0.85).split(',')[1] };
    }).catch(function () { return fileB64(file).then(function (d) { return { t: file.type || 'image/jpeg', d: d }; }); });
  }
  function parseJSON(txt) {
    txt = String(txt || '').replace(/<think>[\s\S]*?<\/think>/g, '');
    var a = txt.search(/[\[{]/), b = Math.max(txt.lastIndexOf('}'), txt.lastIndexOf(']'));
    return JSON.parse(txt.slice(a, b + 1));
  }
  function groqCall(prompt, files) {
    return Promise.all(files.map(smallB64)).then(function (imgs) {
      var content = [{ type: 'text', text: prompt }].concat(imgs.map(function (x) { return { type: 'image_url', image_url: { url: 'data:' + x.t + ';base64,' + x.d } }; }));
      return fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + SH.groqKey() },
        body: JSON.stringify({ model: GROQ_MODEL, temperature: 0.1, reasoning_effort: 'none', max_completion_tokens: 4096, messages: [{ role: 'user', content: content }] })
      });
    }).then(function (r) {
      if (!r.ok) throw new Error('Groq ' + r.status);
      return r.json();
    }).then(function (j) { return parseJSON(j.choices[0].message.content); });
  }
  // Groq nhận tối đa 3 ảnh mỗi lần: nhiều hơn thì chia nhóm rồi ghép kết quả {cards:[{photos,card}]}
  function groq(prompt, files, opts) {
    if (files.length <= GROQ_MAX) return groqCall(prompt, files);
    if (!opts.chunkPrompt) return Promise.reject(new Error(SH.t('', 'Groq: quá nhiều ảnh', 'Groq: too many photos', 'Groq：画像が多すぎます')));
    var cards = [], p = Promise.resolve();
    function add(start) {
      var part = files.slice(start, start + GROQ_MAX);
      p = p.then(function () { return groqCall(opts.chunkPrompt(part.length), part); }).then(function (r) {
        if (part.length === 1) { cards.push({ photos: [start + 1], card: r && r.cards ? r.cards[0].card : Array.isArray(r) ? r[0] : r }); return; }
        ((r && r.cards) || (Array.isArray(r) ? r : [])).forEach(function (x) {
          cards.push({ card: x.card || x, photos: (x.photos || []).map(function (n) { return parseInt(n, 10); }).filter(function (n) { return n >= 1 && n <= part.length; }).map(function (n) { return n + start; }) });
        });
      });
    }
    for (var i = 0; i < files.length; i += GROQ_MAX) add(i);
    return p.then(function () { return { cards: cards }; });
  }
  SH.gemini = function (prompt, file, opts) {
    opts = opts || {};
    var key = SH.geminiKey();
    if (!key) return Promise.reject(new Error(SH.t('', 'Chưa bật AI. Vào Cài đặt, chạm tài khoản Google rồi Đăng nhập lại.', 'AI isn’t on yet. In Settings, tap your Google account, then Sign in again.', 'AIが未設定です。設定でGoogleアカウントをタップし、再ログインしてください。')));
    var files = !file ? [] : Array.isArray(file) ? file : [file];
    return Promise.all([pickModel(key), Promise.all(files.map(fileB64))]).then(function (a) {
      var parts = [{ text: prompt }];
      a[1].forEach(function (d, i) { parts.push({ inline_data: { mime_type: files[i].type || 'image/jpeg', data: d } }); });
      var models = opts.fast ? FAST : [a[0]].concat(FALLBACK.filter(function (m) { return m !== a[0]; }));
      function bodyFor(model) {
        var g = { responseMimeType: 'application/json', temperature: 0.1 };
        if (opts.fast) {
          if (/gemini-3/.test(model)) g.thinkingConfig = { thinkingLevel: 'minimal' };
          else if (/gemini-2\.5/.test(model)) g.thinkingConfig = { thinkingBudget: 0 };
        }
        return JSON.stringify({ contents: [{ parts: parts }], generationConfig: g });
      }
      function call(model) {
        return fetch('https://generativelanguage.googleapis.com/v1beta/' + model + ':generateContent', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: bodyFor(model)
        });
      }
      function attempt(n, mi) {
        return call(models[mi]).then(function (r) {
          if (r.ok) return r.json();
          if (r.status === 401 || r.status === 403) localStorage.setItem('saleshub.geminiBad', '1');
          var busy = isBusy(r.status);
          if (r.status === 404 && mi === 0) localStorage.removeItem(K.model);
          if ((busy || r.status === 404) && n < WAIT.length) {
            if (opts.onRetry) opts.onRetry(n + 1);
            // lần thử thứ 2 trở đi dùng model dự phòng
            var next = Math.min(models.length - 1, r.status === 404 ? mi + 1 : (n >= 1 ? mi + 1 : mi));
            return sleep(WAIT[n]).then(function () { return attempt(n + 1, next); });
          }
          var e = new Error(busy ? SH.t('', 'Gemini đang quá tải (mã ' + r.status + '). Thử lại sau ít phút.', 'Gemini is overloaded (code ' + r.status + '). Try again in a few minutes.', 'Geminiが混み合っています（コード ' + r.status + '）。数分後にお試しください。') : SH.t('', 'Gemini báo lỗi (mã ' + r.status + ')', 'Gemini error (code ' + r.status + ')', 'Geminiエラー（コード ' + r.status + '）')); e.busy = busy; throw e;
        }, function () {
          if (n < WAIT.length) { if (opts.onRetry) opts.onRetry(n + 1); return sleep(WAIT[n]).then(function () { return attempt(n + 1, mi); }); }
          throw new Error(SH.t('', 'Không kết nối được Gemini, kiểm tra mạng', 'Couldn’t reach Gemini. Check your connection.', 'Geminiに接続できません。通信環境を確認してください。'));
        });
      }
      return attempt(0, 0);
    }).then(function (j) {
      var txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(function (p) { return p.text || ''; }).join('');
      return JSON.parse(txt.replace(/^```(json)?|```$/g, '').trim());
    }).catch(function (err) {
      // Chỉ chuyển sang Groq khi Gemini quá tải (429/5xx) sau các lần thử lại và đã có khóa Groq
      if (!err.busy || !SH.groqKey()) throw err;
      if (SH.toast) SH.toast(SH.t('', 'Gemini đang bận, chuyển sang Groq…', 'Gemini is busy, switching to Groq…', 'Geminiが混み合っているため、Groqに切り替えます…'));
      return groq(prompt, files, opts).catch(function (g) { throw new Error(SH.t('', 'Gemini quá tải, Groq cũng chưa đọc được (' + g.message + '). Thử lại sau.', 'Gemini is overloaded and Groq couldn’t read it either (' + g.message + '). Try again later.', 'Geminiが混み合っており、Groqでも読み取れませんでした（' + g.message + '）。後でお試しください。')); });
    });
  };

  /* AI đọc ảnh lịch trình -> các mục lịch trình của chuyến */
  SH.ai = {
    extractItinerary: function (file, trip) {
      var p = 'Đây là ảnh lịch trình công tác' + (trip ? ' từ ' + trip.start + ' đến ' + trip.end : '') + '. ' +
        'Trả về JSON dạng mảng, mỗi phần tử {"date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM","kind":"flight|move|hotel|meet|meal|other","title":"...","loc":"..."}. ' +
        'Giữ nguyên ngôn ngữ trong ảnh cho title và loc. Nếu không rõ năm, dùng năm của chuyến. Nếu không có giờ thì để chuỗi rỗng. Chỉ trả JSON.';
      return SH.gemini(p, file).then(function (r) { return Array.isArray(r) ? r : (r.items || []); });
    }
  };

  /* Google Calendar: thêm hoặc cập nhật một lịch hẹn */
  var GDEL = 'saleshub.gcalDel', flushing = false;
  setTimeout(function () { SH.gcal.flush(); }, 4000);
  SH.gcal = {
    upsertEvent: function (it, trip) {
      return SH.token().then(function (tok) {
        var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
        var ev = { summary: it.title || SH.t('', 'Lịch hẹn', 'Appointment', '予定'), location: it.loc || '', description: trip ? SH.t('', 'Công tác: ', 'Trip: ', '出張：') + trip.name + ' (MeishiDesk)' : 'MeishiDesk' };
        if (it.start) {
          // date: null / dateTime: null: đổi giữa có giờ và cả ngày thì Google bắt xóa trường cũ, nếu không báo lỗi 400
          ev.start = { dateTime: it.date + 'T' + it.start + ':00', timeZone: tz, date: null };
          ev.end = { dateTime: it.date + 'T' + (it.end && it.end > it.start ? it.end : it.start) + ':00', timeZone: tz, date: null };
        } else {
          var d = new Date(it.date + 'T00:00:00'); d.setDate(d.getDate() + 1);
          var nx = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          ev.start = { date: it.date, dateTime: null }; ev.end = { date: nx, dateTime: null };
        }
        if (typeof it.alarm === 'number') {
          // Sự kiện cả ngày tính từ 0:00: báo trước tròn ngày thì dời về 9:00 sáng ngày đó
          var min = it.alarm;
          if (!it.start && min > 0 && min % 1440 === 0) min -= 540;
          ev.reminders = { useDefault: false, overrides: min < 0 ? [] : [{ method: 'popup', minutes: Math.min(min, 40320) }] };
        } else if (it.remind) ev.reminders = { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] };
        if (it.rrule) { ev.recurrence = [it.rrule]; ev.transparency = 'transparent'; }
        if (it.gcalId) ev.status = 'confirmed'; // đã bị xóa bên Google thì hiện lại
        else [ev.start, ev.end].forEach(function (x) { Object.keys(x).forEach(function (k) { if (x[k] === null) delete x[k]; }); });
        var url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events' + (it.gcalId ? '/' + encodeURIComponent(it.gcalId) : '');
        return fetch(url, { method: it.gcalId ? 'PATCH' : 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(ev) })
          .then(function (r) {
            if ((r.status === 404 || r.status === 410) && it.gcalId) { it.gcalId = null; return SH.gcal.upsertEvent(it, trip); }
            if (r.status === 401) { SH.dropToken(); throw new Error(SH.t('', 'Phiên Google hết hạn, thử lại', 'Google session expired. Please try again.', 'Googleのセッションが切れました。もう一度お試しください。')); }
            if (!r.ok) throw new Error(SH.t('', 'Google Calendar báo lỗi ', 'Google Calendar error ', 'Googleカレンダーのエラー ') + r.status);
            return r.json().then(function (j) { return j.id; });
          });
      });
    },
    remove: function (id) {
      return SH.token().then(function (tok) {
        return fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events/' + encodeURIComponent(id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok } });
      }).then(function (r) { if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(SH.t('', 'mã ', 'code ', 'コード ') + r.status); });
    },
    // Mục bị xóa trong app: xóa luôn bản đã đẩy lên Google. Không tự mở cửa sổ đăng nhập:
    // hết phiên thì ghi lại, lần sau có phiên Google sẽ xóa tiếp.
    drop: function (ids) {
      var q = jget(GDEL, []);
      ids.forEach(function (id) { if (id && q.indexOf(id) < 0) q.push(id); });
      jset(GDEL, q); return SH.gcal.flush();
    },
    flush: function () {
      if (flushing || !tokenValid() || !jget(GDEL, []).length) return Promise.resolve();
      flushing = true;
      return jget(GDEL, []).reduce(function (p, id) {
        return p.then(function () { return SH.gcal.remove(id); }).then(function () { jset(GDEL, jget(GDEL, []).filter(function (x) { return x !== id; })); });
      }, Promise.resolve()).catch(function () { }).then(function () { flushing = false; });
    }
  };

  /* ---------- sao lưu / khôi phục: gom dữ liệu của mọi tab ---------- */
  function idbAll(dbName, store) {
    return new Promise(function (res) {
      var q = indexedDB.open(dbName); q.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); res({}); };
      // Kho chưa có thì huỷ, không tạo kho rỗng thiếu bảng (sẽ làm hỏng lần ghi sau)
      q.onupgradeneeded = function () { q.transaction.abort(); };
      q.onsuccess = function () {
        var db = q.result; if (!db.objectStoreNames.contains(store)) { db.close(); return res({}); }
        var out = {}, tx = db.transaction(store), st = tx.objectStore(store), c = st.openCursor();
        c.onsuccess = function () { var cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
        tx.oncomplete = function () { db.close(); res(out); }; tx.onerror = function () { db.close(); res(out); };
      };
    });
  }
  function idbPut(dbName, store, map) {
    return new Promise(function (res, rej) {
      var q = indexedDB.open(dbName, 1);
      var bad = function () { rej(new Error(SH.t('', 'Không lưu được ảnh, máy có thể hết chỗ', 'Couldn’t save photos. Storage may be full.', '画像を保存できません。空き容量を確認してください。'))); };
      q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains(store)) q.result.createObjectStore(store); };
      q.onerror = bad;
      q.onsuccess = function () {
        var db = q.result, done = function () { db.close(); res(); };
        if (!db.objectStoreNames.contains(store)) return done();
        var tx = db.transaction(store, 'readwrite'); Object.keys(map).forEach(function (k) { tx.objectStore(store).put(map[k], k); }); tx.oncomplete = done; tx.onerror = tx.onabort = function () { db.close(); bad(); };
      };
    });
  }
  function blobB64(b) { return fileB64(b); }
  function b64Blob(s, type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: type || '' }); }
  SH.backup = {
    // Trả về {data, files, counts} theo định dạng gói .cardcal
    // Sinh nhật, ngày riêng, lịch nghỉ: lấy bản chính trên localStorage, thiếu thì lấy bản sao trong IndexedDB sh-cal
    collect: function () {
      return idbAll('sh-cal', 'kv').then(function (m) { return SH.backup.collectNow(m || {}); });
    },
    collectNow: function (mirror) {
      var cal = jget('calData', { leaves: [], events: [], trips: [] });
      var tr = jget('sh.trips.v1', { trips: [], items: [], exps: [], icons: null });
      var set = jget('salesHub.settings', {});
      var contacts = jget('saleshub.contacts', []);
      var data = {
        contacts: contacts, cards: [], leaves: cal.leaves || [], events: cal.events || [],
        trips: tr.trips || [], tripItems: tr.items || [], expenses: tr.exps || [],
        settings: {
          app: set, tripIcons: tr.icons || null, lang: SH.lang(), notes: jget('saleshub.notes', null),
          view: { layers: localStorage.getItem('saleshub.cal.layers.v2'), weekStart: localStorage.getItem('saleshub.cal.weekStart'), gcalShow: localStorage.getItem('saleshub.cal.gcalShow') },
          cal: { birthdays: (jget('saleshub.cal.birthdays', null) != null ? jget('saleshub.cal.birthdays', null) : (mirror['saleshub.cal.birthdays'] != null ? mirror['saleshub.cal.birthdays'] : null)), companyDays: (jget('saleshub.cal.companyDays', null) != null ? jget('saleshub.cal.companyDays', null) : (mirror['saleshub.cal.companyDays'] != null ? mirror['saleshub.cal.companyDays'] : null)), bdGroups: (jget('saleshub.cal.bdGroups', null) || mirror['saleshub.cal.bdGroups'] || null), bdRemind: (jget('saleshub.cal.bdRemind', null) != null ? jget('saleshub.cal.bdRemind', null) : (mirror['saleshub.cal.bdRemind'] != null ? mirror['saleshub.cal.bdRemind'] : null)), holidays: (jget('saleshub.cal.holidays', null) != null ? jget('saleshub.cal.holidays', null) : (mirror['saleshub.cal.holidays'] != null ? mirror['saleshub.cal.holidays'] : null)) }
        }
      };
      var types = {};
      (tr.exps || []).forEach(function (e) { (e.att || []).forEach(function (f) { types[f.id] = f.type; }); });
      return idbAll('sh-trips', 'f').then(function (blobs) {
        var ids = Object.keys(blobs), files = {};
        return ids.reduce(function (p, id) {
          return p.then(function () { if (blobs[id] instanceof Blob) return blobB64(blobs[id]).then(function (b) { files['trip/' + id] = { t: types[id] || blobs[id].type || '', d: b }; }); });
        }, Promise.resolve()).then(function () {
          return idbAll('sh-cards', 'f').then(function (cards) {
            return Object.keys(cards).reduce(function (p, id) {
              return p.then(function () { if (cards[id] instanceof Blob) return blobB64(cards[id]).then(function (b) { files[id] = { t: cards[id].type || 'image/jpeg', d: b }; }); });
            }, Promise.resolve());
          });
        }).then(function () { // file trong Ghi chú, trừ file quá lớn
          return idbAll('sh-notes', 'f').then(function (l) { return Object.keys(l).reduce(function (p, id) { return p.then(function () { var b = l[id] && l[id].blob; if (b instanceof Blob && b.size < 10485760) return blobB64(b).then(function (x) { files['note/' + id] = { t: b.type, d: x }; }); }); }, Promise.resolve()); }, function () { });
        }).then(function () { // Ví giấy tờ: luôn sao lưu (khung, ảnh, cả ảnh gốc)
          return idbAll('sh-wallet', 'k').then(function (fr) {
            data.wallet = { frames: Object.keys(fr).map(function (id) { return fr[id]; }) };
            return idbAll('sh-wallet', 'b').then(function (bl) {
              return Object.keys(bl).reduce(function (p, id) { return p.then(function () { var b = bl[id] && bl[id].blob; if (b instanceof Blob) return blobB64(b).then(function (x) { files['wal/' + id] = { t: b.type, d: x }; }); }); }, Promise.resolve());
            });
          });
        }).then(function () { // Kho file: chỉ khi người dùng bật trong Cài đặt > Sao lưu
          if (localStorage.getItem('saleshub.backup.files') !== '1') { data.khoOn = false; return; }
          data.khoOn = true;
          return idbAll('sh-files', 'd').then(function (fd) {
            data.khoFolders = Object.keys(fd).map(function (id) { return fd[id]; });
            return idbAll('sh-files', 'f').then(function (fl) {
              data.khoRecords = [];
              return Object.keys(fl).reduce(function (p, id) { return p.then(function () { var r = fl[id] || {}; var meta = Object.assign({}, r); delete meta.blob; data.khoRecords.push(meta); if (r.blob instanceof Blob) return blobB64(r.blob).then(function (x) { files['kho/' + id] = { t: r.blob.type, d: x }; }); }); }, Promise.resolve());
            });
          });
        }).then(function () {
          return { data: data, files: files, counts: { contacts: contacts.length, leaves: data.leaves.length, events: data.events.length, trips: data.trips.length, tripItems: data.tripItems.length, expenses: data.expenses.length, files: Object.keys(files).length } };
        });
      });
    },
    restore: function (r) {
      var d = r.data || {};
      var cal = jget('calData', { leaves: [], events: [], trips: [] });
      cal.leaves = d.leaves || []; cal.events = d.events || []; cal.trips = [];
      jset('calData', cal);
      var st = d.settings || {};
      jset('sh.trips.v1', { trips: d.trips || [], items: d.tripItems || [], exps: d.expenses || [], icons: st.tripIcons || null, rt: false });
      if (d.contacts) jset('saleshub.contacts', d.contacts);
      if (st.app) { var cur = jget('salesHub.settings', {}); jset('salesHub.settings', Object.assign(cur, st.app)); }
      if (st.lang) localStorage.setItem(K.lang, st.lang);
      if (st.notes) jset('saleshub.notes', st.notes);
      var vw = st.view || {};
      [['layers', 'saleshub.cal.layers.v2'], ['weekStart', 'saleshub.cal.weekStart'], ['gcalShow', 'saleshub.cal.gcalShow']].forEach(function (p) { if (vw[p[0]] != null) localStorage.setItem(p[1], vw[p[0]]); });
      // Gói cũ chưa có phần này: giữ nguyên sinh nhật đang có trên máy. Gói có danh sách rỗng cũng không xoá.
      var cx = st.cal || {};
      if (Array.isArray(cx.birthdays) && cx.birthdays.length) jset('saleshub.cal.birthdays', cx.birthdays);
      if (Array.isArray(cx.companyDays)) jset('saleshub.cal.companyDays', cx.companyDays);
      if (cx.holidays && typeof cx.holidays === 'object') jset('saleshub.cal.holidays', cx.holidays);
      if (cx.bdGroups && typeof cx.bdGroups === 'object') jset('saleshub.cal.bdGroups', cx.bdGroups);
      if (typeof cx.bdRemind === 'number') jset('saleshub.cal.bdRemind', cx.bdRemind);
      var map = {};
      Object.keys(r.files || {}).forEach(function (k) {
        var f = r.files[k]; if (k.indexOf('trip/') !== 0) return;
        map[k.slice(5)] = typeof f === 'string' ? b64Blob(f) : b64Blob(f.d, f.t);
      });
      var cards = {};
      Object.keys(r.files || {}).forEach(function (k) {
        var f = r.files[k]; if (k.indexOf('img/') !== 0) return;
        cards[k] = typeof f === 'string' ? b64Blob(f, 'image/jpeg') : b64Blob(f.d, f.t);
      });
      if (SH.notes) Object.keys(r.files || {}).forEach(function (k) { var f = r.files[k]; if (k.indexOf('note/') === 0) SH.notes.putBlob(k.slice(5), b64Blob(f.d, f.t)); });
      var wl = d.wallet || null, wlB = [], kh = [];
      Object.keys(r.files || {}).forEach(function (k) { var f = r.files[k]; if (k.indexOf('wal/') === 0) wlB.push({ id: k.slice(4), blob: b64Blob(f.d, f.t) }); });
      return idbPut('sh-trips', 'f', map).then(function () { if (SH.cardFiles) return SH.cardFiles.put(cards); })
        .then(function () { if (wl && SH.wallet && SH.wallet.restoreAll) return SH.wallet.restoreAll(wl.frames || [], wlB); })
        .then(function () {
          if (!d.khoOn || !SH.files || !SH.files.restoreAll) return;
          Object.keys(r.files || {}).forEach(function (k) { var f = r.files[k]; if (k.indexOf('kho/') === 0) kh.push({ id: k.slice(4), blob: b64Blob(f.d, f.t) }); });
          return SH.files.restoreAll(d.khoRecords || [], kh, d.khoFolders || []);
        });
    }
  };
})();
