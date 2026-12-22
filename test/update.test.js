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
    assert.strictEqual(shown, '1.0.1'); assert.strictEqual(r, '1.0.1');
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
