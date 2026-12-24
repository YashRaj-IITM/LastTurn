import type { Chair } from '../core/motion.ts';
// Decoration only. Everything is placed as a share of the modeled footprint and kept inside it, so the picture never claims more or less room than the search used.
export function Glyph({ chair: c }: { chair: Chair }) {
  const back = -c.axle, front = c.length - c.axle, h = c.width / 2, at = (f: number) => back + f * c.length, s = Math.min(c.length, c.width) / 100;
  const wheel = Math.max(0, Math.min(28, c.axle - 2, front - 2)), seat = h * .66, foot = h * .62;
  return <g className="glyph" aria-hidden="true" strokeWidth={2.2 * s}>
    <rect x={at(.12)} y={-seat} width={.42 * c.length} height={2 * seat} rx={4 * s} className="seat" />
    <path d={`M${at(.13)} ${-seat + 2}Q${at(.09)} 0 ${at(.13)} ${seat - 2}`} strokeWidth={5 * s} />
    <path d={`M${at(.54)} ${-seat + 4}L${at(.82)} ${-foot + 3}M${at(.54)} ${seat - 4}L${at(.82)} ${foot - 3}`} />
    <rect x={at(.82)} y={-foot} width={.13 * c.length} height={foot - 2} rx={2 * s} /><rect x={at(.82)} y={2} width={.13 * c.length} height={foot - 2} rx={2 * s} />
    <path d={`M${at(.66)} ${-7 * s}l${7 * s} ${7 * s}l${-7 * s} ${7 * s}`} />
    {wheel > 0 && <g className="wheels"><rect x={-wheel} y={-h + 3} width={2 * wheel} height={h * .13} rx={2 * s} /><rect x={-wheel} y={h - 3 - h * .13} width={2 * wheel} height={h * .13} rx={2 * s} /></g>}
  </g>;
}
// Where the three sizes are measured, drawn from the sizes now in the form.
export function AxleHelp({ chair }: { chair: Chair }) {
  const ok = [chair.width, chair.length, chair.axle].every(Number.isFinite) && chair.width >= 40 && chair.width <= 110 && chair.length >= 60 && chair.length <= 180 && chair.axle > 0 && chair.axle < chair.length;
  const c = ok ? chair : { width: 66, length: 110, axle: 25 }, h = c.width / 2, L = c.length, y = h + 14;
  return <svg className="axle-help" viewBox={`-26 ${-h - 34} ${L + 62} ${2 * h + 84}`} role="img" aria-label="Wheelchair from above. The axle distance runs from the rearmost point of the chair to the line through the middle of the two large wheels.">
    <g transform={`translate(${c.axle} 0)`}><rect x={-c.axle} y={-h} width={L} height={c.width} className="envelope" /><Glyph chair={c} /></g>
    <path d={`M${c.axle} ${-h - 12}V${y + 8}`} className="axle" />
    <path d={`M0 ${y - 5}v10M0 ${y}H${c.axle}M${c.axle} ${y - 5}v10`} className="dim hot" /><text x={0} y={y + 18} className="hot">Axle distance</text>
    <path d={`M0 ${-h - 17}v10M0 ${-h - 12}H${L}M${L} ${-h - 17}v10`} className="dim" /><text x={L / 2} y={-h - 18} textAnchor="middle">Length</text>
    <path d={`M${L + 7} ${-h}h10M${L + 12} ${-h}V${h}M${L + 7} ${h}h10`} className="dim" /><text transform={`translate(${L + 23} 0) rotate(90)`} textAnchor="middle">Width</text>
  </svg>;
}
