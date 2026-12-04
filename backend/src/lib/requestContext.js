// Per-request context (AsyncLocalStorage) so deep helpers can build absolute URLs for the host the
// client actually used (e.g. a tablet hitting http://192.168.1.21:4150) without threading `req` everywhere.
import { AsyncLocalStorage } from 'node:async_hooks';

const als = new AsyncLocalStorage();

export function requestContext(req, _res, next) {
  als.run({ baseUrl: `${req.protocol}://${req.get('host')}` }, next);
}

/** Base URL of the current request (e.g. 'http://192.168.1.21:4150'), or null outside a request. */
export const requestBaseUrl = () => als.getStore()?.baseUrl ?? null;
