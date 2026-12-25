import { createHash, timingSafeEqual } from 'node:crypto';
import { extract, provider, type Extracted, type Provider } from '../../server/extract.ts';
import { reserve, type Limits, type Store } from './budget.ts';
import { AVAILABLE, PAID_ONLY } from './regions.ts';
// The live reading as a restricted demonstration: invited adults with an access code, until a set date, within fixed limits.
// Google's terms: adults only, not for consumer use, available regions only, and paid use only for the EEA, Switzerland and the UK.
// Anything missing or unreadable in the settings switches live reading off. The prompt, the retries and the answer checks are server/extract.ts, unchanged.
export interface Settings { model: string; codes: Buffer[]; until: number; paid: boolean; limits: Limits; make: () => Provider | null }
export const ATTEMPTS = 2, TOTAL_MS = 32000; // Netlify stops a function after 60 s. At most two calls to Google for each message.
const hash = (s: string) => createHash('sha256').update(s).digest();
export function settings(env: Record<string, string | undefined> = process.env, now = Date.now()): Settings | null {
  const key = env.LASTTURN_GEMINI_KEY?.trim(), model = env.LASTTURN_GEMINI_MODEL?.trim(), codes = (env.LASTTURN_ACCESS_CODES ?? '').split(',').map(c => c.trim()).filter(Boolean), until = /^\d{4}-\d\d-\d\d$/.test(env.LASTTURN_LIVE_UNTIL ?? '') ? Date.parse(`${env.LASTTURN_LIVE_UNTIL}T23:59:59Z`) : NaN, plan = env.LASTTURN_GEMINI_PLAN;
  const n = (v: string | undefined, d: number, max: number) => v === undefined || v === '' ? d : /^\d+$/.test(v) && +v <= max ? +v : NaN;
  const limits = { minute: n(env.LASTTURN_MINUTE_LIMIT, 6, 30), day: n(env.LASTTURN_DAILY_LIMIT, 40, 500), total: n(env.LASTTURN_TOTAL_LIMIT, 200, 5000) };
  if (env.LASTTURN_LIVE_AI !== 'on' || !key || !model || !/^gemini-[\w.-]+$/.test(model) || !codes.length || codes.some(c => c.length < 16) || !(until > now) || plan !== 'free' && plan !== 'paid' || Object.values(limits).some(x => !Number.isInteger(x))) return null;
  // Netlify can set GEMINI_API_KEY by itself (AI Gateway). A separate name makes sure only the owner's own choice is used.
  const make = () => { process.env.LASTTURN_AI = ''; process.env.GEMINI_API_KEY = key; process.env.GEMINI_MODEL = model; const p = provider(); return p?.name === 'gemini' ? p : null; };
  return { model, codes: codes.map(hash), until, paid: plan === 'paid', limits, make };
}
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: HEADERS }), no = (status: number, error: string) => send(status, { error });
const HAND = 'Enter the measurements by hand, or open a recorded example.';
export function status(s: Settings | null): Response { return send(200, { ai: s && { name: 'gemini', model: s.model, restricted: true, paid: s.paid } }); }

const MAX = 9000, PERSONAL = /[\w.+-]+@[\w-]+\.\w+|(?:\+?\d[\s().-]?){9,}/;
async function body(q: Request): Promise<string | null> { // stops reading at the limit, whatever the sender says about the length
  const r = q.body?.getReader(); if (!r) return ''; const parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) return Buffer.concat(parts).toString('utf8'); if ((n += value.length) > MAX) { await r.cancel().catch(() => {}); return null; } parts.push(value); }
}
export interface Deps { settings: Settings | null; store: () => Store; country?: string; run?: (p: Provider, text: string, asked?: string) => Promise<Extracted> }
export async function read(q: Request, d: Deps): Promise<Response> {
  const s = d.settings, site = q.headers.get('sec-fetch-site'), origin = q.headers.get('origin');
  if (q.method !== 'POST') return no(405, 'Not allowed.');
  if (!q.headers.get('content-type')?.toLowerCase().startsWith('application/json') || site && site !== 'same-origin' || origin !== new URL(q.url).origin) return no(403, 'Requests must come from this page.');
  if (!s) return no(503, `Live reading is switched off. ${HAND}`);
  const raw = await body(q).catch(() => ''); if (raw === null) return no(413, 'Message is too long.');
  let j: Record<string, unknown>; try { j = JSON.parse(raw); } catch { return no(400, 'Bad request.'); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return no(400, 'Bad request.');
  const mine = hash(typeof j.code === 'string' ? j.code.trim() : ''); let known = false; for (const c of s.codes) known = timingSafeEqual(c, mine) || known;
  if (!known) return no(401, 'This access code is not valid. Recorded examples and entering measurements by hand need no code.');
  if (j.adult !== true) return no(403, 'Confirm that you are 18 or older and are reviewing this project.');
  if (j.consent !== true) return no(403, 'Consent is needed before the message is sent to an AI model.');
  const where = d.country?.toUpperCase();
  if (!where || !AVAILABLE.has(where)) return no(451, `Google does not offer Gemini in your region, or your region could not be determined. ${HAND}`);
  if (!s.paid && PAID_ONLY.has(where)) return no(451, `Google’s terms do not allow this free Gemini connection for people in your region. ${HAND}`);
  if (typeof j.text !== 'string' || !j.text.trim() || j.text.length > 4000) return no(400, 'Enter a message of up to 4,000 characters.');
  if (PERSONAL.test(j.text)) return no(422, 'This looks like it contains an email address or phone number. Remove it first.');
  const p = s.make(); if (!p) return no(503, `Live reading is switched off. ${HAND}`);
  const b = await reserve(d.store(), s.limits);
  if (b !== 'ok') return b === 'minute' ? no(429, 'Too many requests. Wait a minute, or enter the measurements by hand.') : b === 'unavailable' ? no(503, `Live reading is not available right now. ${HAND}`) : no(429, `Live AI has reached its limit${b === 'day' ? ' for today' : ' for this demonstration'}. ${HAND}`);
  const asked = ['entrance', 'approach', 'exit', 'obstruction'].includes(String(j.asked)) ? String(j.asked) : undefined;
  try { const { readings, dropped, model, ms } = await (d.run ?? ((p, t, a) => extract(p, t, a, { attempts: ATTEMPTS, totalMs: TOTAL_MS })))(p, j.text, asked); return send(200, { readings, dropped, model, ms }); }
  catch (e) { console.error((e as { failures?: string[] }).failures?.join(' | ') ?? 'extraction failed'); return no(502, 'The AI model did not return a usable answer. Your text is still here. Try again, or enter the measurements by hand.'); } // fixed messages only: no text, code or key is logged
}
