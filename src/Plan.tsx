import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DOOR_X, EXIT_LEG, WALL } from './core/motion.ts';
import type { Key } from './core/decide.ts';
import type { Snapshot } from './core/session.ts';
import { bands, drawing } from './core/drawing.ts';
import { show } from './core/review.ts';
import { Glyph } from './ui/Glyph.tsx';
import { headline, NAME, plain, short, stated } from './ui/words.ts';
const ORDER = { door: 0, corner: 1, object: 2 }; // paint order only
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Draws one exact scene: the one the shown path was checked in. All positions come from drawing(), which uses the search's own walls.
export function Plan({ snap, spot, blank, example, back }: { snap: Snapshot; spot: Key | null; blank: boolean; example: boolean; back?: () => void }) {
  const { shown, chair, rev } = snap, at0 = shown && (blank ? shown.other : shown.scene), d = useMemo(() => shown && at0 && drawing(at0, chair, shown.path, shown.other), [shown, at0, chair]);
  const [t, setT] = useState(60), [play, setPlay] = useState(false), route = shown?.path ? JSON.stringify([shown.scene, shown.path, chair]) : '';
  const box = useRef<HTMLElement>(null), [px, setPx] = useState(600);
  useLayoutEffect(() => { const e = box.current; if (!e) return; const f = () => e.clientWidth && setPx(e.clientWidth); f(); const o = new ResizeObserver(f); o.observe(e); return () => o.disconnect(); }, []);
  useEffect(() => { setPlay(false); setT(60); }, [route]);
  useEffect(() => { if (!play) return; const id = setInterval(() => setT(v => { if (v >= 100) { setPlay(false); return 100; } return v + 1; }), 40); return () => clearInterval(id); }, [play]);
  if (!shown || !at0 || !d) return <figure className="plan" ref={box} data-rev={rev}><figcaption><p>No diagram: the numbers do not describe a route this model covers.</p></figcaption></figure>;
  const p = d.frames[Math.round((d.frames.length - 1) * t / 100)] ?? null, s = at0, H = d.height, W = d.width, only = shown.kind === 'wide';
  // Labels keep the same size on screen, whatever the scale of the drawing.
  const m = 14, k = (W + 2 * m) / px, fs = 13 * k, tight = px < 300, line = 16 * k, more = tight && !blank ? line : 0, top = 34 * k + more, bottom = 52 * k + more, open = (key: Key) => !blank && stated(snap, key).unknown ? 'open' : '';
  const X0 = DOOR_X + WALL, tick = 5 * k, at = `Drawn at ${NAME.entrance.toLowerCase()} ${show(s.entrance)}, ${NAME.approach.toLowerCase()} ${show(s.approach)}, ${NAME.exit.toLowerCase()} ${show(s.exit)}${s.place ? `, object depth ${show(s.obstruction)}` : ''} cm.`;
  const mark = d.solids.find(x => x.kind === 'object')?.box, light = spot === 'exit' ? [0, s.approach, s.exit, H] : spot === 'approach' ? [0, 0, DOOR_X, s.approach] : spot === 'entrance' ? [DOOR_X - 8, 0, X0 + 8, s.entrance] : spot === 'obstruction' ? mark : null;
  const away = Math.max(4, Math.min(24, W - X0 - chair.length - 4)), hall = blank ? s.approach : Math.max(s.approach, shown.other.approach), doorText = tight || blank ? NAME.entrance : `${NAME.entrance} ${short(snap, 'entrance')}`, doorAt = Math.min(X0 + 9, W - doorText.length * fs * .31);
  // Name and value, on one line or two. The name is the one used in the form and the note.
  const label = (key: 'entrance' | 'approach' | 'exit', x: number, y: number, anchor: 'start' | 'middle' | 'end', two: boolean, up = false) => <text x={x} y={two && up && !blank ? y - line : y} textAnchor={anchor} className={open(key)} data-label={key}>{NAME[key]}{!blank && (two ? <tspan x={x} dy={line} className="num">{short(snap, key)}</tspan> : <tspan className="num"> {short(snap, key)}</tspan>)}</text>;
  const parkedY = Math.max(chair.width / 2 + 3, s.entrance / 2);
  return <figure className="plan" ref={box} tabIndex={-1} aria-label={spot ? `Route plan, ${NAME[spot].toLowerCase()} highlighted` : 'Route plan'} data-kind={shown.kind} data-rev={rev}>
    <svg viewBox={`${-m} ${-top} ${W + 2 * m} ${H + top + bottom}`} role="img" aria-label={`${shown.path ? 'Plan with the tested path' : 'Reference diagram, no path'} of a right-angle route. ${blank ? '' : (['entrance', 'approach', 'exit'] as const).map(x => `${NAME[x]}: ${stated(snap, x).text}.`).join(' ')}`}>
      <defs><pattern id="hatch" width={8 * k} height={8 * k} patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width={8 * k} height={8 * k} className="hatch-bg" /><path d={`M0 0V${8 * k}`} className="hatch-line" strokeWidth={2.4 * k} /></pattern></defs>
      <g transform={`translate(0 ${H}) scale(1 -1)`} data-world="" data-w={W} data-h={H}>
        <rect x="0" y="0" width={W} height={H} className="floor" />
        {[...d.solids].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]).map(({ kind, box: [x, y, X, Y] }) => <rect key={kind} data-solid={kind} x={x} y={y} width={X - x} height={Y - y} className={kind} />)}
        {!blank && bands(shown.scene, shown.other, H).map(({ key, box: [x, y, X, Y] }) => <rect key={key} data-band={key} x={x} y={y} width={X - x} height={Y - y} className="band" />)}
        {!blank && d.other && <path d={d.other} className="other" />}
        <path d={`M${s.exit} ${H}V${s.approach}H${W}`} className="wall" /><path d={`M${W} 0H0V${H}`} className="wall outer" />
        {light && <rect data-spot={spot} x={light[0]} y={light[1]} width={light[2] - light[0]} height={light[3] - light[1]} className="spot" />}
        <g className="dim"><path className={`${open('approach')} ${spot === 'approach' ? 'hot' : ''}`} d={`M${DOOR_X - 14} 0V${s.approach}M${DOOR_X - 14 - tick} 1h${2 * tick}M${DOOR_X - 14 - tick} ${s.approach - 1}h${2 * tick}`} /><path className={`${open('entrance')} ${spot === 'entrance' ? 'hot' : ''}`} d={`M${X0 + 9} 0V${s.entrance}M${X0 + 9 - tick} 1h${2 * tick}M${X0 + 9 - tick} ${s.entrance - 1}h${2 * tick}`} /><path className={`${open('exit')} ${spot === 'exit' ? 'hot' : ''}`} d={`M0 ${H + 9 * k}H${s.exit}M0 ${H + 4 * k}v${10 * k}M${s.exit} ${H + 4 * k}v${10 * k}`} /></g>
        {p && <><polyline className={only ? 'trace only' : 'trace'} points={d.frames.map(f => `${f.x},${f.y}`).join(' ')} /><g transform={`translate(${p.x} ${p.y}) rotate(${180 - p.phi * 180 / Math.PI})`} className={only ? 'chair only' : 'chair'} data-pose={JSON.stringify(p)}><rect x={-chair.axle} y={-chair.width / 2} width={chair.length} height={chair.width} className="envelope" /><Glyph chair={chair} /><path d={`M0 ${-chair.width / 2}V${chair.width / 2}`} className="axle" /></g></>}
        {!p && <g transform={`translate(${X0 + away + chair.length - chair.axle} ${parkedY}) rotate(180)`} className="parked"><rect x={-chair.axle} y={-chair.width / 2} width={chair.length} height={chair.width} className="envelope" /><Glyph chair={chair} /></g>}
      </g>
      <g fontSize={fs} style={{ strokeWidth: 4 * k }}>{label('exit', 0, -17 * k, 'start', tight, true)}{label('approach', W - 6, H - hall - 9 * k, 'end', true, true)}{label('entrance', doorAt, H + 21 * k, 'middle', tight)}
        <path d={`M0 ${H + 32 * k + more}v${8 * k}v${-4 * k}h100v${-4 * k}v${8 * k}`} className="scale" /><text x={100 + 7 * k} y={H + 41 * k + more}>1 m</text></g>
    </svg>
    <figcaption>{spot && back && <p className="back"><button className="outline small" onClick={back}>Back to {NAME[spot].toLowerCase()}</button></p>}{shown.path ? <><div className="player">{!still() && <button className="outline" onClick={() => { setT(0); setPlay(true); }}>Replay path</button>}<input type="range" min="0" max="100" value={t} aria-label="Position along the path" onChange={e => { setPlay(false); setT(+e.target.value); }} /></div><p>{only ? 'Shown only for the widest measurements in your ranges. Not a result.' : 'Shown for the tightest measurements in your ranges.'} {at} The dashed box is the {example ? 'example chair size, not yours' : 'chair size that was tested'}. The chair inside it is decoration. The path was checked to {EXIT_LEG / 100} m after the turn. The drawing stops earlier.</p></>
      : <><p><b>Reference diagram, no path shown.</b> {blank ? 'It shows the one kind of route this checks: a doorway, a hallway and one right-angle turn.' : shown.why === `${snap.result.title}.` ? `${headline(snap).title}.` : plain(shown.why)}</p>{!blank && <details><summary>How this diagram was drawn</summary><p>{at} Values nobody has stated are test limits, not measurements. The chair stands outside the doorway for scale.</p></details>}</>}
      {!blank && (d.other || shown.scene.entrance !== shown.other.entrance) && <p className="key"><span className="swatch" />Hatched: the wall could be anywhere here, between the tightest and widest measurements.</p>}</figcaption>
  </figure>;
}
