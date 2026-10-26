import { create } from 'zustand';

// Holds ONLY what the server sent. No game rules or derived secrets on the client.
export const useGameStore = create((set) => ({
  room: null,
  game: null,
  setRoom: (room) => set({ room }),
  setGame: (game) => set({ game }),
  reset: () => set({ room: null, game: null }),
}));
