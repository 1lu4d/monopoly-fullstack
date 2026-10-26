import { useEffect } from 'react';
import { C2S, S2C } from '@monopoly/shared';
import { getSocket, emit } from '../../lib/socket.js';
import { useGameStore } from './gameStore.js';

export function useGameSocket(roomId) {
  const { setRoom, setGame, reset } = useGameStore();

  useEffect(() => {
    const socket = getSocket();
    const join = () => emit(C2S.ROOM_JOIN, { roomId }).catch(console.error); // also re-joins on reconnect
    socket.on('connect', join);
    socket.on(S2C.ROOM_STATE, setRoom);
    socket.on(S2C.GAME_STATE, setGame);
    socket.connect();
    return () => {
      socket.off('connect', join);
      socket.off(S2C.ROOM_STATE, setRoom);
      socket.off(S2C.GAME_STATE, setGame);
      socket.disconnect();
      reset();
    };
  }, [roomId]);

  // The client sends intents only; the server decides what is legal.
  const sendAction = (type, payload) => emit(C2S.GAME_ACTION, { type, payload }).catch(console.error);
  return { sendAction };
}
