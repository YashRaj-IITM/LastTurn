import { expect, test } from 'vitest';
import { clear, findPath } from './motion.ts';
import { makeModel } from './decide.ts';
const c = { width: 66, length: 110, axle: 25 }, s = { entrance: 90, approach: 110, exit: 110, obstruction: 0 };
test('wide scene has a path; narrow door, short exit and deep cabinet do not', () => {
  expect(findPath(s, c)).not.toBeNull(); expect(findPath({ ...s, entrance: 66 }, c)).toBeNull(); expect(findPath({ ...s, exit: 80 }, c)).toBeNull();
  expect(findPath({ ...s, obstruction: 50, place: { arm: 'exit', side: 'outer', start: 150, length: 40 } }, c)).toBeNull();
});
test('one range settles, the other does not', () => {
  const m = makeModel(c); expect(m.check({ entrance: [80, 90], approach: [108, 112], exit: [108, 112], obstruction: [0, 0] }).verdict).toBe('witnessed');
  expect(m.check({ entrance: [60, 90], approach: [110, 110], exit: [110, 110], obstruction: [0, 0] }).verdict).toBe('unresolved');
});
// Known answers worked out by hand. Chair 60 wide, 100 long, axle 20 from the back, facing -x with its axle at (200, 50): it covers x 120..220, y 20..80.
const k = { width: 60, length: 100, axle: 20 }, at = { x: 200, y: 50, phi: 0 };
test('contact: overlap, touch and a gap below the margin are refused; a gap above it is accepted', () => {
  for (const [gap, ok] of [[-1, false], [0, false], [.24, false], [.26, true]] as const) {
    expect(clear(at, k, [[0, 80 + gap, 400, 200]]), `side ${gap}`).toBe(ok);
    expect(clear(at, k, [[0, 0, 120 - gap, 400]]), `front ${gap}`).toBe(ok);
    expect(clear(at, k, [[220 + gap, 0, 400, 400]]), `back ${gap}`).toBe(ok);
  }
});
test('contact: the outer walls count too', () => { expect(clear({ ...at, y: 30 }, k, [])).toBe(false); expect(clear({ ...at, y: 30.26 }, k, [])).toBe(true); });
test('a sliver inside the footprint is caught although no corner is inside it', () => expect(clear(at, k, [[150, 49.99, 150.01, 50]])).toBe(false));
test('a sliver in the middle of a straight move is caught', () => { const thin: [number, number, number, number][] = [[60, 50, 60.01, 50.01]]; expect(clear(at, k, thin)).toBe(true); expect(clear({ ...at, x: 60 }, k, thin)).toBe(false); expect(clear(at, k, thin, 150)).toBe(false); });
