import { z } from 'zod';

const env = z.object({
  PORT: z.coerce.number().default(3000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string(),
  JWT_SECRET: z.string().min(16),
}).parse(process.env); // fail fast on bad config

export const config = {
  port: env.PORT,
  clientOrigin: env.CLIENT_ORIGIN,
  databaseUrl: env.DATABASE_URL,
  redisUrl: env.REDIS_URL,
  jwtSecret: env.JWT_SECRET,
};
