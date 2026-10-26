import { redis } from '../../infra/redis.js';

const key = (id) => `room:${id}`;
export const save = (room) => redis.set(key(room.id), JSON.stringify(room), 'EX', 86400);
export const find = async (id) => JSON.parse((await redis.get(key(id))) ?? 'null');
