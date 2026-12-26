// Kiểm thư mục Kho file trong trình duyệt thật: node test/folders.e2e.mjs (cần máy chủ tại http://localhost:8123/)
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const base = process.env.BASE || 'http://localhost:8123/';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 393, height: 852 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(base); await p.waitForTimeout(2500);
const out = await p.evaluate(async () => {
  const SH = SalesHub, F = SH.files, FD = SH.folders, log = [], ok = (n, c, x) => log.push([c ? 'ok ' : 'FAIL ', n, c ? '' : JSON.stringify(x)].join(' '));
  const mk = c => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 40; cv.height = 30; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 40, 30); cv.toBlob(r, 'image/jpeg'); });
  await FD.ready();
  await F.add([new File([await mk('#c33')], 'a.jpg', { type: 'image/jpeg' }), new File([await mk('#3c3')], 'b.jpg', { type: 'image/jpeg' }), new File([await mk('#33c')], 'c.jpg', { type: 'image/jpeg' }), new File(['x'.repeat(500)], 'bg.xlsx', { type: 'application/vnd.ms-excel' }), new File(['v'.repeat(500)], 'v.mp4', { type: 'video/mp4' })]);
  let all = await F.list(); const key = n => all.find(r => r.name === n).k, rec = n => all.find(r => r.name === n);
  const A = await FD.create('Dự án', ''), H = await FD.create('Hiện trường', 'k:img');
  ok('tạo thư mục', !!A && !!H);
  try { await FD.create('Dự án', ''); ok('trùng tên bị chặn', false); } catch (e) { ok('trùng tên bị chặn', e.message === 'dup'); }
  try { await FD.create('x', 'dfl:vid'); ok('không tạo trong thư mục mặc định', false); } catch (e) { ok('không tạo trong thư mục mặc định', true); }
  ok('kho ảnh có 3 ảnh', FD.files('k:img', all).length === 3, FD.files('k:img', all).map(r => r.name));
  ok('video nằm ở thư mục Video, không ở gốc Kho file khác', FD.files('dfl:vid', all).length === 1 && FD.files('k:oth', all).every(r => r.kind !== 'vid'));
  // Cắt từ kho vào Thư mục của tôi: file vẫn ở kho (nằm cả hai nơi)
  let r = await FD.run([{ t: 'f', k: key('a.jpg') }, { t: 'f', k: key('bg.xlsx') }], 'cut', 'k:img', A); all = await F.list();
  ok('thêm vào thư mục của tôi', r.n === 2 && r.link === 2, r);
  ok('file vẫn còn trong kho', FD.files('k:img', all).some(x => x.name === 'a.jpg') && FD.files('k:oth', all).some(x => x.name === 'bg.xlsx'));
  ok('file nằm trong thư mục', FD.files(A, all).length === 2);
  // Vào thư mục con của kho: chuyển hẳn
  r = await FD.run([{ t: 'f', k: key('b.jpg') }], 'cut', 'k:img', H); all = await F.list();
  ok('chuyển vào thư mục trong kho', FD.files(H, all).length === 1 && !FD.files('k:img', all).some(x => x.name === 'b.jpg'), r);
  r = await FD.run([{ t: 'f', k: key('bg.xlsx') }], 'cut', A, H); ok('file khác loại bị từ chối', r.bad === 1 && r.why === 'kind', r);
  // Sao chép
  r = await FD.run([{ t: 'f', k: key('a.jpg') }], 'copy', A, A); all = await F.list();
  ok('sao chép tạo bản thật', r.n === 1 && all.filter(x => /^a( - Copy)?\.jpg$/.test(x.name)).length === 2 && FD.files(A, all).some(x => x.name === 'a - Copy.jpg'), FD.files(A, all).map(x => x.name));
  // Dán qua bộ nhớ tạm
  FD.setClip('cut', [{ t: 'f', k: key('c.jpg') }], 'k:img'); r = await FD.paste(A); all = await F.list();
  ok('dán xong xóa bộ nhớ tạm khi cắt', FD.clip() === null && FD.files(A, all).some(x => x.name === 'c.jpg'), r);
  // Xóa ở kho khi còn nằm trong thư mục của tôi: file chỉ biến mất khỏi kho
  await FD.delOne(rec('c.jpg'), 'k:img'); all = await F.list();
  ok('xóa ở kho, thư mục còn giữ', all.some(x => x.name === 'c.jpg') && !FD.files('k:img', all).some(x => x.name === 'c.jpg') && FD.files(A, all).some(x => x.name === 'c.jpg'));
  await FD.delOne(rec('c.jpg'), A); all = await F.list();
  ok('xóa nốt ở thư mục thì mất hẳn', !all.some(x => x.name === 'c.jpg'));
  // Xóa ở thư mục của tôi: file còn trong kho
  await FD.delOne(rec('a.jpg'), A); all = await F.list();
  ok('xóa ở thư mục, kho còn file', FD.files('k:img', all).some(x => x.name === 'a.jpg') && !FD.files(A, all).some(x => x.name === 'a.jpg'));
  // Thư mục: đổi tên, chuyển, chặn vòng
  const B = await FD.create('Con', A); await FD.rename(B, 'Con 2');
  ok('đổi tên', FD.name(B) === 'Con 2');
  r = await FD.run([{ t: 'g', id: A }], 'cut', '', B); ok('không đưa thư mục vào chính nó', r.bad === 1 && r.why === 'self', r);
  r = await FD.run([{ t: 'g', id: B }], 'cut', A, ''); ok('chuyển thư mục ra gốc', FD.subs('').some(s => s.id === B), r);
  r = await FD.run([{ t: 'g', id: B }], 'cut', '', H); ok('thư mục của tôi không vào thư mục trong kho', r.bad === 1 && r.why === 'scope', r);
  r = await FD.run([{ t: 'g', id: A }], 'copy', '', ''); ok('sao chép thư mục', r.n === 1 && FD.subs('').filter(s => /^Dự án/.test(s.name)).length === 2, FD.subs('').map(s => s.name));
  const n0 = (await F.list()).length; await FD.delFolder(A); all = await F.list();
  ok('xóa thư mục của tôi không mất file ở kho', all.length === n0 - 0 || all.length === n0, [all.length, n0]);
  await FD.delFolder(H); all = await F.list(); ok('xóa thư mục trong kho xóa cả file', !all.some(x => x.name === 'b.jpg'));
  ok('home: file không thể đặt ở gốc', (await FD.run([{ t: 'f', k: key('a.jpg') }], 'cut', 'k:img', '')).why === 'root');
  return log;
});
console.log(out.join('\n')); console.log('lỗi trang:', errs.length, errs.join('|'));
await b.close();
process.exit(out.some(l => l.startsWith('FAIL')) || errs.length ? 1 : 0);
