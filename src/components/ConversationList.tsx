'use client';

import React from 'react';
import { useMessaging, Conversation } from '@/contexts/MessagingContext';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { isMessageVideoUrl, chatVideoPosterUrl } from '@/lib/messaging/mediaUrl';

interface ConversationListProps {
  onSelectConversation?: (conversation: Conversation) => void;
}

export function ConversationList({ onSelectConversation }: ConversationListProps) {
  const t = useTranslations('messages');
  const tMarketplace = useTranslations('marketplace');
  const tVideos = useTranslations('videos');
  const { conversations, currentConversationId, selectConversation, isLoadingConversations } = useMessaging();
  const { data: session } = useSession();

  if (isLoadingConversations) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-muted-foreground">{t('loadingConversations')}</div>
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-muted-foreground">{t('noConversationsYet')}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col overflow-y-auto">
      {conversations.map((conversation) => (
        <button
          key={conversation.id}
          onClick={() => {
            selectConversation(conversation.id);
            onSelectConversation?.(conversation);
          }}
          className={`border-b border-border p-4 text-left transition-colors hover:bg-accent/60 ${
            currentConversationId === conversation.id ? 'bg-primary/10' : ''
          }`}>
          <div className="flex items-center justify-between">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-foreground">
                {conversation.otherParticipant.name || conversation.otherParticipant.username || tVideos('unknown')}
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                {conversation.lastMessage?.imageUrl &&
                  isMessageVideoUrl(conversation.lastMessage.imageUrl) &&
                  chatVideoPosterUrl(conversation.lastMessage.imageUrl) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={chatVideoPosterUrl(conversation.lastMessage.imageUrl)!}
                      alt=""
                      className="h-8 w-8 flex-shrink-0 rounded object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                <div className="line-clamp-2 text-sm text-muted-foreground">
                  {conversation.lastMessage?.content ||
                    (conversation.lastMessage?.imageUrl
                      ? isMessageVideoUrl(conversation.lastMessage.imageUrl)
                        ? t('videoMessage')
                        : t('photoMessage')
                      : tMarketplace('noMessagesYet'))}
                </div>
              </div>
            </div>
            {conversation.unreadCount > 0 && (
              <div className="ml-2 flex h-6 w-6 items-center justify-center rounded-full bg-blue-500 text-xs font-bold text-white">
                {conversation.unreadCount}
              </div>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}
