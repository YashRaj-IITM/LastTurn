import { statusHandler } from '../lib/live.mjs';
export default statusHandler;
export const config = { path: '/api/status', method: 'GET', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
