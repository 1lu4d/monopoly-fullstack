import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { C2S, S2C } from '@monopoly/shared';
import { getSocket, emit } from '../../lib/socket.js';
import { useGameStore } from './gameStore.js';
import { getUserMessage } from '../../lib/userMessage.js';

export function useGameSocket(roomId) {
  const navigate = useNavigate();
  const setRoom = useGameStore((state) => state.setRoom);
  const setGame = useGameStore((state) => state.setGame);
  const addEvents = useGameStore((state) => state.addEvents);
  const setChatHistory = useGameStore((state) => state.setChatHistory);
  const addChatMessage = useGameStore((state) => state.addChatMessage);
  const setError = useGameStore((state) => state.setError);
  const setConnection = useGameStore((state) => state.setConnection);
  const setPendingAction = useGameStore((state) => state.setPendingAction);
  const reset = useGameStore((state) => state.reset);

  useEffect(() => {
    const socket = getSocket();
    setRoom(null);
    setGame(null);
    setError('');
    setConnection('connecting');
    const join = async () => {
      setConnection('connected');
      try {
        const room = await emit(C2S.ROOM_JOIN, { roomId });
        if (room) setRoom(room);
      } catch (error) {
        setError(getUserMessage(error));
      }
    };
    const onDisconnect = () => setConnection('disconnected');
    const onConnectError = (error) => {
      setConnection('disconnected');
      setError(getUserMessage({ code: error.message === 'UNAUTHORIZED' ? 'UNAUTHORIZED' : 'NETWORK_ERROR' }));
    };
    const onKicked = () => navigate('/', { replace: true, state: { notice: 'KICKED' } });
    // Leaving the page (closing the tab, typing another address, going back): say goodbye to the
    // server at once instead of waiting for the browser or the network to cut the connection.
    // A page restored from the back/forward cache has no connection any more: reconnect
    // (the 'connect' handler joins the room again).
    const onPageHide = () => socket.disconnect();
    const onPageShow = (event) => { if (event.persisted) socket.connect(); };
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    socket.on('connect', join);
    socket.on(S2C.ROOM_STATE, setRoom);
    socket.on(S2C.ROOM_KICKED, onKicked);
    socket.on(S2C.CHAT_HISTORY, setChatHistory);
    socket.on(S2C.CHAT_MESSAGE, addChatMessage);
    socket.on(S2C.GAME_STATE, setGame);
    socket.on(S2C.GAME_EVENTS, addEvents);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.connect();
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      socket.off('connect', join);
      socket.off(S2C.ROOM_STATE, setRoom);
      socket.off(S2C.ROOM_KICKED, onKicked);
      socket.off(S2C.CHAT_HISTORY, setChatHistory);
      socket.off(S2C.CHAT_MESSAGE, addChatMessage);
      socket.off(S2C.GAME_STATE, setGame);
      socket.off(S2C.GAME_EVENTS, addEvents);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.disconnect();
      reset();
    };
  }, [roomId, navigate, setRoom, setGame, addEvents, setChatHistory, addChatMessage, setError, setConnection, reset]);

  // The client sends intents only; the server decides what is legal.
  const sendAction = async (type, payload) => {
    if (useGameStore.getState().pendingAction) return false;
    setPendingAction(type);
    setError('');
    try {
      await emit(C2S.GAME_ACTION, { type, payload });
      return true;
    } catch (error) {
      setError(getUserMessage(error));
      return false;
    } finally {
      setPendingAction(null);
    }
  };

  // Returns an error message to show next to the input, or '' when the message was sent.
  const sendChat = async (message) => {
    try {
      await emit(C2S.CHAT_SEND, { text: message });
      return '';
    } catch (error) {
      return getUserMessage(error);
    }
  };

  // Room settings (host only; the server checks): a patch with one or several keys.
  const updateSettings = async (patch) => {
    setError('');
    try {
      await emit(C2S.ROOM_SETTINGS, patch);
      return true;
    } catch (error) {
      setError(getUserMessage(error));
      return false;
    }
  };

  const kickPlayer = async (userId) => {
    setError('');
    try {
      await emit(C2S.ROOM_KICK, { userId });
    } catch (error) {
      setError(getUserMessage(error));
    }
  };

  // A spectator sits down at a free seat (in a running game: as a new player).
  const takeSeat = async () => {
    setError('');
    try {
      await emit(C2S.ROOM_TAKE_SEAT);
      return true;
    } catch (error) {
      setError(getUserMessage(error));
      return false;
    }
  };

  const leaveRoom = async () => {
    try {
      await emit(C2S.ROOM_LEAVE);
    } catch { /* leaving anyway */ }
    navigate('/');
  };

  return { sendAction, sendChat, updateSettings, kickPlayer, takeSeat, leaveRoom };
}
