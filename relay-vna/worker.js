/* MeishiDesk — trạm xuất hóa đơn vé máy bay (Cloudflare Worker + Browser Run). Tách riêng khỏi trạm chat để không ảnh hưởng nhau.
 * Không lưu, không ghi nhật ký email, số vé hay mã số thuế. */
import puppeteer from '@cloudflare/puppeteer';
import { search, company, register } from './flow.js';

const ORIGINS = [/^https:\/\/kevinta83\.github\.io$/, /^https?:\/\/tauri\.localhost$/, /^tauri:\/\/localhost$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const STEPS = { search, company, register };

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '', known = ORIGINS.some((r) => r.test(origin));
    const cors = known ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
    const out = (body, status) => Response.json(body, { status: status || 200, headers: cors });
    if (req.method === 'OPTIONS') return new Response(null, { status: known ? 204 : 403, headers: cors });
    const step = STEPS[new URL(req.url).pathname.slice(1)];
    if (!known || req.method !== 'POST' || !step) return out({ error: 'forbidden' }, 403);
    let i; try { i = await req.json(); } catch { return out({ error: 'bad' }, 400); }
    const input = { ticket: String(i.ticket || '').replace(/\D/g, ''), email: String(i.email || '').trim(), tax: String(i.tax || '').replace(/[^0-9-]/g, ''), name: String(i.name || ''), address: String(i.address || '') };
    if (!/^738\d{10}$/.test(input.ticket) || !/^[^\s@]{1,64}@[^\s@]{3,120}$/.test(input.email) || (step !== search && !input.tax)) return out({ error: 'bad' }, 400);
    let browser;
    try {
      browser = await puppeteer.launch(env.BROWSER);
      return out(await step(await browser.newPage(), input));
    } catch (e) {
      const busy = /429|limit exceeded|rate limit/i.test(e.message || '');
      return out({ error: e.code || (busy ? 'quota' : 'site'), message: e.code ? e.message : '', shot: e.shot || '' }, busy ? 429 : 502);
    } finally { if (browser) await browser.close(); }
  },
};
