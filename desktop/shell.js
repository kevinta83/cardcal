/* SalesHub bản máy tính — cầu nối với phần Windows (Tauri) và cài đặt riêng của máy này.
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
    if (p.keys || 'side' in p || 'top' in p || 'autotuck' in p) quiet('apply', { cfg: JSON.stringify(o) });
    if ('autostart' in p) quiet('autostart', { on: !!p.autostart });
    return o;
  }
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
