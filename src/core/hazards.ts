import type { Checked } from './evidence.ts';
import { norm } from './safeguards.ts';
// Counts the separate things the host mentions. It never decides that there are none, and when it cannot tell
// whether two mentions are one thing, it counts two. The model covers one object, so two means "not covered".
export interface Thing { id: string; word: string; many: boolean; where: string; said: string[]; msgs: number[] }
export type Placed = Checked & { msg: number; said: string };
const GENERIC = /^(?:furniture|it|object|thing|item)$/, NO_NOUN = /^(?:it|that|this|they|sticks?|the depth|depth|about|around|roughly|approx\w*|only|just|exactly|yes|\d)\b|^\W*\d/;

export function objectsOf(readings: Placed[]): Thing[] {
  const out: Thing[] = [];
  for (const r of readings) {
    if (!r.accepted || r.field !== 'obstruction') continue;
    const where = r.where ?? 'unknown', q = norm(r.quote).toLowerCase(), said = norm(r.said).toLowerCase();
    const fits = (t: Thing) => t.where === where || t.where === 'unknown' || where === 'unknown';
    let same: Thing | undefined;
    if (r.word && !GENERIC.test(r.word)) same = out.find(t => t.word === r.word && fits(t) && !(r.fresh && t.msgs.includes(r.msg)));
    // "It sticks out 31 cm" is about the only object so far. A new noun, known to us or not, is a new object.
    else if ((r.word || NO_NOUN.test(q) || NO_NOUN.test(said)) && out.length === 1) same = out[0];
    if (same) { same.many ||= !!r.many && !GENERIC.test(r.word ?? ''); if (same.where === 'unknown') same.where = where; if (!same.said.includes(r.said)) same.said.push(r.said); if (!same.msgs.includes(r.msg)) same.msgs.push(r.msg); }
    else out.push({ id: `${r.msg}@${r.at ?? q}:${r.word ?? q}`, word: r.word ?? r.quote, many: !!r.many, where, said: [r.said], msgs: [r.msg] });
  }
  return out;
}
export const countOf = (things: Thing[]) => things.reduce((n, t) => n + (t.many ? 2 : 1), 0);
