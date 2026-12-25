// Built by "npm run build:functions" from netlify/src. The settings below must stay plain values: Netlify reads them without running the file.
import { extractHandler } from '../lib/live.mjs';
export default extractHandler;
export const config = { path: '/api/extract', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
