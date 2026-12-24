import type { Reading } from './evidence.ts';
import type { Range } from './decide.ts';
// Number and unit reader. No AI.
export const TO_CM = { cm: 1, mm: .1, m: 100, in: 2.54, ft: 30.48, none: NaN } as const;
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const wordRe = new RegExp(`\\b(?:(${TENS.join('|')})(?:[ -](${ONES.slice(1, 10).join('|')}))?|(${ONES.slice(1).join('|')}))\\b`, 'gi');
export const digits = (s: string) => s.replace(/\b(?:a|one) (?=(?:met(?:er|re)|foot)\b)/gi, '1 ').replace(wordRe, (_, t, o, x) => String(t ? (TENS.indexOf(t.toLowerCase()) + 2) * 10 + (o ? ONES.indexOf(o.toLowerCase()) : 0) : ONES.indexOf(x.toLowerCase())));
const FR: Record<string, number> = { '½': .5, '¼': .25, '¾': .75 };
const NUM = '(\\d+(?:[.,]\\d+)?)(?:\\s*(½|¼|¾)|[ -](\\d)\\/(\\d)(?=\\D))?';
const UNIT = '(?:-|\\s)*(cm|centimet(?:er|re)s?|mm|millimet(?:er|re)s?|met(?:er|re)s?|m(?![a-z])|inch(?:es)?|in(?=[\\s.,;)]|$)(?!\\s+(?:the|a|an|my|our|total|all|there|front|between)\\b)|"|”|feet|foot|ft|\'|’(?!s))';
const unitOf = (u: string): Exclude<Reading['unit'], 'none'> => { u = u.toLowerCase(); return u.startsWith('c') ? 'cm' : /^(mm|milli)/.test(u) ? 'mm' : u.startsWith('m') ? 'm' : u.startsWith('i') || u === '"' || u === '”' ? 'in' : 'ft'; };
const num = (a: string, fr?: string, p?: string, q?: string) => parseFloat(a.replace(',', '.')) + (fr ? FR[fr] : p && q ? +p / +q : 0);
// Removes binary noise (0.995 * 100) without rounding away anything a person could have written.
export const tidy = (x: number) => +x.toPrecision(12);
export const JOIN = '-|–|—|‒|―|−|to|up to|through|thru|till|until';
export interface Quantity { cm: number | null; raw: number; unit: Reading['unit']; at: number; end: number }

// Independent number reader: every number in the text, with its own unit or null.
export function quantities(text: string): Quantity[] {
  const s = digits(text), out: Quantity[] = [], used: Range[] = [];
  const free = (a: number, b: number) => !used.some(([x, y]) => a < y && b > x);
  const add = (raw: number, unit: Reading['unit'], at: number, end: number, cm = raw * TO_CM[unit]) => out.push({ raw, unit, at, end, cm: unit === 'none' ? null : tidy(cm) });
  for (const m of s.matchAll(/(\d+)\s*(?:ft|feet|foot|'|’)\s*(\d+(?:\.\d+)?)\s*(?:in(?:ch(?:es)?)?\b|"|”)?/gi)) { used.push([m.index, m.index + m[0].length]); add(+m[1] * 12 + +m[2], 'in', m.index, m.index + m[0].length); }
  for (const m of s.matchAll(new RegExp(`${NUM}\\s*(?:${JOIN}|and|or)\\s*${NUM}${UNIT}`, 'gi'))) if (free(m.index, m.index + m[0].length)) {
    const u = unitOf(m[9]); used.push([m.index, m.index + m[0].length]);
    add(num(m[1], m[2], m[3], m[4]), u, m.index, m.index + m[0].length); add(num(m[5], m[6], m[7], m[8]), u, m.index, m.index + m[0].length);
  }
  for (const m of s.matchAll(new RegExp(`${NUM}(?:${UNIT})?`, 'gi'))) if (free(m.index, m.index + m[0].length)) { used.push([m.index, m.index + m[0].length]); add(num(m[1], m[2], m[3], m[4]), m[5] ? unitOf(m[5]) : 'none', m.index, m.index + m[0].length); }
  return out.sort((a, b) => a.at - b.at);
}
