// One small record holds every counter, and it is replaced only if nobody changed it meanwhile. So the limits hold across
// all copies of the function, and a message is counted before Google is called, whether or not the call then works.
export interface Store {
  getWithMetadata(key: string, o: { type: 'json'; consistency: 'strong' }): Promise<{ data: unknown; etag?: string } | null>;
  setJSON(key: string, value: unknown, o: { onlyIfMatch: string } | { onlyIfNew: true }): Promise<{ modified: boolean }>;
}
export interface Limits { minute: number; day: number; total: number }
interface Used { total: number; day: string; today: number; recent: number[] }
export type Verdict = 'ok' | 'minute' | 'day' | 'total' | 'unavailable';
const whole = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;
const valid = (u: unknown): u is Used => { const x = u as Used | null; return !!x && typeof x === 'object' && whole(x.total) && whole(x.today) && typeof x.day === 'string' && Array.isArray(x.recent) && x.recent.every(whole); };
// Storage that is slow counts as storage that is down. A count that still arrives late only makes the allowance smaller.
export async function reserve(store: Store, limits: Limits, now = Date.now(), wait = 8000): Promise<Verdict> {
  let t: ReturnType<typeof setTimeout> | undefined; const late = new Promise<Verdict>(ok => { t = setTimeout(() => ok('unavailable'), wait); });
  try { return await Promise.race([count(store, limits, now), late]); } finally { clearTimeout(t); }
}
async function count(store: Store, limits: Limits, now: number): Promise<Verdict> {
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    for (let n = 0; n < 8; n++) {
      const old = await store.getWithMetadata('used', { type: 'json', consistency: 'strong' });
      if (old && (!valid(old.data) || !old.etag)) return 'unavailable'; // a damaged record never means "nothing used yet"
      const u = old ? old.data as Used : { total: 0, day, today: 0, recent: [] }, today = u.day === day ? u.today : 0, recent = u.recent.filter(t => t > now - 60000);
      if (u.total >= limits.total) return 'total'; if (today >= limits.day) return 'day'; if (recent.length >= limits.minute) return 'minute';
      const w = await store.setJSON('used', { total: u.total + 1, day, today: today + 1, recent: [...recent, now] } satisfies Used, old ? { onlyIfMatch: old.etag! } : { onlyIfNew: true });
      if (w.modified) return 'ok';
      await new Promise(r => setTimeout(r, 20 + Math.random() * 60 * (n + 1)));
    }
  } catch { /* storage is down */ }
  return 'unavailable'; // if the count cannot be kept, nothing is sent
}
