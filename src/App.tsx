import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Reading } from './core/evidence.ts';
import { SAMPLES, type Key } from './core/decide.ts';
import { snapshot, START, step, type Action, type Reply } from './core/session.ts';
import { show } from './core/review.ts';
import { EXAMPLES } from './examples.ts';
import saved from './saved.json';
import { Plan } from './Plan.tsx';
import { AxleHelp } from './ui/Glyph.tsx';
import { HazardReview, Measurements, Num } from './ui/Review.tsx';
import { Note } from './ui/Note.tsx';
import { ASK, brief, CHAIR, exampleText, headline, LIMITS, NAME, nextQuestion, openHazards, size, stated, type Part } from './ui/words.ts';

const SAMPLE_ORDER = ['passage', 'door', 'cabinet'].map(id => EXAMPLES.find(e => e.id === id)!);
const OFFLINE = 'The AI could not be reached. Your text is still here. Try again, or enter the measurements by hand.';
export function App() {
  const [session, dispatch] = useReducer(step, START), snap = useMemo(() => snapshot(session), [session]);
  const { chair, msgs, todo, unmodeled, result: res, ask, questions, key } = snap, top1 = headline(snap);
  const [text, setText] = useState(''), [consent, setConsent] = useState(false), [ai, setAi] = useState<{ name: string; model: string } | null | undefined>();
  const [ex, setEx] = useState<string | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [copied, setCopied] = useState('');
  const [byHand, setByHand] = useState(false), [mine, setMine] = useState<Part[]>([]), [spot, setSpot] = useState<Key | null>(null), [noteOpen, setNoteOpen] = useState(false), [away, setAway] = useState(false);
  const example = (Object.keys(CHAIR) as Part[]).filter(p => !mine.includes(p)), ex1 = exampleText(example), own = !example.length;
  // Sections move when the task changes. The control in use stays where it was on screen.
  const keep = useRef<{ e: Element; top: number } | null>(null), head = useRef<HTMLHeadingElement>(null);
  const act = (a: Action) => { const e = document.activeElement; keep.current = e && e !== document.body ? { e, top: e.getBoundingClientRect().top } : null; dispatch(a); };
  useLayoutEffect(() => { const k = keep.current; keep.current = null; if (k?.e.isConnected) { const d = k.e.getBoundingClientRect().top - k.top; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' }); } });
  useEffect(() => { fetch('/api/status', { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(j => setAi(j.ai ?? null)).catch(() => setAi(null)); }, []);
  useEffect(() => {
    if (key === null) return; const reply = (r: Partial<Reply>) => act({ type: 'reply', reply: { key, check: null, questions: null, ...r } });
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), late = setTimeout(() => { w.terminate(); reply({ error: 'It took too long.' }); }, 60000);
    w.onmessage = e => { clearTimeout(late); act({ type: 'reply', reply: e.data }); }; w.onerror = () => { clearTimeout(late); reply({ error: 'The check stopped with an error.' }); };
    w.postMessage({ key, chair, place: snap.place ?? undefined, ranges: snap.ranges }); return () => { clearTimeout(late); w.terminate(); };
  }, [key]);
  const now = useRef(0); now.current = session.turn; // a reply that arrives after Start over must not touch the new check
  const askKey = ask && ask.key in ASK ? ask.key as Key : ask?.key === 'position' || ask?.key === 'objects' ? 'obstruction' : undefined;
  async function read(asked?: Key) {
    setBusy(true); setErr(''); const turn = session.turn, sent = text;
    try { const r = await fetch('/api/extract', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: sent, consent, asked }), signal: AbortSignal.timeout(50000) }), j = await r.json().catch(() => null); if (!r.ok || !Array.isArray(j?.readings)) throw new Error(j?.error ?? OFFLINE); act({ type: 'message', turn, text: sent, readings: j.readings, how: `Read live by ${j.model} in ${(j.ms / 1000).toFixed(1)} s`, dropped: j.dropped, asked }); if (turn === now.current) setText(t => t === sent ? '' : t); }
    catch (e) { if (turn === now.current) setErr((e as Error).name === 'TimeoutError' ? 'The AI took too long. Your text is still here. Try again, or enter the measurements by hand.' : e instanceof TypeError ? OFFLINE : (e as Error).message); } if (turn === now.current) setBusy(false);
  }
  const recorded = (id: string) => (saved.results as Record<string, { readings: Reading[] }>)[id].readings, how = `Saved example: ${saved.model} output recorded ${saved.recorded.slice(0, 10)}, not a live read`;
  const start = (id: string) => { const e = EXAMPLES.find(x => x.id === id)!; setEx(id); setErr(''); setText(''); setBusy(false); setSpot(null); act({ type: 'example', text: e.text, readings: recorded(id), how, place: e.place }); };
  const reset = () => { opener.current = null; setAway(false); setEx(null); setText(''); setErr(''); setBusy(false); setByHand(false); setSpot(null); setNoteOpen(false); act({ type: 'reset' }); };
  const recordedCase = EXAMPLES.find(e => e.id === ex), canReply = recordedCase && msgs.length === 1 && ask?.key === recordedCase.asked;
  const setChair = (c: Partial<typeof chair>) => { setMine(m => [...m, ...Object.keys(c) as Part[]]); act({ type: 'chair', chair: { ...chair, ...c } }); };

  // Which task is first on the page. This only orders the sections: the session alone decides what the result is.
  const missing = snap.used.filter(k => snap.source[k].includes('assumed')), typing = !msgs.length && missing.length > 0; // entering by hand: the empty fields come first
  const working = msgs.length > 0 || byHand, checking = snap.status === 'checking', held = useRef<'review' | 'ask' | 'result'>('review');
  if (!checking || todo.length) held.current = todo.length || typing && !unmodeled.length || !snap.answered && !unmodeled.length && snap.raw !== 'unresolved' && snap.count < 2 || snap.status === 'invalid' ? 'review' : !snap.final && (unmodeled.length || snap.raw === 'unresolved' || ask && ask.key !== 'hazards') ? 'ask' : 'result';
  const stage = held.current, q = nextQuestion(snap), top = ask?.key === questions[0]?.key ? questions[0] : undefined;
  const hero = useRef<HTMLHeadingElement>(null), used = useRef(false);
  useEffect(() => { if (working || used.current) { scrollTo({ top: 0, behavior: 'instant' }); (working ? head : hero).current?.focus({ preventScroll: true }); } used.current = working; }, [working, session.turn, msgs.length]);
  // Opening the note moves to its start. Closing it returns to the button that opened it, at the same place on the page.
  const opener = useRef<{ e: HTMLElement; y: number } | null>(null), toggle = useRef<HTMLButtonElement>(null), was = useRef(false);
  const openNote = (e: HTMLElement) => { opener.current = { e, y: scrollY }; setNoteOpen(true); };
  useLayoutEffect(() => {
    if (noteOpen) { scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('note')?.focus({ preventScroll: true }); }
    else if (was.current && working) { const o = opener.current; if (o) scrollTo({ top: o.y, behavior: 'instant' }); (o?.e.isConnected ? o.e : toggle.current)?.focus({ preventScroll: true }); }
    was.current = noteOpen;
  }, [noteOpen]);
  // “Show on the plan”: if the highlighted part is off screen, go to it, and offer the way back.
  useLayoutEffect(() => {
    const f = spot && document.querySelector<HTMLElement>('figure.plan'), s = f && (f.querySelector('[data-spot]') ?? f); if (!f || !s) return setAway(false);
    const r = s.getBoundingClientRect(); if (r.top >= 0 && r.bottom <= innerHeight) return setAway(false);
    setAway(true); (f.offsetHeight > innerHeight ? s : f).scrollIntoView({ block: 'center', behavior: 'instant' }); f.focus({ preventScroll: true });
  }, [spot]);
  const back = () => { const b = document.querySelector<HTMLElement>(`[data-show="${spot}"]`); setSpot(null); b?.scrollIntoView({ block: 'center', behavior: 'instant' }); b?.focus({ preventScroll: true }); };
  const toSizes = () => { const d = document.querySelector<HTMLDetailsElement>('details.size'); if (d) d.open = true; const i = d?.querySelector('input'); i?.scrollIntoView({ block: 'center', behavior: 'instant' }); i?.focus({ preventScroll: true }); };
  const skip = (e: React.MouseEvent) => { e.preventDefault(); const t = document.getElementById(noteOpen ? 'note' : 'work'); t?.focus(); t?.scrollIntoView({ behavior: 'instant' }); };
  const next = () => { const e = (typing ? [...document.querySelectorAll<HTMLInputElement>('.edit input')].find(x => !x.value) : null) ?? document.querySelector<HTMLElement>('.body [data-open] input:checked[type=radio], .body [data-open] input[type=checkbox]'); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: 'center' }); };
  const waiting = openHazards(snap), unsure = missing.filter((k, _, a) => stated(snap, k).text === 'Unknown' || !a.some(x => stated(snap, x).text === 'Unknown')), names = (l: string[]) => [...new Set(l)].join(', ');
  const copy = async () => { try { await navigator.clipboard.writeText(q!); setCopied('Copied. Paste it into your message to the host.'); } catch { setCopied('Copying is blocked here. Select the text to copy it.'); } setTimeout(() => setCopied(''), 4000); };

  const google = ai?.name === 'gemini', form = (label: string, primary: boolean) => <div className="form" aria-busy={busy}>
    {(ai !== null || text) && <><label className="big" htmlFor="message">{label}</label>
    <textarea id="message" rows={primary && !working ? 5 : 3} value={text} onChange={e => setText(e.target.value)} placeholder="Paste the text here. Remove names, addresses and phone numbers." maxLength={4000} /></>}
    {ai ? <><label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} aria-describedby="privacy" /><span>Send this text to {google ? 'Google’s Gemini' : ai.model} to find measurements.</span></label>
      <p className="hint" id="privacy">{google && 'This uses the free Gemini tier. Google may use the text and the answer to improve its products, and human reviewers may read them. Do not include personal or confidential details. '}Your travel size is not sent.</p></> : ai === null && <p className="amber" role="status">{working ? 'Live AI is not available here. Enter the host’s answer yourself under Measurements.' : 'Live AI is not available here, so this page cannot read new messages. Recorded examples and measurements entered by hand work, and the route is calculated fresh each time.'}</p>}
    <p className="actions">{(ai !== null || text) && <button className="main" data-quiet={!primary || undefined} disabled={!text.trim() || !consent || busy || !ai} onClick={() => read(working ? askKey : undefined)}>{busy ? 'Reading…' : 'Read message'}</button>}{!working && <button className="outline" onClick={() => setByHand(true)}>Enter measurements by hand</button>}{canReply && <button className="outline" onClick={() => act({ type: 'message', turn: session.turn, text: recordedCase.reply, readings: recorded(`${ex}-reply`), how, asked: recordedCase.asked as Key })}>Use the example reply</button>}</p>
    {busy && <p className="hint busy" role="status">The AI is reading your text. This usually takes a few seconds, and stops after 50.</p>}
    {err && <p role="alert" className="amber">{err}{!working && <> <button className="link" onClick={() => setByHand(true)}>Enter them by hand</button></>}</p>}
  </div>;
  const travel = <div className="travel"><div><div className="nums"><label>Width <Num v={chair.width} set={width => setChair({ width })} label="Travel width in cm" /> cm</label><label>Length <Num v={chair.length} set={length => setChair({ length })} label="Travel length in cm" /> cm</label><label>Back edge to turning axle <Num v={chair.axle} set={axle => setChair({ axle })} label="Back edge to turning axle in cm" /> cm</label></div>
    {!own && <p className="amber"><b>{example.length === 3 ? 'Example values.' : `Still example values: ${example.map(p => CHAIR[p]).join(' and ')}.`}</b> Replace them with your own. <button className="link" onClick={() => setMine(Object.keys(CHAIR) as Part[])}>These are already my sizes</button></p>}
    <p className="hint">Include your own allowance for feet, hands and bags.</p><p className="hint">The turning axle is the line through the middle of the two large wheels, seen from above. Measure from the rearmost point of the chair to that line. It changes the result a lot.</p></div><AxleHelp chair={chair} /></div>;
  const questionBox = (first: boolean) => q ? <section className="block question" aria-labelledby="h-ask" data-first={first || undefined}><h2 id="h-ask">Ask the host this next</h2><p className="ask">{q}</p><p className="actions"><button className={first ? 'main' : 'outline'} onClick={copy}>Copy question</button><span role="status">{copied}</span></p>{unmodeled.length > 0 && !snap.final && <p className="hint">The answer about the hazard is for you. This check still cannot include it.</p>}
    {top && <><p className="hint">{snap.settling ? `${snap.settling} of ${top.of} test replies would settle the result. These replies are hypothetical.` : 'No single reply would settle it yet. This one narrows it the most.'}</p>
      <details><summary>How the questions were ranked</summary><p>Each open measurement was tried at {SAMPLES} evenly spaced replies. Every reply counts equally. This is an assumption, not a probability. If two questions tie, the one that leaves the clearer picture comes first.</p>
        <div className="scroll" tabIndex={0} role="region" aria-label="Question ranking"><table className="rank"><tbody>{questions.map(x => <tr key={x.key}><th scope="row">{NAME[x.key]}</th>{x.replies.map(y => <td key={y.cm} className={y.verdict}>{Math.round(y.cm)}<span>{y.verdict === 'witnessed' ? 'path' : y.verdict === 'none' ? 'none' : 'open'}</span></td>)}<td>{x.resolves}/{x.of}<span>settled</span></td></tr>)}</tbody></table></div></details></>}
    {first && <div className="reply">{form('Paste the host’s reply', false)}</div>}</section> : first ? <section className="block question" data-first=""><h2>{checking ? 'Checking the route' : 'Ask the host this next'}</h2><p className="hint" role="status">{checking || snap.raw === 'unresolved' ? 'Finding the question that helps most…' : 'There is no single question to ask now.'}</p><div className="reply">{form('Paste the host’s reply', false)}</div></section> : null;
  const plan = (where: string) => <div className="plan-col" key={where}><h2 className="label">Route plan</h2><Plan snap={snap} spot={spot} blank={!working} example={!own} back={away ? back : undefined} />{working && <details className="limits" open={stage === 'result'} key={stage === 'result' ? 'open' : 'shut'}><summary>What this does not check</summary><ul>{LIMITS.map(l => <li key={l}>{l}</li>)}</ul><p className="hint">The model drives straight in, turns about the axle on arcs of set radii, with at most one straight move part-way, and drives out. The doorway is assumed to start at the outer wall. This is not a safety, access or booking decision.</p></details>}</div>;
  const live = msgs.filter(m => m.how.startsWith('Read live')).length;

  return <div className="lt" data-stage={working ? stage : 'welcome'}><a className="skip" href={noteOpen ? '#note' : '#work'} onClick={skip}>{noteOpen ? 'Skip to the evidence note' : 'Skip to the route check'}</a>
    <header className="mast"><div><span className="mark" aria-hidden="true">LT</span><h1>LastTurn</h1></div><div className="actions">{msgs.length > 0 && <span className="origin">{live === msgs.length ? 'Live AI' : live ? 'Recorded example, then live AI' : 'Recorded example, not live AI'}</span>}{(working || busy) && <button className="outline" onClick={reset}>Start over</button>}{working && <button className="outline" ref={toggle} onClick={e => noteOpen ? setNoteOpen(false) : openNote(e.currentTarget)}>{noteOpen ? 'Back to the check' : 'Evidence note'}</button>}</div></header>
    <main id="work" tabIndex={-1} hidden={noteOpen}>
      {!working ? <>
        <section className="hero"><h2 ref={hero} tabIndex={-1}>Find the missing measurement before you book.</h2><p>Help for wheelchair travelers to clarify one right-angle turn, using a host’s message and your own dimensions.</p><p className="actions"><button className={ai === null ? 'main' : 'outline'} onClick={() => start(SAMPLE_ORDER[0].id)}>Try a sample: {SAMPLE_ORDER[0].label.toLowerCase()}</button><span className="hint">Recorded AI reading, not live. The route is calculated now, in your browser.</span></p></section>
        <div className="grid"><div className="body"><section className="block first">{form('Listing or host message', true)}</section>
          <section className="block samples" aria-labelledby="h-sample"><h2 id="h-sample">More recorded examples</h2><p className="hint">They use saved AI output, not live AI, and send nothing.</p>{SAMPLE_ORDER.slice(1).map(e => <button key={e.id} className="sample" onClick={() => start(e.id)}><b>{e.label}</b></button>)}</section>
          <section className="block" aria-labelledby="h-size"><h2 id="h-size">Your travel size</h2>{travel}</section></div>{plan('a')}</div>
      </> : <>
        <section className={`result ${snap.final ? res.state : 'unresolved'}`}><div aria-live="polite"><p className="label">{todo.length ? 'Review' : snap.final ? own ? 'Result of the model' : 'Result for an example chair' : checking ? 'Working' : 'No result yet'}</p><h2 ref={head} tabIndex={-1} className={snap.final ? res.state : 'unresolved'} data-rev={snap.rev} data-status={snap.status}>{top1.title}</h2><p>{top1.detail}</p></div>
          {!own && <p className="example" data-example=""><span><b>{ex1.lead}</b> This check uses {size(chair)}. {ex1.rest}</span> <button className="outline small" onClick={toSizes}>Enter my chair sizes</button></p>}
          <dl><div><dt>Measurements</dt>{todo.length > 0 && <dd>{todo.length} to check: {names(todo.map(i => i.key ? NAME[i.key].toLowerCase() : i.kind === 'place' ? 'object position' : 'other numbers'))}</dd>}{missing.length > 0 && <dd>{missing.some(k => stated(snap, k).text === 'Unknown') ? 'Unknown' : 'Incomplete'}: {names(unsure.map(k => NAME[k].toLowerCase()))}</dd>}{!todo.length && !missing.length && <dd>All checked by you</dd>}</div><div className={unmodeled.length || snap.count > 1 ? 'hazard' : ''}><dt>Steps, objects, other</dt>{unmodeled.length > 0 && <dd>Reported, not modeled</dd>}{snap.count > 1 && <dd>More than one object</dd>}{waiting.length > 0 && <dd>{waiting.length} of 3 to answer: {brief(waiting)}</dd>}{!unmodeled.length && snap.count < 2 && !waiting.length && <dd>{snap.count ? 'One object, modeled' : 'None, by your answers'}</dd>}</div></dl>
          {stage === 'review' && snap.status !== 'invalid' && <p className="actions"><button className="main" onClick={next}>{typing ? 'Enter the next measurement' : 'Check the next item'}</button></p>}{stage === 'result' && !checking && <p className="actions"><button className="main" onClick={e => openNote(e.currentTarget)}>Open the evidence note</button></p>}</section>
        {(unmodeled.length > 0 || snap.count > 1) && <div className="alert" role="alert">{unmodeled.length > 0 && <p><b>Not modeled: step, sill, slope or other hazard.</b> {unmodeled.map(b => b.startsWith('You said') ? b : `“${b}”`).join(' ')} Whether you can get past it stays unchecked.</p>}{snap.count > 1 && <p><b>More than one object is in the route.</b> This model covers only one, so it gives no result. The space between and around the objects stays unchecked.</p>}</div>}
        <div className={`grid at-${stage}`}>{stage === 'ask' && questionBox(true)}{stage !== 'review' && plan('a')}
          <div className="body" key="body"><Measurements snap={snap} manual={session.manual} ticked={session.ticked} act={act} spot={spot} setSpot={setSpot} sources={msgs.length > 0 && <details className="messages" open={msgs.length === 1}><summary>Host’s messages ({msgs.length})</summary>{msgs.map((m, i) => <blockquote key={i}>{m.text}<small>{m.how}</small></blockquote>)}</details>} />
            <HazardReview snap={snap} ticked={session.ticked} act={act} />
            {stage !== 'review' && <p className="onward"><span>{top1.title}{!own && snap.final ? ' (example chair)' : ''}</span> <button className="outline" onClick={() => { scrollTo({ top: 0, behavior: 'instant' }); head.current?.focus({ preventScroll: true }); }}>Go to the status</button></p>}
            {stage !== 'ask' && questionBox(false)}
            {stage !== 'ask' && <section className="block">{form(msgs.length ? 'Add another message from the host' : 'Add a message from the host', false)}</section>}
            <details className="block size" open={!Number.isFinite(chair.width + chair.length + chair.axle) || undefined}><summary>Your travel size: {size(chair)}{!own && (example.length === 3 ? ' (example values)' : ' (partly example values)')}</summary>{travel}</details></div>
          {stage === 'review' && plan('b')}</div>
      </>}
    </main>
    <div role={noteOpen ? 'main' : undefined}>{noteOpen && <div className="note-bar"><button className="main" onClick={() => print()}>Print or save as PDF</button><span className="hint">Nothing is sent to the host.</span></div>}
    {working && <Note snap={snap} example={example} open={noteOpen} />}</div>
  </div>;
}
