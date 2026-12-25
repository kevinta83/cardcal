/* MeishiDesk — trạm kết nối (Cloudflare Worker + Durable Object, gói miễn phí).
 * Chỉ giúp hai máy tìm nhau: chuyển nguyên văn các gói đã mã hoá giữa những máy đang mở cùng một phòng.
 * Không lưu, không ghi nhật ký nội dung, không giải mã được. Dữ liệu và file đi thẳng giữa hai máy, không qua đây. */
const MAX = 32 * 1024, MAX_PEERS = 16;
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
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ d });
    server.send(JSON.stringify({ t: 'peers', l: others.map((w) => this.id(w)) }));
    this.cast({ t: 'join', d }, server);
    return new Response(null, { status: 101, webSocket: client });
  }
  id(w) { return (w.deserializeAttachment() || {}).d || ''; }
  cast(o, except, to) {
    const s = JSON.stringify(o);
    for (const w of this.ctx.getWebSockets()) if (w !== except && this.id(w) && (!to || this.id(w) === to)) try { w.send(s); } catch { /* máy vừa rời phòng */ }
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX) return ws.close(1009, 'too big');
    let o; try { o = JSON.parse(msg); } catch { return; }
    if (!o || typeof o.m !== 'string') return;
    this.cast({ t: 'msg', d: this.id(ws), m: o.m }, ws, typeof o.to === 'string' ? o.to : '');
  }
  webSocketClose(ws) { const d = this.id(ws); if (d) { ws.serializeAttachment({ d: '' }); this.cast({ t: 'leave', d }, ws); } }
  webSocketError(ws) { this.webSocketClose(ws); }
}
