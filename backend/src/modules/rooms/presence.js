// Who is connected to which room. A player who loses the connection is NOT treated as gone
// at once (page refresh, short network drop): only after `graceMs` without any connection
// does onOffline fire; if they come back first, nothing happens. onOnline fires only when
// they come back after onOffline had fired.
export function createPresence({ graceMs = 15_000, onOffline, onOnline }) {
  const sockets = new Map(); // "room:user" -> Set of socket ids
  const timers = new Map(); // "room:user" -> pending timeout
  const offline = new Set(); // "room:user" announced as offline
  const keyOf = (roomId, userId) => `${roomId}:${userId}`;

  function clearTimer(key) {
    clearTimeout(timers.get(key));
    timers.delete(key);
  }

  return {
    connect(roomId, userId, socketId) {
      const key = keyOf(roomId, userId);
      clearTimer(key);
      if (!sockets.has(key)) sockets.set(key, new Set());
      sockets.get(key).add(socketId);
      if (offline.delete(key)) onOnline?.(roomId, userId);
    },

    disconnect(roomId, userId, socketId) {
      const key = keyOf(roomId, userId);
      const set = sockets.get(key);
      if (!set) return;
      set.delete(socketId);
      if (set.size > 0) return; // still connected from another tab
      sockets.delete(key);
      clearTimer(key);
      const timer = setTimeout(() => {
        timers.delete(key);
        offline.add(key);
        onOffline?.(roomId, userId);
      }, graceMs);
      timer.unref?.();
      timers.set(key, timer);
    },

    // the player was removed from the room (left / kicked): forget everything about them
    forget(roomId, userId) {
      const key = keyOf(roomId, userId);
      clearTimer(key);
      sockets.delete(key);
      offline.delete(key);
    },

    isOnline: (roomId, userId) => sockets.has(keyOf(roomId, userId)),
  };
}
