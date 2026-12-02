import { DISCONNECT_GRACE_MS } from '@monopoly/shared';

// Who is connected to which room (seated players only). A player who loses the connection is
// NOT treated as gone at once (page refresh, short network drop): the countdown starts and only
// when graceMs pass without any connection does onOffline fire. While the countdown runs
// everyone can see it (offline(roomId) -> { userId: deadline }); coming back in time cancels it.
//   onDisconnect(room, user, deadline)  the last connection of a player dropped
//   onReconnect(room, user)             they came back before the deadline
//   onOffline(room, user)               the deadline passed
export function createPresence({ graceMs = DISCONNECT_GRACE_MS, onDisconnect, onReconnect, onOffline }) {
  const sockets = new Map(); // "room:user" -> { roomId, userId, ids: Set of socket ids }
  const pending = new Map(); // "room:user" -> { roomId, userId, deadline, timer }
  const keyOf = (roomId, userId) => `${roomId}:${userId}`;

  function cancel(key) {
    const entry = pending.get(key);
    if (!entry) return null;
    clearTimeout(entry.timer);
    pending.delete(key);
    return entry;
  }

  return {
    connect(roomId, userId, socketId) {
      const key = keyOf(roomId, userId);
      const wasCounting = cancel(key);
      if (!sockets.has(key)) sockets.set(key, { roomId, userId, ids: new Set() });
      sockets.get(key).ids.add(socketId);
      if (wasCounting) onReconnect?.(roomId, userId);
    },

    disconnect(roomId, userId, socketId) {
      const key = keyOf(roomId, userId);
      const entry = sockets.get(key);
      if (!entry) return;
      entry.ids.delete(socketId);
      if (entry.ids.size > 0) return; // still connected from another tab
      sockets.delete(key);
      cancel(key);
      const deadline = Date.now() + graceMs;
      const timer = setTimeout(() => {
        pending.delete(key);
        onOffline?.(roomId, userId);
      }, graceMs);
      timer.unref?.();
      pending.set(key, { roomId, userId, deadline, timer });
      onDisconnect?.(roomId, userId, deadline);
    },

    // the player was removed from the room (left / kicked): forget everything about them
    forget(roomId, userId) {
      const key = keyOf(roomId, userId);
      cancel(key);
      sockets.delete(key);
    },

    // players of the room whose countdown is running: { userId: deadline (ms) }
    offline(roomId) {
      const result = {};
      for (const entry of pending.values()) if (entry.roomId === roomId) result[entry.userId] = entry.deadline;
      return result;
    },

    // every connection currently counted as "in the room" (to compare with the live sockets)
    tracked() {
      return [...sockets.values()].flatMap(({ roomId, userId, ids }) => [...ids].map((socketId) => ({ roomId, userId, socketId })));
    },

    isOnline: (roomId, userId) => sockets.has(keyOf(roomId, userId)),
  };
}
