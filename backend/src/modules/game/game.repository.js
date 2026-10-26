import { redis } from '../../infra/redis.js';

const key = (roomId) => `game:${roomId}`;
export const save = (roomId, state) => redis.set(key(roomId), JSON.stringify(state), 'EX', 86400);
export const load = async (roomId) => JSON.parse((await redis.get(key(roomId))) ?? 'null');
