import { getStore } from '@netlify/blobs';
import type { Store } from './budget.ts';
import { read, settings, status } from './live.ts';
// The one record is shared by the whole site, so preview and production deploys draw on the same allowance.
const store = () => getStore({ name: 'lastturn-live', consistency: 'strong' }) as unknown as Store;
export const extractHandler = (q: Request, c: { geo?: { country?: { code?: string } } }) => read(q, { settings: settings(), store, country: c.geo?.country?.code });
export const statusHandler = () => status(settings());
