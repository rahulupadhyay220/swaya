import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useDispatch, useSelector } from 'react-redux';
import {
  setOnlineUsers,
  setThreadTyping,
  setUnreadMessages,
  setUnreadNotifications,
} from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

/**
 * Encapsulates socket.io-client connection for real-time DMs, typing indicators,
 * online presence dots, and live notification badge counts.
 * Connects to the backend /socket.io proxy unless VITE_USE_MOCKS === 'true'.
 */
let sharedSocket: Socket | null = null;

export function getRealtimeSocket(): Socket | null {
  return sharedSocket;
}

export function useRealtime(enabled = true) {
  const dispatch = useDispatch<AppDispatch>();
  const currentUserId = useSelector((s: RootState) => s.ui.currentUser?.id);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!enabled) return;

    if (import.meta.env.VITE_USE_MOCKS !== 'true') {
      const token = localStorage.getItem('swaya_access_token');
      if (!currentUserId || !token) return;

      const wsUrl = (import.meta.env.VITE_WS_URL as string | undefined) || window.location.origin;
      const socket = io(wsUrl, {
        path: '/socket.io',
        auth: { token },
        transports: ['websocket', 'polling'],
        autoConnect: true,
        reconnectionAttempts: 5,
      });
      socketRef.current = socket;
      sharedSocket = socket;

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
        if (sharedSocket === socket) sharedSocket = null;
      };
    }

    const timer = window.setInterval(() => {
      const pulseTyping = Math.random() > 0.65;
      dispatch(setThreadTyping({ threadId: 't-1', isTyping: pulseTyping }));
    }, 6000);

    return () => {
      window.clearInterval(timer);
    };
  }, [dispatch, enabled, currentUserId]);

  return {
    emitTyping: (threadId: string, isTyping: boolean) => {
      socketRef.current?.emit('dm:typing', { threadId, isTyping });
    },
  };
}
