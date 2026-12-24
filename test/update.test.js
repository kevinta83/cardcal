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
  await t('đọc đủ danh sách CSS/JS của bản mới từ index.html, đúng mã bản dựng', async () => {
    const html = require('fs').readFileSync(__dirname + '/../index.html', 'utf8');
    const lm = 'Thu, 24 Dec 2026 11:30:00 GMT', q = '?b=' + Date.parse(lm).toString(36);
    const l = U.assetList(html, lm);
    assert.ok(l.length > 20, 'chỉ thấy ' + l.length + ' tệp');
    assert.ok(l.includes('js/update.js' + q) && l.includes('css/ui.css' + q));
    assert.deepStrictEqual(U.assetList(html, null), []);
  });
  await t('tải trước báo tiến độ tới đủ số tệp, tệp lỗi vẫn đi tiếp', async () => {
    const html = require('fs').readFileSync(__dirname + '/../index.html', 'utf8');
    const seen = []; let last = null;
    const f = async (u) => { seen.push(u); if (u.indexOf('index.html') === 0) return { text: async () => html, headers: H('Thu, 24 Dec 2026 11:30:00 GMT') }; if (u.indexOf('core.js') >= 0) throw new Error('mạng'); return { arrayBuffer: async () => new ArrayBuffer(1) }; };
    const r = await U.prefetch(f, (d, tot, sec) => { last = [d, tot, sec]; });
    assert.strictEqual(r.done, r.total); assert.strictEqual(last[0], last[1]); assert.strictEqual(last[2], 0);
    assert.strictEqual(seen.length, r.total);
  });
  console.log(`\n${n} test đạt`);
})();
