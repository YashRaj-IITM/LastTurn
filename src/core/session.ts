import { interpret, resolveField, sameWidth, type Checked, type Field, type Reading } from './evidence.ts';
import { assess, inputProblem, KEYS, settles, supported, type Assessment, type Check, type Key, type Known, type Placed, type Question, type Range, type Ranges, type Verdict } from './decide.ts';
import { pathClear, solids, type Chair, type ObstaclePlace, type Path, type Scene } from './motion.ts';
import { countOf, objectsOf, type Thing } from './hazards.ts';
import { NAMES, outstanding, reviewItems, show, span, type Item } from './review.ts';
import { annotate, norm } from './safeguards.ts';
// The whole state of a check, changed only through step(). Everything on screen and in print comes from snapshot(session):
// one frozen object, computed from the inputs as they are now. A search result carries the exact geometry it was made
// for and is ignored unless that is still the current geometry, so an old result has nowhere to appear.
export const MODEL = 'lastturn-model-5';
export type Topic = Key | 'steps';
export type Comp = keyof ObstaclePlace;
export const COMPS: Comp[] = ['arm', 'side', 'start', 'length'];
export interface Entry { value: number; basis: number } // basis = the last message about this measurement when it was typed
export interface Msg { text: string; how: string; dropped: number; checked: Checked[]; left: { text: string; at: number; said: string }[]; touches: Topic[]; asked?: Key; same?: number } // same = the message with the same text that is used instead of this one
interface Answer<T> { value: T; basis: number }
export interface Hazards { steps?: Answer<'none' | 'yes'>; objects?: Answer<'none' | 'one' | 'several'>; other?: Answer<'none' | 'yes'> }
export interface Reply { key: string; check: Check | null; questions: Question[] | null; error?: string; ms?: number }
export interface Session { rev: number; turn: number; chair: Chair; msgs: Msg[]; manual: Partial<Record<Key, [Entry | null, Entry | null]>>; place: { at: ObstaclePlace; set: Partial<Record<Comp, number>> } | null; hazards: Hazards; ticked: string[]; history: string[]; reply: Reply | null }
export const START: Session = { rev: 0, turn: 0, chair: { width: 66, length: 110, axle: 25 }, msgs: [], manual: {}, place: null, hazards: {}, ticked: [], history: [], reply: null };
export type Action =
  | { type: 'chair'; chair: Chair } | { type: 'reset' } | { type: 'example'; text: string; readings: Reading[]; how: string; place?: ObstaclePlace }
  | { type: 'message'; turn: number; text: string; readings: Reading[]; how: string; dropped?: number; asked?: Key }
  | { type: 'type'; key: Key; end: 0 | 1; value: number } | { type: 'use'; key: Key; range: Range } | { type: 'undo'; key: Key }
  | { type: 'place'; comp: Comp; value: string | number } | { type: 'hazard'; which: keyof Hazards; value: string } | { type: 'tick'; id: string } | { type: 'reply'; reply: Reply };

const last = (msgs: Msg[], t: Topic) => msgs.findLastIndex(m => m.touches.includes(t));
const read = (text: string, readings: Reading[], how: string, dropped = 0, asked?: Key): Msg => { const i = interpret(text, readings, asked); return { text, how, dropped, checked: i.checked, left: i.left, touches: i.touches, ...(asked && { asked }) }; };
// The same words sent again are not new evidence. They count once: the more complete reading is kept.
// Not when the words need the question to be understood ("88 cm"), nor when a message in between was about the same things.
const plain = (t: string) => norm(t).toLowerCase(), needsQuestion = (t: string) => annotate(t).nums.some(n => !(['entrance', 'approach', 'exit', 'other'] as const).some(p => n.parts.has(p)) && !(n.parts.has('hall') && /\b(?:hallway|hall|corridor)\b/.test(n.seg)));
function append(msgs: Msg[], m: Msg): Msg[] {
  const i = msgs.findLastIndex(x => x.same === undefined && plain(x.text) === plain(m.text) && (x.asked === m.asked || !needsQuestion(m.text))), old = msgs[i], n = msgs.length;
  if (!old || msgs.slice(i + 1).some(x => x.touches.some(t => old.touches.includes(t) || m.touches.includes(t)))) return [...msgs, m];
  const open = (x: Msg) => x.left.length + x.dropped + x.checked.filter(c => !c.accepted).length, empty = { checked: [], left: [], dropped: 0, touches: [] };
  return open(m) < open(old) ? [...msgs.map((x, k) => k === i ? { ...x, ...empty, same: n } : x), m] : [...msgs, { ...m, ...empty, same: i }];
}
const DEFAULT: ObstaclePlace = { arm: 'approach', side: 'outer', start: 170, length: 80 };

export function step(s: Session, a: Action): Session {
  if (a.type === 'reply') return a.reply.key === geometryKey(s) ? { ...s, reply: a.reply } : s;
  if (a.type === 'message' && a.turn !== s.turn) return s; // started before "Start over" or another example
  return { ...change(s, a), rev: s.rev + 1 };
}
function change(s: Session, a: Exclude<Action, { type: 'reply' }>): Session {
  const put = (key: Key, ends: [Entry | null, Entry | null]): Session => {
    const old = s.manual[key], stamp = last(s.msgs, key), stale = old?.some(e => e && e.basis !== stamp);
    return { ...s, manual: { ...s.manual, [key]: ends }, history: stale ? [...s.history, was(key, old!, stamp)] : s.history };
  };
  switch (a.type) {
    case 'chair': return { ...s, chair: { ...a.chair } };
    case 'reset': return { ...START, chair: s.chair, turn: s.turn + 1 };
    case 'example': return { ...START, chair: s.chair, turn: s.turn + 1, msgs: [read(a.text, a.readings, a.how)], place: a.place ? { at: { ...a.place }, set: {} } : null };
    case 'message': return { ...s, msgs: append(s.msgs, read(a.text, a.readings, a.how, a.dropped, a.asked)) };
    case 'type': { const m = s.manual[a.key] ?? [null, null], e = { value: a.value, basis: last(s.msgs, a.key) }; return put(a.key, a.end ? [m[0], e] : [e, m[1]]); }
    case 'use': { const basis = last(s.msgs, a.key); return put(a.key, [{ value: a.range[0], basis }, { value: a.range[1], basis }]); }
    case 'undo': { const { [a.key]: old, ...manual } = s.manual; return { ...s, manual, history: old ? [...s.history, was(a.key, old, last(s.msgs, a.key))] : s.history }; }
    case 'place': {
      const p = s.place ?? { at: DEFAULT, set: {} }, set = { ...p.set, [a.comp]: last(s.msgs, 'obstruction') };
      // The distance is measured along one passage and one wall. Another passage makes it a different distance.
      if (a.comp === 'arm') { delete set.side; delete set.start; } if (a.comp === 'side') delete set.start;
      return { ...s, place: { at: { ...p.at, [a.comp]: a.value } as ObstaclePlace, set } };
    }
    case 'hazard': {
      const topic: Topic = a.which === 'objects' ? 'obstruction' : 'steps', hazards = { ...s.hazards, [a.which]: a.value ? { value: a.value, basis: last(s.msgs, topic) } : undefined } as Hazards;
      if (a.which !== 'objects') return { ...s, hazards };
      const where = s.msgs.flatMap(m => m.checked).find(c => c.accepted && c.field === 'obstruction')?.where;
      return { ...s, hazards, place: a.value === 'one' ? s.place ?? { at: { ...DEFAULT, arm: where === 'exit' ? 'exit' : 'approach' }, set: {} } : a.value ? null : s.place };
    }
    case 'tick': return s.ticked.includes(a.id) ? { ...s, ticked: s.ticked.filter(x => x !== a.id) } : { ...s, ticked: [...s.ticked, a.id] };
  }
}
const was = (key: Key, e: [Entry | null, Entry | null], stamp: number) => `Before: you had entered ${e.map((x, i) => x && `${i ? 'to' : 'from'} ${show(x.value)} cm`).filter(Boolean).join(' ')} for ${NAMES[key]}${stamp >= 0 ? `, and message ${stamp + 1} is about the same measurement` : ''}.`;

// Everything the inputs say, before any search result.
const tidyRange = (c: Checked) => span([c.cm!, c.cmHigh ?? c.cm!]);
export function derive(s: Session) {
  const ticked = new Set(s.ticked), stamp = (t: Topic) => last(s.msgs, t);
  const all = s.msgs.flatMap((m, msg) => m.checked.map(c => ({ ...c, msg, said: sentence(m, c) })));
  const off = (id: string) => ticked.has(`off ${id}`), things = objectsOf(all), gone = new Set(things.filter(t => off(t.id)).flatMap(t => t.said));
  const steps = Object.values(Object.fromEntries(all.filter(c => c.field === 'threshold' && c.accepted).map(c => [`${c.msg}:${c.said}`, { id: `step ${c.msg}:${c.said}`, said: c.said }])));
  const objects = things.filter(t => !off(t.id)), hazardsSeen = steps.filter(x => !off(x.id)), ignored = [...things.filter(t => off(t.id)).map(t => t.said.join(' / ')), ...steps.filter(x => off(x.id)).map(x => x.said)];
  const checked = all.filter(c => c.field !== 'obstruction' || !c.accepted || !gone.has(c.said) || objects.some(t => t.said.includes(c.said)));
  const fields = Object.fromEntries(KEYS.map(k => [k, resolveField(k, checked)])) as Record<Key, Field>;
  const place = s.place?.at, used = KEYS.filter(k => k !== 'obstruction' || place);
  const host = (k: Key): { range: Range; known: [boolean, boolean] } => k === 'obstruction' && !place ? { range: [0, 0], known: [true, true] } : place?.arm === k && fields[k].gross !== undefined ? { range: [fields[k].gross!, fields[k].gross!], known: fields[k].state === 'gross' ? [true, true] : fields[k].known } : { range: fields[k].range, known: fields[k].known };
  const ranges = {} as Ranges, known = {} as Known, source = {} as Record<Key, ('host' | 'you' | 'assumed')[]>, items: Item[] = [];
  for (const k of KEYS) {
    const h = host(k), m = k === 'obstruction' && !place ? undefined : s.manual[k], at = stamp(k);
    ranges[k] = [m?.[0]?.value ?? h.range[0], m?.[1]?.value ?? h.range[1]];
    const stale = m?.some(e => e && e.basis !== at) ? JSON.stringify(['stale', k, at, ranges[k]]) : null;
    if (stale) items.push({ id: stale, key: k, kind: 'stale', text: `Message ${at + 1} may change ${NAMES[k]}. I compared it, and I keep the ${span(ranges[k])} I entered.`, said: [...new Set(all.filter(c => c.msg === at && (c.field === k || c.field === 'corridor')).map(c => c.said))].concat(all.some(c => c.msg === at && (c.field === k || c.field === 'corridor')) ? [] : [s.msgs[at].text]) });
    known[k] = [0, 1].map(i => m?.[i] ? Number.isFinite(m[i]!.value) && (m[i]!.basis === at || ticked.has(stale!)) : h.known[i]) as [boolean, boolean];
    source[k] = [0, 1].map(i => m?.[i] ? 'you' : h.known[i] ? 'host' : 'assumed');
  }
  items.push(...reviewItems(fields, used, used.filter(k => s.manual[k]?.every(Boolean)), s.msgs.flatMap((m, i) => m.left.map(u => ({ id: `${i}@${u.at} ${u.text}`, text: u.text, said: u.said }))), 0, c => (c as Checked & { said: string }).said, k => ({ range: ranges[k], stamp: stamp(k) })));
  // A hallway width with no side, beside a different width that has one: it may be the other side or a correction. It is never dropped silently.
  for (const c of all) if (c.accepted && c.field === 'corridor' && c.cm !== null && !all.some(o => sameWidth(o, c)) && all.some(o => o.accepted && o.cm !== null && (o.field === 'approach' || o.field === 'exit'))) { const id = `side ${c.msg}:${c.cm} ${c.said}`; if (!items.some(i => i.id === id)) items.push({ id, key: null, kind: 'unread', text: `I found “${tidyRange(c)}” in the message, and the host does not say which side of the turn it is. I have asked, or entered it myself.`, said: [c.said] }); }
  s.msgs.forEach((m, i) => { if (m.dropped) items.push({ id: `dropped ${i}:${m.dropped}`, key: null, kind: 'dropped', text: `${m.dropped} AI reading(s) of message ${i + 1} could not be used. I read the message myself.`, said: [] }); });
  // Each part of the position is confirmed on its own. Editing the length says nothing about where the object stands.
  const at = stamp('obstruction'), parts = place ? COMPS.map(c => { const id = JSON.stringify(['place', c, place[c], c === 'start' ? [place.arm, place.side] : c === 'side' ? place.arm : null, at]); return { comp: c, id, known: s.place!.set[c] === at || ticked.has(id) }; }) : [];
  if (place) for (const p of parts) if (s.place!.set[p.comp] !== at) items.push({ id: p.id, key: null, kind: 'place', text: `Yes, ${{ arm: `the object is in the ${place.arm === 'exit' ? 'passage after the turn' : 'approach hallway'}`, side: `it is on the ${place.side} wall`, start: `it starts ${show(place.start)} cm from the outer corner`, length: `it is ${show(place.length)} cm long` }[p.comp]}.`, said: [] });
  const todo = outstanding(items, ticked);
  const placed: Placed = !place ? 'no' : parts.every(p => p.known) ? 'known' : 'assumed';
  // A confirmed "none" counts only until the next message on the subject, and never against something the host mentions.
  const ans = <T,>(a: Answer<T> | undefined, t: Topic): T | null => a && a.basis === stamp(t) ? a.value : null;
  const answers = { steps: ans(s.hazards.steps, 'steps'), objects: ans(s.hazards.objects, 'obstruction'), other: ans(s.hazards.other, 'steps') };
  const count = Math.max(countOf(objects), answers.objects === 'several' ? 2 : answers.objects === 'one' || place ? 1 : 0);
  const unmodeled = [...hazardsSeen.map(x => x.said), ...(answers.steps === 'yes' && !hazardsSeen.length ? ['You said there is a step, sill or slope.'] : []), ...(answers.other === 'yes' ? ['You said something else is in the way.'] : [])];
  const answered = answers.steps !== null && answers.objects !== null && answers.other !== null && !(answers.steps === 'none' && hazardsSeen.length) && !(answers.objects === 'none' && objects.length);
  const problem = inputProblem(s.chair, place, ranges) ?? (KEYS.some(k => ranges[k][1] > 400) || s.chair.width < 40 || s.chair.width > 110 || s.chair.length < 60 || s.chair.length > 180 ? 'Those sizes are outside what this model covers.' : null);
  return { all, fields, ranges, known, source, used, place: place ?? null, parts, placed, items, todo, objects, things, steps, ignored, answers, count, unplaced: count === 1 && !place, unmodeled, answered, problem };
}
export type View = ReturnType<typeof derive>;
// The host's own sentence, uncut: a bare "3 cm" says nothing about the sill.
function sentence(m: Msg, c: Checked): string {
  const parts = m.text.split(/(?<=[.!?;])\s+|\n+/).map(x => x.trim()).filter(Boolean), q = norm(c.sentence ?? c.quote).toLowerCase();
  return parts.find(x => norm(x).toLowerCase().includes(q)) ?? (m.text.toLowerCase().includes(c.quote.toLowerCase()) ? m.text : c.quote);
}
// The exact geometry a result belongs to, written out in full. Two sessions share a key only if the search would be the same.
export function geometryKey(s: Session, v = derive(s)): string | null { return v.problem ? null : JSON.stringify([MODEL, s.chair.width, s.chair.length, s.chair.axle, v.place && COMPS.map(c => v.place![c]), KEYS.map(k => v.ranges[k])]); }

export type Ask = { key: Key | 'objects' | 'position' | 'hazards'; hazards: boolean } | null;
export interface Shown { kind: 'tight' | 'wide' | 'reference'; scene: Scene; other: Scene; path: Path | null; why: string }
export interface Snapshot extends View { rev: number; key: string | null; chair: Chair; msgs: Msg[]; history: string[]; status: 'invalid' | 'checking' | 'failed' | 'done'; raw: Verdict | null; result: Assessment; final: boolean; shown: Shown | null; questions: Question[]; ask: Ask; settling: number }

export function snapshot(s: Session): Snapshot {
  const v = derive(s), key = geometryKey(s, v), r = s.reply && key !== null && s.reply.key === key ? s.reply : null, place = v.place;
  const scene = (e: 0 | 1): Scene => ({ entrance: v.ranges.entrance[e], approach: v.ranges.approach[e], exit: v.ranges.exit[e], obstruction: v.ranges.obstruction[e ? 0 : 1], ...(place && { place }) }), worst = scene(0), best = scene(1);
  let c = r?.check ?? null, error = r?.error ?? null;
  // Last check, in the page itself: the path must clear the walls of the scene that is about to be drawn.
  if (c && c.verdict !== 'none') { const p = c.verdict === 'witnessed' ? c.path : c.optimistic; if (!p || !pathClear(p, s.chair, solids(c.verdict === 'witnessed' ? worst : best))) { c = null; error = 'The path failed its last check.'; } }
  const status = v.problem ? 'invalid' : error ? 'failed' : c ? 'done' : 'checking', raw = c?.verdict ?? null;
  const ok = !!c && supported(c.verdict, v.ranges, v.known, s.chair, v.placed, place ?? undefined);
  const assumed = v.used.filter(k => v.source[k].includes('assumed')).length + (v.placed === 'assumed' ? 1 : 0);
  const result: Assessment = v.problem ? { state: 'unresolved', title: 'No result: check the numbers', detail: v.problem } : error ? { state: 'unresolved', title: 'No result: the check did not finish', detail: `${error} Change a number to try again.` } : !c ? { state: 'unresolved', title: 'Checking…', detail: '' }
    : assess(c.verdict, { unplaced: v.unplaced, barriers: v.unmodeled.length, unread: 0, unreviewed: v.todo.length, supported: ok, objects: v.count, hazards: v.answered || v.unmodeled.length > 0 && v.answers.objects !== null }, assumed);
  const final = status === 'done' && result.state !== 'unresolved', open = !v.todo.length && v.count <= 1 && !v.unplaced && !v.unmodeled.length && v.answered;
  // The widest-values path is drawn only if every one of those widest values was stated or typed. Nothing is drawn through an assumed width.
  const stated = v.used.every(k => v.known[k][k === 'obstruction' ? 0 : 1]);
  const kind = c && open && final && raw === 'witnessed' ? 'tight' : c && open && raw === 'unresolved' && v.placed !== 'assumed' && stated ? 'wide' : 'reference';
  const shown: Shown | null = v.problem ? null : { kind, scene: kind === 'wide' ? best : worst, other: kind === 'wide' ? worst : best, path: kind === 'tight' ? c!.path : kind === 'wide' ? c!.optimistic : null, why: kind !== 'reference' ? '' : raw === 'none' && final ? 'None of the tested motions fit.' : status === 'checking' ? 'The check is still running.' : raw === 'unresolved' && open && !stated ? 'A path exists only if some values nobody has stated turn out wide enough.' : `${result.title}.` };
  const questions = raw === 'unresolved' ? r?.questions ?? [] : [], lacking = (['entrance', 'approach', 'exit', 'obstruction'] as Key[]).find(k => v.used.includes(k) && !v.known[k][(raw === 'none') !== (k === 'obstruction') ? 1 : 0]);
  const main: Key | 'objects' | 'position' | 'hazards' | null = v.problem || !s.msgs.length && !c ? null : v.count > 1 ? 'objects' : v.unplaced ? 'obstruction' : raw === 'unresolved' ? questions[0]?.key ?? null : c && !ok ? lacking ?? (v.placed === 'assumed' ? 'position' : place?.side === 'inner' ? place.arm === 'approach' ? 'exit' : 'approach' : null) : null;
  const ask: Ask = raw === 'unresolved' && !r?.questions && main === null ? null : main ? { key: main, hazards: !v.answered && main !== 'objects' } : c && !v.answered ? { key: 'hazards', hazards: false } : null;
  const settling = questions[0] ? settles(questions[0], v.ranges, v.known, s.chair, v.placed, place ?? undefined) : 0;
  return freeze({ ...v, rev: s.rev, key, chair: s.chair, msgs: s.msgs, history: s.history, status, raw, result, final, shown, questions, ask, settling } as Snapshot);
}
function freeze<T>(o: T): T { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; }
