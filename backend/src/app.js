import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config/index.js';
import { errorHandler } from './common/middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { roomsRoutes } from './modules/rooms/rooms.routes.js';

export function createApp() {
  const app = express();
  app.use(helmet(), cors({ origin: config.clientOrigin }), express.json());
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/rooms', roomsRoutes);
  app.use(errorHandler);
  return app;
}
