// Serves dist/ and the built function on this computer, the way Netlify would, with Netlify's local storage server. For checking before a deploy.
//   ENV_FILE=/path/to/.env PORT=5393 node verify/netlify-local.ts      ENV_FILE holds GEMINI_API_KEY and GEMINI_MODEL. STUB=1 answers without Google.
import { BlobsServer } from '@netlify/blobs/server';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
if (process.env.ENV_FILE) process.loadEnvFile(process.env.ENV_FILE);
const port = +(process.env.PORT ?? 5393), e = process.env, dist = process.env.DIST ?? fileURLToPath(new URL('../dist/', import.meta.url));
const defaults: Record<string, string | undefined> = { LASTTURN_LIVE_AI: 'on', LASTTURN_GEMINI_KEY: e.STUB ? 'stub' : e.GEMINI_API_KEY, LASTTURN_GEMINI_MODEL: e.GEMINI_MODEL ?? 'gemini-3.5-flash-lite', LASTTURN_GEMINI_PLAN: 'free', LASTTURN_ACCESS_CODES: 'local-test-code-only-1', LASTTURN_LIVE_UNTIL: '2099-01-01' };
for (const [k, v] of Object.entries(defaults)) if (v) e[k] ??= v;
if (e.STUB) { const real = fetch; globalThis.fetch = (async (u: RequestInfo | URL, o?: RequestInit) => String(u instanceof Request ? u.url : u).includes('googleapis.com') ? new Response(e.STUB === 'fail' ? '{}' : JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"readings":[{"field":"approach","quote":"hallway is 100 cm wide","value":100,"valueHigh":null,"unit":"cm","precision":"exact","widthKind":"unspecified","where":"unknown"}]}' }] } }] }), { status: e.STUB === 'fail' ? 500 : 200 }) : real(u, o)) as typeof fetch; }
const blobs = new BlobsServer({ directory: mkdtempSync(join(tmpdir(), 'lt-blobs-')), token: 't' });
// The local storage server lets several conditional writes win at the same moment. One at a time, only the first wins, as Netlify documents it.
const store = blobs as unknown as { put(r: Request): Promise<Response> }, put = store.put.bind(blobs); let line: Promise<unknown> = Promise.resolve();
store.put = r => { const x = line.then(() => put(r)); line = x.catch(() => {}); return x; };
const b = await blobs.start(), edge = `http://127.0.0.1:${b.port}`;
e.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: edge, uncachedEdgeURL: edge, token: 't', siteID: 's', deployID: 'd', primaryRegion: 'cmh' })).toString('base64');
const { extractHandler, statusHandler } = await import(new URL('../netlify/lib/live.mjs', import.meta.url).href);
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.svg': 'image/svg+xml' }, CSP = readFileSync(join(dist, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)![1];
createServer(async (q, s) => {
  const url = new URL(q.url ?? '/', `http://${q.headers.host}`); let r: Response;
  if (url.pathname === '/api/status') r = statusHandler();
  else if (url.pathname === '/api/extract') { const c: Buffer[] = []; for await (const d of q) c.push(d); r = await extractHandler(new Request(url, { method: q.method, headers: q.headers as Record<string, string>, ...(!['GET', 'HEAD'].includes(q.method!) && { body: Buffer.concat(c) }) }), { geo: { country: { code: e.COUNTRY ?? 'IN' } } }); }
  else { const f = url.pathname === '/' ? 'index.html' : url.pathname.slice(1); try { if (!/^[\w./-]+$/.test(f) || f.includes('..')) throw 0; r = new Response(readFileSync(join(dist, f)), { headers: { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'content-security-policy': CSP } }); } catch { r = new Response('Not found', { status: 404 }); } }
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}  Gemini: ${e.STUB ? 'stub, nothing is sent' : statusHandler().status === 200 && e.LASTTURN_GEMINI_KEY ? 'real' : 'off'}`));
