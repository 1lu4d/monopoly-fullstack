import { Router } from 'express';
import { validate } from '../../common/middleware/validate.js';
import * as schemas from './auth.schemas.js';
import * as ctrl from './auth.controller.js';

export const authRoutes = Router()
  .post('/register', validate(schemas.credentials), ctrl.register)
  .post('/login', validate(schemas.credentials), ctrl.login)
  .post('/guest', validate(schemas.guest), ctrl.guest);
