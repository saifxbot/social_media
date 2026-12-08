'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { MessagingProvider, useMessaging, Conversation } from '@/contexts/MessagingContext';
import { ChatWindow } from '@/components/ChatWindow';
import { useSearchParams } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Search, Edit, MoreHorizontal, Check, User, X } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { cn } from '@/lib/cn';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { ThemeSwitch } from '@/components/shared/misc';
import { useQuery } from '@tanstack/react-query';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { useTranslations } from 'next-intl';
import { useToast } from '@/hooks/useToast';
import { isMessageVideoUrl, chatVideoPosterUrl } from '@/lib/messaging/mediaUrl';

function AllMessagesScreen() {
  const t = useTranslations('messages');
  const tPages = useTranslations('pages');
  const tCommon = useTranslations('common');
  const tMarketplace = useTranslations('marketplace');
  const { showToast } = useToast();
  const {
    conversations,
    currentConversationId,
    markAsRead,
    selectConversation,
    createConversation,
    archiveConversation,
    unarchiveConversation,
    isLoadingConversations,
  } = useMessaging();
  const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'archived'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | undefined>();
  const [isComposingNew, setIsComposingNew] = useState(false);
  const [newRecipientSearch, setNewRecipientSearch] = useState('');

  const { data: friends = [] } = useQuery({
    queryKey: ['people-search', newRecipientSearch],
    queryFn: async () => {
      // Suggest followed people when the box is empty; search ALL users once the user types
      // so brand-new people (not yet followed) can be found and messaged.
      const followingOnly = newRecipientSearch.trim() === '';
      const res = await fetch(
        `/api/users-basic?search=${encodeURIComponent(newRecipientSearch)}&followingOnly=${followingOnly}`,
      );
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isComposingNew,
  });

  const handleStartConversation = async (friendId: string) => {
    try {
      const existing = conversations.find((c) => c.otherParticipant.id === friendId);
      if (existing) {
        selectConversation(existing.id);
        if (existing.isArchived) {
          await unarchiveConversation(existing.id);
        }
      } else {
        await createConversation(friendId);
      }
      setIsComposingNew(false);
      setNewRecipientSearch('');
    } catch (error) {
      showToast({ title: error instanceof Error ? error.message : tCommon('somethingWentWrong'), type: 'error' });
    }
  };

  const searchParams = useSearchParams();
  const conversationId = searchParams?.get('conversationId');
  const participantId = searchParams?.get('participantId');
  const handledParticipantRef = useRef<string | null>(null);

  useEffect(() => {
    const selected = conversations.find((c) => c.id === currentConversationId);
    setSelectedConversation(selected);
  }, [currentConversationId, conversations]);

  useEffect(() => {
    if (!currentConversationId && conversationId && conversations.length > 0) {
      const exists = conversations.find((c) => c.id === conversationId);
      if (exists) {
        selectConversation(conversationId);
      }
    }
  }, [conversationId, conversations, currentConversationId, selectConversation]);

  useEffect(() => {
    if (!participantId || handledParticipantRef.current === participantId) return;
    if (isLoadingConversations) return;
    handledParticipantRef.current = participantId;
    const existing = conversations.find((c) => c.otherParticipant.id === participantId);
    if (existing) {
      selectConversation(existing.id);
      if (existing.isArchived) {
        unarchiveConversation(existing.id).catch(console.error);
      }
    } else {
      createConversation(participantId).catch((error) => {
        showToast({ title: error instanceof Error ? error.message : tCommon('somethingWentWrong'), type: 'error' });
      });
    }
    setIsComposingNew(false);
  }, [
    participantId,
    conversations,
    isLoadingConversations,
    selectConversation,
    createConversation,
    unarchiveConversation,
    showToast,
    tCommon,
  ]);

  const filteredConversations = useMemo(() => {
    let filtered = conversations;

    if (activeTab === 'archived') {
      filtered = filtered.filter((c) => c.isArchived);
    } else {
      filtered = filtered.filter((c) => !c.isArchived);
      if (activeTab === 'unread') {
        filtered = filtered.filter((c) => c.unreadCount > 0);
      }
    }

    if (searchQuery) {
      filtered = filtered.filter((c) => {
        const name = c.otherParticipant.name || c.otherParticipant.username || '';
        return name.toLowerCase().includes(searchQuery.toLowerCase());
      });
    }
    return filtered;
  }, [conversations, activeTab, searchQuery]);

  const archivedConversationsCount = useMemo(() => conversations.filter((c) => c.isArchived).length, [conversations]);

  const handleMarkAllAsRead = () => {
    conversations.forEach((c) => {
      if (c.unreadCount > 0 && c.lastMessage) {
        markAsRead(c.lastMessage.id);
      }
    });
  };

  const handleMarkAsRead = (messageId: string) => {
    markAsRead(messageId);
    setOpenMenuId(null);
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <div className="flex h-full w-full flex-col">
      <DashboardNavbar
        title={tPages('messages')}
        className="mb-4"
        trailing={
          <>
            <SettingsButton />
            <SupportButton />
            <NotificationBellButton />
            <MessageButton />
            <ThemeSwitch />
            <ProfileIconDropdown />
          </>
        }
      />

      <div className="flex h-[calc(100vh-160px)] w-full overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm dark:border-border/50 dark:bg-card">
        {/* Conversations Sidebar */}
        <div
          className={cn(
            'flex min-w-0 flex-shrink-0 flex-col border-r border-gray-100 bg-white transition-all duration-300 dark:border-border/50 dark:bg-card',
            selectedConversation || isComposingNew ? 'hidden w-[380px] md:flex' : 'w-full',
          )}>
          <div className="border-b border-gray-100 px-4 pb-2 pt-6 dark:border-border/50 sm:px-6">
            <Button
              className="mb-6 w-full justify-center rounded-full bg-blue-500 text-white hover:bg-blue-600 sm:w-[280px]"
              onClick={() => {
                setIsComposingNew(true);
                selectConversation('');
              }}>
              <Edit className="mr-2 h-4 w-4" />
              {t('newMessage')}
            </Button>

            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4">
              <div className="flex min-w-0 max-w-full items-stretch gap-4 overflow-x-auto sm:gap-6">
                <button
                  type="button"
                  className={cn(
                    'relative inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap py-3 text-sm font-semibold transition-colors',
                    activeTab === 'all' ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 hover:text-gray-700',
                  )}
                  onClick={() => setActiveTab('all')}>
                  {tCommon('all')}{' '}
                  <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                    {conversations.length}
                  </span>
                  {activeTab === 'all' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-md bg-blue-500" />
                  )}
                </button>
                <button
                  type="button"
                  className={cn(
                    'relative inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap py-3 text-sm font-semibold transition-colors',
                    activeTab === 'unread' ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 hover:text-gray-700',
                  )}
                  onClick={() => setActiveTab('unread')}>
                  {t('unread')}
                  {activeTab === 'unread' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-md bg-blue-500" />
                  )}
                </button>
                <button
                  type="button"
                  className={cn(
                    'relative inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap py-3 text-sm font-semibold transition-colors',
                    activeTab === 'archived' ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 hover:text-gray-700',
                  )}
                  onClick={() => setActiveTab('archived')}>
                  {tMarketplace('archived')}{' '}
                  <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                    {archivedConversationsCount}
                  </span>
                  {activeTab === 'archived' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-md bg-blue-500" />
                  )}
                </button>
              </div>
              {!selectedConversation && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="shrink-0 self-end whitespace-nowrap py-3 text-sm text-blue-500 transition-opacity hover:text-blue-600 sm:self-auto">
                  {t('markAllAsRead')}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <div className="relative mb-6">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder={tCommon('search')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full border border-transparent bg-gray-50 py-2.5 pl-11 pr-4 text-sm transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:bg-gray-800/50"
              />
            </div>

            <div className="space-y-1">
              {isComposingNew && (
                <div className="group relative mb-2 flex cursor-default items-center gap-3 rounded-xl bg-[#F4F9FF] p-4 transition-all duration-200 dark:bg-blue-950/30">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
                    <User className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                  </div>
                  <div className="min-w-0 flex-1 pr-4">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">{t('newMessage')}</h3>
                  </div>
                  <button
                    onClick={() => setIsComposingNew(false)}
                    className="rounded-full p-1.5 text-gray-500 transition-colors hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-gray-700">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {filteredConversations.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-500">{t('noMessagesFound')}</div>
              ) : (
                filteredConversations.map((conversation, index) => {
                  const isUnread = conversation.unreadCount > 0;
                  const isSelected = currentConversationId === conversation.id;
                  const otherUser = conversation.otherParticipant;
                  const displayName = otherUser.name || otherUser.username || t('unknownUser');

                  return (
                    <div key={conversation.id}>
                      <div
                        className={cn(
                          'group relative flex cursor-pointer items-start gap-3 rounded-xl p-4 transition-all duration-200',
                          isSelected
                            ? 'bg-[#F4F9FF] dark:bg-blue-950/30'
                            : isUnread
                            ? 'bg-gray-50 dark:bg-gray-800/30'
                            : 'hover:bg-gray-50 dark:hover:bg-gray-800/50',
                        )}
                        onClick={() => selectConversation(conversation.id)}>
                        <div className="flex w-3 flex-shrink-0 items-center pt-3.5">
                          {isUnread && !isSelected && <div className="h-2 w-2 rounded-full bg-blue-500" />}
                        </div>

                        <Avatar className="h-10 w-10 border border-gray-100 dark:border-gray-800">
                          <AvatarImage src={otherUser.image || ''} />
                          <AvatarFallback className="border border-blue-100 bg-white text-xs font-semibold text-blue-600">
                            {getInitials(displayName)}
                          </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0 flex-1 pr-4 pt-1">
                          <div className="mb-1 flex items-center justify-between">
                            <h3 className="truncate text-sm font-bold text-gray-900 dark:text-gray-100">
                              {displayName}
                            </h3>
                            <span className="whitespace-nowrap text-xs font-medium text-gray-400">
                              {conversation.lastMessage
                                ? formatDistanceToNowStrict(new Date(conversation.lastMessage.createdAt))
                                : ''}
                            </span>
                          </div>
                          <p
                            className={cn(
                              'flex items-center gap-1.5 truncate text-sm',
                              isUnread
                                ? 'font-medium text-gray-700 dark:text-gray-300'
                                : 'text-gray-500 dark:text-gray-400',
                            )}>
                            {conversation.lastMessage?.imageUrl &&
                              isMessageVideoUrl(conversation.lastMessage.imageUrl) &&
                              chatVideoPosterUrl(conversation.lastMessage.imageUrl) && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={chatVideoPosterUrl(conversation.lastMessage.imageUrl)!}
                                  alt=""
                                  className="h-6 w-6 flex-shrink-0 rounded object-cover"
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

                        <div className="relative pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId(openMenuId === conversation.id ? null : conversation.id);
                            }}
                            className="rounded-full p-1.5 text-gray-400 opacity-0 transition-opacity hover:bg-gray-200/50 hover:text-gray-600 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-gray-700">
                            <MoreHorizontal className="h-5 w-5" />
                          </button>

                          {openMenuId === conversation.id && (
                            <>
                              <div
                                className="fixed inset-0 z-10"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(null);
                                }}
                              />
                              <div className="absolute right-0 top-full z-20 mt-1 w-40 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800 rtl:left-0 rtl:right-auto">
                                <button
                                  type="button"
                                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (conversation.lastMessage) handleMarkAsRead(conversation.lastMessage.id);
                                  }}>
                                  {t('markAsRead')}
                                  {!isUnread && <Check className="h-4 w-4 text-blue-500" />}
                                </button>
                                <button
                                  type="button"
                                  className="w-full px-4 py-2.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (conversation.isArchived) {
                                      unarchiveConversation(conversation.id);
                                    } else {
                                      archiveConversation(conversation.id);
                                    }
                                    setOpenMenuId(null);
                                  }}>
                                  {conversation.isArchived ? t('unarchive') : tCommon('archive')}
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                      {/* Separator between items, except the last one */}
                      {index < filteredConversations.length - 1 && (
                        <div className="my-1 ml-16 mr-4 h-[1px] bg-gray-100 dark:bg-border/50" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Chat window */}
        {selectedConversation && !isComposingNew ? (
          <div className="flex-1 bg-white dark:bg-card">
            <ChatWindow conversation={selectedConversation} />
          </div>
        ) : isComposingNew ? (
          <div className="relative flex flex-1 flex-col bg-white dark:bg-card">
            <div className="flex items-center gap-2 border-b border-gray-100 p-6 dark:border-border/50">
              <span className="text-sm font-bold uppercase tracking-wider text-gray-900 dark:text-gray-100">
                {t('to')}
              </span>
              <input
                autoFocus
                type="text"
                value={newRecipientSearch}
                onChange={(e) => setNewRecipientSearch(e.target.value)}
                className="flex-1 border-none bg-transparent px-2 text-gray-900 outline-none focus:ring-0 dark:text-gray-100"
                placeholder={t('searchFriends')}
              />
            </div>

            <div className="absolute left-6 top-[72px] z-20 w-[300px] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-border/50 dark:bg-card">
              <div className="p-4">
                <h3 className="mb-3 text-sm font-bold text-gray-900 dark:text-gray-100">
                  {newRecipientSearch.trim() === '' ? t('yourFriends') : t('searchResults')}
                </h3>
                <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1">
                  {friends.length === 0 ? (
                    <p className="py-4 text-center text-sm text-gray-500">
                      {newRecipientSearch.trim() === '' ? t('searchSomeone') : t('noPeopleFound')}
                    </p>
                  ) : (
                    friends.map((friend: any) => (
                      <button
                        key={friend.id}
                        onClick={() => handleStartConversation(friend.id)}
                        className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/50">
                        <Avatar className="h-10 w-10 border border-gray-100 dark:border-gray-800">
                          <AvatarImage src={friend.profilePhoto || ''} />
                          <AvatarFallback className="border border-blue-100 bg-white text-xs font-semibold text-blue-600">
                            {getInitials(friend.name || friend.username || 'U')}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-gray-900 dark:text-gray-100">
                            {friend.name || friend.username}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function AllMessagesPage() {
  return (
    <MessagingProvider>
      <AllMessagesScreen />
    </MessagingProvider>
  );
}
