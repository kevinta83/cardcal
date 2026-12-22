const U = require('../js/update.js');
const assert = require('assert');
let n = 0;
const t = async (name, f) => { try { await f(); n++; console.log('ok -', name); } catch (e) { console.error('FAIL -', name, e.message); process.exitCode = 1; } };
(async () => {
  await t('so sánh phiên bản theo số', async () => {
    assert.strictEqual(U.compareVersions('1.2.10', '1.2.9'), 1);
    assert.strictEqual(U.compareVersions('1.0', '1.0.0'), 0);
    assert.strictEqual(U.compareVersions('0.9.9', '1.0.0'), -1);
  });
  await t('bản mới hơn mới hiện thông báo', async () => {
    let shown = null;
    const r = await U.check({ local: '1.0.0', fetch: async () => ({ ok: true, json: async () => ({ version: '1.0.1' }) }), onNew: (v) => { shown = v; } });
    assert.ok(shown); assert.strictEqual(r, '1.0.1');
  });
  const H = (lm) => ({ get: (k) => k.toLowerCase() === 'last-modified' ? lm : null });
  await t('cùng số phiên bản nhưng có lần phát hành mới hơn thì vẫn báo', async () => {
    let shown = false;
    const r = await U.check({ local: '1.0.0', loadedAt: Date.parse('Tue, 22 Dec 2026 04:00:00 GMT'), fetch: async () => ({ ok: true, headers: H('Tue, 22 Dec 2026 04:30:00 GMT'), json: async () => ({ version: '1.0.0' }) }), onNew: () => { shown = true; } });
    assert.strictEqual(shown, true); assert.strictEqual(r, '1.0.0');
  });
  await t('đang chạy đúng lần phát hành mới nhất thì không báo', async () => {
    let shown = false;
    await U.check({ local: '1.0.0', loadedAt: Date.parse('Tue, 22 Dec 2026 04:30:00 GMT'), fetch: async () => ({ ok: true, headers: H('Tue, 22 Dec 2026 04:30:00 GMT'), json: async () => ({ version: '1.0.0' }) }), onNew: () => { shown = true; } });
    assert.strictEqual(shown, false);
  });
  await t('cùng phiên bản thì không hiện', async () => {
    let shown = false;
    await U.check({ local: '1.0.0', fetch: async () => ({ ok: true, json: async () => ({ version: '1.0.0' }) }), onNew: () => { shown = true; } });
    assert.strictEqual(shown, false);
  });
  await t('mất mạng hoặc lỗi server thì im lặng', async () => {
    let shown = false;
    const r = await U.check({ local: '1.0.0', fetch: async () => { throw new Error('offline'); }, onNew: () => { shown = true; } });
    assert.strictEqual(shown, false); assert.strictEqual(r, null);
    await U.check({ local: '1.0.0', fetch: async () => ({ ok: false, status: 500 }), onNew: () => { shown = true; } });
    assert.strictEqual(shown, false);
  });
  await t('version.json sai định dạng không gây lỗi', async () => {
    let shown = false;
    await U.check({ local: '1.0.0', fetch: async () => ({ ok: true, json: async () => ({}) }), onNew: () => { shown = true; } });
    assert.strictEqual(shown, false);
  });
  console.log(`\n${n} test đạt`);
})();
