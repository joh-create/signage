import { HttpError } from '../lib/http.js';

const send = (res, status, code, message, details) =>
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });

export function notFoundHandler(_req, res) {
  send(res, 404, 'not_found', 'Route not found');
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) return send(res, err.status, err.code, err.message, err.details);
  if (err?.type === 'entity.too.large') return send(res, 413, 'bad_request', 'Request body too large');
  if (err?.type === 'entity.parse.failed') return send(res, 400, 'bad_request', 'Invalid JSON body');
  // MySQL constraint errors
  if (err?.errno === 1451) return send(res, 409, 'conflict', 'Resource is in use and cannot be deleted');
  if (err?.errno === 1452) return send(res, 400, 'bad_request', 'Referenced resource does not exist');
  if (err?.errno === 1062) return send(res, 409, 'conflict', 'A record with this value already exists');

  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  send(res, 500, 'internal', 'Internal server error');
}
