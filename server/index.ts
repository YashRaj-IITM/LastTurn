import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { extract, provider } from './extract.ts';
try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* optional */ }
const root = fileURLToPath(new URL('..', import.meta.url)), prod = process.env.NODE_ENV === 'production', port = +(process.env.PORT ?? 5199);
// A public server never spends API quota by accident: in production live AI needs LASTTURN_LIVE_AI=on as well as a key,
// and stops at a daily limit. The developer's own Claude Code login is never used in production.
const found = provider(), ai = !prod || process.env.LASTTURN_LIVE_AI === 'on' && found?.name === 'gemini' ? found : null, daily = Number(process.env.LASTTURN_DAILY_LIMIT ?? 100);
if (!Number.isInteger(daily) || daily < 0) throw new Error('LASTTURN_DAILY_LIMIT must be a whole number.');
const host = prod ? process.env.HOST ?? '127.0.0.1' : '127.0.0.1'; // the development server is never reachable from outside
const vite = prod ? null : await (await import('vite')).createServer({ root, server: { middlewareMode: true }, appType: 'spa' });
const PERSONAL = /[\w.+-]+@[\w-]+\.\w+|(?:\+?\d[\s().-]?){9,}/;
const HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...(prod && { 'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" }) };
// The built files are read once. Only these exact paths exist, so no address can reach another file.
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const files = new Map<string, { type: string; raw: Buffer; zip: Buffer }>();
if (prod) for (const f of readdirSync(join(root, 'dist'), { recursive: true, encoding: 'utf8' })) if (TYPES[extname(f)]) { const raw = readFileSync(join(root, 'dist', f)); files.set('/' + f.split(sep).join('/'), { type: TYPES[extname(f)], raw, zip: gzipSync(raw) }); }
let active = 0, day = '', today = 0; const recent: number[] = [];
async function handle(q: IncomingMessage, s: ServerResponse) {
  const send = (c: number, b: unknown) => { s.writeHead(c, { ...HEADERS, 'content-type': 'application/json', 'cache-control': 'no-store' }); s.end(JSON.stringify(b)); };
  if (q.url === '/api/status') return send(200, { ai: ai && { name: ai.name, model: ai.model } });
  if (q.url === '/api/extract' && q.method === 'POST') {
    if (!q.headers['content-type']?.startsWith('application/json') || !['same-origin', undefined].includes(q.headers['sec-fetch-site'] as string | undefined)) return send(403, { error: 'Requests must come from this page.' });
    let b = ''; for await (const d of q) { b += d; if (b.length > 9000) return send(413, { error: 'Message is too long.' }); }
    let j: { text?: unknown; consent?: unknown; asked?: unknown }; try { j = JSON.parse(b); } catch { return send(400, { error: 'Bad request.' }); }
    if (!j || typeof j !== 'object') return send(400, { error: 'Bad request.' });
    if (j.consent !== true) return send(403, { error: 'Consent is needed before the message is sent to an AI model.' });
    if (typeof j.text !== 'string' || !j.text.trim() || j.text.length > 4000) return send(400, { error: 'Enter a message of up to 4,000 characters.' });
    if (PERSONAL.test(j.text)) return send(422, { error: 'This looks like it contains an email address or phone number. Remove it first.' });
    if (!ai) return send(503, { error: 'No AI model is configured. Enter the measurements by hand.' });
    const now = Date.now(); while (recent.length && recent[0] < now - 60000) recent.shift();
    if (active >= 2 || recent.length >= 20) return send(429, { error: 'Too many requests. Wait a minute, or enter the measurements by hand.' });
    if (prod) { const d = new Date(now).toISOString().slice(0, 10); if (d !== day) { day = d; today = 0; } if (today >= daily) return send(429, { error: 'Live AI has reached its limit for today. Enter the measurements by hand, or open a recorded example.' }); today++; }
    recent.push(now); active++;
    const asked = ['entrance', 'approach', 'exit', 'obstruction'].includes(String(j.asked)) ? String(j.asked) : undefined;
    try { return send(200, await extract(ai, j.text, asked)); } catch (e) { console.error((e as { failures?: string[] }).failures?.join(' | ') ?? 'extraction failed'); return send(502, { error: 'The AI model did not return a usable answer. Your text is still here. Try again, or type the measurements into the table below.' }); } finally { active--; }
  }
  if (vite) return vite.middlewares(q, s);
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, { error: 'Not allowed.' });
  const p = (q.url ?? '/').split('?')[0], f = files.get(p === '/' ? '/index.html' : p); if (!f) return send(404, { error: 'Not found' });
  const zip = /\bgzip\b/.test(String(q.headers['accept-encoding'])), body = zip ? f.zip : f.raw;
  s.writeHead(200, { ...HEADERS, 'content-type': f.type, 'content-length': body.length, vary: 'accept-encoding', 'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', ...(zip && { 'content-encoding': 'gzip' }) }); s.end(q.method === 'HEAD' ? undefined : body);
}
// One bad request, or a visitor who disconnects, must not stop the server for everyone else.
const server = createServer((q, s) => { handle(q, s).catch(() => { if (s.headersSent || s.destroyed) s.destroy(); else { s.writeHead(400, { 'content-type': 'application/json' }); s.end('{"error":"Bad request."}'); } }); });
server.requestTimeout = 30000;
server.listen(port, host, () => console.log(`LastTurn on http://${host === '127.0.0.1' ? 'localhost' : host}:${port}  AI: ${ai ? `${ai.name} (${ai.model})${prod ? `, at most ${daily} messages a day` : ''}` : 'off, manual entry and recorded examples only'}`));
