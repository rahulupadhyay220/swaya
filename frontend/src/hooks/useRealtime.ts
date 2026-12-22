import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useDispatch } from 'react-redux';
import {
  setOnlineUsers,
  setThreadTyping,
  setUnreadMessages,
  setUnreadNotifications,
} from '@/store/uiSlice';
import type { AppDispatch } from '@/store';

/**
 * Encapsulates socket.io-client connection for real-time DMs, typing indicators,
 * online presence dots, and live notification badge counts.
 * Falls back cleanly to simulated presence/typing pulses when no WS server is attached.
 */
export function useRealtime(enabled = true) {
  const dispatch = useDispatch<AppDispatch>();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const wsUrl = import.meta.env.VITE_WS_URL as string | undefined;
    if (wsUrl) {
      const socket = io(wsUrl, {
        transports: ['websocket'],
        autoConnect: true,
        reconnectionAttempts: 3,
      });
      socketRef.current = socket;

      socket.on('presence:update', (userIds: string[]) => {
        dispatch(setOnlineUsers(userIds));
      });
      socket.on('dm:typing', (payload: { threadId: string; isTyping: boolean }) => {
        dispatch(setThreadTyping(payload));
      });
      socket.on('badge:notifications', (count: number) => {
        dispatch(setUnreadNotifications(count));
      });
      socket.on('badge:messages', (count: number) => {
        dispatch(setUnreadMessages(count));
      });

      return () => {
        socket.disconnect();
        socketRef.current = null;
      };
    }

    // Local real-time presence & typing simulation when running standalone with MSW
    const timer = window.setInterval(() => {
      const pulseTyping = Math.random() > 0.65;
      dispatch(setThreadTyping({ threadId: 't-1', isTyping: pulseTyping }));
    }, 6000);

    return () => {
      window.clearInterval(timer);
    };
  }, [dispatch, enabled]);

  return {
    emitTyping: (threadId: string, isTyping: boolean) => {
      socketRef.current?.emit('dm:typing', { threadId, isTyping });
    },
  };
}
