/* MeishiDesk — phần thuần của Công tác chung: chọn trường được chia sẻ, làm sạch dữ liệu nhận về, mô tả thay đổi, chia gói.
 * Chạy được trên trình duyệt (window.SHShareCore) và Node (module.exports) để kiểm thử.
 * Chỉ lịch trình (ngày, giờ, nơi) và chi phí khi người dùng bật. MOM, ghi chú riêng, khách hàng, file đính kèm không bao giờ có mặt ở đây. */
(function () {
  'use strict';
  var IF = ['kind', 'title', 'date', 'start', 'end', 'loc'], XF = ['date', 'amount', 'cur', 'payer', 'cat', 'note'], TF = ['name', 'start', 'end'];
  var DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^(\d{2}:\d{2})?$/, ID = /^[\w-]{4,40}$/;
  function str(v, n) { return String(v == null ? '' : v).slice(0, n); }
  function pick(o, f) { var r = {}; f.forEach(function (k) { if (o && o[k] !== undefined && o[k] !== null) r[k] = o[k]; }); return r; }
  // Giá trị nhận từ người khác không được tin: chỉ giữ trường cho phép, ép kiểu, cắt độ dài
  function cleanItem(v) {
    if (!v || typeof v !== 'object' || !DATE.test(str(v.date, 10))) return null;
    var st = str(v.start, 5), en = str(v.end, 5);
    return { kind: str(v.kind, 20) || 'other', title: str(v.title, 200), date: v.date, start: TIME.test(st) ? st : '', end: TIME.test(en) ? en : '', loc: str(v.loc, 300) };
  }
  function cleanExp(v) {
    if (!v || typeof v !== 'object' || !DATE.test(str(v.date, 10)) || !(+v.amount >= 0)) return null;
    return { date: v.date, amount: +v.amount, cur: ['VND', 'JPY', 'USD'].indexOf(v.cur) >= 0 ? v.cur : 'VND', payer: v.payer === 'me' ? 'me' : 'co', cat: str(v.cat, 20) || 'other', note: str(v.note, 300) };
  }
  function cleanTrip(v) {
    if (!v || typeof v !== 'object' || !DATE.test(str(v.start, 10)) || !DATE.test(str(v.end, 10)) || v.end < v.start) return null;
    return { name: str(v.name, 200) || '—', start: v.start, end: v.end };
  }
  // Một dòng sổ nhận về: khoá hợp lệ và giá trị đã làm sạch, hoặc dấu xoá. ex = có nhận chi phí không
  function cleanRec(r, ex) {
    if (!r || typeof r.k !== 'string' || typeof r.u !== 'number' || !isFinite(r.u)) return null;
    var g = r.k === 't' ? 't' : r.k.slice(0, 2), id = r.k.slice(2);
    if (!(g === 't' || ((g === 'i:' || g === 'x:') && ID.test(id)))) return null;
    if (g === 'x:' && !ex) return null;
    if (r.d) return g === 't' ? null : { k: r.k, u: r.u, d: 1 };
    var v = g === 't' ? cleanTrip(r.v) : g === 'i:' ? cleanItem(r.v) : cleanExp(r.v);
    return v ? { k: r.k, u: r.u, v: v } : null;
  }
  // Dữ liệu chuyến dưới dạng {khoá: giá trị} để so và ghép
  function cur(trip, items, exps, ex) {
    var o = { t: pick(trip, TF) };
    items.forEach(function (i) { if (ID.test(String(i.id))) o['i:' + i.id] = pick(i, IF); });
    if (ex) exps.forEach(function (e) { if (ID.test(String(e.id))) o['x:' + e.id] = pick(e, XF); });
    return o;
  }
  var FL = { title: 'title', start: 'start', end: 'end', date: 'date', loc: 'loc', kind: 'kind', name: 'title', amount: 'amount', note: 'note', cat: 'cat', cur: 'cur', payer: 'payer' };
  // Mô tả một thay đổi: {a: add|edit|del, k: trip|item|exp, n: tên, f: [[trường, cũ, mới]]}; null nếu không có gì đáng kể
  function describe(key, a, b) {
    var k = key === 't' ? 'trip' : key.slice(0, 2) === 'x:' ? 'exp' : 'item';
    if (!a && !b) return null;
    var n = str((b || a).title || (b || a).name || (b || a).note || '', 80);
    if (!a) return { a: 'add', k: k, n: n };
    if (!b) return { a: 'del', k: k, n: n };
    var f = []; Object.keys(b).forEach(function (p) { if (String(a[p] == null ? '' : a[p]) !== String(b[p] == null ? '' : b[p])) f.push([FL[p] || p, str(a[p], 60), str(b[p], 60)]); });
    return f.length ? { a: 'edit', k: k, n: n, f: f } : null;
  }
  // Số thay đổi do người khác làm sau lần cuối mình mở lịch sử
  function unseen(hist, seen) { return (hist || []).filter(function (h) { return h.w !== 'me' && h.t > (seen || 0); }).length; }
  // Chia danh sách thành các gói, mỗi gói không quá max ký tự JSON (trạm nhận tối đa 32 KB sau khi mã hoá)
  function chunk(recs, max) {
    var out = [], cur = [], size = 0;
    recs.forEach(function (r) { var n = JSON.stringify(r).length + 1; if (cur.length && size + n > max) { out.push(cur); cur = []; size = 0; } cur.push(r); size += n; });
    if (cur.length) out.push(cur); return out;
  }
  var api = { IF: IF, XF: XF, TF: TF, cleanItem: cleanItem, cleanExp: cleanExp, cleanTrip: cleanTrip, cleanRec: cleanRec, cur: cur, describe: describe, unseen: unseen, chunk: chunk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.SHShareCore = api;
})();
