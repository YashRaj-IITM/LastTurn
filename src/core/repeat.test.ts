import { describe, expect, test } from 'vitest';
import type { Reading } from './evidence.ts';
import { makeModel, type Key } from './decide.ts';
import { derive, geometryKey, snapshot, START, step, type Action, type Session } from './session.ts';
// Found by hand on 26 December 2026: "The hallway is 100 cm wide." sent eight times also became the width of the passage after the turn.
// Gemini changes its label with the question that was asked. The labels below are the ones it really returned.
const R = (field: Reading['field'], quote: string, value: number, more: Partial<Reading> = {}): Reading => ({ field, quote, value, valueHigh: null, unit: 'cm', precision: 'exact', widthKind: 'unspecified', where: 'unknown', ...more });
const HALL = 'The hallway is 100 cm wide.', ENT = 'The entrance is 84 cm clear between the frames.', PASS = 'The passage after the turn is 88 cm at its narrowest.';
const hall = (a?: Key) => [R(a === 'exit' ? 'exit' : a === 'entrance' ? 'entrance' : 'approach', HALL, 100)];
const real: Record<string, (a?: Key) => Reading[]> = { [HALL]: hall, [ENT]: () => [R('entrance', '84 cm clear between the frames', 84, { widthKind: 'clear' })], [PASS]: a => a === 'approach' ? [] : [R('exit', '88 cm at its narrowest', 88, { widthKind: 'clear' })] };
const say = (text: string, readings: Reading[], asked?: Key): Action => ({ type: 'message', turn: 0, text, readings, how: 'test', asked });
const run = (...a: Action[]) => a.reduce(step, START), f = (s: Session) => derive(s).fields, w = (s: Session, k: Key) => { const x = f(s)[k]; return x.known.some(Boolean) ? x.range : 'unknown'; };
const done = (s: Session) => { const v = derive(s), key = geometryKey(s)!, m = makeModel(s.chair, v.place ?? undefined), check = m.check(v.ranges); return step(s, { type: 'reply', reply: { key, check, questions: check.verdict === 'unresolved' ? m.questions(v.ranges) : null } }); };
const next = (s: Session) => { const k = s.msgs.length ? snapshot(done(s)).ask?.key : undefined; return k === 'entrance' || k === 'approach' || k === 'exit' ? k : undefined; };

describe('the same words sent again', () => {
  for (const [text, key, cm] of [[HALL, 'approach', 100], [ENT, 'entrance', 84], [PASS, 'exit', 88]] as [string, Key, number][]) for (const n of [1, 2, 5, 8])
    test(`${n} × “${text}” is one measurement and one thing to confirm`, () => {
      let s = START; for (let i = 0; i < n; i++) { const a = next(s); s = step(s, say(text, real[text](a), a)); }
      for (const k of ['entrance', 'approach', 'exit'] as Key[]) expect(w(s, k), k).toEqual(k === key ? [cm, cm] : 'unknown');
      const v = derive(s); expect(s.msgs).toHaveLength(n); expect(v.todo).toHaveLength(1); expect(v.all.filter(c => !c.accepted)).toHaveLength(0);
    });
  test('whatever was asked, in any order, eight hallway messages never give a passage or an entrance', () => { for (const asks of [['exit', 'entrance'], ['entrance', 'exit'], ['approach', 'exit'], ['exit', 'exit']] as Key[][]) { let s = START; for (let i = 0; i < 8; i++) s = step(s, say(HALL, hall(asks[i % 2]), asks[i % 2])); expect([w(s, 'exit'), w(s, 'entrance')], asks.join()).toEqual(['unknown', 'unknown']); } });
  test('a repeat does not reopen what was confirmed, but it stays in the list of messages', () => { let s = run(say(HALL, hall()), { type: 'hazard', which: 'objects', value: 'none' }); s = step(s, { type: 'tick', id: derive(s).todo[0].id }); s = step(s, say(HALL, hall('exit'), 'exit')); expect(derive(s).todo).toHaveLength(0); expect(derive(s).answers.objects).toBe('none'); expect(s.msgs[1].same).toBe(0); });
  test('a repeat that is read more completely replaces the incomplete reading', () => { const s = run(say(PASS, [], 'approach'), say(PASS, real[PASS]('exit'), 'exit')); expect(w(s, 'exit')).toEqual([88, 88]); expect(derive(s).todo).toHaveLength(1); });
  test('a contradiction is kept, also when the first value is repeated after it', () => { const h110 = 'The hallway is 110 cm wide.', a = [say(HALL, hall()), say(h110, [R('approach', h110, 110)])]; expect(f(run(...a)).approach.state).toBe('conflict'); expect(f(run(...a, say(HALL, hall()))).approach.state).toBe('conflict'); expect(f(run(...a, say(h110, [R('approach', h110, 110)]))).approach.state).toBe('conflict'); });
  test('the same bare number as an answer to two questions is two answers', () => { const b = (k: Key) => say('88 cm', [R(k, '88 cm', 88)], k), s = run(b('approach'), b('exit')); expect([w(s, 'approach'), w(s, 'exit')]).toEqual([[88, 88], [88, 88]]); });
});
describe('an answer that names another place', () => {
  test('a hallway width is not the passage, even as the first message about any width', () => { const s = run(say(HALL, hall('exit'), 'exit')); expect(w(s, 'exit')).toBe('unknown'); expect(f(s).exit.state).toBe('unassigned'); });
  test('another hallway width sent for the passage is left open and must be dealt with', () => { const t = 'The hallway is 88 cm wide.', s = run(say(HALL, hall()), say(t, [R('exit', t, 88)], 'exit')), v = derive(s); expect(w(s, 'exit')).toBe('unknown'); expect(v.fields.exit.state).toBe('unassigned'); expect(v.todo.some(i => i.text.includes('which side'))).toBe(true); });
  test('the place may stand in the sentence before the number', () => { for (const t of ['About the hallway. It is 100 cm wide.', 'I measured the hallway before the turn. It is 100 cm.', 'I measured the entrance. It is 100 cm.']) expect(w(run(say(t, [R('exit', '100 cm', 100)], 'exit')), 'exit'), t).toBe('unknown'); });
  test('a hallway width sent for the entrance goes to the hallway', () => { const s = run(say(HALL, hall('entrance'), 'entrance')); expect([w(s, 'approach'), w(s, 'entrance'), w(s, 'exit')]).toEqual([[100, 100], 'unknown', 'unknown']); });
  test('a plain “passage” sent for the hallway before the turn is not taken for it', () => expect(w(run(say('The passage is 88 cm.', [R('approach', 'The passage is 88 cm', 88)], 'approach')), 'approach')).toBe('unknown'));
  test('entrance and passage sentences sent for another place do not fill it', () => { expect(w(run(say(ENT, [R('exit', '84 cm clear between the frames', 84)], 'exit')), 'exit')).toBe('unknown'); expect(w(run(say(PASS, [R('approach', '88 cm at its narrowest', 88)], 'approach')), 'approach')).toBe('unknown'); expect(w(run(say(PASS, [R('entrance', '88 cm at its narrowest', 88, { widthKind: 'clear' })], 'entrance')), 'entrance')).toBe('unknown'); });
  test('real answers about the passage still count', () => { for (const t of ['88 cm', 'It is 88 cm.', '88 cm at its narrowest.', 'The passage is 88 cm.', PASS, 'After the turn the hallway is 88 cm wide.', 'The hallway after the corner is 88 cm wide.', 'The second hallway is 88 cm wide.']) expect(w(run(say(HALL, hall()), say(t, [R('exit', '88 cm', 88)], 'exit')), 'exit'), t).toEqual([88, 88]); });
  test('real answers about the hallway and the entrance still count', () => { for (const t of ['100 cm', 'The hallway is 100 cm wide.', 'The corridor is 100 cm.']) expect(w(run(say(t, [R('approach', '100 cm', 100)], 'approach')), 'approach'), t).toEqual([100, 100]); for (const t of ['84 cm clear between the frames', 'With the door fully open, the clear opening between the frames is 84 cm.']) expect(w(run(say(t, [R('entrance', t.includes('With') ? 'the clear opening between the frames is 84 cm' : t, 84, { widthKind: 'clear' })], 'entrance')), 'entrance'), t).toEqual([84, 84]); });
});
