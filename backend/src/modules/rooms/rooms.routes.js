import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import * as ctrl from './rooms.controller.js';

export const roomsRoutes = Router().use(requireAuth).post('/', ctrl.create).get('/:id', ctrl.get);
