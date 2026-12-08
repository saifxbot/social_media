'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';

export interface User {
  id: string;
  name: string | null;
  image: string | null;
  username: string | null;
}

export interface Message {
  id: string;
  conversationId: string;
  sender: User;
  content: string | null;
  imageUrl?: string | null;
  createdAt: string;
  isRead: boolean;
  readAt: string | null;
}

export interface Conversation {
  id: string;
  otherParticipant: User;
  lastMessage: Message | null;
  unreadCount: number;
  lastMessageAt: string;
  createdAt: string;
  isBlocked: boolean;
  isArchived: boolean;
}

interface MessagingContextType {
  conversations: Conversation[];
  currentConversationId: string | null;
  currentMessages: Message[];
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isSendingMessage: boolean;
  selectConversation: (conversationId: string) => void;
  sendMessage: (content: string, imageFileName?: string) => Promise<void>;
  uploadMessageImage: (
    file: File,
    options?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
  ) => Promise<string>;
  markAsRead: (messageId: string) => Promise<void>;
  archiveConversation: (conversationId: string) => Promise<void>;
  unarchiveConversation: (conversationId: string) => Promise<void>;
  createConversation: (participantId: string) => Promise<Conversation>;
  refetchConversations: () => void;
  typingUsers: Set<string>;
  startTyping: (conversationId: string) => void;
  stopTyping: (conversationId: string) => void;
}

const MessagingContext = createContext<MessagingContextType | undefined>(undefined);

export function MessagingProvider({ children }: { children: React.ReactNode }) {
  const websocket = useWebSocket();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const currentUserId = session?.user?.id;
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const currentConversationIdRef = useRef<string | null>(null);
  const [currentMessages, setCurrentMessages] = useState<Message[]>([]);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());

  // Fetch conversations
  const {
    data: conversations = [],
    isLoading: isLoadingConversations,
    refetch: refetchConversations,
  } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const response = await fetch('/api/conversations');
      if (!response.ok) throw new Error('Failed to fetch conversations');
      const data: Conversation[] = await response.json();
      return data.filter((conversation) => !conversation.isBlocked);
    },
    // WebSocket events keep this list current while connected. Polling remains only as a
    // fallback for disconnected clients, avoiding a request on every protected page.
    refetchInterval: websocket.isConnected ? false : 60_000,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });

  // Fetch messages for current conversation
  const {
    data: messagesData,
    isLoading: isLoadingMessages,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ['messages', currentConversationId],
    queryFn: async () => {
      if (!currentConversationId) return null;
      const response = await fetch(`/api/conversations/${currentConversationId}/messages?page=1`);
      if (!response.ok) throw new Error('Failed to fetch messages');
      return response.json();
    },
    enabled: !!currentConversationId,
  });

  // Mutation to create conversation
  const createConversationMutation = useMutation({
    mutationFn: async (participantId: string) => {
      const response = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || 'Failed to create conversation');
      }
      return response.json();
    },
    onSuccess: () => {
      refetchConversations();
    },
  });

  // Mutation to send message
  const sendMessageMutation = useMutation({
    mutationFn: async ({ content, imageFileName }: { content: string; imageFileName?: string }) => {
      if (!currentConversationId) throw new Error('No conversation selected');
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: currentConversationId, content, imageFileName }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.details || errorData?.error || 'Failed to send message');
      }
      return response.json();
    },
    onSuccess: (newMessage) => {
      setCurrentMessages((prev) => {
        if (prev.some((m) => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
      refetchConversations();
    },
  });

  // Mutation to mark message as read
  const markAsReadMutation = useMutation({
    mutationFn: async (messageId: string) => {
      const response = await fetch(`/api/messages/${messageId}/read`, {
        method: 'PATCH',
      });
      if (!response.ok) throw new Error('Failed to mark as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  // Mutation to archive conversation
  const archiveConversationMutation = useMutation({
    mutationFn: async (conversationId: string) => {
      const response = await fetch(`/api/conversations/${conversationId}/archive`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'archive' }),
      });
      if (!response.ok) throw new Error('Failed to archive conversation');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  const unarchiveConversationMutation = useMutation({
    mutationFn: async (conversationId: string) => {
      const response = await fetch(`/api/conversations/${conversationId}/archive`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unarchive' }),
      });
      if (!response.ok) throw new Error('Failed to unarchive conversation');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  // Update current messages from query data
  useEffect(() => {
    if (messagesData?.messages) {
      setCurrentMessages(messagesData.messages);
    }
  }, [messagesData?.messages]);

  // Drop a selected thread if a block hides it from the inbox.
  useEffect(() => {
    if (!currentConversationId || isLoadingConversations) return;
    if (!conversations.some((conversation) => conversation.id === currentConversationId)) {
      setCurrentConversationId(null);
      setCurrentMessages([]);
    }
  }, [conversations, currentConversationId, isLoadingConversations]);

  // WebSocket event handlers
  useEffect(() => {
    if (!websocket.socket) return;

    const unsubscribeMessage = websocket.on('message:receive', (message: Message) => {
      if (message.conversationId === currentConversationId) {
        setCurrentMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
      }
      refetchConversations();
    });

    const unsubscribeRead = websocket.on('message:read', ({ messageId }: { messageId: string }) => {
      setCurrentMessages((prev) => prev.map((msg) => (msg.id === messageId ? { ...msg, isRead: true } : msg)));
    });

    const unsubscribeTypingStart = websocket.on('typing:start', ({ userId }: { userId: string }) => {
      if (!userId || userId === currentUserId) return;
      setTypingUsers((prev) => new Set([...prev, userId]));
    });

    const unsubscribeTypingStop = websocket.on('typing:stop', ({ userId }: { userId: string }) => {
      setTypingUsers((prev) => {
        const newSet = new Set(prev);
        newSet.delete(userId);
        return newSet;
      });
    });

    return () => {
      unsubscribeMessage();
      unsubscribeRead();
      unsubscribeTypingStart();
      unsubscribeTypingStop();
    };
  }, [websocket.socket, currentConversationId, currentUserId]);

  // Join/leave conversation rooms
  useEffect(() => {
    if (!currentConversationId || !websocket.isConnected) return;
    websocket.joinConversation(currentConversationId);

    return () => {
      websocket.leaveConversation(currentConversationId);
    };
  }, [currentConversationId, websocket.isConnected]);

  useEffect(() => {
    currentConversationIdRef.current = currentConversationId;
  }, [currentConversationId]);

  const selectConversation = useCallback((conversationId: string) => {
    // Re-selecting the open thread must not clear it: the messages query key would not
    // change, so nothing would refill the list.
    if (conversationId === currentConversationIdRef.current) return;
    currentConversationIdRef.current = conversationId;
    setCurrentConversationId(conversationId);
    setCurrentMessages([]);
    setTypingUsers(new Set());
  }, []);

  const sendMessage = useCallback(
    async (content: string, imageFileName?: string) => {
      if (!currentConversationId) throw new Error('No conversation selected');
      await sendMessageMutation.mutateAsync({ content, imageFileName });
    },
    [currentConversationId, sendMessageMutation],
  );

  const startTyping = useCallback(
    (conversationId: string) => {
      websocket.startTyping(conversationId);
    },
    [websocket],
  );

  const stopTyping = useCallback(
    (conversationId: string) => {
      websocket.stopTyping(conversationId);
    },
    [websocket],
  );

  const uploadMessageImage = useCallback(
    async (file: File, options?: { onProgress?: (percent: number) => void; signal?: AbortSignal }) => {
      if (!currentConversationId) throw new Error('No conversation selected');
      const formData = new FormData();
      formData.append('conversationId', currentConversationId);
      formData.append('image', file);

      return await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/messages/upload');

        xhr.upload.onprogress = (event) => {
          if (!event.lengthComputable) return;
          options?.onProgress?.(Math.round((event.loaded / event.total) * 100));
        };

        xhr.onload = () => {
          let payload: { imageFileName?: string; error?: string } | null = null;
          try {
            payload = JSON.parse(xhr.responseText);
          } catch {
            payload = null;
          }
          if (xhr.status >= 200 && xhr.status < 300 && payload?.imageFileName) {
            options?.onProgress?.(100);
            resolve(payload.imageFileName);
            return;
          }
          reject(new Error(payload?.error || 'Failed to upload image'));
        };

        xhr.onerror = () => reject(new Error('Failed to upload image'));
        xhr.onabort = () => reject(new Error('Upload cancelled'));

        if (options?.signal) {
          if (options.signal.aborted) {
            xhr.abort();
            return;
          }
          options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
        }

        xhr.send(formData);
      });
    },
    [currentConversationId],
  );

  const markAsRead = useCallback(
    async (messageId: string) => {
      await markAsReadMutation.mutateAsync(messageId);
      // Try to emit websocket event but we might not have currentConversationId
      // if called from the conversation list
      if (currentConversationId) {
        websocket.markAsRead(messageId, currentConversationId);
      }
    },
    [currentConversationId, websocket, markAsReadMutation],
  );

  const archiveConversation = useCallback(
    async (conversationId: string) => {
      await archiveConversationMutation.mutateAsync(conversationId);
      if (currentConversationId === conversationId) {
        setCurrentConversationId(null);
        setCurrentMessages([]);
      }
    },
    [archiveConversationMutation, currentConversationId],
  );

  const unarchiveConversation = useCallback(
    async (conversationId: string) => {
      await unarchiveConversationMutation.mutateAsync(conversationId);
    },
    [unarchiveConversationMutation],
  );

  const createConversation = useCallback(
    async (participantId: string) => {
      const conversation = await createConversationMutation.mutateAsync(participantId);
      selectConversation(conversation.id);
      return conversation;
    },
    [createConversationMutation, selectConversation],
  );

  return (
    <MessagingContext.Provider
      value={{
        conversations,
        currentConversationId,
        currentMessages,
        isLoadingConversations,
        isLoadingMessages,
        isSendingMessage: sendMessageMutation.isPending,
        selectConversation,
        sendMessage,
        uploadMessageImage,
        markAsRead,
        archiveConversation,
        unarchiveConversation,
        createConversation,
        refetchConversations,
        typingUsers,
        startTyping,
        stopTyping,
      }}>
      {children}
    </MessagingContext.Provider>
  );
}

export function useMessaging() {
  const context = useContext(MessagingContext);
  if (!context) {
    throw new Error('useMessaging must be used within MessagingProvider');
  }
  return context;
}

export function useOptionalMessaging() {
  return useContext(MessagingContext);
}
