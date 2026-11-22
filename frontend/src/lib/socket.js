import { io } from 'socket.io-client';
import { useAuthStore } from '../features/auth/authStore.js';

let socket;
export function getSocket() {
  socket ??= io({ autoConnect: false, auth: (cb) => cb({ token: useAuthStore.getState().token }) });
  return socket;
}

// emit with ack -> Promise
export const emit = (event, payload) =>
  new Promise((resolve, reject) => {
    getSocket().timeout(10000).emit(event, payload, (timeoutError, response) => {
      if (timeoutError) {
        reject(Object.assign(new Error('NETWORK_ERROR', { cause: timeoutError }), { code: 'NETWORK_ERROR' }));
      } else if (response?.ok) {
        resolve(response.result);
      } else {
        const code = response?.code ?? 'INTERNAL';
        reject(Object.assign(new Error(code), { code }));
      }
    });
  });
