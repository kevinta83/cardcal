/* MeishiDesk — trạm kết nối (Cloudflare Worker + Durable Object, gói miễn phí).
 * Giúp hai máy tìm nhau: chuyển nguyên văn các gói đã mã hoá giữa những máy đang mở cùng một phòng.
 * Thêm một hộp thư tạm cho Công tác chung: gói đã mã hoá (máy chủ không đọc được) nằm lại tối đa 14 ngày cho đến khi
 * chủ phòng mở app lấy về và báo đã nhận, lúc đó xoá ngay. Không ghi nhật ký nội dung. Dữ liệu và file khác vẫn đi thẳng giữa hai máy.
 * Riêng hộp nhận file (/in/, xem bên dưới) giữ file do Phím tắt gửi lên (không mã hoá) cho đến khi app lấy về, tối đa 7 ngày. */
const MAX = 32 * 1024, MAX_PEERS = 16, BOX_MAX = 200, BOX_TTL = 14 * 864e5;
const ORIGINS = [/^https:\/\/kevinta83\.github\.io$/, /^https?:\/\/tauri\.localhost$/, /^tauri:\/\/localhost$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = /^\/r\/([A-Za-z0-9_-]{16,64})$/.exec(url.pathname);
    if (url.pathname.startsWith('/in/')) return inbox(req, env, url);
    if (url.pathname === '/') return new Response('MeishiDesk relay');
    if (!m) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!ORIGINS.some((r) => r.test(req.headers.get('Origin') || ''))) return new Response('Forbidden', { status: 403 });
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(url.searchParams.get('d') || '')) return new Response('Bad device', { status: 400 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

/* Hộp nhận file: Phím tắt iPhone gửi file lên /in/<mã nhận>, app lấy về rồi xoá ngay.
 * Mã nhận = SHA-256 của khoá bí mật chỉ app giữ. Người có địa chỉ chỉ gửi vào được, không đọc được. */
const FILE_MAX = 25 * 1024 * 1024, INBOX_FILES = 20, INBOX_TOTAL = 100 * 1024 * 1024, FILE_TTL = 7 * 864e5, CHUNK = 1024 * 1024;
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const say = (msg, status, headers) => new Response(msg, { status: status || 200, headers: Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, headers) });

async function inbox(req, env, url) {
  const m = /^\/in\/([A-Za-z0-9_-]{43})(?:\/([a-z0-9]{6,30}))?$/.exec(url.pathname);
  if (!m) return say('Địa chỉ nhận không đúng', 404);
  const origin = req.headers.get('Origin') || '', known = ORIGINS.some((r) => r.test(origin));
  const cors = known ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, DELETE', 'Access-Control-Allow-Headers': 'X-Key', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: known ? 204 : 403, headers: cors });
  if (req.method === 'POST') { // Phím tắt: không có Origin, không cần khoá
    if (m[2]) return say('Địa chỉ nhận không đúng', 404);
    if (+req.headers.get('Content-Length') > FILE_MAX) return say('File lớn hơn 25 MB, chưa gửi được', 413);
  } else { // đọc và xoá: chỉ app có khoá
    const key = req.headers.get('X-Key') || '';
    if (b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))) !== m[1]) return say('Forbidden', 403, cors);
  }
  const res = await env.INBOX.get(env.INBOX.idFromName(m[1])).fetch(req), out = new Response(res.body, res);
  for (const k in cors) out.headers.set(k, cors[k]);
  return out;
}

export class Inbox {
  constructor(ctx) { this.ctx = ctx; }
  async files() {
    const all = await this.ctx.storage.list({ prefix: 'f:' }), now = Date.now(), out = [];
    for (const [k, v] of all) { if (now - v.t > FILE_TTL) await this.drop(k.slice(2), v); else out.push(Object.assign({ id: k.slice(2) }, v)); }
    return out.sort((a, b) => a.t - b.t);
  }
  async drop(id, meta) {
    await this.ctx.storage.delete('f:' + id);
    for (let i = 0; i < meta.n; i++) await this.ctx.storage.delete('c:' + id + ':' + i);
  }
  async fetch(req) {
    const url = new URL(req.url), id = url.pathname.split('/')[3] || '';
    if (req.method === 'POST') {
      if (!(await this.ctx.storage.get('reg'))) return say('Địa chỉ nhận chưa đúng. Mở MeishiDesk, sao chép lại địa chỉ.', 404);
      const body = new Uint8Array(await req.arrayBuffer());
      if (!body.length) return say('Không có file để gửi', 400);
      if (body.length > FILE_MAX) return say('File lớn hơn 25 MB, chưa gửi được', 413);
      const have = await this.files();
      if (have.length >= INBOX_FILES || have.reduce((s, f) => s + f.size, body.length) > INBOX_TOTAL) return say('Hộp nhận đã đầy. Mở MeishiDesk để lấy file về.', 429);
      const pdf = String.fromCharCode(...body.subarray(0, 4)) === '%PDF';
      let name = (url.searchParams.get('name') || '').replace(/[\u0000-\u001f\\/]+/g, ' ').trim().slice(0, 150) || 'File';
      if (pdf && !/\.pdf$/i.test(name)) name += '.pdf';
      const fid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), n = Math.ceil(body.length / CHUNK), t = Date.now();
      for (let i = 0; i < n; i++) await this.ctx.storage.put('c:' + fid + ':' + i, body.slice(i * CHUNK, (i + 1) * CHUNK));
      await this.ctx.storage.put('f:' + fid, { name, type: pdf ? 'application/pdf' : (req.headers.get('Content-Type') || '').slice(0, 100), size: body.length, n, t });
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(t + FILE_TTL + 60000);
      return say('Đã gửi vào MeishiDesk: ' + name);
    }
    if (req.method === 'GET' && !id) {
      await this.ctx.storage.put('reg', 1);
      return Response.json((await this.files()).map((f) => ({ id: f.id, name: f.name, type: f.type, size: f.size, t: f.t })));
    }
    const meta = id && (await this.ctx.storage.get('f:' + id));
    if (req.method === 'DELETE') { if (meta) await this.drop(id, meta); return say('ok'); }
    if (req.method !== 'GET' || !meta) return say('Not found', 404);
    const parts = [];
    for (let i = 0; i < meta.n; i++) parts.push(await this.ctx.storage.get('c:' + id + ':' + i));
    return new Response(new Blob(parts), { headers: { 'Content-Type': 'application/octet-stream' } });
  }
  async alarm() { const l = await this.files(); if (l.length) await this.ctx.storage.setAlarm(l[0].t + FILE_TTL + 60000); }
}

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // giữ kết nối mà không đánh thức phòng
  }
  fetch(req) {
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
  async alarm() { const l = await this.list(); if (l.length) await this.ctx.storage.setAlarm(Math.min(...l.map((x) => x.t)) + BOX_TTL + 60000); }
  cast(o, except, to) {
    const s = JSON.stringify(o);
    for (const w of this.ctx.getWebSockets()) if (w !== except && this.id(w) && (!to || this.id(w) === to)) try { w.send(s); } catch { /* máy vừa rời phòng */ }
  }
  webSocketMessage(ws, msg) {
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
