import { create } from 'zustand';

const saved = JSON.parse(localStorage.getItem('auth') ?? 'null');

export const useAuthStore = create((set) => ({
  token: saved?.token ?? null,
  user: saved?.user ?? null,
  setSession: ({ token, user }) => {
    localStorage.setItem('auth', JSON.stringify({ token, user }));
    set({ token, user });
  },
  logout: () => {
    localStorage.removeItem('auth');
    set({ token: null, user: null });
  },
}));
