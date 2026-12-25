import type { Key } from '../core/decide.ts';
import { show, span, valueText } from '../core/review.ts';
import type { Hazards, Snapshot } from '../core/session.ts';
// Wording only. No decision is made here: every function turns one snapshot into text.
export const NAME: Record<Key, string> = { entrance: 'Entrance clear opening', approach: 'Hallway before the turn', exit: 'Passage after the turn', obstruction: 'How far the object sticks out' };
export const ASK: Record<Key, string> = {
  entrance: 'Could you open the entrance door fully and measure the clear gap, from the open door face to the opposite frame, at its narrowest point? Please send the number with its unit. The door size printed on the door is a different number.',
  approach: 'Could you measure the hallway before the turn, wall to wall, at its narrowest clear point? Please send the number with its unit.',
  exit: 'Could you measure the passage just after the turn, from the inside corner straight across to the opposite wall, at its narrowest clear point? Please send the number with its unit.',
  obstruction: 'Could you measure how far the furniture sticks out from the wall into the route, at its deepest point? Please send the number with its unit.',
};
const ASK_OBJECTS = 'Could you list everything that stands or sticks out between the entrance and the room, and how far each thing sticks out from the wall? Please send the numbers with their units.';
const ASK_POSITION = 'Could you tell me which wall the object stands against, how far it is from the corner of the turn, and how long it is? Please send the numbers with their units.';
const ASK_HAZARDS = 'Are there any steps, raised sills, slopes, rugs or cables on the way in, does any furniture or anything else stand in the route, and does any door open into it?';
export const question = (ask: Snapshot['ask']) => ask && [ask.key === 'objects' ? ASK_OBJECTS : ask.key === 'position' ? ASK_POSITION : ask.key === 'hazards' ? ASK_HAZARDS : ASK[ask.key], ask.hazards && `Also: ${ASK_HAZARDS[0].toLowerCase()}${ASK_HAZARDS.slice(1)}`].filter(Boolean).join(' ');
export const LIMITS = ['Door swing, steps, sills, slopes, floor surface and handles', 'More than one object in the route', 'Hand and elbow room, transfers, or how you personally drive', 'Driving tail-first, or more than one stop in the turn', 'Anything beyond this single right-angle route'];
const NONE = 'None. The host confirmed it, or I checked';
export const HAZARDS: { which: keyof Hazards; label: string; options: [string, string][] }[] = [
  { which: 'steps', label: 'Steps, raised sills, slopes', options: [['none', NONE], ['yes', 'Yes, there is at least one']] },
  { which: 'objects', label: 'Furniture or anything else that stands or sticks out into the route', options: [['none', NONE], ['one', 'Just one thing'], ['several', 'More than one thing']] },
  { which: 'other', label: 'Rugs, cables, doors that open into the route, or any other obstruction', options: [['none', NONE], ['yes', 'Yes, there is at least one']] },
];
// The evaluated core says "motions". The approved wording is "maneuvers". The core files stay as they were evaluated.
// A result that leaves something out opens with “Unresolved”, not with the good news.
// The first five entries shorten sentences from the evaluated core. Their meaning is unchanged.
export const plain = (s: string) => s.replace('One of the tested motions clears the walls even at the tightest of the tested values.', 'One tested maneuver clears the walls, even at the tightest measurements here.').replace('Some of the tested values have a path and others do not.', 'Some of the possible measurements have a path and others do not.').replace('even at the widest of the tested values', 'even at the widest measurements here').replace('One of these inputs is an assumption, not a host measurement.', 'One detail is not fully known.').replace(/(\d+) of these inputs are assumptions, not a host measurement\./, '$1 details are not fully known.')
  .replace(/^Modeled path found, but /, 'Unresolved: ').replace('No path found under the tested motions', 'No path found among tested maneuvers.').replace(/\bmotions\b/g, 'maneuvers').replace(/\bmotion\b/g, 'maneuver');

// The core names two measurements differently. On screen every measurement has one name. Never used on text that quotes the host.
export const named = (s: string) => s.replace(/the clear opening at the entrance/g, 'the entrance clear opening').replace(/the approach hallway/g, 'the hallway before the turn');
// A saved example has a fictional host, so nobody checked its route. There, "none" is an assumption and is never worded as a confirmation.
export const fictional = (s: Snapshot) => !!s.msgs[0]?.how.startsWith('Saved example:');
// The same words sent twice count once. The page says so, instead of showing a second message that seems to do nothing.
export const sameText = (m: Snapshot['msgs'][number]) => m.same === undefined ? '' : `. Same text as message ${m.same + 1}: counted once`;
export const ASSUMED_NONE = 'None assumed for this example only';
// A new message may be about both widths, because hosts say "passage" or "hallway" for either side of the turn. The session then asks for both again.
export const reopened = (s: Snapshot) => { const m = s.msgs.at(-1); return s.msgs.length > 1 && !!m && m.touches.includes('approach') && m.touches.includes('exit') && s.msgs.slice(0, -1).some(x => x.touches.includes('approach') || x.touches.includes('exit')) && s.todo.some(i => i.key === 'approach' || i.key === 'exit'); };
const BRIEF: Record<keyof Hazards, string> = { steps: 'steps or slopes', objects: 'furniture', other: 'rugs, doors, other' };
// Hazard questions still open: not answered, or answered against the host's own words.
export const openHazards = (s: Snapshot): (keyof Hazards)[] => HAZARDS.map(h => h.which).filter(w => s.answers[w] === null || w === 'steps' && s.answers.steps === 'none' && s.unmodeled.length > (s.answers.other === 'yes' ? 1 : 0) || w === 'objects' && s.answers.objects === 'none' && s.objects.length > 0);
export const brief = (w: (keyof Hazards)[]) => w.map(x => BRIEF[x]).join('; ');
// The headline on the page and in the note. The verdict is the core's. A reported hazard is never followed by good news about walls.
export function headline(s: Snapshot): { title: string; detail: string } {
  if (s.status === 'done' && s.unmodeled.length && !s.final) return { title: 'Unresolved: a step, sill, slope or other hazard is not modeled', detail: 'This check cannot tell whether you can get past it. Next, find out how high it is, how wide it is, and where it is.' };
  const n = s.todo.length, q = openHazards(s).length;
  if (n && q && s.status === 'done') return { title: `Not ready: ${n} ${n === 1 ? 'item' : 'items'} and ${q} route ${q === 1 ? 'question' : 'questions'} to check`, detail: 'Compare each marked reading with the host’s words, and answer the questions about the route. No result is shown until then.' };
  return { title: plain(s.result.title), detail: plain(s.result.detail) };
}
const ASK_UNMODELED = 'Could you describe the step, sill, slope or other thing in the way: how high it is, how wide it is, and exactly where it is on the route? Please send the numbers with their units.';
const ASK_ELSE = 'Is there anything else on the way in, such as another step, furniture, rugs, cables or a door that opens into the route?';
export const nextQuestion = (s: Snapshot) => s.unmodeled.length && !s.final ? [ASK_UNMODELED, s.ask && s.ask.key !== 'hazards' && question({ ...s.ask, hazards: false }), openHazards(s).length > 0 && ASK_ELSE].filter(Boolean).join(' ') : question(s.ask);
// Which chair sizes are still the example. Changing one size does not make the other two the traveler's own.
export const CHAIR = { width: 'width', length: 'length', axle: 'back edge to turning axle' } as const;
export type Part = keyof typeof CHAIR;
export const exampleText = (left: Part[]) => left.length === 3 ? { lead: 'Example chair, not yours.', rest: 'Your own chair may give a different result.' } : { lead: `Partly an example chair.`, rest: `Still example values: ${left.map(p => CHAIR[p]).join(' and ')}. Your own may give a different result.` };

// Where a value comes from. These are never merged.
export type Source = 'host' | 'you' | 'assumed';
export const SOURCE: Record<Source, string> = { host: 'Host said', you: 'You entered', assumed: 'Assumed, not from the host' };
export const sourceOf = (s: Snapshot, k: Key): Source => s.source[k].includes('you') ? 'you' : s.source[k].includes('host') && s.known[k].some(Boolean) ? 'host' : 'assumed';
// What anyone has actually said about a width. A test limit is never shown as if it were a value.
export function stated(s: Snapshot, k: Key): { text: string; unknown: boolean } {
  const [a, b] = s.known[k], r = s.ranges[k];
  if (!r.every(Number.isFinite)) return { text: 'Not a number', unknown: true };
  if (a && b) return { text: span(r), unknown: false };
  if (a || b) return { text: valueText({ known: [a, b], range: r }), unknown: true };
  return s.source[k].includes('you') ? { text: `${span(r)}, not confirmed`, unknown: true } : { text: 'Unknown', unknown: true };
}
export const short = (s: Snapshot, k: Key) => stated(s, k).text.replace(' to ', '–').replace('at least ', '≥ ').replace('at most ', '≤ ').replace(', not confirmed', ' ?');
export const size = (c: Snapshot['chair']) => `${show(c.width)} × ${show(c.length)} cm, turning axle ${show(c.axle)} cm from the back`;
