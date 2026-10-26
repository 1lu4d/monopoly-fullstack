import { AppError } from '../../common/errors.js';
import { verifyToken } from './auth.tokens.js';

export function requireAuth(req, _res, next) {
  try {
    req.user = verifyToken((req.headers.authorization ?? '').replace('Bearer ', ''));
    next();
  } catch {
    next(new AppError(401, 'UNAUTHORIZED'));
  }
}
