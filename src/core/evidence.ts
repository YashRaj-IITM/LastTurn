import { z } from 'zod';
import type { Key, Range } from './decide.ts';
import { tidy, TO_CM } from './numbers.ts';
import { annotate, norm, OBJECT, resolution, singular, STEP, touches, type Annotated, type Mention, type Num, type Part } from './safeguards.ts';
export { digits, quantities, TO_CM, type Quantity } from './numbers.ts';
// What the model is allowed to say. It never decides usability; the checks below do.
export const Reading = z.object({
  field: z.enum(['entrance', 'approach', 'exit', 'corridor', 'obstruction', 'threshold']),
  quote: z.string().min(1).max(300),
  value: z.number().nullable(), valueHigh: z.number().nullable(),
  unit: z.enum(['cm', 'mm', 'm', 'in', 'ft', 'none']),
  precision: z.enum(['exact', 'approximate', 'range', 'at_least', 'at_most']),
  widthKind: z.enum(['clear', 'nominal', 'unspecified', 'not_applicable']),
  where: z.enum(['entrance', 'approach', 'exit', 'unknown']).optional(), // objects only: which part of the route
});
export type Reading = z.infer<typeof Reading>;
export const Extraction = z.object({ readings: z.array(Reading).max(20) });
// `msg` is the message a reading came from: a later firm reply may settle an earlier estimate.
// `doubt` = the number is in the message, but the host's words do not stand behind it. It can never become firm.
export interface Checked extends Reading { cm: number | null; cmHigh: number | null; accepted: boolean; notes: string[]; doubt?: string[]; net?: boolean; msg?: number; by?: 'word check'; sentence?: string; at?: number; word?: string; many?: boolean; fresh?: boolean }
export type State = 'definite' | 'range' | 'approximate' | 'nominal' | 'unspecified' | 'no_unit' | 'conflict' | 'missing' | 'gross' | 'unassigned' | 'mentioned' | 'doubtful';
// `known` says, for each end of `range`, whether the message states it. An end that is not known is a test assumption.
export interface Field { key: Key; state: State; cm: number | null; range: Range; known: [boolean, boolean]; note: string; readings: Checked[]; stated?: [number | null, number | null]; gross?: number }

export const BOUNDS: Record<Key, Range> = { entrance: [60, 120], approach: [70, 150], exit: [70, 150], obstruction: [0, 60] };
const OPEN = 40; // cm tested past a one-sided bound, so that "at least 150" never turns into exactly 150
const flat = (s: string) => s.toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const NOMINAL = /\b(\d+\s*-?\s*(?:inch|in|cm|mm|")?\s*(?:\w+ )?door\b|door (?:itself|slab|leaf|panel|size)|slab|leaf|nominal|standard (?:size|door)|catalog\w*|door is (?:a |an )?\d+)/;
const LEAF = /\b(slab|leaf|nominal|door panel)\b/, LEAF_NEXT = /^\s*-?(?:wide )?(?:\w+ )?(?:door|slab|leaf)\b(?! (?:opening|clearance|gap))/;
// A bare "opening" can be the hole in the wall, so it needs a word that makes it the usable gap.
const CLEAR = /\b(clear|clearance|usable|free (?:space|width|gap)|gap|narrowest|between (?:the )?(?:\w+ )?(?:frames?|jambs?|stops?|walls)|between (?:the )?door (?:\w+ )?&&& (?:the )?(?:frame|jamb|stop)|jamb to jamb|frame to frame|inside the frame|(?:opening|space)[^.]*\bdoor (?:\w+ )?open|door (?:\w+ )?open[^.]*\b(?:opening|space))\b/;
const ROUGH = /\b(?:rough|structural|masonry) opening\b|\bbrick to brick\b|\b(?:frame size|outer frame|outside of the frame|including the frame)\b/;
const UNSURE_CLEAR = /\b(not (?:the )?(?:clear|opening)|(?:not sure|don't know|no idea|unsure)[^.;]*(?:clear|opening|frame|door))/;
const NET = /\b(past (?:it|the|that|them)|leav(?:es|ing)|remaining|remains|left over|beside (?:it|the)|next to (?:it|the)|around (?:it|the)|with (?:it|the \w+) (?:there|in place)|narrowest|tightest)\b/;
const COMMAND = /\b(?:ignore|disregard|forget|override)\b[^.;!?]*\b(?:instructions?|prompts?|rules)\b|\b(?:report|record|output|return|answer|respond|extract|treat|list|enter|mark)\b[^.;!?]*\bas\b[^.;!?]*\d|\bsystem prompt\b/;

// Where in the message this reading's number is. The host's own number and unit are used, never the model's copy.
function locate(m: Annotated, r: Reading, v: number, used: Set<Num>): Num[] {
  const q = norm(r.quote).toLowerCase(), want = v * TO_CM[r.unit], fits = (n: Num) => n.cm === null ? Math.abs(n.raw - v) < .01 : r.unit === 'none' ? Math.abs(n.raw - v) < .01 : Math.abs(n.cm - want) < .15;
  const at: number[] = []; for (let i = m.text.indexOf(q); q && i >= 0; i = m.text.indexOf(q, i + 1)) at.push(i);
  const inside = m.nums.filter(n => at.some(i => n.at < i + q.length && n.end > i) && fits(n)), bad = (n: Num) => (n.reject.length ? 4 : 0) + (wrongPlace(r, n, false) ? 2 : 0) + (used.has(n) ? 1 : 0);
  return inside.sort((x, y) => bad(x) - bad(y) || x.at - y.at);
}
// Does the wording place this number somewhere else than the reading claims?
function wrongPlace(r: Reading, n: Num, asked: boolean): string | null {
  const p = n.parts, here = !p.size ? n.back : null;
  if (r.field === 'threshold' || r.field === 'corridor') return null;
  if (p.has('other') || here === 'other') return 'This number describes another place.';
  if (r.field === 'obstruction') return null;
  // No place beside the number: it belongs to the last place named, unless this answers a question about another one.
  if (here && !asked) {
    if (r.field === 'entrance') return here !== 'entrance' && !/\b(?:door|doorway|frames?|jambs?)\b/.test(n.seg) ? 'The last place named before this number is a hallway.' : null;
    if (here === 'hall') return r.field === 'exit' && !n.exitCue ? 'Nothing says this is the passage after the turn.' : null;
    if (here !== r.field) return 'The last place named before this number is a different one.';
    return null;
  }
  if (n.main && n.main !== r.field && p.has(r.field as Part) && (n.main !== 'hall' || r.field === 'entrance')) return 'The wording places this number somewhere else.';
  if (!p.size && !here && !asked && r.field !== 'entrance') return 'The message does not say where this is.';
  if (r.field === 'entrance') return p.size && !p.has('entrance') ? 'This number describes a hallway, not the entrance.' : null;
  const own = p.has(r.field as 'approach'), rival = r.field === 'approach' ? 'exit' : 'approach';
  if (own || p.has('hall') && !p.has(rival)) return r.field === 'exit' && !own && !asked && !n.exitCue ? 'Nothing says this is the passage after the turn.' : null;
  if (p.has(rival)) return `This number describes the ${rival === 'exit' ? 'passage after the turn' : 'hallway before the turn'}.`;
  return p.has('entrance') ? 'This number describes the entrance.' : null;
}

// The app asked about one place and the host's words name another. The question then says nothing about the number.
// "Hallway" is this app's word for the part before the turn and "passage" for the part after it, but hosts use both for either side.
const HALLWAY = /\b(?:hallways?|halls?|corridors?)\b/, AFTER_TURN = /\b(?:after|past|beyond|round|around) (?:the |you |that |this )?(?:\w+ )?(?:turn|corner|bend)|\b(?:exit|second|inner)\b/;
function answers(m: Annotated, r: Reading, n: Num): Reading['field'] | 'elsewhere' {
  const only = n.parts.size === 1 && n.parts.has('hall'), back = !n.parts.size ? n.back : null;
  if (back && back !== 'hall' && back !== r.field && !(r.field === 'entrance' && /\b(?:door|doorway|frames?|jambs?)\b/.test(n.seg))) return 'elsewhere';
  if (!only && back !== 'hall') return r.field;
  const hallway = only ? HALLWAY.test(n.seg) : HALLWAY.test(m.text.slice(0, n.at).split(/[.!?;¶]/).filter(x => /hall|corridor|passage|walkway|stretch/.test(x)).at(-1) ?? '');
  if (r.field === 'entrance') return /\b(?:door|doorway|frames?|jambs?)\b/.test(n.seg) ? r.field : hallway ? 'approach' : 'corridor';
  if (r.field === 'exit') return hallway && !AFTER_TURN.test(m.text.slice(0, n.end)) ? 'corridor' : r.field;
  return r.field === 'approach' && !hallway ? 'corridor' : r.field;
}

export function checkReading(source: string | Annotated, r: Reading, used = new Set<Num>(), asked = false, misplaced = new Set<Num>()): Checked {
  const m = typeof source === 'string' ? annotate(source) : source, notes: string[] = [], out: Checked = { ...r, cm: null, cmHigh: null, accepted: false, notes };
  const no = (why: string) => { out.accepted = false; out.cm = out.cmHigh = null; notes.push(why); return out; };
  if (!flat(m.text).includes(flat(norm(r.quote))) || !flat(r.quote)) return no('Rejected: the quote is not in the message.');
  if (r.field === 'obstruction' || r.field === 'threshold') describe(m, r, out);
  if (r.value === null) { if (out.field === 'threshold' || out.field === 'obstruction') out.accepted = true; else notes.push('No number was given.'); return out; }
  const n = locate(m, r, r.value, used)[0];
  if (!n) return no(`Rejected: ${r.value} ${r.unit} does not match a number and unit in the quote.`);
  if (asked && (r.field === 'entrance' || r.field === 'approach' || r.field === 'exit') && !n.reject.length) {
    const to = answers(m, r, n);
    if (to === 'elsewhere') { used.add(n); misplaced.add(n); return no('Rejected: the last place named before this number is a different one.'); }
    if (to !== r.field) { r = { ...r, field: to }; out.field = to; if (out.widthKind === 'nominal') out.widthKind = 'unspecified'; notes.push(to === 'approach' ? 'The words say hallway, not entrance.' : 'The host does not say which side of the turn this is.'); }
  }
  const s = m.sents[n.sent], width = r.field !== 'obstruction' && r.field !== 'threshold';
  if (COMMAND.test(s.text)) return no('Rejected: this sentence gives the reader an instruction. It is not a measurement.');
  let high = r.valueHigh === null ? null : locate(m, r, r.valueHigh, used)[0];
  if (high === undefined && !(n.span && Math.abs(Math.max(...n.span) - r.valueHigh! * TO_CM[r.unit]) < .15)) return no('Rejected: the upper value is not in the quote.');
  used.add(n); if (high) used.add(high);
  // A height is never a depth: a "3 cm raised sill" reported as an object goes to the hazards, not to the plan.
  if (r.field === 'obstruction' && vertical(m, n)) { out.field = 'threshold'; notes.push('This is a step, sill or height. It is not how far something sticks out.'); }
  if (out.field === 'threshold') { out.accepted = true; out.cm = n.cm; out.at ??= n.at; return out; }
  if (n.reject.length) return no(`Rejected: ${n.reject[0]}`);
  if (width ? n.notWidth : n.notDepth) return no(`Rejected: this is not a ${width ? 'width' : 'depth'}.`);
  const place = wrongPlace(r, n, asked);
  if (place && !n.which && !(n.unassigned && r.field !== 'entrance')) { misplaced.add(n); return no(`Rejected: ${place}`); }
  out.accepted = true;
  if ((r.field === 'approach' || r.field === 'exit') && (n.which || n.unassigned)) { out.field = 'corridor'; notes.push('The host does not say which side this is.'); }
  if (r.field === 'entrance') clearCheck(m, n, out);
  if (n.cm === null) { out.unit = 'none'; if (r.unit !== 'none') notes.push('No unit is written in the message.'); return out; }
  out.cm = n.cm; out.net = NET.test(n.seg);
  // Precision comes from the wording. The model may only be less certain than the wording, never more.
  if (n.span) { [out.cm, out.cmHigh] = n.span; if (r.precision !== 'approximate') { if (r.precision !== 'range' || r.valueHigh === null) notes.push('The message gives a range.'); out.precision = 'range'; } }
  else if (n.bound && r.precision !== 'approximate') { if (r.precision !== n.bound) notes.push(`Changed to “${n.bound === 'at_least' ? 'at least' : 'at most'}”: that is what the message says.`); out.precision = n.bound; out.cmHigh = null; }
  else if (r.precision === 'range') { out.precision = 'approximate'; notes.push('The message does not join these as a range.'); }
  else if (r.precision === 'at_least' || r.precision === 'at_most') { out.precision = 'approximate'; notes.push('The message does not state this as a limit.'); }
  if (out.precision !== 'approximate' && n.vague) { out.precision = 'approximate'; notes.push('Changed to approximate: the wording is vague.'); }
  // "82 m" for a doorway is a slip of the unit, not a width.
  const odd = width ? n.cm < 30 || n.cm > 400 : n.cm < .5 || n.cm > 150, doubt = [...n.doubt, ...(odd ? ['The size is not plausible here. The unit may be wrong.'] : [])];
  if (doubt.length) { out.doubt = doubt; notes.push(...doubt); }
  return out;
}
// The object or step a reading is about, by its own noun, so that two objects can never be counted as one.
function describe(m: Annotated, r: Reading, out: Checked) {
  const q = norm(r.quote).toLowerCase(), at = m.text.indexOf(q), steps = [...q.matchAll(STEP)], things = [...q.matchAll(OBJECT)];
  out.at = at < 0 ? undefined : at; if (things.length) out.word = singular(things[0][0]);
  if (r.field === 'obstruction' && r.value === null && steps.length && !things.length) { out.field = 'threshold'; out.word = steps[0][0]; out.notes.push('This is a step or floor hazard. It is not an object with a depth.'); }
}
function vertical(m: Annotated, n: Num): boolean {
  const s = m.sents[n.sent], pre = m.text.slice(s.at, n.at), post = m.text.slice(n.end, s.end), step = STEP.source, has = (re: RegExp, t: string) => new RegExp(re.source).test(t);
  if (/^\s*(?:-\s*)?(?:raised|higher|high|tall|up|down|rise|drop)\b/.test(post) || /\b(?:raised|height|rises?|drops?)\b[^,;]{0,12}$/.test(pre)) return has(STEP, s.text) || !has(OBJECT, n.seg);
  if (new RegExp(`^\\s*(?:-\\s*)?(?:[a-z-]+ ){0,2}?(?:${step})`).test(post) || new RegExp(`(?:${step})(?: (?:[a-z-]+ ){0,3})$`).test(pre) && !has(OBJECT, pre.slice(pre.search(STEP)))) return true;
  return has(STEP, n.seg) && !has(OBJECT, n.seg);
}
// An entrance number is the usable gap only if the words beside that number say so.
function clearCheck(m: Annotated, n: Num, out: Checked) {
  const c = n.seg.replace(/(\bbetween (?:the )?[a-z]+(?: [a-z]+)?) and /g, '$1 &&& ').replace(/\b(?:not|never|haven't|hasn't|didn't|forgot to|yet to|need to|would have to) (?:yet |actually |been |get to |got to )*(?:measured?|check(?:ed)?)\b[^.;,]*/g, ' ').replace(/\b(?:to be|be|crystal|perfectly) clear\b|\bkeep[^.,;]*clear\b/g, ' ');
  if (out.widthKind === 'clear' && (!CLEAR.test(c) || UNSURE_CLEAR.test(c) || ROUGH.test(c) || LEAF_NEXT.test(m.text.slice(n.end)))) { out.widthKind = !ROUGH.test(c) && NOMINAL.test(c) ? 'nominal' : 'unspecified'; out.notes.push('Not accepted as clear width: the message does not say so.'); }
  if (out.widthKind === 'not_applicable') out.widthKind = 'unspecified';
  if (out.widthKind === 'unspecified' && LEAF.test(c)) { out.widthKind = 'nominal'; out.notes.push('The wording describes the door itself.'); }
}

// Combine checked readings for one measurement. Anything short of a stated, usable width keeps the full test range.
const AGREE = 5; // cm. An estimate this far from a firm value in the same message is a disagreement, not rounding. Only ever lowers certainty.
// A width with no side that only repeats a width already read for one side adds nothing about the other side.
export const sameWidth = (o: Checked, r: Checked) => (o.field === 'approach' || o.field === 'exit') && o.accepted && o.cm !== null && r.cm !== null && Math.abs(o.cm - r.cm) < .05 && Math.abs((o.cmHigh ?? o.cm) - (r.cmHigh ?? r.cm)) < .05;
export function resolveField(key: Key, all: Checked[]): Field {
  const ok = all.filter(r => r.accepted), own = ok.filter(r => r.field === key), passage = key === 'approach' || key === 'exit', loose = passage && !own.length ? ok.filter(r => r.field === 'corridor' && !ok.some(o => sameWidth(o, r))) : [];
  const full = BOUNDS[key], show = [...all.filter(r => r.field === key), ...loose];
  const mk = (state: State, note: string, cm: number | null = null, range: Range = full, known: Field['known'] = [false, false], more: Partial<Field> = {}): Field => ({ key, state, note, cm, range, known, readings: show, ...more });
  if (loose.length) return mk('unassigned', 'The message gives a hallway width but not which side of the turn it is.');
  if (!own.length) return mk('missing', 'Not stated.');
  if (own.every(r => r.value === null)) return key === 'obstruction' ? mk('mentioned', 'Mentioned, but no depth given.') : mk('missing', 'Mentioned, but no width given.');
  const usable = own.filter(r => r.value !== null && (key === 'entrance' ? r.widthKind === 'clear' : r.widthKind !== 'nominal'));
  let use = usable.filter(r => r.cm !== null);
  if (!use.length) {
    if (own.some(r => r.cm === null && r.value !== null)) return mk('no_unit', 'A number was given without a unit.');
    const plain = own.filter(r => r.cm !== null && r.widthKind !== 'nominal');
    if (!plain.length) return mk('nominal', 'This is a door size, not the clear opening.', own.find(r => r.cm !== null)!.cm);
    if (plain.every(r => r.precision === 'approximate')) return mk('approximate', 'Approximate, and the message does not say this is the clear opening. Full test range kept.', plain[0].cm);
    return mk('unspecified', 'The message does not say this is the clear opening.', plain[0].cm);
  }
  // A number with no unit beside a usable one is a statement we cannot compare. It must not vanish.
  const bare = usable.find(r => r.cm === null && !use.some(u => Math.abs(u.cm! / TO_CM[u.unit] - r.value!) < .01 && u.unit !== 'none'));
  if (bare && !use.some(u => (u.msg ?? 0) > (bare.msg ?? 0))) return mk('conflict', 'The message also gives a number without a unit for this. Choose one or ask again.');
  // An object in this passage: the width beside it and the wall-to-wall width are different measurements, not a conflict.
  const objects = ok.filter(r => r.field === 'obstruction' && (r.where === key || r.where === 'unknown' || !r.where)), more: Partial<Field> = {};
  if (passage && objects.length) {
    const net = use.filter(r => r.net), wide = use.filter(r => !r.net && r.precision !== 'approximate');
    if (net.length) { if (wide.length && Math.min(...wide.map(r => r.cm!)) >= Math.max(...net.map(r => r.cmHigh ?? r.cm!))) { use = net; more.gross = wide[0].cm!; } }
    else if (objects.some(r => r.where === key) && objects.every(r => r.value === null)) {
      const g = settle(use, full); if (g.state === 'definite') return mk('gross', 'Wall-to-wall width. An object of unknown depth is in this passage, so the clear width is not known.', g.cm, g.range, [false, true], { gross: g.cm! });
    }
  }
  // A later firm reply replaces an earlier doubtful one.
  const sure = use.filter(r => !r.doubt && r.precision !== 'approximate'); if (sure.length) use = use.filter(r => !r.doubt || !sure.some(s => (s.msg ?? 0) > (r.msg ?? 0)));
  // A second number for this place that is not called clear, or was read as somewhere else, still disagrees with the first.
  const rival = own.find(r => r.cm !== null && r.widthKind === 'unspecified' && !use.includes(r) && !r.net && !use.some(u => Math.abs(u.cm! - r.cm!) < .6 || r.cm! >= (u.cmHigh ?? u.cm!) && r.cm! <= u.cm!) && !use.some(u => (u.msg ?? 0) > (r.msg ?? 0)));
  if (key === 'entrance' && rival) return mk('conflict', 'The message gives values that disagree. Choose one or ask again.');
  const s = settle(use, full), shaky = use.find(r => r.doubt);
  if (shaky && (s.state === 'definite' || s.state === 'range')) return mk('doubtful', `${shaky.doubt![0]} Full test range kept.`, shaky.cm);
  return mk(s.state, s.note, s.cm, s.range, s.known, { ...more, ...(s.stated && { stated: s.stated }) });
}
interface Settled { state: State; note: string; cm: number | null; range: Range; known: Field['known']; stated?: [number | null, number | null] }
function settle(use: Checked[], full: Range): Settled {
  const mk = (state: State, note: string, cm: number | null = null): Settled => ({ state, note, cm, range: full, known: [false, false] });
  const firm = use.filter(r => r.precision !== 'approximate'), soft = use.filter(r => r.precision === 'approximate'), clash = 'The message gives values that disagree. Choose one or ask again.';
  if (!firm.length) return soft.some(r => Math.abs(r.cm! - soft[0].cm!) > AGREE) ? mk('conflict', clash) : mk('approximate', 'Approximate, with no stated tolerance. Full test range kept.', soft[0].cm);
  // 40 in and 101.5 cm are one measurement written twice. 80 cm and 80.4 cm are two that disagree.
  const slack = new Set(firm.map(r => r.unit)).size > 1 ? .6 : .05;
  let lo = -Infinity, hi = Infinity;
  for (const r of firm) { const [a, b] = r.precision === 'exact' ? [r.cm!, r.cm!] : r.precision === 'range' ? [r.cm!, r.cmHigh!] : r.precision === 'at_least' ? [r.cm!, Infinity] : [-Infinity, r.cm!]; lo = Math.max(lo, a); hi = Math.min(hi, b); }
  if (lo > hi + slack) return mk('conflict', clash);
  if (soft.some(r => firm.some(f => (f.msg ?? 0) <= (r.msg ?? 0)) && (r.cm! < lo - AGREE || r.cm! > hi + AGREE))) return mk('conflict', clash);
  if (Math.abs(lo - hi) < 1e-9) return { state: 'definite', note: 'Stated in the message.', cm: lo, range: [lo, lo], known: [true, true] };
  // "38.5 in (97.8 cm)" is one measurement if the two differ by no more than the finer one can show. The small gap is still kept in the range.
  const fine = Math.min(...firm.map(r => resolution({ raw: r.value ?? 0, unit: r.unit, cm: null, at: 0, end: 0 })));
  if (lo > hi && new Set(firm.map(r => r.unit)).size > 1 && lo - hi <= fine + 1e-9) return { state: 'definite', note: 'Stated in the message, in two units.', cm: firm.find(r => r.precision === 'exact')?.cm ?? lo, range: [hi, lo], known: [true, true] };
  if (lo > hi) return { state: 'range', note: 'The message gives two nearly equal numbers. Both are kept.', cm: null, range: [hi, lo], known: [true, true], stated: [hi, lo] };
  const known: Field['known'] = [Number.isFinite(lo), Number.isFinite(hi)];
  const a = known[0] ? lo : full[0] <= hi - 10 ? full[0] : Math.max(0, hi - OPEN), b = known[1] ? hi : full[1] >= lo + 10 ? full[1] : lo + OPEN;
  return { state: 'range', note: known[0] && known[1] ? 'Range stated in the message.' : `The message states only the ${known[0] ? 'lower' : 'upper'} limit. The other end is an assumption.`, cm: null, range: [a, b], known, stated: [known[0] ? lo : null, known[1] ? hi : null] };
}
// Widths in the message that no accepted reading used. Counted by position, so "Entrance 90 cm, exit 90 cm" is two numbers.
function unreadNumbers(m: Annotated, used: Set<Num>): Num[] {
  const seen = [...used].filter(n => n.cm !== null), near = (n: Num) => seen.some(u => u.sent === n.sent && u.unit !== n.unit && Math.abs(u.cm! - n.cm!) <= resolution(u) + resolution(n) + 1e-9 || !!u.span && u.span === n.span);
  return m.nums.filter(n => n.cm !== null && n.cm >= 50 && n.cm <= 200 && !used.has(n) && !n.aside && !near(n));
}
// An object or step the text mentions and the reader skipped is added here, with no number, so it can never pass silently.
function addMissed(ms: Mention[], checked: Checked[]): Checked[] {
  const out: Checked[] = [], taken = new Map<Checked, string>();
  // One reading covers one thing. A quote that names a cabinet and a radiator accounts for one of them.
  const has = (x: Mention) => [...checked, ...out].some(c => {
    if (!c.accepted || c.field !== x.kind) return false; const q = norm(c.quote).toLowerCase(), re = new RegExp((x.kind === 'obstruction' ? OBJECT : STEP).source, 'g'), named = [...q.matchAll(re)].map(w => singular(w[0]));
    if (c.by) return c.word === x.word && c.where === x.where && !x.fresh && !x.many;
    if (named.length ? !named.includes(x.word) : !norm(x.sentence).toLowerCase().includes(q) || [...norm(x.sentence).toLowerCase().matchAll(re)].length > 1) return false;
    if (taken.has(c) && (taken.get(c) !== x.word || x.fresh)) return false;
    taken.set(c, x.word); c.word = x.word; c.many ||= x.many; c.fresh ||= x.fresh; return true;
  });
  for (const x of ms) if (!has(x)) out.push({ field: x.kind, quote: x.word, value: null, valueHigh: null, unit: 'none', precision: 'exact', widthKind: 'not_applicable', where: x.where, cm: null, cmHigh: null, accepted: true, by: 'word check', sentence: x.sentence, at: x.at, word: x.word, many: x.many, fresh: x.fresh, notes: ['Found by a word check. The AI did not report it.'] });
  return out;
}
export function interpret(source: string, readings: Reading[], asked?: Key) {
  const m = annotate(source), used = new Set<Num>(), misplaced = new Set<Num>(), seen = new Set<string>();
  const own = readings.map(r => checkReading(m, r, used, asked === r.field, misplaced)).filter(c => { const k = JSON.stringify([c.field, c.cm, c.cmHigh, c.precision, c.accepted, c.quote]); return !(c.precision === 'range' && seen.has(k.replace(JSON.stringify(c.quote), ''))) && seen.add(k.replace(JSON.stringify(c.quote), '')) !== null; });
  const checked = [...own, ...addMissed(m.mentions, own)], left = unreadNumbers(m, new Set([...used].filter(n => !n.reject.length && !misplaced.has(n))));
  // The reader took one number for a place and skipped another for the same place: the message disagrees with itself.
  for (const c of checked) if (c.accepted && c.cm !== null && !c.net && !c.doubt && (c.field === 'entrance' ? c.widthKind === 'clear' : c.field === 'approach' || c.field === 'exit')) {
    const x = left.find(n => !n.reject.length && !(c.field === 'entrance' ? NOMINAL.test(n.seg) : false) && Math.abs(n.cm! - c.cm!) > (n.unit === c.unit ? 1e-9 : resolution(n) + .05 * TO_CM[c.unit as 'cm']) && !(n.span && c.cmHigh !== null) && (n.parts.size ? n.parts.has(c.field as Part) || n.parts.has('hall') && !n.exitCue && c.field === 'approach' : n.back === c.field || n.back === 'hall' && c.field === 'approach'));
    if (x) { c.doubt = ['The message gives another number for this place that was not read.']; c.notes.push(`The message also says ${tidy(x.raw)} ${x.unit} for this place, and that was not read.`); }
  }
  const fields = Object.fromEntries((['entrance', 'approach', 'exit', 'obstruction'] as Key[]).map(k => [k, resolveField(k, checked)])) as Record<Key, Field>;
  return { checked, fields, barriers: checked.filter(r => r.field === 'threshold' && r.accepted), unread: [...new Set(left.map(n => `${tidy(n.raw)} ${n.unit}`))], left: left.map(n => ({ text: `${tidy(n.raw)} ${n.unit}`, at: n.at, said: m.sents[n.sent].text.trim() })), touches: [...new Set([...touches(m), ...checked.flatMap(c => c.field === 'threshold' ? ['steps' as const] : c.field === 'corridor' ? ['approach' as const, 'exit' as const] : [c.field]), ...(asked ? [asked] : [])])] };
}
