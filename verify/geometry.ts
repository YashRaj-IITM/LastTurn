// Independent CONTINUOUS check of the motion checker. Shares no collision code with src/core/motion.ts.
// Conservative advancement: at each pose measure the true distance D from the chair polygon to the nearest solid.
// No chair point moves faster than R per unit of travel, so nothing can be hit within D/R. Jump that far and repeat.
import { findPath as search, pathClear, solids, RADII, SPLITS, DOOR_X, WALL, type Chair, type ObstaclePlace, type Path, type Scene, sceneProblem } from '../src/core/motion.ts';
type P = [number, number]; type Pose = { x: number; y: number; a: number };
let seed = +(process.argv[2] ?? 1); const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const U = (a: number, b: number) => a + (b - a) * rnd(), pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const chairs: Chair[] = [{ width: 72, length: 120, axle: 30 }, { width: 66, length: 110, axle: 25 }, { width: 62, length: 100, axle: 35 }, { width: 58, length: 95, axle: 50 }, { width: 60, length: 100, axle: 0 }];
// Heading vector h and its right-hand normal. The axle midpoint is the pose.
const corners = (p: Pose, c: Chair): P[] => { const h: P = [-Math.cos(p.a), Math.sin(p.a)], n: P = [h[1], -h[0]], w = c.width / 2, f = c.length - c.axle, r = -c.axle; return ([[f, w], [f, -w], [r, -w], [r, w]] as P[]).map(([u, v]) => [p.x + u * h[0] + v * n[0], p.y + u * h[1] + v * n[1]]); };
const segDist = (p: P, a: P, b: P) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const inside = (p: P, q: P[]) => { const s = q.map((a, i) => cross(a, q[(i + 1) % 4], p)); return s.every(v => v > 0) || s.every(v => v < 0); };
const edgesCross = (a: P, b: P, c: P, d: P) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
function polyDist(A: P[], B: P[]): number { // 0 when the interiors meet or the outlines touch
  if (A.some(p => inside(p, B)) || B.some(p => inside(p, A))) return 0;
  let m = Infinity;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = A[i], b = A[(i + 1) % 4], c = B[j], d = B[(j + 1) % 4]; if (edgesCross(a, b, c, d)) return 0; m = Math.min(m, segDist(a, c, d), segDist(c, a, b)); }
  return m;
}
const boxes = (s: Scene): P[][] => solids(s).map(([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]]);
function gap(p: Pose, c: Chair, bs: P[][]) { const k = corners(p, c); let m = Math.min(...k.map(q => Math.min(q[0], q[1]))); if (m <= 0) return 0; for (const b of bs) { m = Math.min(m, polyDist(k, b)); if (m <= 0) return 0; } return m; }
// Path rebuilt from its five parameters by driving it, not by calling the app's pose functions.
type Leg = { kind: 'line'; d: number } | { kind: 'arc'; r: number; da: number };
function legs(q: Path, c: Chair): { start: Pose; list: Leg[] } {
  const m = q.split * Math.PI / 180, outside = DOOR_X + WALL + c.length + 20, sx = q.xb + q.radius + q.shift * Math.cos(m);
  return { start: { x: outside, y: q.ya, a: 0 }, list: [{ kind: 'line', d: outside - sx }, ...(q.shift ? [{ kind: 'arc', r: q.radius, da: m }, { kind: 'line', d: q.shift }] as Leg[] : []), { kind: 'arc', r: q.radius, da: Math.PI / 2 - (q.shift ? m : 0) }, { kind: 'line', d: 600 }] };
}
// Turning centre sits r to the side the chair turns towards; the axle never moves sideways.
const move = (p: Pose, l: Leg, t: number): Pose => { if (l.kind === 'line') return { x: p.x - t * Math.cos(p.a), y: p.y + t * Math.sin(p.a), a: p.a }; const cx = p.x + l.r * Math.sin(p.a), cy = p.y + l.r * Math.cos(p.a); return { x: cx - l.r * Math.sin(p.a + t), y: cy - l.r * Math.cos(p.a + t), a: p.a + t }; };
const EPS = 1e-6;
export function continuousGap(q: Path, c: Chair, s: Scene): { min: number; steps: number; end: Pose } {
  const bs = boxes(s), { start, list } = legs(q, c); let p = start, min = Infinity, steps = 0;
  for (const l of list) {
    const T = l.kind === 'line' ? Math.abs(l.d) : l.da, sg = l.kind === 'line' ? Math.sign(l.d) || 1 : 1;
    const R = l.kind === 'line' ? 1 : l.r + Math.hypot(Math.max(c.axle, c.length - c.axle), c.width / 2);
    for (let t = 0; ;) { const D = gap(move(p, l, sg * t), c, bs); steps++; min = Math.min(min, D); if (D < EPS) return { min: 0, steps, end: p }; if (t >= T) break; t = Math.min(T, t + Math.max(D / R, EPS / R)); }
    p = move(p, l, sg * T);
  }
  return { min, steps, end: p };
}
// Scenes outside the supported placement are refused by the search, so they are skipped and counted here. Third argument: run one part only (1, 2 or 3).
let refused = 0; const part = process.argv[3], findPath = (s: Scene, c: Chair) => { if (sceneProblem(s)) { refused++; return null; } return search(s, c); };
const place = (thin: boolean): ObstaclePlace => ({ arm: pick(['approach', 'exit'] as const), side: pick(['inner', 'outer'] as const), start: U(0, 260), length: thin ? U(.05, 1) : U(5, 80) });
const report = (n: string, o: unknown) => console.log(n.padEnd(28), JSON.stringify(o));

if (!part || part === '1') { // 1. The checker's yes/no against the continuous truth, on random paths, half of them against sliver-thin objects.
  let n = 0, yes = 0, falseClear = 0, no = 0, noButFree = 0, worstRejected = 0, smallestAccepted = Infinity; const T = Date.now();
  while (Date.now() - T < 45000) {
    const c = pick(chairs), o = rnd() < .7 ? place(rnd() < .6) : undefined, s: Scene = { entrance: U(c.width, 130), approach: U(c.width + 5, 150), exit: U(c.width + 5, 150), obstruction: o ? U(.05, 45) : 0, place: o };
    const [split, shift] = pick(SPLITS), h = c.width / 2, base = rnd() < .5 ? findPath({ ...s, obstruction: 0, place: undefined }, c) : null;
    const q: Path = base ?? { ya: h + U(0, Math.max(0, s.approach - c.width)), xb: h + U(0, Math.max(0, s.exit - c.width)), radius: pick(RADII), split, shift };
    if (q.xb + q.radius + q.shift * Math.cos(q.split * Math.PI / 180) > DOOR_X + WALL + c.length) continue;
    const app = pathClear(q, c, solids(s)), g = continuousGap(q, c, s).min; n++;
    if (app) { yes++; if (g === 0) falseClear++; smallestAccepted = Math.min(smallestAccepted, g); } else { no++; if (g > 0) { noButFree++; worstRejected = Math.max(worstRejected, g); } }
  }
  report('checker vs continuous', { pathsTested: n, saidClear: yes, SAID_CLEAR_BUT_HITS: falseClear, smallestGapAmongClear: +smallestAccepted.toFixed(4), saidBlocked: no, blockedButFree: noButFree, largestGapAmongThose: +worstRejected.toFixed(4) });
}
if (!part || part === '2') { // 2. Every path the search itself returns.
  let n = 0, bad = 0, steps = 0, min = Infinity, endBad = 0, side = 0; const T = Date.now();
  while (Date.now() - T < 40000) {
    const c = pick(chairs), o = rnd() < .5 ? { ...place(rnd() < .3), start: U(150, 260) } : undefined, s: Scene = { entrance: U(68, 110), approach: U(75, 140), exit: U(75, 140), obstruction: o ? U(1, 35) : 0, place: o }, q = findPath(s, c); if (!q) continue;
    const r = continuousGap(q, c, s); n++; steps += r.steps; min = Math.min(min, r.min); if (!r.min) bad++; if (Math.abs(r.end.a - Math.PI / 2) > 1e-9 || Math.abs(r.end.x - q.xb) > 1e-6) endBad++;
    const L = legs(q, c); let p = L.start; for (const l of L.list) { const e = 1e-5, t = (l.kind === 'line' ? l.d : l.da) / 2, a = move(p, l, t), b = move(p, l, t + e); side = Math.max(side, Math.abs((b.x - a.x) * Math.sin(a.a + (b.a - a.a) / 2) + (b.y - a.y) * Math.cos(a.a + (b.a - a.a) / 2)) / e); p = move(p, l, l.kind === 'line' ? l.d : l.da); }
  }
  report('returned paths', { paths: n, HIT_A_SOLID: bad, distanceQueries: steps, smallestGapCm: +min.toFixed(4), wrongEndPose: endBad, largestSidewaysSpeed: +side.toExponential(1) });
}
if (!part || part === '3') { // 3. Widening must never lose a path. Inner-wall objects are split by whether they overlap the other passage's mouth.
  const r = { wideSceneRefused: [0, 0], everythingElse: [0, 0] }; let ex: unknown; const T = Date.now();
  while (Date.now() - T < 45000) {
    const c = pick(chairs), o = rnd() < .8 ? place(false) : undefined, s: Scene = { entrance: U(68, 120), approach: U(75, 150), exit: U(75, 150), obstruction: o ? U(1, 40) : 0, place: o }; if (!findPath(s, c)) continue;
    const w: Scene = { ...s, entrance: s.entrance + U(0, 20), approach: s.approach + U(0, 30), exit: s.exit + U(0, 30), obstruction: s.obstruction * rnd() }, over = !!o && o.side === 'inner' && o.start < (o.arm === 'approach' ? w.exit : w.approach), k = over ? 'wideSceneRefused' : 'everythingElse';
    r[k][0]++; if (!findPath(w, c)) { r[k][1]++; ex ??= { chair: c, narrow: s, wide: w }; }
  }
  report('widening [tested, lost]', r); if (ex) report('  first counterexample', ex);
}
report('scenes refused', refused);
