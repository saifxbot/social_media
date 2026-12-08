'use client';

import React, { useState, useEffect } from 'react';
import { MessagingProvider, useMessaging, Conversation } from '@/contexts/MessagingContext';
import { ConversationList } from '@/components/ConversationList';
import { ChatWindow } from '@/components/ChatWindow';
import { useSession } from 'next-auth/react';
import { redirect, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

function MessagingContent() {
  const tPages = useTranslations('pages');
  const { conversations, currentConversationId, selectConversation } = useMessaging();
  const [selectedConversation, setSelectedConversation] = useState<Conversation | undefined>();
  const searchParams = useSearchParams();
  const conversationId = searchParams.get('conversationId');

  useEffect(() => {
    const selected = conversations.find((c) => c.id === currentConversationId);
    setSelectedConversation(selected);
  }, [currentConversationId, conversations]);

  useEffect(() => {
    if (!currentConversationId && conversations.length > 0) {
      const targetConversationId = conversationId ?? conversations[0]?.id;
      if (targetConversationId) {
        selectConversation(targetConversationId);
      }
    }
  }, [conversationId, conversations, currentConversationId, selectConversation]);

  return (
    <div className="flex h-screen gap-0">
      {/* Conversations sidebar */}
      <div className="w-80 border-r border-border bg-card">
        <div className="border-b border-border px-4 py-4">
          <h2 className="text-xl font-bold text-foreground">{tPages('messages')}</h2>
        </div>
        <ConversationList onSelectConversation={setSelectedConversation} />
      </div>

      {/* Chat window */}
      <div className="flex-1">
        <ChatWindow conversation={selectedConversation} />
      </div>
    </div>
  );
}

export default function MessagingPage() {
  return (
    <MessagingProvider>
      <MessagingContent />
    </MessagingProvider>
  );
}
