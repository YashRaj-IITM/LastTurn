import { makeModel, type Ranges } from './core/decide.ts';
import type { Chair, ObstaclePlace } from './core/motion.ts';
// Every reply names the geometry it was made for. The page ignores a reply for any other geometry.
onmessage = (e: MessageEvent<{ key: string; chair: Chair; place?: ObstaclePlace; ranges: Ranges }>) => {
  const { key, chair, place, ranges } = e.data, t = performance.now(), ms = () => Math.round(performance.now() - t);
  try {
    const m = makeModel(chair, place), check = m.check(ranges); postMessage({ key, check, questions: null, ms: ms() });
    if (check.verdict === 'unresolved') postMessage({ key, check, questions: m.questions(ranges), ms: ms() });
  } catch (err) { postMessage({ key, check: null, questions: null, error: (err as Error).message }); }
};
