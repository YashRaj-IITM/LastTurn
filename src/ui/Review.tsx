import type { ReactNode } from 'react';
import type { Range, Key } from '../core/decide.ts';
import { show, span, type Item } from '../core/review.ts';
import type { Action, Entry, Hazards as Answers, Snapshot } from '../core/session.ts';
import type { ObstaclePlace } from '../core/motion.ts';
import { ASSUMED_NONE, fictional, HAZARDS, NAME, named, SOURCE, sourceOf, stated } from './words.ts';
type Act = (a: Action) => void;
export const Num = ({ v, set, label }: { v: number | null; set: (n: number) => void; label: string }) => <input type="number" step="any" inputMode="decimal" value={v !== null && Number.isFinite(v) ? v : ''} aria-label={label} onChange={e => set(e.target.value === '' ? NaN : +e.target.value)} />;

// One tick per item. The host's whole sentence stands beside it, because weak wording can slip past the word checks.
function Check({ i, ticked, act }: { i: Item; ticked: boolean; act: Act }) {
  return <div className="item" data-item={i.kind} data-open={ticked ? undefined : ''}>{i.said.map(w => <p className="said" key={w}>The host wrote: “{w}”</p>)}<label className="check"><input type="checkbox" checked={ticked} onChange={() => act({ type: 'tick', id: i.id })} /><span>{i.kind === 'unread' || i.kind === 'dropped' ? i.text : named(i.text)}</span></label></div>;
}

export function Measurements({ snap, manual, ticked, act, spot, setSpot, sources }: { snap: Snapshot; manual: Partial<Record<Key, [Entry | null, Entry | null]>>; ticked: string[]; act: Act; spot: Key | null; setSpot: (k: Key | null) => void; sources: ReactNode }) {
  const done = new Set(ticked), { fields, ranges, items, place } = snap, check = (i: Item) => <Check key={i.id} i={i} ticked={done.has(i.id)} act={act} />;
  const move = (comp: keyof ObstaclePlace, value: string | number) => act({ type: 'place', comp, value });
  return <section className="block" aria-labelledby="h-measure"><h2 id="h-measure">Measurements</h2>{sources}
    {snap.used.map(k => { const f = fields[k], r = ranges[k], mine = manual[k], src = sourceOf(snap, k), v = stated(snap, k), ends = snap.source[k], type = (end: 0 | 1, value: number) => act({ type: 'type', key: k, end, value });
      const one = mine && ends.includes('assumed') ? ends.indexOf('you') : -1;
      return <div className={`field ${spot === k ? 'lit' : ''}`} key={k} data-field={k}>
        <div className="head"><h3>{NAME[k]}</h3><b className={v.unknown ? 'value unknown' : 'value'}>{v.text}</b></div>
        <div className="meta">{src !== 'assumed' && <span className={`src ${src}`}>{SOURCE[src]}</span>}<button className="link" data-show={k} aria-pressed={spot === k} onClick={() => setSpot(spot === k ? null : k)}>Show on the plan<span className="sr"> {NAME[k]}</span></button></div>
        {src === 'assumed' && f.note !== 'Not stated.' && <p className="hint">{f.note}</p>}
        {items.filter(i => i.key === k).map(check)}
        {src !== 'assumed' && (mine || !/^(Range s|S)tated in the message\.$/.test(f.note)) && <p className="hint">{mine ? ends.includes('assumed') ? 'You typed one end. The other end is still unknown.' : ends.includes('host') ? 'You typed one end. The other end is what the host wrote.' : snap.msgs.length ? 'Your number replaces the host’s words in this check.' : 'Your number. No host message was read.' : f.note}</p>}
        {f.readings.filter(x => x.accepted && (x.notes.length || f.state === 'conflict')).map((x, i) => <p className="reading" key={i}>{snap.msgs.length > 1 && x.msg !== undefined && `Message ${x.msg + 1}: `}“{x.quote}” {x.cm !== null && <b>= {show(x.cm)}{x.cmHigh ? `–${show(x.cmHigh)}` : ''} cm</b>} {x.notes.join(' ')}{f.state === 'conflict' && x.cm !== null && <button className="outline small" onClick={() => act({ type: 'use', key: k, range: [x.cm!, x.cmHigh ?? x.cm!] as Range })}>Use this one</button>}</p>)}
        <details className="edit" open={src === 'assumed' || !!mine}><summary>{src === 'assumed' || mine ? 'Enter it yourself' : 'Correct this'}<span className="sr"> {NAME[k]}</span></summary><div className="nums"><label>From <Num v={ends[0] === 'assumed' ? null : r[0]} set={n => type(0, n)} label={`${NAME[k]} from, cm`} /></label><label>to <Num v={ends[1] === 'assumed' ? null : r[1]} set={n => type(1, n)} label={`${NAME[k]} to, cm`} /> cm</label>{one >= 0 && Number.isFinite(r[one]) && <button className="outline small" onClick={() => act({ type: 'use', key: k, range: [r[one], r[one]] })}>It is exactly {show(r[one])} cm</button>}{mine && <button className="outline small" onClick={() => act({ type: 'undo', key: k })}>Undo my edit</button>}</div></details>
        {ends.includes('assumed') && r.every(Number.isFinite) && <details className="range"><summary>How a missing measurement is tested</summary><p>{f.note} I test {span(r)} as an assumption, to see which answers would change the result. It is not a measurement of this route.</p></details>}
      </div>; })}
    {snap.history.map((h, i) => <p className="old" key={i}>{named(h)}</p>)}
    {place && <div className="field"><h3>Where the object stands</h3><div className="nums"><label>Object in the <select value={place.arm} onChange={e => move('arm', e.target.value)}><option value="approach">hallway before the turn</option><option value="exit">passage after the turn</option></select></label><label>on the <select value={place.side} onChange={e => move('side', e.target.value)}><option value="outer">outer wall</option><option value="inner">inner wall</option></select></label><label>starting <Num v={place.start} set={v => move('start', v)} label="Distance from the outer corner, cm" /> cm from the outer corner,</label><label><Num v={place.length} set={v => move('length', v)} label="Object length, cm" /> cm long</label></div>
      <p className="hint">{snap.placed === 'known' ? 'You entered or confirmed each part of the position. It was not read from the message.' : 'The parts below are assumptions, not from the host. Correct each one, or confirm it.'}</p>{items.filter(i => i.kind === 'place').map(check)}</div>}
    {items.filter(i => !i.key && i.kind !== 'place').map(check)}
    {snap.all.filter(c => !c.accepted && c.value !== null).map((x, i) => <p className="reading" key={i}>Not used: “{x.quote}” {x.notes.join(' ')}</p>)}
  </section>;
}

// Always shown, whatever the AI found. Finding nothing in a message is not an answer.
export function HazardReview({ snap, ticked, act }: { snap: Snapshot; ticked: string[]; act: Act }) {
  const done = new Set(ticked), n = HAZARDS.filter(h => snap.answers[h.which] !== null).length, clash: Partial<Record<keyof Answers, boolean>> = { steps: snap.answers.steps === 'none' && snap.steps.some(x => !done.has(`off ${x.id}`)), objects: snap.answers.objects === 'none' && snap.objects.length > 0 };
  const off = (id: string, said: string, word = '') => <label className="check" data-off="" key={id}><input type="checkbox" checked={done.has(`off ${id}`)} onChange={() => act({ type: 'tick', id: `off ${id}` })} /><span>{word && <b>{word}: </b>}not on my route, or the same thing as another one here. The host wrote: “{said}”</span></label>;
  return <section className="block hazards" aria-labelledby="h-hazards"><div className="head"><h2 id="h-hazards">What is on the route</h2><span className="count">{n} of 3 answered</span></div>
    <p className="hint">A message that does not mention a step or an object does not mean there is none. Answer each one, or ask the host.{fictional(snap) && ' The host in this example is fictional, so “none” here is an assumption, not a check.'}</p>
    {snap.steps.length > 0 && <div className="amber"><b>The message mentions a step, sill, slope or floor item.</b>{snap.steps.map(t => off(t.id, t.said))}</div>}
    {snap.things.length > 0 && <div className="amber"><b>The message mentions {snap.things.length === 1 ? 'something' : `${snap.things.length} things`} in the route.</b>{snap.things.map(t => off(t.id, t.said.join(' / '), t.word))}</div>}
    {HAZARDS.map(h => <fieldset key={h.which} data-hazard={h.which} data-open={snap.answers[h.which] === null || clash[h.which] ? '' : undefined}><legend>{h.label}</legend>{[['', 'Not known yet'], ...h.options].map(([v, t]) => <label key={v}><input type="radio" name={h.which} value={v} checked={(snap.answers[h.which] ?? '') === v} onChange={() => act({ type: 'hazard', which: h.which, value: v })} /><span>{v === 'none' && fictional(snap) ? ASSUMED_NONE : t}</span></label>)}{clash[h.which] && <p className="amber">The host’s message says otherwise. Mark it above as not on your route, or change this answer.</p>}</fieldset>)}
    {snap.unplaced && <p className="amber">Something is in the route. If it is just one thing, choose “Just one thing” above and place it under Measurements.</p>}
  </section>;
}
