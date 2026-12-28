/* MeishiDesk bản máy tính — cầu nối với phần Windows (Tauri) và cài đặt riêng của máy này.
 * Mở bằng trình duyệt thì các lệnh Windows bỏ qua, phần còn lại vẫn chạy. */
(function () {
  'use strict';
  if (window.SalesHub) window.SalesHub.noCam = true; // máy tính không chụp, chỉ chọn ảnh có sẵn
  var T = window.__TAURI__, KEY = 'saleshub.desk', DEF = {
    slots: ['next', 'trip', 'bar'], tabs: ['today', 'cal', 'note', 'con', 'chat'], tab: 'today', top: false, clock: true, h24: true, keep: true, autotuck: false, side: 'right', autostart: true, notify: true,
    nav: ['home', 'lich', 'trip', 'con', 'note', 'files', 'photo', 'wallet', 'doc'], off: [], bub: null,
    keys: { popup: 'Ctrl+Alt+7', tuck: 'Ctrl+Alt+8', full: 'Ctrl+Alt+9', chat: 'Ctrl+Alt+C', note: 'Ctrl+Alt+N', find: 'Ctrl+Alt+F', top: 'Ctrl+Alt+T' }
  };
  function get() {
    var o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { }
    var r = Object.assign({}, DEF, o); r.keys = Object.assign({}, DEF.keys, o.keys);
    var at = o.tabs || DEF.tabs;
    r.tabs = DEF.tabs.slice().sort(function (a, b) { var i = at.indexOf(a), j = at.indexOf(b); return (i < 0 ? 9 : i) - (j < 0 ? 9 : j); });
    r.nav = DEF.nav.filter(function (k) { return r.nav.indexOf(k) < 0; }).reduce(function (a, k) { a.splice(DEF.nav.indexOf(k), 0, k); return a; }, r.nav.filter(function (k) { return DEF.nav.indexOf(k) >= 0; })); // mục mới thêm vào app hiện đúng chỗ của nó
    return r;
  }
  function call(cmd, args) { return T && T.core ? T.core.invoke(cmd, args || {}) : Promise.reject(new Error('web')); }
  // Windows không nhận lệnh thì báo rõ thay vì im lặng (cửa sổ Popup thu gọn quá nhỏ để hiện thông báo)
  var failT = 0;
  function fail(cmd, e) {
    var m = String((e && e.message) || e || ''), SH = window.SalesHub;
    console.warn('shell', cmd, m);
    if (!T || innerWidth < 130 || Date.now() - failT < 4000 || !SH || !SH.toast) return;
    failT = Date.now();
    // Bản Windows 1.0.5 trở về trước chặn mọi lệnh từ trang (lỗi quyền), và cũng không tự cập nhật được: phải cài lại bằng tay
    if (/ACL|not allowed/i.test(m)) return SH.toast(SH.t('', 'Windows chặn nút này (' + m + '). ' + (window.__MD_SHELL ? 'Đang chạy MeishiDesk ' + window.__MD_SHELL + '.' : 'Máy đang chạy bản MeishiDesk cũ hơn 1.0.7: cài 1.0.7 từ file zip, tiêu đề cửa sổ sẽ ghi số bản.'), 'Windows blocked this button (' + m + '). ' + (window.__MD_SHELL ? 'Running MeishiDesk ' + window.__MD_SHELL + '.' : 'This PC runs a MeishiDesk older than 1.0.7: install 1.0.7 from the zip; the window title will show the version.'), 'Windowsがこのボタンを止めました (' + m + ')。' + (window.__MD_SHELL ? 'MeishiDesk ' + window.__MD_SHELL + ' が動作中です。' : '1.0.7より古いMeishiDeskが動いています。zipから1.0.7を入れてください。')), 10000);
    SH.toast(SH.t('', 'Windows chưa nhận lệnh "' + cmd + '": ' + m + '. Vào Cài đặt, bấm Kiểm tra cập nhật.', 'Windows did not accept "' + cmd + '": ' + m + '. Open Settings and check for updates.', 'Windowsがコマンド「' + cmd + '」を受け付けません：' + m + '。設定で更新を確認してください。'), 8000);
  }
  function quiet(cmd, args) { call(cmd, args).catch(function (e) { fail(cmd, e); }); }
  function set(p) {
    var o = Object.assign(get(), p); localStorage.setItem(KEY, JSON.stringify(o));
    // Windows giữ một bản của mọi cài đặt, để cài lại app hay xoá bộ nhớ trang vẫn còn như cũ
    call('apply', { cfg: JSON.stringify(o) }).then(function (l) { if (p.keys) busy(l); }, function () { });
    if ('autostart' in p) quiet('autostart', { on: !!p.autostart });
    return o;
  }
  // Bộ nhớ của trang trống (vừa cài lại, vừa xoá dữ liệu): lấy lại cài đặt Windows đã giữ
  function restore() {
    if (!T || localStorage.getItem(KEY)) return Promise.resolve();
    return Promise.race([call('prefs').then(function (r) { var c = r && r[0]; if (!c || !c.nav) return; delete c.tucked; localStorage.setItem(KEY, JSON.stringify(c)); }, function () { }), new Promise(function (r) { setTimeout(r, 1500); })]);
  }
  // Windows trả về các phím mà app khác đang giữ
  function busy(l) { var SH = window.SalesHub, k = (l || []).map(function (n) { return get().keys[n]; }); if (k.length) SH.toast(SH.t('', 'App khác đang dùng phím: ', 'Used by another app: ', '他のアプリが使用中：') + k.join(', '), 5000); }
  function on(ev, cb) { if (T && T.event) T.event.listen(ev, function (e) { cb(e.payload); }); }
  // Báo trước giờ hẹn và tin nhắn mới
  function notify(title, body, go) {
    if (!get().notify) return;
    if (T) return quiet('notify', { title: title, body: body });
    if (window.Notification && Notification.permission === 'granted') {
      var n = new Notification(title, { body: body, icon: 'icons/icon-192.png' });
      n.onclick = function () { window.focus(); if (go) go(); };
    }
  }
  // Bảng chia sẻ của Windows trong app không mở được: các nút Chia sẻ đều tải file về máy
  try { Object.defineProperty(navigator, 'canShare', { value: function () { return false; }, configurable: true }); } catch (e) { }
  window.DKS = { ready: restore(), hash: location.hash.slice(1), native: !!T, popup: /[?&]popup\b/.test(location.search), tuck: /[?&]tuck\b/.test(location.search), DEF: DEF, get: get, set: set, call: call, quiet: quiet, fail: fail, on: on, notify: notify };
})();
