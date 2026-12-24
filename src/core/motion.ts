// Motion model for ONE template: straight entry, right-angle turn, straight exit. Units: cm.
// Frame: outer corner of the L at (0,0). Approach is 0<=y<=approach running along +x.
// Exit is 0<=x<=exit running along +y. The chair starts beyond the doorway, drives towards -x,
// and must leave towards +y. The doorway opening starts at the outer wall (y=0).
export interface Chair { width: number; length: number; axle: number } // axle: rear edge to turning axle
export interface ObstaclePlace { arm: 'approach' | 'exit'; side: 'inner' | 'outer'; start: number; length: number }
export interface Scene { entrance: number; approach: number; exit: number; obstruction: number; place?: ObstaclePlace }
export interface Pose { x: number; y: number; phi: number } // phi 0 = towards -x, PI/2 = towards +y
export interface Path { ya: number; xb: number; radius: number; split: number; shift: number }
type Box = [number, number, number, number];

export const DOOR_X = 320, WALL = 10, STEP = 0.5, MARGIN = STEP / 2, LANE = 2, FAR = 1e4, EXIT_LEG = 600, HALF = Math.PI / 2;
export const RADII = [0, 10, 20, 30, 45, 60, 80, 110];
// split = heading (deg) where the turn pauses; shift = straight move there, negative means reversing.
export const SPLITS: [number, number][] = [[0, 0], ...[30, 45, 60].flatMap(s => [-60, -40, -20, 20, 40].map(d => [s, d] as [number, number]))];

export function solids(s: Scene): Box[] {
  const b: Box[] = [[s.exit, s.approach, FAR, FAR], [DOOR_X, s.entrance, DOOR_X + WALL, FAR]];
  const p = s.place;
  if (p && s.obstruction > 0) {
    const k = s.obstruction, e = p.start + p.length;
    if (p.arm === 'approach') b.push(p.side === 'outer' ? [p.start, 0, e, k] : [p.start, s.approach - k, e, s.approach]);
    else b.push(p.side === 'outer' ? [0, p.start, k, e] : [s.exit - k, p.start, s.exit, e]);
  }
  return b;
}

// What the search accepts. Anything else is refused with a reason, never answered with "no path".
export function chairProblem(c: Chair): string | null {
  return [c.width, c.length, c.axle].every(Number.isFinite) && c.width > 0 && c.length > 0 && c.axle >= 0 && c.axle <= c.length ? null : 'Check your travel size. The axle must be between the back edge and the front.';
}
export function sceneProblem(s: Scene): string | null {
  if (![s.entrance, s.approach, s.exit, s.obstruction].every(v => Number.isFinite(v) && v >= 0)) return 'Check the numbers. Every size must be zero or more.';
  const p = s.place; if (!p) return s.obstruction > 0 ? 'An object with a depth needs a position.' : null;
  if (p.arm !== 'approach' && p.arm !== 'exit' || p.side !== 'inner' && p.side !== 'outer') return 'Choose which passage and which wall the object is on.';
  if (!(Number.isFinite(p.start) && Number.isFinite(p.length) && p.start >= 0 && p.length > 0)) return 'Give the object a start and a length above zero.';
  if (p.arm === 'approach' && p.start + p.length > DOOR_X) return `The modeled approach is ${DOOR_X} cm long. The object must end before that.`;
  if (p.arm === 'exit' && p.start + p.length > EXIT_LEG) return `Only the first ${EXIT_LEG} cm after the turn is modeled.`;
  // There is no inner wall to stand against before the other passage's mouth.
  const mouth = p.arm === 'approach' ? s.exit : s.approach;
  if (p.side === 'inner' && p.start < mouth) return `An object on the inner wall must start at least ${Math.ceil(mouth)} cm from the outer corner, the widest value tested for the other passage.`;
  return null;
}

// Is a footprint (grown by MARGIN on every side) clear of all walls? `ahead` lengthens it to cover a straight move exactly.
export function clear(p: Pose, c: Chair, boxes: Box[], ahead = 0, margin = MARGIN): boolean {
  const cs = Math.cos(p.phi), sn = Math.sin(p.phi), h = c.width / 2 + margin;
  // Outside headings 0 to 90 degrees, or with a size that is not a size, the test below means nothing: fail closed.
  if (!(cs > -1e-9 && sn > -1e-9 && c.width > 0 && c.length > 0 && c.axle >= 0 && c.axle <= c.length && Number.isFinite(p.x + p.y + ahead + margin + h + c.length))) return false;
  const u0 = -c.axle - margin + Math.min(0, ahead), u1 = c.length - c.axle + margin + Math.max(0, ahead);
  const um = (u0 + u1) / 2, uh = (u1 - u0) / 2, cx = p.x - um * cs, cy = p.y + um * sn;
  const ex = uh * cs + h * sn, ey = uh * sn + h * cs;
  if (cx - ex < 0 || cy - ey < 0) return false;
  for (const [x0, y0, x1, y1] of boxes) {
    if (cx + ex <= x0 || cx - ex >= x1 || cy + ey <= y0 || cy - ey >= y1) continue;
    const bx = (x0 + x1) / 2 - cx, by = (y0 + y1) / 2 - cy, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
    if (Math.abs(-bx * cs + by * sn) >= uh + hx * cs + hy * sn) continue; // along heading
    if (Math.abs(bx * sn + by * cs) >= h + hx * sn + hy * cs) continue;   // across heading
    return false;
  }
  return true;
}

const arcEnd = (p: Pose, r: number, to: number): Pose => ({ x: p.x + r * (Math.sin(p.phi) - Math.sin(to)), y: p.y + r * (Math.cos(p.phi) - Math.cos(to)), phi: to });
function arcClear(p: Pose, r: number, to: number, c: Chair, b: Box[]): boolean {
  // No footprint point moves more than STEP between samples, so MARGIN covers every pose in between.
  const reach = r + Math.hypot(Math.max(c.axle, c.length - c.axle), c.width / 2);
  const n = Math.max(1, Math.ceil((to - p.phi) * reach / STEP));
  const at = (i: number) => clear(arcEnd(p, r, p.phi + (to - p.phi) * i / n), c, b);
  for (const f of [.5, .3, .7]) if (!at(Math.round(n * f))) return false;
  for (let i = 0; i <= n; i++) if (!at(i)) return false;
  return true;
}
export function startOfTurn(q: Path): Pose { return { x: q.xb + q.radius + q.shift * Math.cos(q.split * Math.PI / 180), y: q.ya, phi: 0 }; }

export function pathClear(q: Path, c: Chair, b: Box[]): boolean {
  const s = startOfTurn(q), outside = DOOR_X + WALL + c.length + 20;
  if (s.x > outside || !clear(s, c, b, s.x - outside)) return false; // whole straight entry, doorway included
  let p = s;
  if (q.shift) {
    const m = q.split * Math.PI / 180;
    if (!arcClear(p, q.radius, m, c, b)) return false;
    p = arcEnd(p, q.radius, m);
    if (!clear(p, c, b, q.shift)) return false;
    p = { x: p.x - q.shift * Math.cos(m), y: p.y + q.shift * Math.sin(m), phi: m };
  }
  if (!arcClear(p, q.radius, HALF, c, b)) return false;
  p = arcEnd(p, q.radius, HALF);
  return clear(p, c, b, EXIT_LEG);
}

// First clear member of the tested family, or null. Lanes sit on a fixed grid so that
// widening a passage can never remove a path that was already found.
export function findPath(s: Scene, c: Chair): Path | null {
  const problem = chairProblem(c) ?? sceneProblem(s); if (problem) throw new Error(problem);
  const b = solids(s), h = c.width / 2 + MARGIN;
  if (Math.min(s.entrance, s.approach, s.exit) < 2 * h) return null;
  for (const [split, shift] of SPLITS) for (const radius of RADII)
    for (let ya = h; ya + h <= Math.min(s.approach, s.entrance); ya += LANE)
      for (let xb = h; xb + h <= s.exit; xb += LANE) {
        const q = { ya, xb, radius, split, shift };
        if (pathClear(q, c, b)) return q;
      }
  return null;
}

export function poses(q: Path, c: Chair, per = 4): Pose[] {
  const out: Pose[] = [], s = startOfTurn(q);
  const line = (a: Pose, d: number) => { const n = Math.max(1, Math.ceil(Math.abs(d) / per)); for (let i = 0; i <= n; i++) out.push({ x: a.x - d * i / n * Math.cos(a.phi), y: a.y + d * i / n * Math.sin(a.phi), phi: a.phi }); return out.at(-1)!; };
  const arc = (a: Pose, to: number) => { const n = 30; for (let i = 0; i <= n; i++) out.push(arcEnd(a, q.radius, a.phi + (to - a.phi) * i / n)); return out.at(-1)!; };
  let p = line({ ...s, x: DOOR_X + WALL + c.length }, DOOR_X + WALL + c.length - s.x);
  if (q.shift) { p = arc(p, q.split * Math.PI / 180); p = line(p, q.shift); }
  p = arc(p, HALF); line(p, 150);
  return out;
}
