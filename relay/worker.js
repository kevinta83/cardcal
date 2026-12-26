/* MeishiDesk — trạm kết nối (Cloudflare Worker + Durable Object, gói miễn phí).
 * Giúp hai máy tìm nhau: chuyển nguyên văn các gói đã mã hoá giữa những máy đang mở cùng một phòng.
 * Thêm một hộp thư tạm cho Công tác chung: gói đã mã hoá (máy chủ không đọc được) nằm lại tối đa 14 ngày cho đến khi
 * chủ phòng mở app lấy về và báo đã nhận, lúc đó xoá ngay. Không ghi nhật ký nội dung. Dữ liệu và file khác vẫn đi thẳng giữa hai máy. */
const MAX = 32 * 1024, MAX_PEERS = 16, BOX_MAX = 200, BOX_TTL = 14 * 864e5;
const ORIGINS = [/^https:\/\/kevinta83\.github\.io$/, /^https?:\/\/tauri\.localhost$/, /^tauri:\/\/localhost$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = /^\/r\/([A-Za-z0-9_-]{16,64})$/.exec(url.pathname);
    if (url.pathname === '/') return new Response('MeishiDesk relay');
    if (!m) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!ORIGINS.some((r) => r.test(req.headers.get('Origin') || ''))) return new Response('Forbidden', { status: 403 });
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(url.searchParams.get('d') || '')) return new Response('Bad device', { status: 400 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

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
