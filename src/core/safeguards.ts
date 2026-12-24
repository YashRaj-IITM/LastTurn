// Decides what each number in a message can support, from the message alone. No AI, and nothing here can raise certainty.
// Every rule names its reason. `reject` = not a measurement of this route. `doubt` = the host's words do not stand behind it.
import { digits, JOIN, quantities, tidy, TO_CM, type Quantity } from './numbers.ts';
export type Part = 'entrance' | 'approach' | 'exit' | 'hall' | 'other';
export interface Num extends Quantity {
  seg: string; sent: number; parts: Set<Part>; reject: string[]; doubt: string[]; vague: boolean; notWidth: boolean; notDepth: boolean;
  bound: 'at_least' | 'at_most' | null; span: [number, number] | null; alt: boolean; unassigned: boolean; which: boolean; back: Part | null; main: Part | null; exitCue: boolean; aside: boolean;
}
export interface Sentence { at: number; end: number; text: string; question: boolean }
export interface Mention { kind: 'obstruction' | 'threshold'; sentence: string; word: string; where: 'entrance' | 'approach' | 'exit' | 'unknown'; at: number; many: boolean; fresh: boolean } // many = more than one or an unknown number of them; fresh = introduced as a new thing
export interface Annotated { text: string; nums: Num[]; sents: Sentence[]; mentions: Mention[] }

export const norm = (s: string) => digits(s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s*\n+\s*/g, ' ¶ ').replace(/[^\S\n]+/g, ' ')).trim();
const HALL = '(?:hallway|hall|corridor|passage(?:way)?|walkway)', TURN = '(?:right-angle |sharp |tight )?(?:turn|corner|bend)';
const PARTS: [Part, RegExp][] = [
  ['exit', new RegExp(`\\b(?:exit|inside|interior|inner|second|far) (?:exit )?${HALL}\\b|\\b(?:after|past|beyond|round|around) (?:the |you |that |this )?${TURN}\\b|\\b(?:once|when|after) you(?:'ve| have)? (?:turn|round)\\w*|\\bexit\\b`, 'g')],
  ['approach', new RegExp(`\\b(?:approach|outside|outer|exterior|first|entry|entrance) (?:approach )?${HALL}\\b|\\b(?:before|up to|towards?|leading to|to) the ${TURN}\\b|\\bapproach\\b`, 'g')],
  ['entrance', /\b(?:entrance|(?:front|main|suite|entry|exterior|apartment|flat) door|doorway|way in|entry)\b/g],
  ['other', /\b(?:bath(?:room)?|shower|toilet|wc|balcony|patio|terrace|bedroom|garage|closet|wardrobe|kitchen|living room|lounge|laundry|pantry|lift|elevator|back door|side door|garden|gate|window|bed|sofa|couch|mattress|tv|fridge|shop|beach|parking|other (?:one|1|flat|apartment|unit|place|house|property|building))\b/g],
  ['hall', new RegExp(`\\b(?:${HALL}s?|stretch)\\b`, 'g')],
];
// Half of the last digit written, in cm: "40 in" says no more than 39.5 to 40.5 in.
export const resolution = (q: Quantity) => q.unit === 'none' ? 0 : .5 * 10 ** -((String(q.raw).split('.')[1] ?? '').length) * TO_CM[q.unit];
interface Hit { part: Part; at: number; end: number }
function hits(t: string): Hit[] {
  let s = t; const out: Hit[] = [];
  for (const [part, re] of PARTS) for (const m of [...s.matchAll(re)]) { out.push({ part, at: m.index, end: m.index + m[0].length }); s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); }
  // "next to the kitchen" places something else. It is not the subject.
  return out.filter(h => h.part !== 'other' || t.startsWith('other', h.at) || !/\b(?:to|from|by|near|past|beside|opposite|towards?|into|in|of|at|behind|via|between) (?:the |my |our |a )?$/.test(t.slice(0, h.at))).sort((a, b) => a.at - b.at);
}

const NOT = "(?:\\bnot|n't|\\bnever|\\bcannot)", APPROX = '(?:about|around|roughly|approx(?:imately)?\\.?|nearly|almost|circa|ca\\.|close to|in the region of|something like|somewhere (?:around|near|between)|say|pretty much|just about|more or less|~|≈)';
const VAGUE_BEFORE = new RegExp(`(?:\\b${APPROX}|[~≈])\\s*(?:a |an |the )?$`), VAGUE_AFTER = /^\s*(?:wide|clear|across)?,?\s*-?(?:or so|ish|or thereabouts|give or take|more or less|roughly|approx\w*|or something)\b/;
// Phrases that can sit anywhere near the number they weaken.
const SOFT = /(?<!\b(?:hosts|people|others|they|guests) )\b(?:i think|i guess|i'd (?:say|guess)|i would (?:say|guess)|i reckon|i believe|i suppose|maybe|probably|possibly|perhaps|presumably|from memory|if memory|if i (?:remember|recall)|from what i (?:remember|recall)|as far as i (?:know|remember|recall)|eyeball\w*|by eye|guess(?:es|ed|ing|timate\w*)?|estimat\w*|ballpark|approximate(?:ly)?|approx|on average|average|paced)\b/g;
const DOUBTS: [string, RegExp, 'near' | 'hop'][] = [
  ['The host is not sure about it.', new RegExp(`(?:do not|don't|wouldn't|would not) (?:quote|hold|trust|rely)|\\b(?:let me|i'll|i will|will|need to|have to|must|want to|going to|gonna|can|should) (?:\\w+ )?(?:confirm|verify|(?:double|re)-?(?:check|measure)|remeasure)\\b|\\b(?:may|might|could) (?:well )?be (?:wrong|off|mistaken|outdated)\\b|${NOT} (?:\\w+ )?(?:sure|certain|positive|measured|checked|verified)\\b|\\b(?:unsure|no (?:idea|clue)|grain of salt|smudged|hard to read|illegible)\\b|\\b(?:can't|cannot|couldn't) (?:quite )?(?:read|remember|recall)\\b`, 'g'), 'hop'],
  ['The host describes how it was before.', /\bused to (?:be|measure|have|give)\b|\b(?:previously|formerly|originally)\b|\bwas\b[^.]*\b(?:before|until|till)\b|\bbefore (?:the|our) (?:renovation|remodel\w*|works?|refit)\b/g, 'near'],
  ['The host is repeating someone else or a document, not a measurement.', /\baccording to (?:the|our|an?|his|her|their|my) (?:\w+ )?(?:plans?|floor ?plans?|blueprints?|drawings?|listing|brochure|website|ad|agent|builder|landlord|owner|developer|specs?)\b|\b(?:plans?|blueprints?|drawings?|brochure|website|spec sheet|builder|agent|landlord|developer|(?:previous|former|last|old) owner) (?:says?|said|shows?|lists?|states?|claims?|told)\b|\b(?:was|been|were) told\b|\b(?:they|someone|somebody) (?:told|said|claims?)\b|\b(?:on paper|supposedly|allegedly|apparently)\b/g, 'near'],
  ['The host expects this value. It is not stated as measured.', /(?<!\byou )\b(?:should|ought to|supposed to|expected to|meant to|likely to|might|may|could) (?:still |probably )?(?:be|measure|have|give|leave)\b(?! (?:fine|ok|okay|enough|plenty|able|easy|good|wide enough|no problem))/g, 'near'],
  ['This describes a future state.', /\bwill (?:then |soon |only )?(?:be|measure|have|become|give)\b|\bgoing to be\b|\bplann(?:ed|ing) (?:to|at|for)\b/g, 'near'],
  ['This only holds if something is moved or removed.', /\b(?:if|when|once|unless|assuming|after)\b[^.,;]*\b(?:tak(?:e|en|ing)|remov\w+|lift(?:ed)?|mov(?:e|ed|ing)|fold(?:ed)?|unhing\w+|detach\w*|unscrew\w*|push\w*|slid\w*|get rid)\b|\bwith the door[^.,;]*\b(?:off|removed|taken)\b|\bwithout the door\b|\boff (?:its|the) hinges\b/g, 'near'],
];
const PINCH = /(?<!\b(?:no|not|any|never|nothing|slightly) )\b(?:narrower|tighter|narrows|less(?! than)|smaller|pinch\w*|except (?:by|near|at|where|for|next)|apart from (?:where|near|by)|minus (?:the|whatever|a|an)|not counting|excluding|ignoring)\b/g;
const ALL = /\b(?:all|both|these|those|everything|numbers|measurements|figures|values|sizes)\b/;
const REQUIRE = /\b(?:needs?|requires?|required|requirements?|regulations?|by law|building code|legal|recommend\w*|guidelines?|ada)\b/;
const THINGS = 'wheelchair|chair|scooter|stroller|pram|buggy|suitcase|sofa|couch|bed|mattress|fridge|table|desk|tv|walker|cot';
const CUT = /[,;:()]| [-–—] |—|\b(?:and|but|while|whereas|though|although|then|because|so)\b/g;
export const OBJECT = /\b(?:(?:cabinet|cupboard|console(?: table)?|radiator|heater|(?:shoe|coat|clothes) ?rack|rack|bookcase|bench|table|desk|stool|armchair|sideboard|dresser|chest(?: of drawers)?|pipe|planter|plant pot|plant|(?:umbrella|coat) stand|sofa|fridge|pram|stroller|buggy|bike|bicycle|column|pillar|(?:fire )?extinguisher|mirror|lamp|bin|trolley|suitcase|ladder)s?|benches|shelf|shelves|shelving|drawers|furniture|box|boxes)\b/g;
export const STEP = /\b(?:sills?|thresholds?|steps?|stairs?|staircase|ramps?|kerbs?|curbs?|slopes?|raised (?:lip|edge)|door lip|lips?|ledges?|(?:metal |door |threshold )?strips?|rugs?|(?:door)?mats?|runners?|cables?|bumps?)\b/g;
const ABSENT = /\b(?:no|nothing|without|zero|any|isn't an?|not an?|free of|clear of|never)\b[^,.;]{0,40}$/;
const GONE = /\b(?:moved|carried|brought|took|taken|removed|cleared|got)\b[^.]*\b(?:out|through|away)\b|\b(?:removed|taken away|gone)\b/;
// The word leading into a number must be on this closed list. "Looks like", "wrote", "says" and "had" are not, and neither is any verb nobody thought of.
const PLAIN = new RegExp(`(?:^|[,;:(–—"'=-]|\\b(?:is|are|it's|that's|be|been|being|measures?|measured|measuring|has|have|having|gives?|giving|leaves?|leaving|get|gets|got|gotten|with|varies|runs|offers?|provides?|narrows|widens|comes|goes|(?:gives?|leaves?|have|get|offers?) (?:you|us)|of|a|an|the|at|to|from|between|and|or|only|just|now|exactly|precisely|also|still|always|actually|then|its|by|in|out|protrudes|projects|juts|clear|clearance|width|wide|opening|gap|space|turn|corner|bend|entrance|entry|exit|approach|door|doorway|${HALL}|walkway|stretch|narrowest|point|than|least|most|minimum|min|max|maximum|under|over|below|above|up|fixed|standard|nominal|deep|inside|outside|across|interior|exterior|not|no)|'s)\\s*$`);
const SHARED = new RegExp(`\\d[^a-z\\d]*?\\s*(${JOIN}|and|or)\\s*\\d`), RANGE = new RegExp(`^(?:${JOIN})$`);
const JOINED = 'Two numbers are joined in a way that is not understood.';
const uniq = (l: string[], x: string) => { if (!l.includes(x)) l.push(x); };

const PLURAL = /^(?:furniture|shelves|shelving|boxes|benches)$|(?<!drawer)s$/;
export const singular = (w: string) => w === 'shelves' || w === 'shelving' ? 'shelf' : /^(?:boxes|benches)$/.test(w) ? w.slice(0, -2) : /^(?:drawers|furniture)$/.test(w) || /drawers$/.test(w) ? w : w.replace(/s$/, '');
const TOUCH_ALL = /\b(?:sorry|correction|mistake|mistaken|wrong|incorrect|actually|ignore|scrap|disregard|typo|instead|not what i|changed)\b/;
// Which measurements a message says anything about, with or without a usable number. Wide on purpose: an earlier check of these must be repeated.
export function touches(m: Annotated): Set<'entrance' | 'approach' | 'exit' | 'obstruction' | 'steps'> {
  const out = new Set<'entrance' | 'approach' | 'exit' | 'obstruction' | 'steps'>(), t = m.text;
  if (TOUCH_ALL.test(t)) for (const k of ['entrance', 'approach', 'exit', 'obstruction', 'steps'] as const) out.add(k);
  for (const h of hits(t)) if (h.part === 'hall') { out.add('approach'); out.add('exit'); } else if (h.part !== 'other') out.add(h.part);
  if (/\b(?:door|frames?|jambs?|opening)\b/.test(t)) out.add('entrance'); if (/\b(?:turn|corner|bend)\b/.test(t)) out.add('exit');
  if (t.match(OBJECT) || /\b(?:sticks? out|protrud\w*|juts?|in the way|against the wall|obstacles?|obstruct\w*)\b/.test(t)) out.add('obstruction');
  if (t.match(STEP) || /\b(?:level|flat|step-?free|height|raised|lift)\b/.test(t)) out.add('steps');
  return out;
}

export function annotate(source: string): Annotated {
  const cased = norm(source), text = cased.toLowerCase();
  const sents: Sentence[] = []; let a = 0;
  for (const m of text.matchAll(/[.!?;](?=["')]*(?:\s|$))|¶/g)) {
    const pre = text.slice(a, m.index);
    if (m[0] === '.' && (/\b(?:approx|ca|no|min|max|app|incl|vs)$/.test(pre) && /^\. [a-z\d]/.test(text.slice(m.index)) || /\d ?(?:in|ft)$/.test(pre) && /^\. [a-z(]/.test(cased.slice(m.index)))) continue;
    sents.push({ at: a, end: m.index, text: pre, question: m[0] === '?' }); a = m.index + 1;
  }
  sents.push({ at: a, end: text.length, text: text.slice(a), question: false });
  // "between the door edge and jamb" is one phrase, not two clauses.
  const joined = text.replace(/(\bbetween (?:the )?[a-z]+(?: [a-z]+)?) and /g, '$1 &&& ');
  const clauses = sents.flatMap((s, si) => { const cs: { at: number; end: number; sent: number }[] = []; let c = s.at; for (const m of joined.slice(s.at, s.end).matchAll(CUT)) { cs.push({ at: c, end: s.at + m.index, sent: si }); c = s.at + m.index; } cs.push({ at: c, end: s.end, sent: si }); return cs; });
  const sentOf = (i: number) => Math.max(0, sents.findIndex(s => i >= s.at && i <= s.end));
  // A bare small number ("one of two", "3 PM") does not split a sentence. A width without a unit does.
  const qs = quantities(text), solid = qs.filter(q => q.unit !== 'none' || q.raw >= 20);
  const nums: Num[] = qs.map(q => {
    const si = sentOf(q.at), s = sents[si], mates = solid.filter(o => o.at >= s.at && o.end <= s.end + 1 && o !== q && !(o.at === q.at));
    const prev = mates.filter(o => o.end <= q.at).at(-1), next = mates.find(o => o.at >= q.end);
    const cutAt = (from: number, to: number) => { const m = joined.slice(from, to).search(/\b(?:and|but|while|whereas|then|with)\b|[,;:(]/); return m < 0 ? null : from + m; };
    const b = prev ? cutAt(prev.end, q.at) ?? prev.end : s.at, e = next ? cutAt(q.end, next.at) ?? next.at : s.end;
    const seg = text.slice(b, e), hs = hits(seg), first = hs.find(h => h.part !== 'hall') ?? hs[0], parts = new Set(hs.map(h => h.part));
    if (parts.has('other') && (first?.part !== 'other' || parts.size > 1 && /^(?:bed|sofa|couch|mattress|tv|fridge)$/.test(seg.slice(first.at, first.end)))) parts.delete('other');
    const pre = text.slice(s.at, q.at), post = text.slice(q.end, s.end), n: Num = { ...q, seg, sent: si, parts, reject: [], doubt: [], vague: false, notWidth: false, notDepth: false, bound: null, span: null, alt: false, unassigned: false, which: false, back: null, main: null, exitCue: false, aside: false };
    // Two places in one stretch: the subject is the last one named before the number that is not just a direction ("from the hallway").
    const ahead = hs.filter(h => h.part !== 'other' && b + h.end <= q.at), direct = ahead.filter(h => !/\b(?:to|from|by|near|past|beside|towards?|into|in|of|at|via|off|through|inside) (?:the |my |our )?$/.test(seg.slice(0, h.at)));
    n.main = (direct.at(-1) ?? ahead.at(-1) ?? hs.find(h => h.part !== 'other'))?.part ?? null;
    // Nothing named beside the number: the last place named before it is the subject.
    if (!parts.size) { const h = hits(text.slice(sents[Math.max(0, si - 1)].at, b)).at(-1); n.back = h?.part ?? null; }
    n.exitCue = /\b(?:exit|after|past|beyond|turn\w*|corner|bend|round|around|inside|interior|inner|second|next|then|far|further|leads)\b/.test(text.slice(0, e));
    if (/\b(?:no|not|n't|never) (?:\w+ )?(?:less|under|below|smaller|narrower)(?: than)?\s*$/.test(pre) || /\b(?:at least|a minimum of|minimum(?: of)?|min\.?|more than|over|above|upwards of|wider than|exceeds)\s*$/.test(pre) && !/\b(?:no|not|n't|never) (?:\w+ )?(?:more|wider|over|above)(?: than)?\s*$/.test(pre) || /^\s*(?:(?:clear|wide)\s*)?(?:or (?:more|wider|over|above)|\+|plus(?! or| and|\/| minus)|minimum|min\b|at (?:the )?(?:very )?least)/.test(post)) n.bound = 'at_least';
    else if (/\b(?:at most|(?:no|not|n't|never) (?:\w+ )?(?:more|wider|over|above|bigger)(?: than)?|a maximum of|maximum(?: of)?|max\.?|up to|under|less than|below|narrower than|just short of|not quite|smaller than)\s*$/.test(pre) || /^\s*(?:(?:clear|wide)\s*)?(?:or (?:less|under|narrower|below)|max(?:imum)?\b|tops\b|at (?:the )?(?:very )?most\b|at (?:its|the) (?:widest|broadest|max\w*))/.test(post)) n.bound = 'at_most';
    if (n.bound === null && new RegExp(`${NOT} (?:(?:actually|really|even|exactly|be|been|a|the|like|just) )*$`).test(pre)) uniq(n.reject, 'The message says it is not this value.');
    if (/\bno longer (?:\w+ )?$/.test(pre) || /^[^,.;]{0,20}\b(?:any ?more|is (?:wrong|incorrect|outdated|not right)|was (?:wrong|incorrect|a typo))\b/.test(post)) uniq(n.reject, 'The message says it is not this value.');
    if (/\b(?:widened|changed|extended|narrowed|increased|reduced|went|enlarged)\b[^,.;]*\bfrom $/.test(pre)) uniq(n.reject, 'The host describes how it was before.');
    if (!VAGUE_BEFORE.test(pre) && !PLAIN.test(pre.trimEnd()) && !/\d\s*$/.test(pre)) uniq(n.doubt, `“${pre.trim().split(' ').slice(-2).join(' ')} …” is not a plain statement of a measurement.`);
    if (/\b(?:had|was)\b[^,.;]*\bold\b/.test(s.text)) uniq(n.doubt, 'The host describes how it was before.');
    if (s.question) uniq(n.reject, 'This is a question, not a measurement.');
    const clause = clauses.find(c => q.at >= c.at && q.at <= c.end)!, C = text.slice(clause.at, clause.end);
    if (REQUIRE.test(C)) uniq(n.reject, 'This is a rule or a need, not a measurement of this place.');
    if (new RegExp(`^\\s*-?(?:wide |broad |long )?(?:${THINGS})\\b`).test(post) || new RegExp(`\\b(?:${THINGS})\\b[^,.;]*\\b(?:is|was|measur\\w+|of)\\s*$`).test(pre) && !hits(pre).some(h => ['entrance', 'approach', 'exit', 'hall'].includes(h.part))) uniq(n.reject, 'This is the size of something else.');
    n.notWidth = /^\s*(?:long|high|tall|deep|thick|away|in (?:length|height|depth))\b/.test(post) || /\b(?:length|height|depth|ceilings?|distance|sticks? out|protrud\w*|juts? out)\b[^,;]{0,12}$/.test(pre);
    n.notDepth = /^\s*(?:long|high|higher|tall|wide|away|in (?:length|height|width))\b/.test(post) || /\b(?:length|height|width)\b[^,;]{0,12}$/.test(pre);
    n.aside = n.notWidth || parts.has('other') || n.reject.some(r => /something else|a rule/.test(r));
    n.vague = VAGUE_BEFORE.test(pre) || VAGUE_AFTER.test(post);
    if (/\bor (?:the )?(?:other way (?:a)?round|vice versa)\b|\bmix\w* (?:\w+ )?up\b|\b(?:forgot|forget|not sure|unsure|no idea|(?:don't|do not|can't|cannot|couldn't) (?:know|remember|recall|tell|say))\b[^.;!?]*\b(?:which|whether|what one)\b/.test(s.text + (sents[si + 1] && !solid.some(o => sentOf(o.at) === si + 1) ? ' ' + sents[si + 1].text : ''))) n.which = true;
    return n;
  });
  const real = nums.filter(n => n.unit !== 'none' || n.raw >= 20), inSent = (i: number) => real.filter(n => n.sent === i);
  // Two numbers that belong together: a range, a stated tolerance, or a choice.
  for (let i = 0; i + 1 < nums.length; i++) {
    const p = nums[i], q = nums[i + 1]; if (p.sent !== q.sent) continue;
    const shared = p.at === q.at, link = shared ? text.slice(p.at, p.end).match(SHARED)?.[1] ?? '?' : text.slice(p.end, q.at).trim(), before = text.slice(sents[p.sent].at, p.at);
    if (q.cm !== null && p.unit === 'none' && !shared && /^(?:±|\+ ?\/? ?-|plus (?:or )?minus|plus\/minus|give or take)$/.test(link)) { p.unit = q.unit; p.cm = tidy(p.raw * TO_CM[q.unit]); }
    // One of the pair has no unit, or the sign between them is not one of the known ones: neither end may stand alone.
    if (p.cm === null || q.cm === null) { if (p.cm !== q.cm && (RANGE.test(link) || link === 'or' || /^[^a-z\d.;:]{1,5}$|^\.{2,}$|^x$/.test(link) && (link !== ',' || p.cm === null && p.raw >= 20)) && (q.cm !== null || q.raw >= 20 || !/^(?:to|or|-)$/.test(link))) for (const n of [p, q]) uniq(n.doubt, JOINED); continue; }
    if (!shared && /^[~\/|…_=>→]+$|^\.{2,}$|^x$/.test(link) && Math.abs(p.cm - q.cm) > resolution(p) + resolution(q)) { for (const n of [p, q]) uniq(n.doubt, JOINED); continue; }
    if (/^[^.;]{0,24}(?:±|\+ ?\/? ?-|plus (?:or )?minus|plus\/minus|give or take|\bwithin)(?: an?)?$/.test(link) && q.cm < p.cm * .15) { p.span = [tidy(p.cm - q.cm), tidy(p.cm + q.cm)]; p.vague = VAGUE_BEFORE.test(before); q.aside = true; if (!p.vague) i++; continue; }
    if (/(?:±|\+ ?\/? ?-|plus (?:or )?minus|plus\/minus)$/.test(link)) { for (const n of [p, q]) uniq(n.doubt, JOINED); continue; }
    // "120 cm — 90 cm at the exit" can be a range or two statements.
    if (!shared && /^[—―]$/.test(link) && /\s[—―]\s/.test(text.slice(p.end, q.at + 1))) { for (const n of [p, q]) uniq(n.doubt, JOINED); continue; }
    if (RANGE.test(link) || link === 'and' && /\bbetween (?:the )?$/.test(before)) { if (!p.reject.length && Math.abs(p.cm - q.cm) > 1e-6) { p.span = q.span = [Math.min(p.cm, q.cm), Math.max(p.cm, q.cm)]; p.bound = q.bound = null; p.vague = q.vague = p.vague || q.vague; } }
    else if (/^,? ?(?:or|\/)(?: (?:maybe|possibly|perhaps|even))?(?: (?:it's|it is|about))?$/.test(link) && Math.abs(p.cm - q.cm) > (p.unit === q.unit ? 1e-9 : resolution(p) + resolution(q))) { p.alt = q.alt = true; for (const n of [p, q]) uniq(n.doubt, 'The host gives two alternatives.'); }
  }
  for (const n of real) {
    const s = sents[n.sent].text;
    if (/\b(?:hallways|halls|corridors|passages)\b|\bone\b[^.]*\bthe other\b|\b1\b[^.]*\bthe other\b/.test(s) && new Set(inSent(n.sent).filter(o => o.cm !== null && !o.span).map(o => o.cm!.toFixed(1))).size > 1 && !n.parts.has('approach') && !n.parts.has('exit')) n.unassigned = true;
  }
  // Which numbers does a phrase weaken? Its own clause first, then the part it names, then the nearest number before it.
  const settled = (i: number) => /\b(?:so|but|then|and) i(?:'ve| have)? (?:just |then |also )?(?:re-?|double-?)?(?:check|measur)ed\b/.test(sents[i].text);
  function targets(at: number, end: number, mode: 'near' | 'hop' | 'before'): Num[] {
    if (mode === 'hop' && settled(sentOf(at))) return [];
    const c = clauses.find(c => at >= c.at && at < Math.max(c.end, c.at + 1)) ?? clauses.at(-1)!, C = text.slice(c.at, c.end), all = inSent(c.sent), own = all.filter(n => n.at < c.end && n.end > c.at);
    if (mode !== 'before' && own.length) return own;
    const topic = C.match(/\b(?:about|of|on|whether|if) (?:the|my|our|your) ([a-z ]+)/), hs = hits(C).map(h => h.part), named = hs.filter(p => p !== 'other');
    if (mode !== 'before' && topic && !hs.length && !/\b(?:number|measure|width|size|figure|clear|opening|frame|door)/.test(topic[1])) return [];
    if (hs.includes('other') && !named.length) return [];
    const spec = named.filter(p => p !== 'hall'), fits = (n: Num) => !named.length || (spec.length ? spec : named).some(p => n.parts.has(p) || p === 'hall' && (n.parts.has('approach') || n.parts.has('exit')) || !n.parts.size && n.back === p), before = all.filter(n => n.end <= at).at(-1), after = all.find(n => n.at >= end);
    if (mode === 'before') { if (before) return [before].filter(fits); return all.length ? [] : inSent(c.sent - 1).filter(fits); }
    if (before) { const same = named.length ? all.filter(fits) : [before]; return same; }
    if (after) return named.length && !fits(after) ? [] : all;
    if (mode === 'near') return [];
    if (ALL.test(sents[c.sent].text)) return real;
    return inSent(c.sent - 1).filter(fits);
  }
  for (const m of text.matchAll(SOFT)) for (const n of targets(m.index, m.index + m[0].length, 'hop')) n.vague = true;
  for (const [why, re, mode] of DOUBTS) for (const m of text.matchAll(re)) for (const n of targets(m.index, m.index + m[0].length, mode)) uniq(n.doubt, why);
  for (const m of text.matchAll(PINCH)) for (const n of targets(m.index, m.index + m[0].length, 'before')) if (!/\b(?:narrowest|tightest)\b/.test(n.seg)) uniq(n.doubt, 'The host says it is narrower somewhere, without a number.');
  // The same number taken back or doubted elsewhere in the message.
  for (const n of real) for (const o of real) if (o !== n && Math.abs(o.raw - n.raw) < .01 && (o.unit === 'none' || o.unit === n.unit)) { if (o.reject.includes('The message says it is not this value.') && !n.reject.length) uniq(n.doubt, 'The message also says it is not this value.'); if (o.unit === 'none' && o.doubt.length) o.doubt.forEach(d => /plausible/.test(d) || uniq(n.doubt, d)); }

  // Objects and steps the text mentions, so that a reader that skips one is caught.
  const mentions: Mention[] = [];
  sents.forEach((s, i) => { for (const [kind, re] of [['obstruction', OBJECT], ['threshold', STEP]] as const) for (const m of s.text.matchAll(re)) {
    const pre = s.text.slice(0, m.index), post = s.text.slice(m.index + m[0].length); if (ABSENT.test(pre) || /^(?:-| )free\b/.test(post) || s.question) continue;
    // "you step inside" is a verb and "two steps away" is a distance. "There is a step inside the entrance" is a step.
    if (kind === 'threshold' && /^steps?$/.test(m[0]) && (/^ (?:away|from|by step)\b/.test(post) || /\b(?:you|to|please|then|can|and|just|we|must) $/.test(pre) && !/\d/.test(post.slice(0, 12)))) continue;
    if (kind === 'obstruction' && GONE.test(s.text)) continue;
    const hs = hits(s.text).filter(h => kind === 'obstruction' ? h.part !== 'other' || !m[0].includes(s.text.slice(h.at, h.end)) : true), near = hs.sort((x, y) => Math.abs(x.at - m.index) - Math.abs(y.at - m.index))[0], back = /\bthere\b(?! (?:is|are|was))|\bit\b/.test(s.text) && i ? (h => h.filter(x => x.part !== 'hall').at(-1) ?? h.at(-1))(hits(sents[i - 1].text)) : undefined, p = near?.part ?? back?.part;
    if (p === 'other' || (kind === 'obstruction' && !p && !/\b(?:sticks? out|protrud\w*|juts?|in the way|(?:against|along|by|on) the wall)\b/.test(s.text))) continue;
    const src = near ? s.text.slice(near.at, near.end) : back ? sents[i - 1].text.slice(back.at, back.end) : '';
    mentions.push({ kind, sentence: cased.slice(s.at, s.end).trim(), word: singular(m[0]), many: kind === 'obstruction' && (PLURAL.test(m[0]) || /\b(?:[2-9]|\d\d|several|some|few|couple of|many|both|various|multiple) (?:\w+ ){0,2}$/.test(pre)), fresh: /\b(?:a|an|1|another|second|other|2nd) (?:[a-z-]+ ){0,2}$/.test(pre), where: p === 'hall' ? (/hall|corridor/.test(src) ? 'approach' : 'unknown') : p ?? 'unknown', at: s.at + m.index });
  } });
  return { text, nums, sents, mentions };
}
