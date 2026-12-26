const C = require('../link/sharecore.js'), M = require('../link/merge.js'), assert = require('assert');
// Chỉ lịch trình và chi phí được lấy; MOM, ghi chú, khách, file bị bỏ
const trip = { id: 'T1', name: 'HCM', start: '2026-12-24', end: '2026-12-27', gsync: true };
const items = [{ id: 'abcd1', tripId: 'T1', kind: 'meet', title: 'Họp', date: '2026-12-25', start: '09:30', end: '10:00', loc: 'Thăng Long', mom: 'SECRET', note: 'riêng', gcalId: 'g1' }];
const exps = [{ id: 'efgh2', tripId: 'T1', date: '2026-12-25', amount: 100, cur: 'VND', payer: 'co', cat: 'taxi', note: 'x', att: [{ id: 'f' }] }];
let c = C.cur(trip, items, exps, false);
assert.deepStrictEqual(Object.keys(c).sort(), ['i:abcd1', 't']);
assert(!JSON.stringify(c).includes('SECRET') && !JSON.stringify(c).includes('riêng') && !JSON.stringify(c).includes('g1'));
c = C.cur(trip, items, exps, true); assert('x:efgh2' in c); assert(!('att' in c['x:efgh2']) && !('gsync' in c.t));
// Làm sạch dữ liệu nhận về
assert.strictEqual(C.cleanRec({ k: 'i:abcd1', u: 5, v: { date: 'bad' } }, false), null);
assert.strictEqual(C.cleanRec({ k: 'x:efgh2', u: 5, v: c['x:efgh2'] }, false), null, 'chi phí bị chặn khi tắt');
assert.strictEqual(C.cleanRec({ k: '__proto__:x', u: 5, v: {} }, true), null);
assert.strictEqual(C.cleanRec({ k: 'i:../x', u: 5, v: {} }, true), null);
const r = C.cleanRec({ k: 'i:abcd1', u: 7, v: { date: '2026-12-25', title: 'A'.repeat(900), start: '9:3', mom: 'x', __proto__: { p: 1 } } }, false);
assert.strictEqual(r.v.title.length, 200); assert.strictEqual(r.v.start, ''); assert(!('mom' in r.v));
assert.deepStrictEqual(C.cleanRec({ k: 'i:abcd1', u: 8, d: 1 }, false), { k: 'i:abcd1', u: 8, d: 1 });
assert.strictEqual(C.cleanRec({ k: 't', u: 1, d: 1 }, false), null, 'không xoá được cả chuyến');
// Mô tả thay đổi
assert.deepStrictEqual(C.describe('i:abcd1', { title: 'Họp', start: '09:30' }, { title: 'Họp', start: '10:00' }), { a: 'edit', k: 'item', n: 'Họp', f: [['start', '09:30', '10:00']] });
assert.strictEqual(C.describe('i:abcd1', { title: 'A' }, { title: 'A' }), null);
assert.strictEqual(C.describe('i:abcd1', null, { title: 'N' }).a, 'add'); assert.strictEqual(C.describe('i:abcd1', { title: 'N' }, null).a, 'del');
assert.strictEqual(C.unseen([{ w: 'me', t: 5 }, { w: 'An', t: 5 }, { w: 'An', t: 1 }], 3), 1);
// Chia gói
const recs = Array.from({ length: 40 }, (_, i) => ({ k: 'i:id' + (1000 + i), u: i, v: { title: 'x'.repeat(300) } })), ch = C.chunk(recs, 9000);
assert(ch.length > 1 && ch.every((g) => JSON.stringify(g).length < 9500) && ch.flat().length === 40);
// Hai người sửa cùng lúc: bản sau thắng, ghép hai chiều ra cùng kết quả, không gửi vọng lại
const A = {}, B = {}, base = { t: { name: 'HCM', start: '2026-12-24', end: '2026-12-27' }, 'i:abcd1': { kind: 'meet', title: 'Họp', date: '2026-12-25', start: '09:30', end: '10:00', loc: '' } };
M.scan(A, base, 100, { first: true });
const rb = M.merge(B, {}, M.pack(A, base, Object.keys(A)).map((x) => C.cleanRec(x, false)));
assert.deepStrictEqual(rb.put['i:abcd1'], base['i:abcd1']);
const a2 = JSON.parse(JSON.stringify(base)); a2['i:abcd1'].start = '10:00'; M.scan(A, a2, 200, {});
const b2 = JSON.parse(JSON.stringify(base)); b2['i:abcd1'].start = '11:00'; M.scan(B, b2, 300, {});
const toB = M.merge(B, b2, M.pack(A, a2, ['i:abcd1'])), toA = M.merge(A, a2, M.pack(B, b2, ['i:abcd1']));
assert.deepStrictEqual(toB.put, {}, 'B sửa sau nên giữ bản của B'); assert.strictEqual(toA.put['i:abcd1'].start, '11:00');
// Xoá một mục sang bên kia
M.scan(B, { t: base.t }, 400, { allowMass: true }); assert.deepStrictEqual(M.merge(A, toA.put ? Object.assign({}, a2, toA.put) : a2, M.pack(B, { t: base.t }, ['i:abcd1'])).del, ['i:abcd1']);
console.log('share ok');
