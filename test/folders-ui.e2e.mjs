// Thử giao diện điện thoại của Kho file (bấm, chọn nhiều, giữ, kéo): node test/folders-ui.e2e.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const base = process.env.BASE || 'http://localhost:8123/', shots = process.env.SHOTS || '/tmp/mk/ui-';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 })).newPage();
const errs = [], log = []; p.on('pageerror', e => errs.push(e.message));
const ok = (n, c, x) => log.push((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x)));
await p.goto(base); await p.waitForTimeout(2500);
await p.evaluate(async () => {
  const mk = c => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 200; cv.height = 150; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 200, 150); cv.toBlob(r, 'image/jpeg'); });
  const fs = []; for (const [n, c] of [['site-01.jpg', '#4a86c5'], ['mai-nha.jpg', '#d9873f'], ['inverter.jpg', '#5aa17a'], ['hop.jpg', '#8e6bb8']]) fs.push(new File([await mk(c)], n, { type: 'image/jpeg' }));
  fs.push(new File(['a'.repeat(3000)], 'Bao-gia.xlsx', { type: 'application/vnd.ms-excel' }));
  await SalesHub.files.add(fs); SalesHub.files.open();
});
await p.waitForTimeout(1200);
const T = s => p.locator('.kf-ov ' + s);
// 1. tạo thư mục từ trang chủ
await T('[data-a=newf]').first().click(); await p.fill('#kfName', 'Dự án Bình Dương'); await p.click('.sh-sheet [data-a=ok]'); await p.waitForTimeout(500);
ok('thư mục mới hiện ở trang chủ', await T('[data-t=g]').count() === 1);
// 2. vào Kho ảnh, chọn nhiều, Di chuyển tới thư mục của tôi
await T('.kfk.img').click(); await p.waitForTimeout(600);
ok('Kho ảnh có 4 ảnh', await T('[data-t=f]').count() === 4, await T('[data-t=f]').count());
await T('[data-a=sel]').click(); await p.waitForTimeout(200);
await T('[data-t=f]').nth(0).click(); await T('[data-t=f]').nth(1).click();
ok('thanh dưới hiện khi chọn', await T('.kf-dock.sb').count() === 1);
await p.screenshot({ path: shots + '1-chon.png' });
await T('[data-a=moveSel]').click(); await p.waitForTimeout(500);
await p.click('.kf-pick [data-w]:has-text("Dự án")'); await p.waitForTimeout(200);
await p.screenshot({ path: shots + '2-di-chuyen.png' });
await p.click('.sh-sheet [data-a=ok]'); await p.waitForTimeout(800);
ok('ảnh vẫn còn trong kho sau khi thêm vào thư mục', await T('[data-t=f]').count() === 4, await T('[data-t=f]').count());
// 3. về trang chủ, mở thư mục, xem 2 file
await T('[data-a=back]').click(); await p.waitForTimeout(400);
await T('[data-t=g]').first().click(); await p.waitForTimeout(600);
ok('thư mục có 2 file', await T('[data-t=f]').count() === 2, await T('[data-t=f]').count());
await p.screenshot({ path: shots + '3-trong-thu-muc.png' });
// 4. giữ file để mở menu
const box = await T('[data-t=f]').first().boundingBox();
await p.mouse.move(box.x + 40, box.y + 40); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.up(); await p.waitForTimeout(300);
ok('giữ file hiện menu', await p.locator('.kf-cm').count() === 1);
await p.screenshot({ path: shots + '4-menu.png' });
await p.click('.kf-cm [data-x=copy]'); await p.waitForTimeout(300);
ok('có thanh Dán sau khi chép', await T('.kf-dock.pb').count() === 1);
await T('[data-a=paste]').click(); await p.waitForTimeout(900);
ok('dán tạo thêm bản sao', await T('[data-t=f]').count() === 3, await T('[data-t=f]').count());
// 5. kéo file sang thư mục khác: tạo thư mục con rồi kéo
await T('[data-a=newf]').first().click(); await p.fill('#kfName', 'Ảnh đẹp'); await p.click('.sh-sheet [data-a=ok]'); await p.waitForTimeout(500);
const f = await T('[data-t=f]').first().boundingBox(), g = await T('[data-t=g]').first().boundingBox();
await p.mouse.move(f.x + 40, f.y + 40); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.move(f.x + 60, f.y + 20, { steps: 4 }); await p.mouse.move(g.x + 40, g.y + 40, { steps: 8 });
await p.screenshot({ path: shots + '5-keo.png' });
await p.mouse.up(); await p.waitForTimeout(900);
ok('kéo thả chuyển file vào thư mục con', await T('[data-t=f]').count() === 2 && await T('[data-t=g]').first().locator('small').innerText() === '1 file', [await T('[data-t=f]').count(), await T('[data-t=g]').first().locator('small').innerText()]);
// 6. 3 kiểu xem
for (const m of ['R', 'S', 'L']) { await T('[data-a=mode][data-m=' + m + ']').click(); await p.waitForTimeout(300); await p.screenshot({ path: shots + '6-' + m + '.png' }); }
// 7. xóa nhiều
await T('[data-a=sel]').click(); await T('[data-t=f]').first().click(); await T('[data-a=delSel]').click(); await p.waitForTimeout(300);
await p.click('.sh-sheet [data-a=ok]'); await p.waitForTimeout(800);
ok('xóa file trong thư mục', await T('[data-t=f]').count() === 1, await T('[data-t=f]').count());
console.log(log.join('\n')); console.log('lỗi trang:', errs.length, errs.join('|'));
await b.close(); process.exit(log.some(l => l.startsWith('FAIL')) || errs.length ? 1 : 0);
