// Thử Kho file bản máy tính: node test/folders-pc.e2e.mjs (cần máy chủ tại http://localhost:8123/)
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const base = process.env.BASE || 'http://localhost:8123/', shots = process.env.SHOTS || '/tmp/mk/pc-';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = [], log = []; p.on('pageerror', e => errs.push(e.message));
const ok = (n, c, x) => log.push((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x)));
await p.goto(base + 'desktop/index.html#files'); await p.waitForTimeout(4000);
await p.evaluate(async () => {
  const mk = c => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 200; cv.height = 150; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 200, 150); cv.toBlob(r, 'image/jpeg'); });
  const fs = []; for (const [n, c] of [['site-01.jpg', '#4a86c5'], ['mai-nha.jpg', '#d9873f'], ['inverter.jpg', '#5aa17a'], ['hop.jpg', '#8e6bb8']]) fs.push(new File([await mk(c)], n, { type: 'image/jpeg' }));
  fs.push(new File(['a'.repeat(3000)], 'Bao-gia.xlsx', { type: 'application/vnd.ms-excel' }));
  await SalesHub.files.add(fs); await SalesHub.folders.create('Dự án Bình Dương', '');
});
await p.waitForTimeout(1500);
const L = (s, o) => p.locator(s, o);
ok('trang Kho file có 3 kho và cây thư mục', await L('.kt').count() === 3 && await L('#pfT .tn').count() >= 5, [await L('.kt').count(), await L('#pfT .tn').count()]);
ok('thư mục mới hiện ở Thư mục của tôi', await L('#pfL .pit[data-dz]').count() === 1);
await p.screenshot({ path: shots + '1-home.png' });
await L('.kt').nth(1).click(); await p.waitForTimeout(500);
ok('Kho ảnh có 4 ảnh + thư mục mặc định', await L('#pfL .pit').count() === 5 && await L('#pfL .pit[data-it^="f:"]').count() === 4, await L('#pfL .pit').count());
// chọn 2 ảnh bằng Ctrl+click rồi kéo vào thư mục của tôi
const imgs = L('#pfL .pit[data-it^="f:"]');
await imgs.nth(0).click(); await imgs.nth(1).click({ modifiers: ['Control'] });
ok('chọn 2 mục', Object.keys(await p.evaluate(() => DK.pfState().pick)).length === 2);
await p.screenshot({ path: shots + '2-chon.png' });
await imgs.nth(0).dragTo(L('#pfT .tn', { hasText: 'Dự án' }).first()); await p.waitForTimeout(900);
ok('kéo thả: ảnh vẫn ở Kho ảnh', await L('#pfL .pit[data-it^="f:"]').count() === 4);
await L('#pfT .tn', { hasText: 'Dự án' }).first().click(); await p.waitForTimeout(500);
ok('thư mục Dự án có 2 ảnh', await L('#pfL .pit').count() === 2, await L('#pfL .pit').count());
// Ctrl+A, Ctrl+C, dán vào thư mục khác
await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c'); await p.waitForTimeout(200);
ok('đã nhớ khi sao chép', await p.evaluate(() => SalesHub.folders.clip() && SalesHub.folders.clip().items.length) === 2);
await p.click('[data-a=pfnew]'); await p.fill('#pfName', 'Ảnh đẹp'); await p.click('.sh-sheet [data-a=ok]'); await p.waitForTimeout(700);
await L('#pfL .pit[data-dz]').first().click(); await p.keyboard.press('Control+v'); await p.waitForTimeout(1000);
await L('#pfL .pit[data-dz]').first().dblclick(); await p.waitForTimeout(600);
ok('dán vào thư mục con tạo 2 bản sao', await L('#pfL .pit').count() === 2, await L('#pfL .pit').count());
await p.screenshot({ path: shots + '3-trong-thu-muc.png' });
// chuột phải
await L('#pfL .pit').first().click({ button: 'right' }); await p.waitForTimeout(300);
ok('chuột phải hiện menu', await L('.pcm button').count() >= 5, await L('.pcm button').allInnerTexts());
await p.screenshot({ path: shots + '4-menu.png' });
await p.keyboard.press('Escape'); await p.mouse.click(700, 400);
// 3 kiểu xem
for (const m of ['S', 'L', 'R']) { await p.click('[data-a="pfmode:' + m + '"]'); await p.waitForTimeout(400); await p.screenshot({ path: shots + '5-' + m + '.png' }); }
// xóa bằng phím Delete
await L('#pfL .pit').first().click(); await p.keyboard.press('Delete'); await p.waitForTimeout(400); await p.click('.sh-sheet [data-a=ok]'); await p.waitForTimeout(900);
ok('Delete xóa 1 file', await L('#pfL .pit').count() === 1, await L('#pfL .pit').count());
// kéo khung chọn
await p.click('[data-a="pfmode:L"]'); await p.waitForTimeout(300);
await L('#pfT .tn', { hasText: 'Dự án' }).first().click(); await p.waitForTimeout(500);
const box = await L('#pfS').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height - 20); await p.mouse.down(); await p.mouse.move(box.x + 5, box.y + 5, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
const np = Object.keys(await p.evaluate(() => DK.pfState().pick)).length, ni = await L('#pfL .pit').count();
ok('kéo khung chọn hết', np === ni && ni > 0, [np, ni]);
console.log(log.join('\n')); console.log('lỗi trang:', errs.length, errs.join('|'));
await b.close(); process.exit(log.some(l => l.startsWith('FAIL')) || errs.length ? 1 : 0);
