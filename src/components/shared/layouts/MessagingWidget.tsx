'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import Link from 'next/link';
import { ChevronDown, ChevronUp, Edit, Maximize2, Search, X } from 'lucide-react';
import { MessagingProvider, useMessaging, Conversation } from '@/contexts/MessagingContext';
import { ChatWindow } from '@/components/ChatWindow';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';
import { useLocale, useTranslations } from 'next-intl';
import { isRtlLocale } from '@/i18n/config';
import { useToast } from '@/hooks/useToast';
import { isMessageVideoUrl, chatVideoPosterUrl } from '@/lib/messaging/mediaUrl';

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

/* -------------------------------------------------------------------------- */
/*  Tray context — lets the top-bar message button expand/collapse the dock    */
/* -------------------------------------------------------------------------- */

interface MessagingTrayContextValue {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const MessagingTrayContext = createContext<MessagingTrayContextValue>({
  open: false,
  setOpen: () => {},
});

export const useMessagingTray = () => useContext(MessagingTrayContext);

/**
 * Provides the messaging tray state and renders the persistent, LinkedIn-style
 * messaging dock at the bottom-right of every screen it wraps.
 * Mount this once (in the protected layout) around the app content.
 */
export function MessagingDockProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <MessagingTrayContext.Provider value={{ open, setOpen }}>
      <MessagingProvider>
        {children}
        <MessagingDock />
      </MessagingProvider>
    </MessagingTrayContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/*  The persistent dock                                                        */
/* -------------------------------------------------------------------------- */

function MessagingDock() {
  const t = useTranslations('messages');
  const tPages = useTranslations('pages');
  const tMarketplace = useTranslations('marketplace');
  const tVideos = useTranslations('videos');
  const tCommon = useTranslations('common');
  const { showToast } = useToast();
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);
  const pathname = usePathname();
  const { open, setOpen } = useMessagingTray();
  const { data: session } = useSession();
  const { conversations, currentConversationId, selectConversation, createConversation, isLoadingConversations } =
    useMessaging();

  const [activeTab, setActiveTab] = useState<'all' | 'unread'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState('');

  const unreadCount = useMemo(() => conversations.reduce((total, c) => total + c.unreadCount, 0), [conversations]);

  const filteredConversations = useMemo(() => {
    let filtered = conversations;
    if (activeTab === 'unread') filtered = filtered.filter((c) => c.unreadCount > 0);
    if (searchQuery) {
      filtered = filtered.filter((c) => {
        const name = c.otherParticipant.name || c.otherParticipant.username || '';
        return name.toLowerCase().includes(searchQuery.toLowerCase());
      });
    }
    return filtered;
  }, [conversations, activeTab, searchQuery]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === currentConversationId),
    [conversations, currentConversationId],
  );

  const { data: people = [] } = useQuery<any[]>({
    queryKey: ['people-search', recipientSearch],
    queryFn: async () => {
      const followingOnly = recipientSearch.trim() === '';
      const res = await fetch(
        `/api/users-basic?search=${encodeURIComponent(recipientSearch)}&followingOnly=${followingOnly}`,
      );
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isComposing,
  });

  const handleStartConversation = async (friendId: string) => {
    try {
      const existing = conversations.find((c) => c.otherParticipant.id === friendId);
      if (existing) {
        selectConversation(existing.id);
      } else {
        const conversation = await createConversation(friendId);
        selectConversation(conversation.id);
      }
      setIsComposing(false);
      setRecipientSearch('');
    } catch (error) {
      showToast({ title: error instanceof Error ? error.message : tCommon('somethingWentWrong'), type: 'error' });
    }
  };

  // Don't show the floating dock where it would duplicate or cover primary page actions.
  if (pathname?.startsWith('/messages') || pathname?.startsWith('/my-profile')) return null;

  const currentUserImage = (session?.user as any)?.image || (session?.user as any)?.profilePhoto || '';

  return (
    <>
      {/* Floating chat bubble (opens beside the dock, away from the screen edge) */}
      {selectedConversation && (
        <ChatBubble conversation={selectedConversation} onClose={() => selectConversation('')} isRtl={isRtl} />
      )}

      {/* Persistent dock, bottom-right in LTR / bottom-left in RTL, on every screen */}
      <div
        className={cn(
          'fixed bottom-4 z-40 hidden w-[min(360px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[0_0_20px_rgba(0,0,0,0.15)] dark:bg-card md:flex [[data-media-viewer-open=true]_&]:!hidden [body:has(.amanah-media-viewer)_&]:!hidden',
          isRtl ? 'left-4' : 'right-4',
        )}>
        {/* Header (always visible) */}
        <div
          className="flex cursor-pointer items-center justify-between border-b border-border px-4 py-2.5"
          onClick={() => setOpen((o) => !o)}>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Avatar className="h-7 w-7 border border-border">
                <AvatarImage src={currentUserImage} />
                <AvatarFallback className="bg-blue-100 text-[10px] font-semibold text-blue-600">
                  {getInitials(session?.user?.name || tVideos('unknown'))}
                </AvatarFallback>
              </Avatar>
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-green-500 dark:border-card" />
            </div>
            <span className="text-sm font-semibold text-foreground">{tPages('messaging')}</span>
            {unreadCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {/* Full-screen and compose icons only once expanded — people open it from there, not from
                the collapsed bar, so it's one less icon competing for space by default. */}
            {open && (
              <Link
                href="/messages/all"
                title={t('openFullPage')}
                className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
                <Maximize2 className="h-[18px] w-[18px]" />
              </Link>
            )}
            {open && (
              <button
                type="button"
                title={t('composeMessage')}
                onClick={() => {
                  setIsComposing(true);
                  setOpen(true);
                  selectConversation('');
                }}
                className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
                <Edit className="h-[18px] w-[18px]" />
              </button>
            )}
            <button
              type="button"
              title={open ? t('minimize') : t('expand')}
              onClick={() => setOpen((o) => !o)}
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
              {open ? <ChevronDown className="h-[18px] w-[18px]" /> : <ChevronUp className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </div>

        {/* Body (only when expanded) */}
        {open && (
          <div className="flex h-[min(520px,calc(100dvh-5rem))] flex-col">
            {isComposing ? (
              <ComposePanel
                people={people}
                recipientSearch={recipientSearch}
                setRecipientSearch={setRecipientSearch}
                onSelectPerson={handleStartConversation}
                onCancel={() => {
                  setIsComposing(false);
                  setRecipientSearch('');
                }}
              />
            ) : (
              <>
                {/* Search */}
                <div className="px-3 pb-2 pt-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder={t('searchMessages')}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-md border border-transparent bg-gray-100 py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-blue-500 focus:bg-white focus:outline-none dark:bg-gray-800 dark:focus:bg-card"
                    />
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-2 px-3 pb-2">
                  <TabPill active={activeTab === 'all'} onClick={() => setActiveTab('all')}>
                    {t('focused')}
                  </TabPill>
                  <TabPill active={activeTab === 'unread'} onClick={() => setActiveTab('unread')}>
                    {t('unread')}
                    {unreadCount > 0 ? ` (${unreadCount})` : ''}
                  </TabPill>
                </div>

                {/* Conversation list */}
                <div className="flex-1 overflow-y-auto">
                  {isLoadingConversations ? (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      {t('loadingConversations')}
                    </div>
                  ) : filteredConversations.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-1 px-6 text-center">
                      <p className="text-sm font-medium text-foreground">
                        {activeTab === 'unread' ? t('noUnreadMessages') : tMarketplace('noMessagesYet')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {activeTab === 'unread' ? t('allCaughtUpHint') : t('startConversationHint')}
                      </p>
                    </div>
                  ) : (
                    filteredConversations.map((conversation) => {
                      const isUnread = conversation.unreadCount > 0;
                      const otherUser = conversation.otherParticipant;
                      const displayName = otherUser.name || otherUser.username || t('unknownUser');
                      return (
                        <button
                          key={conversation.id}
                          type="button"
                          onClick={() => selectConversation(conversation.id)}
                          className={cn(
                            'flex w-full items-start gap-3 border-b border-border/60 px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/50',
                            currentConversationId === conversation.id && 'bg-blue-50/60 dark:bg-blue-950/30',
                          )}>
                          <div className="relative flex-shrink-0">
                            <Avatar className="h-11 w-11 border border-border">
                              <AvatarImage src={otherUser.image || ''} />
                              <AvatarFallback className="bg-blue-100 text-xs font-semibold text-blue-600">
                                {getInitials(displayName)}
                              </AvatarFallback>
                            </Avatar>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  'truncate text-sm text-foreground',
                                  isUnread ? 'font-bold' : 'font-medium',
                                )}>
                                {displayName}
                              </span>
                              <span className="flex-shrink-0 text-[11px] text-muted-foreground">
                                {conversation.lastMessage
                                  ? formatDistanceToNowStrict(new Date(conversation.lastMessage.createdAt))
                                  : ''}
                              </span>
                            </div>
                            <p
                              className={cn(
                                'mt-0.5 flex items-center gap-1.5 truncate text-xs',
                                isUnread ? 'font-semibold text-foreground' : 'text-muted-foreground',
                              )}>
                              {conversation.lastMessage?.imageUrl &&
                                isMessageVideoUrl(conversation.lastMessage.imageUrl) &&
                                chatVideoPosterUrl(conversation.lastMessage.imageUrl) && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={chatVideoPosterUrl(conversation.lastMessage.imageUrl)!}
                                    alt=""
                                    className="h-5 w-5 flex-shrink-0 rounded object-cover"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                  />
                                )}
                              <span className="truncate">
                                {conversation.lastMessage?.content ||
                                  (conversation.lastMessage?.imageUrl
                                    ? isMessageVideoUrl(conversation.lastMessage.imageUrl)
                                      ? t('videoMessage')
                                      : t('photoMessage')
                                    : tMarketplace('noMessagesYet'))}
                              </span>
                            </p>
                          </div>
                          {isUnread && <span className="mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full bg-blue-500" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function TabPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border text-muted-foreground hover:bg-gray-100 dark:hover:bg-gray-800',
      )}>
      {children}
    </button>
  );
}

function ComposePanel({
  people,
  recipientSearch,
  setRecipientSearch,
  onSelectPerson,
  onCancel,
}: {
  people: any[];
  recipientSearch: string;
  setRecipientSearch: (v: string) => void;
  onSelectPerson: (id: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('messages');
  const tFeed = useTranslations('feed');
  const tVideos = useTranslations('videos');
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t('to')}</span>
        <input
          autoFocus
          type="text"
          value={recipientSearch}
          onChange={(e) => setRecipientSearch(e.target.value)}
          placeholder={t('searchForPerson')}
          className="flex-1 border-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-0"
        />
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <p className="px-2 pb-2 pt-1 text-xs font-semibold text-muted-foreground">
          {recipientSearch.trim() === '' ? tFeed('suggested') : t('searchResults')}
        </p>
        {people.length === 0 ? (
          <p className="px-2 py-4 text-center text-sm text-muted-foreground">
            {recipientSearch.trim() === '' ? t('searchSomeone') : t('noPeopleFound')}
          </p>
        ) : (
          people.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => onSelectPerson(person.id)}
              className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/50">
              <Avatar className="h-9 w-9 border border-border">
                <AvatarImage src={person.profilePhoto || ''} />
                <AvatarFallback className="bg-blue-100 text-xs font-semibold text-blue-600">
                  {getInitials(person.name || person.username || tVideos('unknown'))}
                </AvatarFallback>
              </Avatar>
              <span className="truncate text-sm font-medium text-foreground">{person.name || person.username}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function ChatBubble({
  conversation,
  onClose,
  isRtl,
}: {
  conversation: Conversation;
  onClose: () => void;
  isRtl: boolean;
}) {
  const t = useTranslations('messages');
  const tCommon = useTranslations('common');
  const [minimized, setMinimized] = useState(false);
  const otherUser = conversation.otherParticipant;
  const displayName = otherUser.name || otherUser.username || t('unknownUser');

  return (
    <div
      className={cn(
        'fixed bottom-4 z-[41] hidden w-[min(360px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[0_0_20px_rgba(0,0,0,0.18)] dark:bg-card md:flex',
        isRtl ? 'left-4 md:left-[388px]' : 'right-4 md:right-[388px]',
      )}>
      {/* Bubble header */}
      <div
        className="flex cursor-pointer items-center justify-between border-b border-border px-3 py-2"
        onClick={() => setMinimized((m) => !m)}>
        <div className="flex min-w-0 items-center gap-2">
          <Avatar className="h-7 w-7 border border-border">
            <AvatarImage src={otherUser.image || ''} />
            <AvatarFallback className="bg-blue-100 text-[10px] font-semibold text-blue-600">
              {getInitials(displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">{displayName}</div>
          </div>
        </div>
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            title={minimized ? t('expand') : t('minimize')}
            onClick={() => setMinimized((m) => !m)}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
            {minimized ? <ChevronUp className="h-[18px] w-[18px]" /> : <ChevronDown className="h-[18px] w-[18px]" />}
          </button>
          <button
            type="button"
            title={tCommon('close')}
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      {/* Bubble body */}
      {!minimized && (
        <div className="flex h-[min(460px,calc(100dvh-7rem))] flex-col overflow-hidden">
          <ChatWindow conversation={conversation} hideHeader />
        </div>
      )}
    </div>
  );
}
