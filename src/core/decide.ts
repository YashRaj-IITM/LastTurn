import { chairProblem, findPath, MARGIN, pathClear, sceneProblem, solids, type Chair, type ObstaclePlace, type Path, type Scene } from './motion.ts';
export const KEYS = ['entrance', 'approach', 'exit', 'obstruction'] as const;
export type Key = typeof KEYS[number];
export type Range = [number, number];
export type Ranges = Record<Key, Range>;
export type Verdict = 'witnessed' | 'none' | 'unresolved';
export const SAMPLES = 7, COARSE = 3;
export interface Question { key: Key; resolves: number; of: number; replies: { cm: number; verdict: Verdict }[]; split: number }

export interface Check { verdict: Verdict; path: Path | null; optimistic: Path | null; worst: Scene; best: Scene }
// Every answer is searched for the exact scene asked about. Only an identical scene reuses an answer, and a stored
// path is checked again against that scene's walls before it is returned. No answer is carried from one scene to another.
export function makeModel(chairIn: Chair, placeIn?: ObstaclePlace) {
  const chair = Object.freeze({ ...chairIn }), place = placeIn && Object.freeze({ ...placeIn });
  const seen = new Map<string, Path | null>(), stats = { searches: 0, reused: 0 };
  const sceneOf = (entrance: number, approach: number, exit: number, obstruction: number): Scene => ({ entrance, approach, exit, obstruction, ...(place && { place }) });
  function path(e: number, a: number, x: number, o: number): Path | null {
    const s = sceneOf(e, a, x, o), problem = chairProblem(chair) ?? sceneProblem(s); if (problem) throw new Error(problem);
    const key = JSON.stringify([e, a, x, o]), hit = seen.get(key);
    if (hit !== undefined) stats.reused++; else stats.searches++;
    const p = hit !== undefined ? hit : findPath(s, chair);
    if (p && !pathClear(p, chair, solids(s))) throw new Error('A found path failed its second check. No result is given.');
    seen.set(key, p);
    return p && { ...p };
  }
  // Wider ranges are only safe to test at their corners for scenes that make sense, so nonsense never reaches the search.
  function check(r: Ranges): Check {
    const bad = inputProblem(chair, place, r); if (bad) throw new Error(bad);
    const w = [r.entrance[0], r.approach[0], r.exit[0], r.obstruction[1]] as const, b = [r.entrance[1], r.approach[1], r.exit[1], r.obstruction[0]] as const, scenes = { worst: sceneOf(...w), best: sceneOf(...b) };
    const worst = path(...w); if (worst) return { verdict: 'witnessed', path: worst, optimistic: worst, ...scenes };
    const best = path(...b); return { verdict: best ? 'unresolved' : 'none', path: null, optimistic: best, ...scenes };
  }
  const grid = ([lo, hi]: Range, n = SAMPLES) => lo === hi ? [lo] : Array.from({ length: n }, (_, i) => lo + (hi - lo) * i / (n - 1));
  function questions(r: Ranges): Question[] {
    const bad = inputProblem(chair, place, r); if (bad) throw new Error(bad);
    const axes = KEYS.map(k => grid(r[k], COARSE)); // for tie-breaks only
    const tally = axes.map(a => a.map(() => [0, 0]));
    for (let i = 0; i < axes[0].length; i++) for (let j = 0; j < axes[1].length; j++) for (let k = 0; k < axes[2].length; k++) for (let l = 0; l < axes[3].length; l++) {
      const ok = path(axes[0][i], axes[1][j], axes[2][k], axes[3][l]) ? 1 : 0;
      [i, j, k, l].forEach((n, d) => { tally[d][n][0] += ok; tally[d][n][1]++; });
    }
    return KEYS.map((key, d) => ({ key, d })).filter(({ key }) => r[key][0] < r[key][1] && (key !== 'obstruction' || place)).map(({ key, d }) => {
      const replies = grid(r[key]).map(cm => ({ cm, verdict: check({ ...r, [key]: [cm, cm] }).verdict }));
      const split = tally[d].reduce((s, [g, n]) => s + 2 * (g / n) * (1 - g / n), 0) / tally[d].length;
      return { key, replies, resolves: replies.filter(x => x.verdict !== 'unresolved').length, of: replies.length, split };
    }).sort((a, b) => b.resolves - a.resolves || a.split - b.split || KEYS.indexOf(a.key) - KEYS.indexOf(b.key));
  }
  return { path, check, questions, stats };
}

// Is the placement valid for every scene in these ranges? Checking the widest mouth covers the narrower ones,
// and the "wider never hurts" rule that the ranges rely on is only proved for that case.
export function placementProblem(place: ObstaclePlace | undefined, r: Ranges): string | null {
  return place ? sceneProblem({ entrance: r.entrance[1], approach: r.approach[1], exit: r.exit[1], obstruction: r.obstruction[1], place }) : null;
}
export function inputProblem(c: Chair, place: ObstaclePlace | undefined, r: Ranges): string | null {
  const chair = chairProblem(c); if (chair) return chair;
  for (const k of KEYS) if (!Array.isArray(r[k]) || r[k].length !== 2 || !r[k].every(Number.isFinite) || r[k][0] < 0 || r[k][0] > r[k][1]) return 'Check the numbers. Each “from” must be no larger than its “to”.';
  if (!place && r.obstruction[1] > 0) return 'An object with a depth needs a position.';
  return placementProblem(place, r);
}
// Which ends of each range come from the host or the traveler. The others are test assumptions.
export type Known = Record<Key, [boolean, boolean]>;
export type Placed = 'no' | 'assumed' | 'known'; // is there an object, and did anyone state where it stands?
// A found path holds only if the tightest end of every input is known. "None" holds only if the widest end is.
export function supported(v: Verdict, r: Ranges, known: Known, chair: Chair, placed: Placed, place?: ObstaclePlace): boolean {
  const widths = ['entrance', 'approach', 'exit'] as const;
  // An inner-wall object is only valid where the other passage is known to end before it.
  if (v !== 'unresolved' && place?.side === 'inner' && !known[place.arm === 'approach' ? 'exit' : 'approach'][1]) return false;
  if (v === 'witnessed') return widths.every(k => known[k][0]) && (placed === 'no' || placed === 'known' && known.obstruction[1]);
  if (v === 'none') return widths.some(k => known[k][1] && r[k][1] < chair.width + 2 * MARGIN) || widths.every(k => known[k][1]) && (placed === 'no' || placed === 'known' && (known.obstruction[0] || r.obstruction[0] === 0));
  return true;
}
// How many of a question's test replies would really settle it, given what is known about the other inputs.
export const settles = (q: Question, r: Ranges, known: Known, chair: Chair, placed: Placed, place?: ObstaclePlace) => q.replies.filter(x => x.verdict !== 'unresolved' && supported(x.verdict, { ...r, [q.key]: [x.cm, x.cm] }, { ...known, [q.key]: [true, true] }, chair, placed, place)).length;
export interface Open { unplaced: boolean; barriers: number; unread: number; unreviewed: number; supported: boolean; objects?: number; hazards?: boolean } // hazards = the steps-and-objects questions are answered
export interface Assessment { state: Verdict; title: string; detail: string }
// The headline. Nothing is the headline while a reading is unchecked, an input is assumed, or something the host mentioned is missing.
export function assess(v: Verdict, o: Open, assumed: number): Assessment {
  const inRange = 'the tested values', from = assumed ? ` ${assumed === 1 ? 'One of these inputs is an assumption' : `${assumed} of these inputs are assumptions`}, not a host measurement.` : '';
  if (o.unreviewed) return { state: 'unresolved', title: `Not ready: ${o.unreviewed} ${o.unreviewed === 1 ? 'item' : 'items'} to check`, detail: 'Compare each marked reading with the host’s words. No result is shown until then.' };
  if ((o.objects ?? 0) > 1) return { state: 'unresolved', title: 'Unresolved: more than one object', detail: 'This model covers one object. With more than one in the route, no result here covers them.' };
  if (o.unplaced) return { state: 'unresolved', title: 'Unresolved: an object is not placed', detail: v === 'none' ? 'Even without the object, none of the tested motions fit. That does not prove that no other motion would.' : 'The message mentions something in the route. Until its depth and position are entered, no result here covers it.' };
  if (o.hazards === false) return { state: 'unresolved', title: 'Unresolved: steps and objects not confirmed', detail: 'Nobody has confirmed whether there are steps, sills, furniture or other things on this route. A message that does not mention them does not mean there are none.' };
  if (v === 'unresolved') return { state: v, title: 'Unresolved', detail: `Some of ${inRange} have a path and others do not.${from}` };
  if (!o.supported) return { state: 'unresolved', title: v === 'none' ? 'Unresolved: no path within the assumed limits' : 'Unresolved: the path relies on assumed values', detail: `${v === 'none' ? 'None of the tested motions fit, but the real measurement could be wider than the assumed limit.' : 'A tested motion fits at every value tried, but the real measurement could be smaller than the assumed limit.'}${from}` };
  if (v === 'none') return { state: v, title: 'No path found under the tested motions', detail: `None of the tested motions fit, even at the widest of ${inRange}. Other motions were not tested, so this does not mean the turn is impossible.${from}` };
  const miss = [o.barriers && 'a step, sill, slope or other hazard is not modeled', o.unread && 'some numbers in the message were not used'].filter(Boolean).join(' and ');
  return { state: miss ? 'unresolved' : v, title: miss ? `Modeled path found, but ${miss}` : 'Modeled path found', detail: `One of the tested motions clears the walls even at the tightest of ${inRange}.${from}` };
}
