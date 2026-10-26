import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from './authStore.js';

export function RequireAuth() {
  const token = useAuthStore((s) => s.token);
  return token ? <Outlet /> : <Navigate to="/login" />;
}
