// Kiểm sao lưu: Ví luôn vào gói, Kho file theo lựa chọn. node test/backup-wallet.e2e.mjs (máy chủ 8123)
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 393, height: 852 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8123/'); await p.waitForTimeout(2500);
const out = await p.evaluate(async () => {
  const log = [], ok = (n, c, x) => log.push((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x)));
  const mk = () => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 20; cv.height = 15; cv.getContext('2d').fillRect(0, 0, 20, 15); cv.toBlob(r, 'image/jpeg'); });
  const blob = await mk();
  // Ví: 1 khung, 1 ảnh
  await new Promise((res, rej) => { const q = indexedDB.open('sh-wallet', 1); q.onupgradeneeded = () => { ['k', 'b'].forEach(s => { if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s, { keyPath: 'id' }); }); }; q.onsuccess = () => { const t = q.result.transaction(['k', 'b'], 'readwrite'); t.objectStore('k').put({ id: 'kW1', f: 'g1', name: 'CCCD', emo: '🪪', photos: [{ id: 'pW1', w: 20, h: 15 }] }); t.objectStore('b').put({ id: 'pW1', blob }); t.oncomplete = () => { q.result.close(); res(); }; }; q.onerror = rej; });
  await SalesHub.files.add([new File([blob], 'hop.jpg', { type: 'image/jpeg' })]);
  await SalesHub.folders.create('Dự án', '');
  // 1. mặc định tắt Kho file
  localStorage.removeItem('saleshub.backup.files');
  let g = await SalesHub.backup.collect();
  ok('gói có Ví', !!g.data.wallet && g.data.wallet.frames.length === 1 && Object.keys(g.files).some(k => k.startsWith('wal/')), Object.keys(g.files));
  ok('Kho file tắt thì không vào gói', !Object.keys(g.files).some(k => k.startsWith('kho/')) && g.data.khoOn === false);
  // 2. bật Kho file
  localStorage.setItem('saleshub.backup.files', '1');
  g = await SalesHub.backup.collect();
  ok('Kho file bật thì vào gói', Object.keys(g.files).some(k => k.startsWith('kho/')) && g.data.khoFolders.length >= 1 && g.data.khoRecords.length >= 1, [Object.keys(g.files), g.data.khoFolders && g.data.khoFolders.length]);
  // 3. xóa rồi khôi phục
  const saved = JSON.parse(JSON.stringify({ data: g.data })), files = g.files;
  await new Promise(res => { const q = indexedDB.open('sh-wallet'); q.onsuccess = () => { const t = q.result.transaction(['k', 'b'], 'readwrite'); t.objectStore('k').clear(); t.objectStore('b').clear(); t.oncomplete = () => { q.result.close(); res(); }; }; });
  await SalesHub.backup.restore({ data: saved.data, files });
  const fr = await SalesHub.wallet.list(); ok('khôi phục Ví', fr.length === 1 && fr[0].name === 'CCCD', fr.length);
  const all = await SalesHub.files.list(); ok('khôi phục Kho file', all.some(r => r.name === 'hop.jpg'), all.map(r => r.name));
  ok('khôi phục thư mục', SalesHub.folders.subs('').some(s => s.name === 'Dự án'), SalesHub.folders.subs('').map(s => s.name));
  return log;
});
console.log(out.join('\n')); console.log('lỗi trang:', errs.length, errs.join('|'));
await b.close(); process.exit(out.some(l => l.startsWith('FAIL')) || errs.length ? 1 : 0);
