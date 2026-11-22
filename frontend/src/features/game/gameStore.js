import { create } from 'zustand';

// Holds ONLY what the server sent. No game rules or derived secrets on the client.
export const useGameStore = create((set) => ({
  room: null,
  game: null,
  events: [],
  error: '',
  connection: 'disconnected',
  pendingAction: null,
  setRoom: (room) => set({ room }),
  setGame: (game) => set({ game }),
  addEvents: (events) => set((state) => ({ events: [...state.events, ...events].slice(-30) })),
  setError: (error) => set({ error }),
  setConnection: (connection) => set({ connection }),
  setPendingAction: (pendingAction) => set({ pendingAction }),
  reset: () => set({ room: null, game: null, events: [], error: '', connection: 'disconnected', pendingAction: null }),
}));
