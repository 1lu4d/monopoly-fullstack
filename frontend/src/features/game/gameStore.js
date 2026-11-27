import { create } from 'zustand';

let cardKey = 0;

// Holds ONLY what the server sent. No game rules or derived secrets on the client.
const FLASH_MS = 4500;

export const useGameStore = create((set) => ({
  room: null,
  game: null,
  events: [],
  cards: [], // drawn Chance / Chest cards waiting to be shown
  flashTrades: [], // ids of freshly created trades (highlighted for a few seconds)
  error: '',
  connection: 'disconnected',
  pendingAction: null,
  setRoom: (room) => set({ room }),
  setGame: (game) => set({ game }),
  addEvents: (events) => {
    const created = events.filter((event) => event.type === 'TRADE_CREATED').map((event) => event.tradeId);
    set((state) => ({
      events: [...state.events, ...events].slice(-30),
      cards: [...state.cards, ...events.filter((event) => event.type === 'CARD_DRAWN').map((event) => ({ ...event, key: ++cardKey }))],
      flashTrades: [...state.flashTrades, ...created],
    }));
    if (created.length) {
      setTimeout(() => set((state) => ({ flashTrades: state.flashTrades.filter((id) => !created.includes(id)) })), FLASH_MS);
    }
  },
  dismissCard: () => set((state) => ({ cards: state.cards.slice(1) })),
  setError: (error) => set({ error }),
  setConnection: (connection) => set({ connection }),
  setPendingAction: (pendingAction) => set({ pendingAction }),
  reset: () => set({ room: null, game: null, events: [], cards: [], flashTrades: [], error: '', connection: 'disconnected', pendingAction: null }),
}));
