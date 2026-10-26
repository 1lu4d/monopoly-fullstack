import { useAuthStore } from '../features/auth/authStore.js';

export async function http(path, { method = 'GET', body } = {}) {
  const token = useAuthStore.getState().token;
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error?.code), { code: data.error?.code });
  return data;
}
