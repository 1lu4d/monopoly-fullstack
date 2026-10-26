import { http } from '../../lib/http.js';

export const createRoom = () => http('/rooms', { method: 'POST' });
