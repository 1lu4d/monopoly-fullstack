import { AppError } from '../errors.js';

// schema = z.object({ body, query, params }); result is exposed as req.validated
export const validate = (schema) => (req, _res, next) => {
  const r = schema.safeParse({ body: req.body, query: req.query, params: req.params });
  if (!r.success) return next(new AppError(400, 'VALIDATION', r.error.flatten()));
  req.validated = r.data;
  next();
};
