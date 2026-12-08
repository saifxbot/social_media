'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useSession } from 'next-auth/react';

let sharedSocket: Socket | null = null;
let connectedUserId: string | null = null;

export function useWebSocket() {
  const [socket, setSocket] = useState<Socket | null>(() => sharedSocket);
  const [isConnected, setIsConnected] = useState(() => sharedSocket?.connected ?? false);
  const { data: session } = useSession();

  useEffect(() => {
    if (!session?.user?.id) {
      if (sharedSocket) {
        sharedSocket.disconnect();
        sharedSocket = null;
        connectedUserId = null;
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    // If user changed, recreate socket for new session
    if (sharedSocket && connectedUserId && connectedUserId !== session.user.id) {
      sharedSocket.disconnect();
      sharedSocket = null;
    }
    connectedUserId = session.user.id;

    // Initialize singleton socket connection if not already connected
    if (!sharedSocket) {
      // Warm up / bootstrap the Next.js socket server endpoint
      fetch('/api/socket').catch((err) => {
        console.warn('Failed to bootstrap socket server:', err);
      });

      sharedSocket = io({
        path: '/socket.io',
        withCredentials: true,
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: 5,
      });

      sharedSocket.on('connect', () => {
        console.log('WebSocket connected:', sharedSocket?.id);
        setIsConnected(true);
      });

      sharedSocket.on('connect_error', (error) => {
        console.error('WebSocket connect_error:', error);
        setIsConnected(false);
      });

      sharedSocket.on('disconnect', (reason) => {
        console.log('WebSocket disconnected:', reason);
        setIsConnected(false);
      });

      sharedSocket.on('error', (error: any) => {
        console.error('WebSocket error:', error);
      });
    }

    setSocket(sharedSocket);
    setIsConnected(sharedSocket.connected);

    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);

    sharedSocket.on('connect', onConnect);
    sharedSocket.on('disconnect', onDisconnect);

    return () => {
      sharedSocket?.off('connect', onConnect);
      sharedSocket?.off('disconnect', onDisconnect);
    };
  }, [session?.user?.id]);

  const emit = useCallback(
    (event: string, data?: any) => {
      if (socket) {
        socket.emit(event, data);
      }
    },
    [socket],
  );

  const on = useCallback(
    (event: string, handler: (data: any) => void) => {
      if (socket) {
        socket.on(event, handler);
        return () => {
          socket.off(event, handler);
        };
      }
      return () => {};
    },
    [socket],
  );

  const joinConversation = useCallback(
    (conversationId: string) => {
      emit('conversation:join', conversationId);
    },
    [emit],
  );

  const leaveConversation = useCallback(
    (conversationId: string) => {
      emit('conversation:leave', conversationId);
    },
    [emit],
  );

  const sendMessage = useCallback(
    (conversationId: string, content: string, imageFileName?: string) => {
      emit('message:send', { conversationId, content, imageFileName });
    },
    [emit],
  );

  const markAsRead = useCallback(
    (messageId: string, conversationId: string) => {
      emit('message:read', { messageId, conversationId });
    },
    [emit],
  );

  const startTyping = useCallback(
    (conversationId: string) => {
      emit('typing:start', conversationId);
    },
    [emit],
  );

  const stopTyping = useCallback(
    (conversationId: string) => {
      emit('typing:stop', conversationId);
    },
    [emit],
  );

  const joinLiveRoom = useCallback(
    (postId: number) => {
      emit('live:join', { postId });
    },
    [emit],
  );

  const leaveLiveRoom = useCallback(
    (postId: number) => {
      emit('live:leave', { postId });
    },
    [emit],
  );

  const sendLiveComment = useCallback(
    (postId: number, content: string) => {
      emit('live:comment', { postId, content });
    },
    [emit],
  );

  const sendLiveLike = useCallback(
    (postId: number) => {
      emit('live:like', { postId });
    },
    [emit],
  );

  return {
    socket,
    emit,
    on,
    joinConversation,
    leaveConversation,
    sendMessage,
    markAsRead,
    startTyping,
    stopTyping,
    joinLiveRoom,
    leaveLiveRoom,
    sendLiveComment,
    sendLiveLike,
    isConnected,
  };
}
