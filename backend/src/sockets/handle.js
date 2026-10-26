import { AppError } from '../common/errors.js';

// Wraps a socket handler: errors become ack({ ok:false, code }) instead of crashing.
export const handle = (fn) => async (payload, ack) => {
  try {
    ack?.({ ok: true, result: await fn(payload) });
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    ack?.({ ok: false, code: e instanceof AppError ? e.code : 'INTERNAL' });
  }
};
