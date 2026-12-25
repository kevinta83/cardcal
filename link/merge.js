/* MeishiDesk — ghép dữ liệu hai chiều giữa các máy của cùng một người.
 * Mỗi mục (danh bạ, sự kiện, chuyến đi, ghi chú, tin nhắn…) có một dòng sổ: {h: mã nội dung, u: giờ sửa cuối, s: giờ đã đồng bộ, d: 1 nếu đã xoá}.
 * Bản sửa sau cùng thắng; bản bị thay mà chưa kịp đồng bộ được trả về trong "lost" để cất lại.
 * Chạy được trên trình duyệt (window.SHMerge) và Node (module.exports). */
(function () {
  'use strict';
  // Chuỗi ổn định: thứ tự khoá không làm đổi mã nội dung
  function stable(v) {
    if (v === undefined || typeof v === 'function') return 'null';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).filter(function (k) { return v[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function hash(v) {
    var s = stable(v), a = 5381, b = 52711;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
    return a.toString(36) + b.toString(36);
  }
  function group(k) { return k.slice(0, k.indexOf(':')); }

  /* So dữ liệu đang có với sổ. cur: {khoá: giá trị}. gone: nhóm mà kho gốc không còn (bộ nhớ bị mất) thì không coi là đã xoá.
   * Trả về {changed: [khoá], mass: {nhóm: số mục bị xoá cùng lúc}}. Xoá hàng loạt chỉ được ghi nhận khi opt.allowMass. */
  function scan(led, cur, now, opt) {
    opt = opt || {};
    var changed = [], gone = opt.gone || {}, first = opt.first, dels = {}, alive = {}, mass = {};
    Object.keys(cur).forEach(function (k) {
      var h = hash(cur[k]), r = led[k];
      if (r && !r.d && r.h === h) return;
      // Lần đầu ghi sổ: dữ liệu có sẵn coi là cũ (u = 1) để không đè lên bản sửa thật ở máy kia
      led[k] = { h: h, u: r ? Math.max(now, r.u + 1) : first ? 1 : now, s: r ? r.s || 0 : 0 };
      changed.push(k);
    });
    Object.keys(led).forEach(function (k) {
      var g = group(k); if (led[k].d) return;
      alive[g] = (alive[g] || 0) + 1;
      if (!(k in cur)) (dels[g] = dels[g] || []).push(k);
    });
    Object.keys(dels).forEach(function (g) {
      var l = dels[g];
      if (gone[g]) { l.forEach(function (k) { delete led[k]; }); return; } // kho mất: quên đi để lấy lại từ máy kia
      if (l.length >= 10 && l.length * 2 > alive[g] && !opt.allowMass) { mass[g] = l.length; return; }
      l.forEach(function (k) { var r = led[k]; led[k] = { h: '', u: Math.max(now, r.u + 1), s: r.s || 0, d: 1 }; changed.push(k); });
    });
    return { changed: changed, mass: mass };
  }
  // Bên nào mới hơn: >0 nếu a mới hơn b. Trùng giờ thì so mã để hai máy luôn chọn giống nhau
  function newer(a, b) {
    if (!b) return 1; if (!a) return -1;
    if (a.u !== b.u) return a.u - b.u;
    var x = (a.d ? '~' : '') + a.h, y = (b.d ? '~' : '') + b.h;
    return x === y ? 0 : x > y ? 1 : -1;
  }
  // Bản tóm tắt gửi sang máy kia: {khoá: [u, h, d]}
  function digest(led) { var o = {}; Object.keys(led).forEach(function (k) { var r = led[k]; o[k] = r.d ? [r.u, r.h, 1] : [r.u, r.h]; }); return o; }
  function fromDig(x) { return x ? { u: x[0], h: x[1], d: x[2] || 0 } : null; }
  // Cần gửi (send) và cần xin (want) so với bản tóm tắt của máy kia
  function compare(led, dig) {
    var send = [], want = [];
    Object.keys(led).forEach(function (k) { if (newer(led[k], fromDig(dig[k])) > 0) send.push(k); });
    Object.keys(dig).forEach(function (k) { if (newer(led[k], fromDig(dig[k])) < 0) want.push(k); });
    return { send: send, want: want };
  }
  function pack(led, cur, keys) {
    return keys.filter(function (k) { return led[k] && (led[k].d || k in cur); }).map(function (k) {
      var r = led[k]; return r.d ? { k: k, u: r.u, d: 1 } : { k: k, u: r.u, h: r.h, v: cur[k] };
    });
  }
  /* Nhận các mục từ máy kia. Trả về {put: {khoá: giá trị}, del: [khoá], lost: [{k, v}]}; sổ được cập nhật luôn. */
  function merge(led, cur, recs) {
    var put = {}, del = [], lost = [];
    recs.forEach(function (x) {
      if (!x || typeof x.k !== 'string' || typeof x.u !== 'number' || x.k.indexOf(':') < 1) return;
      var h = x.d ? '' : hash(x.v), mine = led[x.k], inc = { u: x.u, h: h, d: x.d ? 1 : 0 };
      var c = newer(inc, mine);
      if (c <= 0) { if (c === 0 && mine) mine.s = mine.u; return; }
      if (mine && !mine.d && mine.h !== h && mine.u > 1 && mine.u !== mine.s && x.k in cur) lost.push({ k: x.k, v: cur[x.k], u: mine.u });
      led[x.k] = x.d ? { h: '', u: x.u, s: x.u, d: 1 } : { h: h, u: x.u, s: x.u };
      if (x.d) { if (x.k in cur) del.push(x.k); } else if (!mine || mine.d || mine.h !== h) put[x.k] = x.v;
    });
    return { put: put, del: del, lost: lost };
  }
  // Dấu xoá quá cũ thì bỏ (mặc định 180 ngày) để sổ không phình mãi
  function prune(led, now, days) { var t = now - (days || 180) * 864e5; Object.keys(led).forEach(function (k) { if (led[k].d && led[k].u < t) delete led[k]; }); }
  var api = { stable: stable, hash: hash, group: group, scan: scan, newer: newer, digest: digest, compare: compare, pack: pack, merge: merge, prune: prune };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.SHMerge = api;
})();
