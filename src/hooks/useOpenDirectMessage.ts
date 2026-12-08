'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useOptionalMessaging } from '@/contexts/MessagingContext';
import { useMessagingTray } from '@/components/shared/layouts/MessagingWidget';

/**
 * Opens a 1:1 chat with another user.
 * On desktop this uses the floating chat window; on mobile it goes to the full messages page.
 */
export function useOpenDirectMessage() {
  const router = useRouter();
  const messaging = useOptionalMessaging();
  const { setOpen } = useMessagingTray();

  return useCallback(
    async (userId: string) => {
      const canUseDock = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches && messaging;

      if (canUseDock) {
        setOpen(true);
        const existing = messaging.conversations.find((conversation) => conversation.otherParticipant.id === userId);
        if (existing) {
          messaging.selectConversation(existing.id);
        } else {
          await messaging.createConversation(userId);
        }
        return;
      }

      router.push(`/messages/all?participantId=${userId}`);
    },
    [messaging, router, setOpen],
  );
}
