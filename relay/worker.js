/* MeishiDesk — trạm kết nối (Cloudflare Worker + Durable Object, gói miễn phí).
 * Giúp hai máy tìm nhau: chuyển nguyên văn các gói đã mã hoá giữa những máy đang mở cùng một phòng.
 * Thêm một hộp thư tạm cho Công tác chung: gói đã mã hoá (máy chủ không đọc được) nằm lại tối đa 14 ngày cho đến khi
 * chủ phòng mở app lấy về và báo đã nhận, lúc đó xoá ngay. Không ghi nhật ký nội dung. Dữ liệu và file khác vẫn đi thẳng giữa hai máy.
 * Riêng hộp nhận file (/in/) giữ file do Phím tắt gửi lên (không mã hoá) cho đến khi app lấy về, tối đa 7 ngày. */
const MAX = 32 * 1024, MAX_PEERS = 16, BOX_MAX = 200, BOX_TTL = 14 * 864e5;
const ORIGINS = [/^https:\/\/kevinta83\.github\.io$/, /^https?:\/\/tauri\.localhost$/, /^tauri:\/\/localhost$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), m = /^\/r\/([A-Za-z0-9_-]{16,64})$/.exec(url.pathname);
    if (url.pathname.startsWith('/in/')) return inboxRoute(req, env, ctx, url);
    if (url.pathname === '/') return new Response('MeishiDesk relay');
    if (!m) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!ORIGINS.some((r) => r.test(req.headers.get('Origin') || ''))) return new Response('Forbidden', { status: 403 });
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(url.searchParams.get('d') || '')) return new Response('Bad device', { status: 400 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

/* Hộp nhận file: Phím tắt iPhone gửi file lên /in/<mã nhận>, app lấy về Kho file rồi xoá ngay.
 * Mỗi mã nhận có một phòng riêng (Durable Object ROOM, tên 'in:<mã>'): file vừa lên là app đang mở được báo ngay qua WebSocket
 * /in/<mã>/live, không phải dò. File tự hết hạn sau 7 ngày. Mã nhận = SHA-256 của khoá bí mật chỉ app giữ.
 * INBOX_KV là chỗ chứa cũ: lần đầu mở phòng thì chuyển file còn chờ sang, sau đó không dùng nữa. */
const FILE_MAX = 25 * 1024 * 1024, INBOX_FILES = 60, INBOX_TOTAL = 200 * 1024 * 1024, FILE_TTL = 7 * 864e5, CHUNK = 1024 * 1024;
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const say = (msg, status, headers) => new Response(msg, { status: status || 200, headers: Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, headers) });
const owns = async (key, box) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key || '')))) === box;

async function inboxRoute(req, env, ctx, url) {
  const m = /^\/in\/([A-Za-z0-9_-]{43})(?:\/([a-z0-9]{6,30}|live))?$/.exec(url.pathname);
  if (!m) return say('Địa chỉ nhận không đúng', 404);
  const box = m[1], id = m[2], room = env.ROOM.get(env.ROOM.idFromName('in:' + box));
  const ask = (op, init) => room.fetch('https://in/in/' + op + (op.includes('?') ? '&' : '?') + 'box=' + box, init);
  const origin = req.headers.get('Origin') || '', known = ORIGINS.some((r) => r.test(origin));
  if (id === 'live') { // app đang mở: khoá gửi trong Sec-WebSocket-Protocol để không nằm trên địa chỉ
    const key = req.headers.get('Sec-WebSocket-Protocol') || '';
    if (req.headers.get('Upgrade') !== 'websocket') return say('WebSocket only', 426);
    if (!known || !(await owns(key, box))) return say('Forbidden', 403);
    return ask('live', { headers: { Upgrade: 'websocket', 'Sec-WebSocket-Protocol': key } });
  }
  const cors = known ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, DELETE', 'Access-Control-Allow-Headers': 'X-Key', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: known ? 204 : 403, headers: cors });
  if (req.method !== 'POST' && !(await owns(req.headers.get('X-Key'), box))) return say('Forbidden', 403, cors); // đọc và xoá: chỉ app có khoá
  const res = await inboxHandle(req, ctx, id, ask);
  const out = new Response(res.body, res);
  for (const k in cors) out.headers.set(k, cors[k]);
  return out;
}

async function inboxHandle(req, ctx, id, ask) {
  if (req.method === 'POST') {
    if (id) return say('Địa chỉ nhận không đúng', 404);
    const soon = ask('soon', { method: 'POST' }).catch(() => { }); ctx.waitUntil(soon); // báo app có file đang tới, trong lúc file còn đang tải lên
    const no = (msg, status) => { ctx.waitUntil(soon.then(() => ask('stop', { method: 'POST' })).catch(() => { })); return say(msg, status); };
    let body; try { body = await req.arrayBuffer(); } catch { return no('Gửi chưa xong, thử lại', 400); }
    if (!body.byteLength) return no('Không có file để gửi', 400);
    if (body.byteLength > FILE_MAX) return no('File lớn hơn 25 MB, chưa gửi được', 413);
    const bytes = new Uint8Array(body), pdf = String.fromCharCode(...bytes.subarray(0, 4)) === '%PDF';
    // Tên file: bỏ mọi đoạn địa chỉ (http..., khoá /in/...) nếu Phím tắt lỡ gửi kèm, rồi thêm đuôi theo nội dung
    let name = (new URL(req.url).searchParams.get('name') || '').replace(/https?:\/\/\S*/gi, ' ').replace(/\/in\/\S*/g, ' ').replace(/[A-Za-z0-9_-]{43}/g, ' ').replace(/[\u0000-\u001f\\/]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
    const magic = { jpg: [0xFF, 0xD8, 0xFF], png: [0x89, 0x50, 0x4E, 0x47], pdf: [0x25, 0x50, 0x44, 0x46] }, kind = Object.keys(magic).find(k => magic[k].every((v, i) => bytes[i] === v)) || '';
    if (!name) name = 'File';
    if (pdf && !/\.pdf$/i.test(name)) name += '.pdf';
    else if (kind && kind !== 'pdf' && !/\.(jpe?g|png)$/i.test(name)) name += '.' + kind;
    const type = pdf ? 'application/pdf' : (req.headers.get('Content-Type') || '').slice(0, 100);
    await soon;
    return ask('put?name=' + encodeURIComponent(name) + '&type=' + encodeURIComponent(type), { method: 'POST', body });
  }
  if (req.method === 'GET') return ask(id ? 'get?id=' + id : 'list');
  if (req.method === 'DELETE') return id ? ask('del?id=' + id, { method: 'POST' }) : say('ok');
  return say('Not found', 404);
}

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // giữ kết nối mà không đánh thức phòng
  }
  fetch(req) {
    const u = new URL(req.url); if (u.pathname.startsWith('/in/')) return this.inbox(req, u.pathname.slice(4), u.searchParams);
    const d = new URL(req.url).searchParams.get('d'), all = this.ctx.getWebSockets();
    all.filter((w) => this.id(w) === d).forEach((w) => { w.serializeAttachment({ d: '' }); w.close(4001, 'replaced'); });
    const others = all.filter((w) => this.id(w) && this.id(w) !== d);
    if (others.length >= MAX_PEERS) return new Response('Room full', { status: 429 });
    const owner = new URL(req.url).searchParams.get('o') === '1';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ d, o: owner });
    server.send(JSON.stringify({ t: 'peers', l: others.map((w) => this.id(w)) }));
    this.cast({ t: 'join', d }, server);
    if (owner) this.pending(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  /* ---------- phòng nhận file: f:<id> = thông tin, c:<id>:<số> = từng khúc 1 MB ---------- */
  async files() { return [...(await this.ctx.storage.list({ prefix: 'f:' })).values()].sort((x, y) => x.t - y.t || (x.id < y.id ? -1 : 1)); }
  tell(o) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets('in')) try { w.send(s); } catch { /* app vừa đóng */ } }
  async store(f, buf) {
    const o = { ['f:' + f.id]: f };
    for (let i = 0; i < f.n; i++) o['c:' + f.id + ':' + String(i).padStart(3, '0')] = buf.slice(i * CHUNK, (i + 1) * CHUNK);
    await this.ctx.storage.put(o);
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(f.t + FILE_TTL);
  }
  async wipe(f) { await this.ctx.storage.delete(['f:' + f.id, ...Array.from({ length: f.n }, (_, i) => 'c:' + f.id + ':' + String(i).padStart(3, '0'))]); }
  // Chuyển một lần từ KV cũ: mã đã đăng ký và các file còn chờ
  move(box) {
    return this.moving || (this.moving = (async () => {
      const kv = this.env.INBOX_KV; if (!kv || await this.ctx.storage.get('mig')) return;
      if (await kv.get('r:' + box)) await this.ctx.storage.put('reg', 1);
      for (const k of (await kv.list({ prefix: 'm:' + box + ':' })).keys) {
        const buf = await kv.get(k.name, 'arrayBuffer'); if (!buf) continue;
        await this.store(Object.assign({}, k.metadata, { id: k.name.slice(46), size: buf.byteLength, n: Math.ceil(buf.byteLength / CHUNK) }), buf);
        await kv.delete(k.name);
      }
      await this.ctx.storage.put('mig', 1);
    })().catch((e) => { this.moving = null; console.warn('move', e); }));
  }
  async inbox(req, op, q) {
    if (op === 'soon' || op === 'stop') { this.tell({ t: op }); return say('ok'); }
    await this.move(q.get('box'));
    const S = this.ctx.storage, id = q.get('id');
    if (op === 'live') {
      await S.put('reg', 1);
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server, ['in']); server.serializeAttachment({ in: 1 });
      server.send(JSON.stringify({ t: 'list', l: await this.files() }));
      return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': req.headers.get('Sec-WebSocket-Protocol') } });
    }
    if (op === 'list') { await S.put('reg', 1); return Response.json(await this.files()); }
    if (op === 'put') {
      const no = (msg, status) => { this.tell({ t: 'stop' }); return say(msg, status); };
      if (!(await S.get('reg'))) return no('Địa chỉ nhận chưa đúng. Mở MeishiDesk, sao chép lại địa chỉ.', 404);
      const buf = await req.arrayBuffer(), have = await this.files();
      if (have.length >= INBOX_FILES || have.reduce((s, f) => s + f.size, buf.byteLength) > INBOX_TOTAL) return no('Hộp nhận đã đầy. Mở MeishiDesk để lấy file về.', 429);
      const t = Date.now(), f = { id: t.toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0'), name: q.get('name'), type: q.get('type'), size: buf.byteLength, t, n: Math.ceil(buf.byteLength / CHUNK) };
      await this.store(f, buf); this.tell({ t: 'new', f });
      return say('Đã gửi vào MeishiDesk: ' + f.name);
    }
    const f = id && await S.get('f:' + id);
    if (op === 'del') { if (f) await this.wipe(f); return say('ok'); }
    if (op !== 'get' || !f) return say('Not found', 404);
    const all = await S.list({ prefix: 'c:' + id + ':' });
    return new Response(new Blob([...all.values()]), { headers: { 'Content-Type': 'application/octet-stream' } });
  }
  id(w) { return (w.deserializeAttachment() || {}).d || ''; }
  isOwner(w) { return !!(w.deserializeAttachment() || {}).o; }
  // Hộp thư: chỉ giữ gói đã mã hoá, tối đa BOX_MAX gói, mỗi gói không quá MAX ký tự, quá BOX_TTL thì bỏ
  async list() {
    const all = await this.ctx.storage.list({ prefix: 'b:' }), now = Date.now(), out = [], old = [];
    for (const [k, v] of all) { if (now - v.t > BOX_TTL) old.push(k); else out.push({ i: k.slice(2), m: v.m, t: v.t }); }
    if (old.length) await this.ctx.storage.delete(old);
    return out;
  }
  async pending(ws) { const l = await this.list(); if (l.length) try { ws.send(JSON.stringify({ t: 'box', l })); } catch { /* máy vừa rời phòng */ } }
  async keep(ws, o) {
    if (typeof o.m !== 'string' || !/^[\w-]{6,40}$/.test(o.i || '')) return;
    const l = await this.list();
    if (l.length >= BOX_MAX) return ws.send(JSON.stringify({ t: 'full', i: o.i }));
    const t = Date.now(); await this.ctx.storage.put('b:' + o.i, { m: o.m, t });
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(t + BOX_TTL + 60000);
    ws.send(JSON.stringify({ t: 'ok', i: o.i }));
    const rec = JSON.stringify({ t: 'box', l: [{ i: o.i, m: o.m, t }] });
    for (const w of this.ctx.getWebSockets()) if (w !== ws && this.id(w) && this.isOwner(w)) try { w.send(rec); } catch { /* máy vừa rời phòng */ }
  }
  async alarm() {
    const fs = await this.files();
    if (fs.length) { for (const f of fs) if (Date.now() - f.t >= FILE_TTL) await this.wipe(f); const r = await this.files(); if (r.length) await this.ctx.storage.setAlarm(r[0].t + FILE_TTL); return; }
    const l = await this.list(); if (l.length) await this.ctx.storage.setAlarm(Math.min(...l.map((x) => x.t)) + BOX_TTL + 60000);
  }
  cast(o, except, to) {
    const s = JSON.stringify(o);
    for (const w of this.ctx.getWebSockets()) if (w !== except && this.id(w) && (!to || this.id(w) === to)) try { w.send(s); } catch { /* máy vừa rời phòng */ }
  }
  webSocketMessage(ws, msg) {
    if ((ws.deserializeAttachment() || {}).in) return;
    if (typeof msg !== 'string' || msg.length > MAX) return ws.close(1009, 'too big');
    let o; try { o = JSON.parse(msg); } catch { return; }
    if (o && o.q) return this.keep(ws, o);
    if (o && Array.isArray(o.a)) { if (this.isOwner(ws)) return this.ctx.storage.delete(o.a.filter((x) => typeof x === 'string' && /^[\w-]{6,40}$/.test(x)).slice(0, 200).map((x) => 'b:' + x)); return; }
    if (!o || typeof o.m !== 'string') return;
    this.cast({ t: 'msg', d: this.id(ws), m: o.m }, ws, typeof o.to === 'string' ? o.to : '');
  }
  webSocketClose(ws) { const d = this.id(ws); if (d) { ws.serializeAttachment({ d: '' }); this.cast({ t: 'leave', d }, ws); } }
  webSocketError(ws) { this.webSocketClose(ws); }
}
