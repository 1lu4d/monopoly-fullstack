import { useAuthStore } from '../features/auth/authStore.js';

export async function http(path, { method = 'GET', body } = {}) {
  const token = useAuthStore.getState().token;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
  } catch (cause) {
    throw Object.assign(new Error('NETWORK_ERROR', { cause }), { code: 'NETWORK_ERROR' });
  }
  const data = await res.json();
  if (!res.ok) {
    const code = data.error?.code ?? 'INTERNAL';
    throw Object.assign(new Error(code), {
      code,
      details: data.error?.details,
      status: res.status,
    });
  }
  return data;
}
