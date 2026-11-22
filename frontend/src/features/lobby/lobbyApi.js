import { http } from '../../lib/http.js';

export const createRoom = () => http('/rooms', { method: 'POST' });
export const getRoom = (roomId) => http(`/rooms/${encodeURIComponent(roomId)}`);
