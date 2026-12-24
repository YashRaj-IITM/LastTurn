// The second question study: 1,000 random synthetic starting cases, separate from the 144 scenarios.
//   node experiments/question-study.ts       (about a minute; four processes, fixed seeds, so the numbers never change)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { KEYS, makeModel, type Key, type Range, type Ranges } from '../src/core/decide.ts';
import { BOUNDS } from '../src/core/evidence.ts';
const CASES = 125, SEEDS = [1, 2, 3, 4], seed0 = Number(process.argv[2]);
if (!process.argv[2]) { await summarize(); process.exit(); }
let seed = seed0 * 7919 + 17;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, U = (a: number, b: number) => a + (b - a) * rnd();
interface Row { family: string; truth: string; ranked: number; widest: number; route: number; random: number; best: number; fixed: number[] }
const chairs = [{ width: 72, length: 120, axle: 30 }, { width: 66, length: 110, axle: 25 }, { width: 62, length: 100, axle: 35 }], W = KEYS.slice(0, 3);
const orders = (k: Key[]): Key[][] => k.length < 2 ? [k] : k.flatMap(x => orders(k.filter(y => y !== x)).map(o => [x, ...o]));
// narrow: every width is a stated range. missing: at least one width was never mentioned, so the app tests its own limits.
const rows: Row[] = [];
for (const family of ['narrow', 'missing']) for (let n = 0; n < CASES;) {
  const c = chairs[Math.floor(rnd() * 3)], rg = (lo: number, hi: number): Range => { const m = U(lo, hi), w = U(2, 18); return [m - w, m + w]; }, r: Ranges = { entrance: rg(74, 95), approach: rg(90, 120), exit: rg(90, 120), obstruction: [0, 0] };
  if (family === 'missing') { const gone = W.filter(() => rnd() < .5); for (const k of gone.length ? gone : [W[Math.floor(rnd() * 3)]]) r[k] = [...BOUNDS[k]] as Range; }
  const m = makeModel(c); if (m.check(r).verdict !== 'unresolved') continue; n++;
  for (const [truth, bend] of [['even', 1], ['narrower', 2], ['wider', .5]] as const) { // the ranking assumes evenly spread answers; the last two break that assumption
    const real = Object.fromEntries(KEYS.map(k => [k, r[k][0] + (r[k][1] - r[k][0]) * rnd() ** bend])) as Record<Key, number>;
    const run = (pick: (cur: Ranges, open: Key[]) => Key) => { let cur = r, steps = 0; while (m.check(cur).verdict === 'unresolved') { const k = pick(cur, KEYS.filter(k => cur[k][0] < cur[k][1])); cur = { ...cur, [k]: [real[k], real[k]] }; steps++; } return steps; };
    const span = (x: Range) => x[1] - x[0];
    rows.push({ family, truth, ranked: run(cur => m.questions(cur)[0].key), widest: run((cur, o) => [...o].sort((a, b) => span(cur[b]) - span(cur[a]))[0]), route: run((_, o) => o[0]), fixed: orders(W).map(o => run((_, open) => o.find(k => open.includes(k))!)), random: orders(W).map(o => run((_, open) => o.find(k => open.includes(k))!)).reduce((a, b) => a + b, 0) / 6, best: Math.min(...orders(W).map(o => run((_, open) => o.find(k => open.includes(k))!))) });
  }
}
process.stdout.write(JSON.stringify(rows));

async function summarize() {
  const run = (s: number) => new Promise<Row[]>((ok, no) => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), String(s)], { stdio: ['ignore', 'pipe', 'inherit'] }); let o = ''; p.stdout.on('data', d => o += d); p.on('close', c => c ? no(new Error(`seed ${s} failed`)) : ok(JSON.parse(o))); });
  const all = (await Promise.all(SEEDS.map(run))).flat(), K = ['entrance', 'approach', 'exit'], names = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(p => p.map(i => K[i]).join(' > ')), out = [];
  let s = 1; const R = () => (s = s * 48271 % 2147483647) / 2147483647;
  for (const family of ['narrow', 'missing']) for (const truth of ['even', 'narrower', 'wider']) {
    const r = all.filter(x => x.family === family && x.truth === truth), mean = (f: (x: Row) => number) => +(r.reduce((a, x) => a + f(x), 0) / r.length).toFixed(3), fx = names.map((n, i) => ({ order: n, mean: mean(x => x.fixed[i]), i })).sort((a, b) => a.mean - b.mean)[0];
    const against = (f: (x: Row) => number) => { const d = r.map(f), b = Array.from({ length: 4000 }, () => { let t = 0; for (let i = 0; i < d.length; i++) t += d[Math.floor(R() * d.length)]; return t / d.length; }).sort((a, b) => a - b); return { mean: +(d.reduce((a, b) => a + b) / d.length).toFixed(3), ci95: [+b[100].toFixed(3), +b[3899].toFixed(3)], fewer: d.filter(x => x > 0).length, more: d.filter(x => x < 0).length }; };
    out.push({ widths: family === 'narrow' ? 'ranges stated' : 'a width missing', trueWidths: truth, cases: r.length, averageReplies: { ranking: mean(x => x.ranked), widestFirst: mean(x => x.widest), bestFixedOrder: fx.mean, entranceFirst: mean(x => x.route), randomOrder: mean(x => x.random), leastPossible: mean(x => x.best) }, bestFixedOrder: fx.order, savedVsWidestFirst: against(x => x.widest - x.ranked), savedVsBestFixedOrder: against(x => x.fixed[fx.i] - x.ranked) });
  }
  writeFileSync(new URL('results/question-study.json', import.meta.url), JSON.stringify({ seeds: SEEDS, casesPerSeedAndGroup: CASES, groups: out }, null, 1) + '\n');
  console.table(out.map(o => ({ widths: o.widths, 'true widths': o.trueWidths, cases: o.cases, ...o.averageReplies })));
}
