'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useMessaging, Conversation } from '@/contexts/MessagingContext';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';
import { useSession } from 'next-auth/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Phone, Video, Info, MessageCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface ChatWindowProps {
  conversation?: Conversation;
  /** Hide the built-in header (used when a parent renders its own, e.g. the docked messaging bubble). */
  hideHeader?: boolean;
}

const GROUP_THRESHOLD_MS = 5 * 60 * 1000;

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

export function ChatWindow({ conversation, hideHeader = false }: ChatWindowProps) {
  const t = useTranslations('messages');
  const tVideos = useTranslations('videos');
  const { currentMessages, isLoadingMessages, currentConversationId, typingUsers } = useMessaging();
  const { data: session } = useSession();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages, typingUsers]);

  const otherParticipant = conversation?.otherParticipant;
  const displayName = otherParticipant?.name || otherParticipant?.username || t('unknownUser');

  const enrichedMessages = useMemo(() => {
    return currentMessages.map((message, index) => {
      const prev = currentMessages[index - 1];
      const next = currentMessages[index + 1];
      const sameSenderAsPrev = prev?.sender.id === message.sender.id;
      const sameSenderAsNext = next?.sender.id === message.sender.id;
      const closeToPrev = prev
        ? new Date(message.createdAt).getTime() - new Date(prev.createdAt).getTime() < GROUP_THRESHOLD_MS
        : false;
      const closeToNext = next
        ? new Date(next.createdAt).getTime() - new Date(message.createdAt).getTime() < GROUP_THRESHOLD_MS
        : false;
      return {
        message,
        isFirstInGroup: !(sameSenderAsPrev && closeToPrev),
        isLastInGroup: !(sameSenderAsNext && closeToNext),
        isLastMessageOverall: index === currentMessages.length - 1,
      };
    });
  }, [currentMessages]);

  if (!currentConversationId) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 bg-white dark:bg-card">
        <MessageCircle className="h-10 w-10 text-gray-300 dark:text-gray-700" />
        <div className="text-sm text-gray-500">{t('selectToStart')}</div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      {!hideHeader && otherParticipant && (
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-border/50">
          <div className="flex items-center gap-3">
            <Avatar className="h-9 w-9 border border-gray-100 dark:border-gray-800">
              <AvatarImage src={otherParticipant.image || ''} />
              <AvatarFallback className="border border-blue-100 bg-white text-xs font-semibold text-blue-600">
                {getInitials(displayName)}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100">{displayName}</div>
              <div className="text-xs text-gray-500">@{otherParticipant.username || tVideos('unknown')}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title={t('voiceCall')}
              className="rounded-full p-2 text-blue-500 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
              <Phone className="h-5 w-5" />
            </button>
            <button
              type="button"
              title={t('videoCall')}
              className="rounded-full p-2 text-blue-500 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
              <Video className="h-5 w-5" />
            </button>
            <button
              type="button"
              title={t('conversationInfo')}
              className="rounded-full p-2 text-blue-500 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
              <Info className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {isLoadingMessages ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-sm text-gray-500">{t('loadingMessages')}</div>
          </div>
        ) : currentMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            {otherParticipant && (
              <Avatar className="h-16 w-16 border border-gray-100 dark:border-gray-800">
                <AvatarImage src={otherParticipant.image || ''} />
                <AvatarFallback className="border border-blue-100 bg-white text-lg font-semibold text-blue-600">
                  {getInitials(displayName)}
                </AvatarFallback>
              </Avatar>
            )}
            <div>
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100">{displayName}</div>
              <div className="text-xs text-gray-500">{t('sayHello')}</div>
            </div>
          </div>
        ) : (
          <>
            {enrichedMessages.map(({ message, isFirstInGroup, isLastInGroup, isLastMessageOverall }) => (
              <MessageBubble
                key={message.id}
                message={message}
                otherParticipant={otherParticipant}
                isFirstInGroup={isFirstInGroup}
                isLastInGroup={isLastInGroup}
                isLastMessageOverall={isLastMessageOverall}
              />
            ))}

            {otherParticipant && typingUsers.has(otherParticipant.id) && (
              <div className="mb-3 mt-1 flex items-end gap-2">
                <Avatar className="h-6 w-6 border border-gray-100 dark:border-gray-800">
                  <AvatarImage src={otherParticipant?.image || ''} />
                  <AvatarFallback className="border border-blue-100 bg-white text-[10px] font-semibold text-blue-600">
                    {getInitials(displayName)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex items-center gap-1 rounded-full bg-gray-100 px-4 py-3 dark:bg-gray-800">
                  <div className="h-2 w-2 animate-bounce rounded-full bg-gray-400" />
                  <div className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:0.1s]" />
                  <div className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:0.2s]" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input */}
      <div className="flex-shrink-0 w-full">
        {conversation?.isBlocked ? (
          <div className="border-t border-gray-100 px-4 py-3 text-center text-sm text-gray-500 dark:border-border/50">
            {t('messagingUnavailable')}
          </div>
        ) : (
          <MessageInput />
        )}
      </div>
    </div>
  );
}
