import { create } from 'zustand';

let cardKey = 0;
const FLASH_MS = 4500;
const CHAT_LIMIT = 200; // messages kept on the client

// Holds ONLY what the server sent. No game rules or derived secrets on the client.
export const useGameStore = create((set) => ({
  room: null,
  game: null,
  events: [],
  cards: [], // drawn Chance / Chest cards waiting to be shown
  flashTrades: [], // ids of freshly created trades (highlighted for a few seconds)
  rollKey: 0, // grows with every dice roll: starts the dice animation
  messages: [], // chat
  unread: 0, // chat messages that arrived while the chat was not visible
  chatVisible: false,
  error: '',
  connection: 'disconnected',
  pendingAction: null,
  setRoom: (room) => set({ room }),
  setGame: (game) => set({ game }),
  addEvents: (events) => {
    const created = events.filter((event) => event.type === 'TRADE_CREATED').map((event) => event.tradeId);
    const rolls = events.filter((event) => event.type === 'DICE_ROLLED').length;
    set((state) => ({
      events: [...state.events, ...events].slice(-30),
      cards: [...state.cards, ...events.filter((event) => event.type === 'CARD_DRAWN').map((event) => ({ ...event, key: ++cardKey }))],
      flashTrades: [...state.flashTrades, ...created],
      rollKey: state.rollKey + rolls,
    }));
    if (created.length) {
      setTimeout(() => set((state) => ({ flashTrades: state.flashTrades.filter((id) => !created.includes(id)) })), FLASH_MS);
    }
  },
  dismissCard: () => set((state) => ({ cards: state.cards.slice(1) })),
  setChatHistory: (messages) => set({ messages: messages.slice(-CHAT_LIMIT), unread: 0 }),
  addChatMessage: (message) => set((state) => ({
    messages: [...state.messages, message].slice(-CHAT_LIMIT),
    unread: state.chatVisible ? 0 : state.unread + 1,
  })),
  setChatVisible: (chatVisible) => set((state) => ({ chatVisible, unread: chatVisible ? 0 : state.unread })),
  setError: (error) => set({ error }),
  setConnection: (connection) => set({ connection }),
  setPendingAction: (pendingAction) => set({ pendingAction }),
  reset: () => set({
    room: null, game: null, events: [], cards: [], flashTrades: [], rollKey: 0, messages: [], unread: 0,
    chatVisible: false, error: '', connection: 'disconnected', pendingAction: null,
  }),
}));
