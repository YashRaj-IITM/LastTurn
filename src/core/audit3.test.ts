import { expect, test } from 'vitest';
import { interpret, type Reading } from './evidence.ts';
import { inputProblem, makeModel, type Ranges } from './decide.ts';
import { valueText } from './review.ts';
import { clear, findPath, pathClear, solids, type Scene } from './motion.ts';
// Regressions for the geometry and number rows of an outside review of an earlier version, plus wider variants of each class.
const X = (text: string, value: number, more: Partial<Reading> = {}) => interpret(text, [{ field: 'exit', quote: text, value, valueHigh: null, unit: 'cm', precision: 'exact', widthKind: 'unspecified', ...more }]).fields.exit;
const range = (lo: number, hi: number) => ({ range: [lo, hi], known: [true, true], state: 'range' });

test.each([
  ['C01', 'Exit clear width 99.5–99.9 cm.', 99.5, {}, 99.5, 99.9], ['C07', 'Exit is 99.501–99.504 cm.', 99.501, {}, 99.501, 99.504], ['C08', 'Exit is 99.5—99.9 cm.', 99.9, {}, 99.5, 99.9], ['C08 low end', 'Exit is 99.5—99.9 cm.', 99.5, {}, 99.5, 99.9],
  ['horizontal bar', 'Exit is 99.5―99.9 cm.', 99.9, {}, 99.5, 99.9], ['figure dash', 'Exit is 99.5‒99.9 cm.', 99.9, {}, 99.5, 99.9], ['minus sign', 'Exit is 99.5−99.9 cm.', 99.9, {}, 99.5, 99.9], ['through', 'Exit is 99.5 through 99.9 cm.', 99.9, {}, 99.5, 99.9], ['up to', 'Exit is 99.5 up to 99.9 cm.', 99.5, {}, 99.5, 99.9],
  ['spaced em dash, one unit', 'Exit is 99.5 — 99.9 cm.', 99.9, {}, 99.5, 99.9], ['closed em dash, both units', 'Exit is 99.5 cm—99.9 cm.', 99.9, {}, 99.5, 99.9], ['reversed', 'Exit is 99.9—99.5 cm.', 99.9, {}, 99.5, 99.9], ['comma decimals', 'Exit is 99,5—99,9 cm.', 99.9, {}, 99.5, 99.9],
  ['mm', 'Exit is 995—999 mm.', 999, { unit: 'mm' }, 99.5, 99.9], ['m', 'Exit is 0.995–0.999 m.', .995, { unit: 'm' }, 99.5, 99.9], ['mixed units', 'Exit is 99.5 cm to 1 m.', 99.5, {}, 99.5, 100], ['mixed units, other end', 'Exit is 995 mm to 1.002 m.', 1.002, { unit: 'm' }, 99.5, 100.2],
  ['inches', 'Exit is 39.25–39.5 in.', 39.25, { unit: 'in' }, 99.695, 100.33], ['C12', 'Exit is 99.5 cm ± 0.4 cm.', 99.5, {}, 99.1, 99.9], ['C13', 'Exit is 99.5 plus or minus 0.4 cm.', 99.5, {}, 99.1, 99.9], ['thousandths', 'Exit is 99.7512 to 99.7513 cm.', 99.7512, {}, 99.7512, 99.7513],
] as [string, string, number, Partial<Reading>, number, number][])('%s keeps both ends exactly: %s', (_, t, v, m, lo, hi) => { const f = X(t, v, m); expect(f).toMatchObject(range(lo, hi)); expect(valueText(f)).toBe(`${lo} to ${hi} cm`); });

test.each([
  ['slash', 'Exit is 99.5/99.9 cm.', 99.9], ['tilde', 'Exit is 99.5~99.9 cm.', 99.9], ['dots', 'Exit is 99.5...99.9 cm.', 99.9], ['ellipsis', 'Exit is 99.5…99.9 cm.', 99.9], ['arrow', 'Exit is 99.5→99.9 cm.', 99.9], ['colon-free bar', 'Exit is 99.5|99.9 cm.', 99.9], ['both units, slash', 'Exit is 99.5 cm / 99.9 cm.', 99.5],
  ['comma', 'Exit is 99.5, 99.9 cm.', 99.9],
  ['second end has no unit', 'Exit is 99.5 cm to 99.9.', 99.5], ['dash, second end has no unit', 'Exit is 99.5 cm - 99.9.', 99.5], ['two statements or a range', 'Exit is 99.5 cm — 99.9 cm.', 99.9], ['wide tolerance', 'Exit is 90 cm ± 20 cm.', 90], ['either', 'Exit is 99.5 or 99.6 cm.', 99.6], ['C11 minus', 'Exit is −99.5 cm.', 99.5], ['C14 approximate', 'Exit is approximately 99.5—99.9 cm.', 99.5], ['odd fraction', 'Exit is 38 7/16 in.', 38], ['dimensions', 'Exit is 99.5 x 210 cm.', 99.5], ['thousands comma', 'Exit is 1,005 mm.', 1.005],
] as [string, string, number][])('%s is left unresolved: %s', (_, t, v) => { for (const unit of ['cm', 'in', 'mm'] as const) { const f = X(t, v, { unit }); expect(f.known, unit).toEqual([false, false]); expect(['definite', 'range']).not.toContain(f.state); } });

test('one-sided limits keep one end known and never become a point', () => { for (const [t, v, known, end] of [['Exit is at least 99.5 cm.', 99.5, [true, false], 0], ['Exit is no more than 99.9 cm.', 99.9, [false, true], 1], ['Exit is 99.504 cm or more.', 99.504, [true, false], 0]] as const) { const f = X(t, v); expect(f.known).toEqual(known); expect(f.range[end]).toBe(v); expect(f.range[1] - f.range[0]).toBeGreaterThan(5); } });
test('C08b the stated range decides, not the end the reader picked', () => { const f = X('Exit is 99.5—99.9 cm.', 99.9); expect(makeModel({ width: 66, length: 110, axle: 25 }).check({ entrance: [90, 90], approach: [100, 100], exit: f.range, obstruction: [0, 0] }).verdict).toBe('unresolved'); });
test('C16 C17 nearly equal numbers are both kept and not called definite', () => {
  const two = (t: string, ...v: [number, Reading['unit']][]) => interpret(t, v.map(([value, unit]) => ({ field: 'exit', quote: t.split('. ').find(x => x.includes(String(value)))!, value, valueHigh: null, unit, precision: 'exact', widthKind: 'unspecified' }) as Reading)).fields.exit;
  expect(two('Exit is 99.5 cm. Exit is 99.53 cm.', [99.5, 'cm'], [99.53, 'cm'])).toMatchObject(range(99.5, 99.53)); expect(two('Exit is 39.2 in. Exit is 100 cm.', [39.2, 'in'], [100, 'cm'])).toMatchObject(range(99.568, 100));
  expect(two('Exit is 38.5 in. Exit is 97.8 cm.', [38.5, 'in'], [97.8, 'cm'])).toMatchObject({ state: 'definite', range: [97.79, 97.8] });
});

const chair = { width: 50, length: 80, axle: 65 }, place = { arm: 'exit' as const, side: 'inner' as const, start: 8, length: 15 }, old = { ya: 59.25, xb: 81.25, radius: 80, split: 0, shift: 0 }, wide: Scene = { entrance: 85, approach: 123, exit: 167, obstruction: 30, place };
test('A02 the 55.588 cm² scene cannot be reached through any search call', () => {
  expect(pathClear(old, chair, solids(wide))).toBe(false);
  const m = makeModel(chair, place), r: Ranges = { entrance: [85, 85], approach: [109, 123], exit: [118, 167], obstruction: [30, 30] };
  for (const f of [() => m.path(85, 109, 118, 30), () => m.path(85, 123, 167, 30), () => m.check(r), () => m.questions(r), () => findPath(wide, chair)]) expect(f).toThrow(/inner wall/);
});
test('a stored answer is used for the identical scene only', () => { const m = makeModel({ width: 66, length: 110, axle: 25 }); m.path(90, 115, 110, 0); m.path(90, 116, 110, 0); m.path(90, 60, 110, 0); m.path(90, 59, 110, 0); expect(m.stats).toEqual({ searches: 4, reused: 0 }); m.path(90, 115, 110, 0); expect(m.stats).toEqual({ searches: 4, reused: 1 }); });
test('the model keeps its own copy of the chair, the object and the paths', () => { const c = { width: 66, length: 110, axle: 25 }, m = makeModel(c), p = m.path(90, 140, 140, 0)!; c.width = 100; p.ya = 1; expect(m.path(90, 140, 140, 0)!.ya).not.toBe(1); expect(m.path(90, 150, 140, 0)).not.toBeNull(); });
test('A10-A12 G23-G25 malformed input is refused everywhere', () => {
  const c = { width: 66, length: 110, axle: 25 }, r: Ranges = { entrance: [90, 90], approach: [115, 115], exit: [110, 110], obstruction: [0, 0] }, p = { arm: 'exit' as const, side: 'outer' as const, start: 200, length: 30 };
  for (const [pl, rr] of [[{ ...p, arm: 'nonsense' }, r], [{ ...p, side: 'nonsense' }, r], [{ ...p, start: NaN }, r], [{ ...p, length: Infinity }, r], [{ ...p, start: 590 }, r], [undefined, { ...r, exit: [110, 110, 0] }], [undefined, { ...r, exit: [110] }], [undefined, { ...r, exit: undefined }], [undefined, { ...r, obstruction: [0, 20] }]] as [never, Ranges][]) { expect(inputProblem(c, pl, rr)).toBeTruthy(); expect(() => makeModel(c, pl).check(rr)).toThrow(); expect(() => makeModel(c, pl).questions(rr)).toThrow(); }
  for (const bad of [{ ...c, width: -66 }, { ...c, axle: 200 }, { ...c, length: NaN }]) { expect(() => makeModel(bad).path(90, 115, 110, 0)).toThrow(); expect(clear({ x: 100, y: 60, phi: 0 }, bad, [])).toBe(false); }
  expect(clear({ x: 100, y: 20, phi: -Math.PI / 4 }, c, [])).toBe(false); expect(clear({ x: NaN, y: 60, phi: 0 }, c, [])).toBe(false); expect(() => findPath({ entrance: 90, approach: 115, exit: 110, obstruction: 20 }, c)).toThrow(/position/);
});
