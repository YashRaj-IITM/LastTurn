import { DOOR_X, poses, solids, WALL, type Chair, type Path, type Pose, type Scene } from './motion.ts';
// The picture, computed from the same scene and the same solids() the search uses. Nothing here has its own idea of where a wall is.
export type Box = [number, number, number, number];
export interface Solid { kind: 'corner' | 'door' | 'object'; box: Box }
export interface Drawing { width: number; height: number; solids: Solid[]; frames: Pose[]; other: string | null }
export function corners(p: Pose, c: Chair): [number, number][] {
  const h = [-Math.cos(p.phi), Math.sin(p.phi)], n = [Math.sin(p.phi), Math.cos(p.phi)];
  return [[-c.axle, -c.width / 2], [c.length - c.axle, -c.width / 2], [c.length - c.axle, c.width / 2], [-c.axle, c.width / 2]].map(([u, v]) => [p.x + u * h[0] + v * n[0], p.y + u * h[1] + v * n[1]]);
}
export function drawing(scene: Scene, chair: Chair, path: Path | null, otherScene?: Scene): Drawing {
  const frames = path ? poses(path, chair) : [], pts = frames.flatMap(p => corners(p, chair)), pl = scene.place, end = pl && scene.obstruction > 0 ? pl.start + pl.length : 0;
  const width = Math.ceil(Math.max(DOOR_X + WALL + chair.length + chair.axle, scene.exit + 40, (otherScene?.exit ?? 0) + 40, ...pts.map(p => p[0])) + 10);
  const height = Math.ceil(Math.max(scene.approach + 180, scene.entrance + 40, (otherScene?.approach ?? 0) + 40, pl?.arm === 'exit' ? end + 20 : 0, ...pts.map(p => p[1])) + 10);
  const kinds = ['corner', 'door', 'object'] as const;
  const shown = solids(scene).map((b, i): Solid => ({ kind: kinds[i], box: [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(width, b[2]), Math.min(height, b[3])] })).filter(({ box: b }) => b[2] > b[0] && b[3] > b[1]);
  const o = otherScene && (otherScene.approach !== scene.approach || otherScene.exit !== scene.exit) ? `M${width} ${otherScene.approach}H${otherScene.exit}V${height}` : null;
  return { width, height, solids: shown, frames, other: o };
}
export interface Band { key: 'entrance' | 'approach' | 'exit'; box: Box }
// Where the wall could be: the strip between the two ends of each range. Both ends are scenes the search was given.
export function bands(a: Scene, b: Scene, height: number): Band[] {
  const lo = (k: Band['key']) => Math.min(a[k], b[k]), hi = (k: Band['key']) => Math.max(a[k], b[k]);
  const all: Band[] = [{ key: 'entrance', box: [DOOR_X, lo('entrance'), DOOR_X + WALL, Math.min(hi('entrance'), a.approach)] }, { key: 'exit', box: [lo('exit'), lo('approach'), hi('exit'), height] }, { key: 'approach', box: [hi('exit'), lo('approach'), DOOR_X, hi('approach')] }];
  return all.filter(({ key, box: [x, y, X, Y] }) => lo(key) < hi(key) && X > x && Y > y);
}
