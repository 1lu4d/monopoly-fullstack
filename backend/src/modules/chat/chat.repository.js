import { CHAT_HISTORY_SIZE } from '@monopoly/shared';
import { redis } from '../../infra/redis.js';

const key = (roomId) => `chat:${roomId}`;

// last CHAT_HISTORY_SIZE messages of a room; lives as long as the room does (24 h)
export async function append(roomId, message) {
  await redis
    .multi()
    .rpush(key(roomId), JSON.stringify(message))
    .ltrim(key(roomId), -CHAT_HISTORY_SIZE, -1)
    .expire(key(roomId), 86400)
    .exec();
}

export const history = async (roomId) =>
  (await redis.lrange(key(roomId), 0, -1)).map((line) => JSON.parse(line));
