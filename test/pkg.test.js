const P = require('../js/pkg.js');
const assert = require('assert');
const sample = () => ({
  contacts: [{ id: 'c1', co: 'SAKURA', images: ['img/c1f.jpg', 'img/c1b.jpg'] }],
  cards: [{ id: 'k1', name: 'Kenichi', images: ['img/c1f.jpg'] }],
  events: [{ id: 'e1' }], leaves: [], trips: [{ id: 't1' }],
  expenses: [{ id: 'x1', attachments: ['img/rc1.jpg'] }],
  settings: { lang: 'vi', geminiKey: 'AIZA-secret', pin: '1234', passkeyId: 'pk', calLayers: [{ id: 'co', on: true }] },
});
const files = { 'img/c1f.jpg': 'AAAA', 'img/c1b.jpg': 'BBBB', 'img/rc1.jpg': 'CCCC' };
let n = 0; const t = (name, f) => f().then(() => { n++; console.log('ok -', name); }, e => { console.error('FAIL -', name, e.message); process.exitCode = 1; });

(async () => {
  await t('round-trip không mật khẩu', async () => {
    const txt = await P.pack(sample(), files, null);
    const r = await P.unpack(txt);
    assert.deepStrictEqual(r.data.contacts, sample().contacts);
    assert.deepStrictEqual(r.files, files);
    assert.strictEqual(r.counts.files, 3);
  });
  await t('gói không chứa key, PIN, passkey', async () => {
    const txt = await P.pack(sample(), files, null);
    assert.ok(!txt.includes('AIZA-secret') && !txt.includes('"1234"') && !txt.includes('passkeyId'));
    const r = await P.unpack(txt);
    assert.strictEqual(r.data.settings.lang, 'vi');
    assert.deepStrictEqual(r.data.settings.calLayers, [{ id: 'co', on: true }]);
  });
  await t('round-trip có mật khẩu', async () => {
    const txt = await P.pack(sample(), files, 'matkhau-123');
    assert.ok(!txt.includes('SAKURA'), 'dữ liệu lộ ra ngoài');
    const r = await P.unpack(txt, 'matkhau-123');
    assert.strictEqual(r.data.cards[0].name, 'Kenichi');
  });
  await t('sai mật khẩu báo lỗi rõ', async () => {
    const txt = await P.pack(sample(), files, 'dung');
    await assert.rejects(P.unpack(txt, 'sai'), /Sai mật khẩu/);
  });
  await t('thiếu mật khẩu báo lỗi', async () => {
    const txt = await P.pack(sample(), files, 'dung');
    await assert.rejects(P.unpack(txt), /hãy nhập mật khẩu/);
  });
  await t('file không phải gói', async () => {
    await assert.rejects(P.unpack('{"hello":1}'), /không phải gói MeishiDesk/);
    await assert.rejects(P.unpack('not json'), /không phải gói MeishiDesk/);
  });
  await t('file bị sửa (đếm không khớp) bị từ chối', async () => {
    const env = JSON.parse(await P.pack(sample(), files, null));
    env.data.contacts.push({ id: 'c2' });
    await assert.rejects(P.unpack(JSON.stringify(env)), /không khớp/);
  });
  await t('trùng id: chỉ giữ dòng đầu, không chặn cả gói', async () => {
    const env = JSON.parse(await P.pack(sample(), files, null));
    env.data.cards.push({ id: 'k1' }); env.counts.cards = 2;
    const r = await P.unpack(JSON.stringify(env));
    assert.strictEqual(r.data.cards.length, 1);
  });
  await t('thiếu ảnh được tham chiếu: bỏ ảnh đó, vẫn khôi phục phần còn lại', async () => {
    const env = JSON.parse(await P.pack(sample(), { 'img/c1f.jpg': 'A' }, null));
    const r = await P.unpack(JSON.stringify(env));
    assert.ok(r.missing > 0);
    assert.strictEqual(r.data.contacts.length, sample().contacts.length);
    assert.ok(!JSON.stringify(r.data).includes('img/c1b.jpg'));
  });
  await t('gói phiên bản mới hơn bị từ chối', async () => {
    const env = JSON.parse(await P.pack(sample(), files, null)); env.version = 99;
    await assert.rejects(P.unpack(JSON.stringify(env)), /phiên bản mới hơn/);
  });
  await t('cắt cụt file (hỏng) bị từ chối khi mã hóa', async () => {
    const txt = await P.pack(sample(), files, 'dung');
    await assert.rejects(P.unpack(txt.slice(0, txt.length - 40), 'dung'));
  });
  await t('ảnh lớn (~5MB) round-trip', async () => {
    const big = { 'img/big.jpg': 'A'.repeat(5 * 1024 * 1024 * 4 / 3 | 0) };
    const r = await P.unpack(await P.pack({ contacts: [{ id: 'b', images: ['img/big.jpg'] }] }, big, 'x'), 'x');
    assert.strictEqual(r.files['img/big.jpg'].length, big['img/big.jpg'].length);
  });
  console.log(`\n${n} test đạt`);
})();
const N = require('../js/pkg.js').suggestedFileName;
console.log(N(new Date(2026, 11, 21)) === 'MeishiDesk_2026-12-21.cardcal' ? 'ok - tên file MeishiDesk' : 'FAIL - tên file');
