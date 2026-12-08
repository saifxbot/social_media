'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePreventScroll } from 'react-aria';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { Archive, Bell, BellOff, Check, MoreHorizontal, X } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { GetActivity } from '@/types/definitions';
import { marketplaceChatHref } from '@/lib/marketplace/chatHref';
import {
  useNotificationsCountQuery,
  useNotificationsReadStatusMutations,
  useFriendRequestMutations,
} from '@/features/activity';
import {
  AmanahAvatar,
  AmanahBadge,
  AmanahButton,
  AmanahChip,
  AmanahEmptyState,
  AmanahIcon,
  AmanahMenu,
  AmanahMenuItem,
  AmanahSkeleton,
  AmanahTypography,
} from '@/components/shared/amanah';
import { getNotifications } from '@/lib/client_data_fetching/getNotifications';
import { cn } from '@/lib/cn';
import { useLocale, useTranslations } from 'next-intl';
import { isRtlLocale } from '@/i18n/config';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';

interface DrwerNotificationProps {
  isDrawerOpen: boolean;
  setIsDrawerOpen: (value: boolean) => void;
}

const DrwerNotification: React.FC<DrwerNotificationProps> = ({ isDrawerOpen, setIsDrawerOpen }) => {
  const t = useTranslations('videos');
  const tn = useTranslations('notifications');
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'mentions'>('all');
  const router = useRouter();
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const { data: notificationCount } = useNotificationsCountQuery();
  const { markAllAsReadMutation } = useNotificationsReadStatusMutations();

  useEffect(() => {
    setMounted(true);
  }, []);

  usePreventScroll({ isDisabled: !isDrawerOpen });

  const { data: notifications, isPending } = useQuery({
    queryKey: ['users', userId, 'notifications', 'preview'],
    queryFn: () => getNotifications({ userId: userId!, cursor: 0, direction: 'forward' }),
    enabled: isDrawerOpen && !!userId,
  });

  const allNotifications = notifications ?? [];
  const mentionNotifications = useMemo(
    () =>
      allNotifications.filter(
        (n) => n.type === 'POST_MENTION' || n.type === 'COMMENT_MENTION' || n.type === 'REPLY_MENTION',
      ),
    [allNotifications],
  );
  const displayed = activeTab === 'all' ? allNotifications : mentionNotifications;

  if (!mounted || !isDrawerOpen) return null;

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={() => setIsDrawerOpen(false)}
      />

      {/* Drawer Container - Theme Responsive */}
      <div
        className={cn(
          'fixed bottom-0 top-0 z-[9999] flex h-full w-[420px] max-w-full flex-col bg-[var(--amanah-bg)] text-[var(--amanah-text)] shadow-2xl transition-transform duration-300 ease-in-out',
          isRtl ? 'left-0 border-r border-[var(--amanah-border)]' : 'right-0 border-l border-[var(--amanah-border)]',
        )}>
        <div className="flex h-full flex-col p-6">
          {/* Header */}
          <div className="mb-6 flex items-center justify-between">
            <AmanahTypography variant="heading" className="text-xl font-bold text-[var(--amanah-text)]">
              {tn('title')}
            </AmanahTypography>

            <div className="flex items-center gap-4">
              <AmanahButton
                variant="ghost"
                size="small"
                onClick={() => markAllAsReadMutation.mutate()}
                disabled={!notificationCount || markAllAsReadMutation.isPending}
                className="px-0 text-xs font-semibold text-[var(--amanah-primary)] hover:bg-transparent hover:opacity-80">
                {tn('markAllAsRead')}
              </AmanahButton>

              <AmanahButton
                variant="ghost"
                size="small"
                onClick={() => setIsDrawerOpen(false)}
                className="h-8 w-8 min-h-8 rounded-full p-0 text-[var(--amanah-text-muted)] hover:bg-[var(--amanah-hover)] hover:text-[var(--amanah-text)]">
                <AmanahIcon size={20}>
                  <X />
                </AmanahIcon>
              </AmanahButton>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="mb-6 flex items-center gap-6 border-b border-[var(--amanah-border)]">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={cn(
                'relative flex items-center gap-2 pb-3 text-sm font-semibold transition-colors focus-visible:outline-none',
                activeTab === 'all'
                  ? 'text-[var(--amanah-text)]'
                  : 'text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]',
              )}>
              <span>{tn('tabAll')}</span>
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--amanah-primary-soft)] px-1.5 text-[11px] font-bold text-[var(--amanah-primary)]">
                {notificationCount ?? 0}
              </span>
              {activeTab === 'all' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--amanah-primary)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mentions')}
              className={cn(
                'relative flex items-center gap-2 pb-3 text-sm font-semibold transition-colors focus-visible:outline-none',
                activeTab === 'mentions'
                  ? 'text-[var(--amanah-text)]'
                  : 'text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]',
              )}>
              <span>{tn('tabMentions')}</span>
              {mentionNotifications.length > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--amanah-surface-muted)] px-1.5 text-[11px] font-bold text-[var(--amanah-text-muted)]">
                  {mentionNotifications.length}
                </span>
              )}
              {activeTab === 'mentions' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--amanah-primary)]" />
              )}
            </button>
          </div>

          {/* Notification Items List */}
          <div className="flex-1 space-y-4 overflow-y-auto pr-1 overscroll-contain">
            {isPending ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex gap-3">
                    <AmanahSkeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <AmanahSkeleton className="h-4 w-3/4 rounded" />
                      <AmanahSkeleton className="h-3 w-1/2 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : displayed.length === 0 ? (
              <div className="py-12">
                <AmanahEmptyState
                  icon={<Bell className="h-8 w-8 text-[var(--amanah-primary)]" />}
                  title={t('allCaughtUp')}
                  description={t('followCreatorsEmpty')}
                  actionLabel={t('discoverCreators')}
                  actionHref="/discover"
                  onAction={() => setIsDrawerOpen(false)}
                />
              </div>
            ) : (
              displayed.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  userId={userId}
                  onClose={() => setIsDrawerOpen(false)}
                />
              ))
            )}
          </div>

          {/* Footer View All Button — whole control is the hit target (not just the label). */}
          <div className="mt-auto border-t border-[var(--amanah-border)] pt-4">
            <AmanahButton
              variant="outline"
              size="medium"
              fullWidth
              className="text-sm font-semibold"
              onClick={() => {
                setIsDrawerOpen(false);
                router.push('/notifications');
              }}>
              {tn('viewAll')}
            </AmanahButton>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
};

function NotificationItem({
  notification,
  userId,
  onClose,
}: {
  notification: GetActivity;
  userId?: string;
  onClose: () => void;
}) {
  const tn = useTranslations('notifications');
  const dateLocale = getDateFnsLocale(useLocale());
  const router = useRouter();
  const { markAsReadMutation, archiveMutation } = useNotificationsReadStatusMutations();
  const { respondMutation } = useFriendRequestMutations();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleMenuToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen((v) => !v);
  };

  const isActivity = notification.sourceUser.id === userId;
  const isNotification = notification.targetUser.id === userId;
  const userToDisplay = isActivity ? notification.targetUser : notification.sourceUser;
  const isRead = isActivity || notification.isNotificationRead;
  const timeAgo = formatDistanceToNowStrict(new Date(notification.createdAt), { locale: dateLocale });

  const handleMarkAsRead = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    if (isNotification && !isRead) {
      markAsReadMutation.mutate({ notificationId: notification.id });
    }
  };

  const handleArchive = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    archiveMutation.mutate({ notificationId: notification.id });
  };

  const handleTurnOff = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
  };

  const getNavigationUrl = () => {
    switch (notification.type) {
      case 'CREATE_FOLLOW':
      case 'FRIEND_REQUEST_ACCEPTED':
        return `/${isActivity ? notification.targetUser.username : notification.sourceUser.username}`;
      case 'POST_LIKE':
      case 'POST_REPOST':
        return `/posts/${notification.targetId}`;
      case 'POST_MENTION':
      case 'POST_QUOTE':
        return `/posts/${notification.sourceId}`;
      case 'CREATE_COMMENT':
      case 'COMMENT_MENTION':
      case 'CREATE_REPLY':
      case 'REPLY_MENTION':
        if (notification.postId) return `/posts/${notification.postId}`;
        return `/comments/${notification.sourceId}`;
      case 'MARKETPLACE_MESSAGE_RECEIVED':
        if (notification.targetId) {
          return marketplaceChatHref(notification.targetId, userId, notification.listingSellerId);
        }
        return `/marketplace/${notification.sourceId}`;
      default:
        return '/notifications';
    }
  };

  const handleClick = () => {
    if (isNotification && !notification.isNotificationRead) {
      markAsReadMutation.mutate({ notificationId: notification.id });
    }
    onClose();
    router.push(getNavigationUrl());
  };

  const isFollowType = notification.type === 'CREATE_FOLLOW';
  const isCommentType = notification.type === 'CREATE_COMMENT' || notification.type === 'CREATE_REPLY';

  return (
    <div className="group relative flex flex-col gap-3 rounded-xl border-b border-[var(--amanah-border)] p-2.5 text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-hover)]">
      <div className="flex items-start gap-3">
        {/* Unread Blue Dot */}
        <span className="mt-2 flex h-2 w-2 shrink-0 items-center justify-center">
          {!isRead && <span className="h-2 w-2 rounded-full bg-[var(--amanah-primary)]" />}
        </span>

        {/* Avatar */}
        <AmanahAvatar
          name={userToDisplay.name}
          src={userToDisplay.profilePhoto}
          size="medium"
        />

        {/* Text Content & Actions */}
        <div className="min-w-0 flex-1 space-y-1" onClick={handleClick}>
          <div className="flex items-start justify-between gap-2">
            <AmanahTypography variant="body" className="text-sm font-normal leading-snug text-[var(--amanah-text)]">
              <span className="font-bold text-[var(--amanah-text)]">{userToDisplay.name} </span>
              {notificationTextHelper(tn, notification, isNotification)}
            </AmanahTypography>

            <div className="relative flex shrink-0 items-center gap-2 text-[var(--amanah-text-muted)]" ref={menuRef}>
              <AmanahTypography variant="caption" className="text-[11px] text-[var(--amanah-text-muted)]">
                {timeAgo}
              </AmanahTypography>

              <AmanahButton
                variant="ghost"
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                aria-label={tn('optionsAria')}
                className="h-6 w-6 min-h-6 p-0 text-[var(--amanah-text-muted)] hover:bg-[var(--amanah-hover)] hover:text-[var(--amanah-text)]">
                <AmanahIcon size={16}>
                  <MoreHorizontal />
                </AmanahIcon>
              </AmanahButton>

              {menuOpen && (
                <div className="absolute right-0 top-7 z-50">
                  <AmanahMenu className="w-56 rounded-xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-1.5 shadow-2xl">
                    <AmanahMenuItem
                      selected={isRead}
                      trailing={isRead ? <Check className="h-4 w-4 text-[var(--amanah-primary)]" /> : null}
                      onClick={handleMarkAsRead}
                      className="rounded-lg px-3.5 py-2.5 text-sm font-medium">
                      {tn('markAsRead')}
                    </AmanahMenuItem>
                    <AmanahMenuItem
                      onClick={handleArchive}
                      className="rounded-lg px-3.5 py-2.5 text-sm font-medium">
                      {tn('archive')}
                    </AmanahMenuItem>
                    <AmanahMenuItem
                      onClick={handleTurnOff}
                      className="rounded-lg px-3.5 py-2.5 text-sm font-medium">
                      {tn('turnOff')}
                    </AmanahMenuItem>
                  </AmanahMenu>
                </div>
              )}
            </div>
          </div>

          {/* Comment Quote Block if present */}
          {isCommentType && notification.content && (
            <div className="mt-2 w-full max-w-full min-w-0 overflow-hidden rounded-xl bg-[var(--amanah-surface-muted)] p-3">
              <AmanahTypography
                variant="caption"
                className="w-full max-w-full min-w-0 break-all text-xs italic leading-relaxed text-[var(--amanah-text-muted)] [line-break:anywhere] [overflow-wrap:anywhere] line-clamp-3"
              >
                &quot;{notification.content}&quot;
              </AmanahTypography>
            </div>
          )}

          {/* Action Buttons for Friend Requests */}
          {isFollowType && !isActivity && (
            <div className="mt-3 flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
              <AmanahButton
                variant="primary"
                size="small"
                disabled={respondMutation.isPending}
                onClick={() =>
                  respondMutation.mutate({ notificationId: notification.id, requestId: notification.sourceId, action: 'accept' })
                }
                className="min-h-8 rounded-full px-5 text-xs font-semibold">
                {tn('accept')}
              </AmanahButton>

              <AmanahButton
                variant="outline"
                size="small"
                disabled={respondMutation.isPending}
                onClick={() =>
                  respondMutation.mutate({ notificationId: notification.id, requestId: notification.sourceId, action: 'decline' })
                }
                className="min-h-8 rounded-full px-5 text-xs font-semibold">
                {tn('decline')}
              </AmanahButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function notificationTextHelper(
  t: (key: string, values?: Record<string, string>) => string,
  notification: GetActivity,
  isNotification: boolean,
) {
  const targetName = isNotification ? t('youLower') : notification.targetUser.name;

  switch (notification.type) {
    case 'CREATE_FOLLOW':
      return t('actionSentFriendRequest');
    case 'FRIEND_REQUEST_ACCEPTED':
      return t('actionAcceptedFriendRequest');
    case 'POST_LIKE':
      return t('actionLikedPost');
    case 'POST_REPOST':
      return t('actionRepostedPost');
    case 'POST_QUOTE':
      return t('actionQuotedPost');
    case 'POST_MENTION':
      return t('actionMentionedInPost', { target: targetName });
    case 'CREATE_COMMENT':
      return t('actionCommentedOnPost');
    case 'CREATE_REPLY':
      return t('actionRepliedToComment');
    case 'MARKETPLACE_MESSAGE_RECEIVED':
      return t('actionSentMarketplaceMessage', { listing: notification.content ?? '' });
    default:
      return notification.content || t('actionDefault');
  }
}

export default DrwerNotification;
