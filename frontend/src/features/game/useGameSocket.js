import { useEffect } from "react";
import { C2S, S2C } from "@monopoly/shared";
import { getSocket, emit } from "../../lib/socket.js";
import { useGameStore } from "./gameStore.js";
import { getUserMessage } from "../../lib/userMessage.js";

export function useGameSocket(roomId) {
  const setRoom = useGameStore((state) => state.setRoom);
  const setGame = useGameStore((state) => state.setGame);
  const addEvents = useGameStore((state) => state.addEvents);
  const setError = useGameStore((state) => state.setError);
  const setConnection = useGameStore((state) => state.setConnection);
  const setPendingAction = useGameStore((state) => state.setPendingAction);
  const reset = useGameStore((state) => state.reset);

  useEffect(() => {
    const socket = getSocket();
    setRoom(null);
    setGame(null);
    setError("");
    setConnection("connecting");
    const join = async () => {
      setConnection("connected");
      try {
        const room = await emit(C2S.ROOM_JOIN, { roomId });
        if (room) setRoom(room);
      } catch (error) {
        setError(getUserMessage(error));
      }
    };
    const onDisconnect = () => setConnection("disconnected");
    const onConnectError = (error) => {
      setConnection("disconnected");
      setError(
        getUserMessage({
          code:
            error.message === "UNAUTHORIZED" ? "UNAUTHORIZED" : "NETWORK_ERROR",
        }),
      );
    };
    socket.on("connect", join);
    socket.on(S2C.ROOM_STATE, setRoom);
    socket.on(S2C.GAME_STATE, setGame);
    socket.on(S2C.GAME_EVENTS, addEvents);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.connect();
    return () => {
      socket.off("connect", join);
      socket.off(S2C.ROOM_STATE, setRoom);
      socket.off(S2C.GAME_STATE, setGame);
      socket.off(S2C.GAME_EVENTS, addEvents);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.disconnect();
      reset();
    };
  }, [roomId, setRoom, setGame, addEvents, setError, setConnection, reset]);

  // The client sends intents only; the server decides what is legal.
  const sendAction = async (type, payload) => {
    if (useGameStore.getState().pendingAction) return;
    setPendingAction(type);
    setError("");
    try {
      await emit(C2S.GAME_ACTION, { type, payload });
    } catch (error) {
      setError(getUserMessage(error));
    } finally {
      setPendingAction(null);
    }
  };
  return { sendAction };
}
