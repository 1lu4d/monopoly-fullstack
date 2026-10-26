import { io } from 'socket.io-client';
import { useAuthStore } from '../features/auth/authStore.js';

let socket;
export function getSocket() {
  socket ??= io({ autoConnect: false, auth: (cb) => cb({ token: useAuthStore.getState().token }) });
  return socket;
}

// emit with ack -> Promise
export const emit = (event, payload) =>
  new Promise((resolve, reject) =>
    getSocket().emit(event, payload, (r) => (r?.ok ? resolve(r.result) : reject(new Error(r?.code)))));
