import type { Checked, Field } from './evidence.ts';
import type { Key, Range } from './decide.ts';
import { tidy } from './numbers.ts';
// What the traveler must check before any result. One item per value: there is no "confirm all".
// The id holds the value, the host's words and the last message that touched it, so a tick never carries over to anything else.
export interface Item { id: string; key: Key | null; kind: 'value' | 'unread' | 'dropped' | 'stale' | 'place'; text: string; said: string[] }
export const NAMES: Record<Key, string> = { entrance: 'the clear opening at the entrance', approach: 'the hallway before the turn', exit: 'the passage after the turn', obstruction: 'how far the object sticks out' };
// Shown exactly as used by the search. Rounding here would let the traveler confirm a number that is not the one tested.
export const show = (x: number) => String(tidy(x));
export const span = ([a, b]: Range) => a === b ? `${show(a)} cm` : `${show(a)} to ${show(b)} cm`;
export function valueText(f: Pick<Field, 'known' | 'range'>): string {
  const [a, b] = f.known, [lo, hi] = f.range;
  return a && b ? span([lo, hi]) : a ? `at least ${show(lo)} cm` : `at most ${show(hi)} cm`;
}
export interface Unread { id: string; text: string; said: string }
// `typed` = fields where the traveler entered both ends. Those did not come from the message, so there is nothing to compare.
// `bind` adds what else the tick depends on: the tested range and the last message about this measurement.
export function reviewItems(fields: Record<Key, Field>, used: Key[], typed: Key[], unread: (string | Unread)[], dropped: number, sentence: (c: Checked) => string = c => c.quote, bind: (k: Key) => { range: Range; stamp: number } | null = () => null): Item[] {
  const out: Item[] = [];
  for (const k of used) {
    const f = fields[k]; if (typed.includes(k) || !f.known.some(Boolean)) continue;
    const words = [...new Set(f.readings.filter(r => r.accepted && r.cm !== null).map(sentence))], b = bind(k), mixed = b && f.state !== 'gross' && (b.range[0] !== f.range[0] && f.known[0] || b.range[1] !== f.range[1] && f.known[1]); // the whole sentence, so weak wording the checks missed is in view
    out.push({ id: JSON.stringify([k, f.range, f.known, words, b]), key: k, kind: 'value', text: `Yes, the host says ${NAMES[k]} is ${valueText(f)}${f.state === 'gross' ? ' from wall to wall, without the object' : ''}.${mixed ? ` I am testing ${span(b.range)} instead.` : ''}`, said: words });
  }
  for (const u of unread) { const x = typeof u === 'string' ? { id: u, text: u, said: '' } : u; out.push({ id: `unread ${x.id}`, key: null, kind: 'unread', text: `I found “${x.text}” in the message. It is not a width on this route, or I have entered it.`, said: x.said ? [x.said] : [] }); }
  if (dropped) out.push({ id: `dropped ${dropped}`, key: null, kind: 'dropped', text: `${dropped} AI reading(s) could not be used. I read the message myself.`, said: [] });
  return out;
}
export const outstanding = (items: Item[], ticked: ReadonlySet<string>) => items.filter(i => !ticked.has(i.id));
