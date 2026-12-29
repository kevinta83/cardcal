// Thao tác trên trang hóa đơn của Vietnam Airlines. Mỗi hàm mở trang, làm đúng một việc rồi trả ảnh chụp.
export const SITE = 'https://einvoice.vietnamairlines.com/invoiceonline1a';
const fail = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra);
const same = (a, b) => String(a || '').replace(/\s+/g, ' ').trim().toLowerCase() === String(b || '').replace(/\s+/g, ' ').trim().toLowerCase();

async function shot(page, sel) {
  const el = await page.$(sel);
  return 'data:image/jpeg;base64,' + await (el || page).screenshot({ type: 'jpeg', quality: 80, encoding: 'base64' });
}
const reply = (page, path) => page.waitForResponse((r) => r.url().includes('/invoiceonline1a/' + path), { timeout: 20000 });

export async function search(page, { ticket, email }, site = SITE) {
  await page.setViewport({ width: 420, height: 900, deviceScaleFactor: 2 });
  await page.goto(site, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.evaluate(() => { if (window.swal && swal.close) swal.close(); }); // bảng thông báo bảo hiểm hiện lúc mở trang
  await page.type('#form_ticket_number', ticket);
  await page.type('#form_email', email);
  const [res] = await Promise.all([reply(page, 'tktlist'), page.evaluate(() => bntSear())]);
  const data = await res.json();
  if (!data.success) throw fail('notfound', data.message, { shot: await shot(page, '#form1') });
  const row = (data.rows || []).find((r) => String(r.TKT_NO) === ticket);
  if (!row) throw fail('notfound', '', { shot: await shot(page, '#form1') });
  await new Promise((ok) => setTimeout(ok, 700));
  return {
    row: { ticket, last: row.LASTNAME || '', first: row.FIRSTNAME || '', date: row.LOCALISSUEDATETIME_F || '', cur: row.CURR || '', registered: row.IS_GROUP === 'True' || !row.CURR },
    shot: await shot(page, '#div_InvoiceFrame'),
  };
}

async function fillCompany(page, tax) {
  await page.type('#form_company_tax', tax);
  const [res] = await Promise.all([reply(page, 'GetComInfo'), page.evaluate(() => getCom())]);
  const data = await res.json();
  if (!data.success || !data.rows || !data.rows[0]) throw fail('notax', data.message);
  await new Promise((ok) => setTimeout(ok, 500));
  return page.evaluate(() => ({ name: document.querySelector('#form_company_name').value, address: document.querySelector('#form_company_address').value }));
}

export async function company(page, input, site) {
  const found = await search(page, input, site);
  const com = await fillCompany(page, input.tax);
  return { ...com, row: found.row, shot: await shot(page, '#form1') };
}

// Đăng ký thật. Chỉ bấm khi vé còn đăng ký được và tên, địa chỉ đúng y như người dùng đã duyệt.
export async function register(page, input, site) {
  const found = await search(page, input, site);
  if (found.row.registered) throw fail('registered', '', { shot: found.shot });
  if (found.row.cur !== 'VND') throw fail('currency', '', { shot: found.shot });
  const com = await fillCompany(page, input.tax);
  if (!same(com.name, input.name) || !same(com.address, input.address)) throw fail('mismatch', '', { shot: await shot(page, '#form1') });
  const picked = await page.evaluate(() => $('#dg').datagrid('getSelections').map((r) => String(r.TKT_NO)));
  if (picked.length !== 1 || picked[0] !== input.ticket) throw fail('selection', picked.join(', '), { shot: await shot(page, '#form1') }); // không đăng ký kèm vé khác
  await page.evaluate(() => { document.querySelector('#form_ck_buyer_name').checked = true; document.querySelector('#form_ck_buyer_address').checked = true; });
  const done = reply(page, 'dangky');
  await page.evaluate(() => bntDangKy());
  await page.waitForSelector('.swal-button--confirm', { visible: true, timeout: 8000 });
  await page.click('.swal-button--confirm');
  const data = await (await done).json();
  if (!data.success) throw fail('refused', data.message, { shot: await shot(page, '#form1') });
  // Tra cứu lại trên trang mới để thấy vé đã ghi nhận; lỗi ở bước này không được biến thành "đăng ký hỏng"
  try { const again = await search(page, input, site); return { ok: true, row: again.row, shot: again.shot }; }
  catch (e) { return { ok: true, row: found.row, shot: e.shot || '' }; }
}
