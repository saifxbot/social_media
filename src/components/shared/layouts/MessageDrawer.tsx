'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { usePreventScroll } from 'react-aria';
import { formatDistanceToNowStrict } from 'date-fns';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';

export interface ConversationPreview {
  id: string;
  otherParticipant: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
  lastMessage: {
    content: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  lastMessageAt: string;
}

interface MessageDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: ConversationPreview[];
  isLoading: boolean;
}

export function MessageDrawer({ isOpen, onClose, conversations, isLoading }: MessageDrawerProps) {
  const t = useTranslations('messages');
  const tPages = useTranslations('pages');
  const tCommon = useTranslations('common');
  const tMarketplace = useTranslations('marketplace');
  const tVideos = useTranslations('videos');
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'unread'>('all');
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  usePreventScroll({ isDisabled: !isOpen });

  const allConversations = conversations;
  const unreadConversations = useMemo(
    () => allConversations.filter((conversation) => conversation.unreadCount > 0),
    [allConversations],
  );
  const unreadCount = useMemo(
    () => allConversations.reduce((total, conversation) => total + conversation.unreadCount, 0),
    [allConversations],
  );
  const displayedConversations = activeTab === 'all' ? allConversations : unreadConversations;

  const handleConversationClick = (conversationId: string) => {
    onClose();
    router.push(`/messages/all?conversationId=${conversationId}`);
  };

  if (!mounted || !isOpen) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-xs" onClick={onClose} />

      <div className="fixed right-0 top-0 bottom-0 z-[9999] flex h-full w-[420px] max-w-full flex-col border-l border-border/80 bg-background shadow-2xl transition-transform duration-300 ease-in-out">
        <div className="flex h-full flex-col p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-foreground">{tPages('messages')}</h2>
              <p className="text-sm text-muted-foreground">
                {unreadCount > 0 ? t('unreadCount', { count: unreadCount }) : t('noUnreadMessages')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground">
              <X size={24} />
            </button>
          </div>

          <div className="mb-4 flex border-b border-border text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={cn(
                'border-b-2 px-4 py-2 transition-colors',
                activeTab === 'all'
                  ? 'border-primary font-semibold text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}>
              {tCommon('all')}{allConversations.length > 0 ? ` (${allConversations.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('unread')}
              className={cn(
                'border-b-2 px-4 py-2 transition-colors',
                activeTab === 'unread'
                  ? 'border-primary font-semibold text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}>
              {t('unread')}{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {isLoading ? (
              <div className="flex h-full items-center justify-center py-8 text-sm text-muted-foreground">
                {t('loadingMessagesEllipsis')}
              </div>
            ) : displayedConversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 rounded-2xl border border-border/60 p-8 text-center text-sm text-muted-foreground">
                <p className="font-medium text-foreground">
                  {activeTab === 'unread' ? t('noUnreadMessages') : t('noMessagesFound')}
                </p>
                <p>
                  {activeTab === 'unread' ? t('allCaughtUpHint') : t('tryOtherTab')}
                </p>
              </div>
            ) : (
              displayedConversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => handleConversationClick(conversation.id)}
                  className="flex w-full items-start gap-4 rounded-2xl border border-border/60 bg-card p-4 text-left transition hover:border-primary/80 hover:bg-accent/70">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {conversation.otherParticipant.name || conversation.otherParticipant.username || tVideos('unknown')}
                      </p>
                      {conversation.unreadCount > 0 && (
                        <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-2 text-[11px] font-semibold text-primary-foreground">
                          {conversation.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                      {conversation.lastMessage?.content || tMarketplace('noMessagesYet')}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {conversation.lastMessage
                        ? t('timeAgo', {
                            time: formatDistanceToNowStrict(new Date(conversation.lastMessage.createdAt)),
                          })
                        : t('noRecentActivity')}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="mt-auto border-t border-border pt-4 text-center">
            <button
              type="button"
              onClick={() => {
                onClose();
                router.push('/messages/all');
              }}
              className="text-sm font-semibold text-primary hover:underline">
              {t('viewAllMessages')}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
