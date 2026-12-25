/* MeishiDesk bản máy tính — cầu nối với phần Windows (Tauri) và cài đặt riêng của máy này.
 * Mở bằng trình duyệt thì các lệnh Windows bỏ qua, phần còn lại vẫn chạy. */
(function () {
  'use strict';
  var T = window.__TAURI__, KEY = 'saleshub.desk', DEF = {
    slots: ['next', 'trip', 'bar'], tabs: ['today', 'cal', 'note', 'con', 'chat'], tab: 'today', top: false, clock: true, h24: true, keep: true, autotuck: false, side: 'right', autostart: true, notify: true,
    keys: { popup: 'Ctrl+Alt+7', tuck: 'Ctrl+Alt+8', full: 'Ctrl+Alt+9', chat: 'Ctrl+Alt+C', note: 'Ctrl+Alt+N', find: 'Ctrl+Alt+F', top: 'Ctrl+Alt+T' }
  };
  function get() {
    var o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { }
    var r = Object.assign({}, DEF, o); r.keys = Object.assign({}, DEF.keys, o.keys);
    var at = o.tabs || DEF.tabs;
    r.tabs = DEF.tabs.slice().sort(function (a, b) { var i = at.indexOf(a), j = at.indexOf(b); return (i < 0 ? 9 : i) - (j < 0 ? 9 : j); });
    return r;
  }
  function call(cmd, args) { return T && T.core ? T.core.invoke(cmd, args || {}) : Promise.reject(new Error('web')); }
  function quiet(cmd, args) { call(cmd, args).catch(function (e) { if (T) console.warn('shell', cmd, e); }); }
  function set(p) {
    var o = Object.assign(get(), p); localStorage.setItem(KEY, JSON.stringify(o));
    if (p.keys || 'side' in p || 'top' in p || 'autotuck' in p || p.lang) call('apply', { cfg: JSON.stringify(o) }).then(busy, function () { });
    if ('autostart' in p) quiet('autostart', { on: !!p.autostart });
    return o;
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
  window.DKS = { hash: location.hash.slice(1), native: !!T, popup: /[?&]popup\b/.test(location.search), DEF: DEF, get: get, set: set, call: call, quiet: quiet, on: on, notify: notify };
})();
