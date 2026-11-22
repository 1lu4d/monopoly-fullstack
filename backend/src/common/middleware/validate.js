import { AppError } from '../errors.js';

// schema = z.object({ body, query, params }); result is exposed as req.validated
export const validate = (schema) => (req, _res, next) => {
  const r = schema.safeParse({ body: req.body, query: req.query, params: req.params });
  if (!r.success) {
    const details = r.error.issues.map(({ path, message }) => ({
      path: path.join('.'),
      message,
    }));
    return next(new AppError(400, 'VALIDATION', details));
  }
  req.validated = r.data;
  next();
};
