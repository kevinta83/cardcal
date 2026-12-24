const M = require('../link/merge.js'), assert = require('assert');
let n = 0; const t = (name, f) => { try { f(); n++; console.log('ok -', name); } catch (e) { console.error('FAIL -', name, e.message); process.exitCode = 1; } };
const dev = (data) => { const d = { cur: data, led: {} }; M.scan(d.led, d.cur, 1000, { first: true }); return d; };
const put = (d, r) => { Object.assign(d.cur, r.put); r.del.forEach(k => delete d.cur[k]); return r; };
const sync = (a, b) => { // a gửi bản tóm tắt, hai bên trao đổi
  const c = M.compare(b.led, M.digest(a.led));
  const toB = M.pack(a.led, a.cur, c.want), toA = M.pack(b.led, b.cur, c.send);
  return [put(b, M.merge(b.led, b.cur, toB)), put(a, M.merge(a.led, a.cur, toA))];
};
t('máy mới nhận đủ dữ liệu', () => { const a = dev({ 'c:1': { n: 'A' }, 'e:1': { t: 'x' } }), b = dev({}); sync(a, b); assert.deepStrictEqual(b.cur, a.cur); });
t('sửa sau cùng thắng, hai bên giống nhau, bản cũ được cất', () => {
  const a = dev({ 'c:1': { n: 'A' } }), b = dev({}); sync(a, b);
  a.cur['c:1'] = { n: 'A1' }; M.scan(a.led, a.cur, 2000); b.cur['c:1'] = { n: 'B1' }; M.scan(b.led, b.cur, 3000);
  const r = sync(a, b); assert.deepStrictEqual(a.cur, b.cur); assert.strictEqual(a.cur['c:1'].n, 'B1'); assert.strictEqual(r[1].lost[0].v.n, 'A1');
});
t('xoá được truyền đi và không sống lại', () => { const a = dev({ 'c:1': { n: 1 }, 'c:2': { n: 2 } }), b = dev({}); sync(a, b); delete b.cur['c:1']; M.scan(b.led, b.cur, 5000); sync(a, b); sync(b, a); assert.deepStrictEqual(Object.keys(a.cur), ['c:2']); assert.deepStrictEqual(Object.keys(b.cur), ['c:2']); });
t('xoá hàng loạt bị giữ lại', () => { const o = {}; for (let i = 0; i < 20; i++) o['c:' + i] = { i }; const a = dev(o); a.cur = {}; const r = M.scan(a.led, a.cur, 9000); assert.strictEqual(r.mass.c, 20); assert.strictEqual(r.changed.length, 0); M.scan(a.led, a.cur, 9001, { allowMass: true }); assert.ok(a.led['c:1'].d); });
t('mất bộ nhớ thì lấy lại từ máy kia', () => { const a = dev({ 'c:1': { n: 1 } }), b = dev({}); sync(a, b); a.cur = {}; M.scan(a.led, a.cur, 9000, { gone: { c: 1 } }); sync(a, b); assert.deepStrictEqual(a.cur, { 'c:1': { n: 1 } }); });
t('thứ tự khoá không tạo thay đổi giả', () => assert.strictEqual(M.hash({ a: 1, b: [2] }), M.hash({ b: [2], a: 1 })));
t('trùng giờ khác nội dung: hai máy chọn giống nhau', () => { const a = dev({ 's:x': 1 }), b = dev({ 's:x': 2 }); sync(a, b); sync(b, a); assert.deepStrictEqual(a.cur, b.cur); });
t('đồng bộ xong thì không còn gì để gửi', () => { const a = dev({ 'c:1': 1 }), b = dev({ 'e:2': 2 }); sync(a, b); const c = M.compare(b.led, M.digest(a.led)); assert.deepStrictEqual(c, { send: [], want: [] }); });
t('bỏ qua dữ liệu sai dạng', () => { const a = dev({}); const r = M.merge(a.led, a.cur, [null, {}, { k: 5, u: 1 }, { k: 'x', u: 1 }]); assert.deepStrictEqual(r.put, {}); });
console.log(n + ' đạt');
