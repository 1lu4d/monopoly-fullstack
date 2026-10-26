import { AppError } from '../errors.js';

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, details: err.details } });
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL' } });
}
