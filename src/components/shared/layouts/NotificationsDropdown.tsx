'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDistanceToNowStrict } from 'date-fns';
import { X, HelpCircle } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { trackEvent } from '@/lib/event-tracker';
import { EVENTS, type NotificationOpenedProps } from '@/lib/analytics-events';
import { cn } from '@/lib/cn';
import { GetActivity } from '@/types/definitions';
import { marketplaceChatHref } from '@/lib/marketplace/chatHref';
import { FallbackProfilePhoto } from '@/components/shared/ui/profile/FallbackProfilePhoto';
import { useNotificationsCountQuery, useNotificationsReadStatusMutations } from '@/features/activity';
import { getNotifications } from '@/lib/client_data_fetching/getNotifications';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';

interface NotificationsDropdownProps {
  onClose: () => void;
  style?: React.CSSProperties;
}

export function NotificationsDropdown({ onClose, style }: NotificationsDropdownProps) {
  const t = useTranslations('notifications');
  const [activeTab, setActiveTab] = useState<'all' | 'mentions'>('all');
  const { data: session } = useSession();
  const userId = session?.user.id;
  const { data: notificationCount } = useNotificationsCountQuery();
  const { markAllAsReadMutation } = useNotificationsReadStatusMutations();

  const { data: notifications, isPending } = useQuery({
    queryKey: ['users', userId, 'notifications', 'preview'],
    queryFn: () => getNotifications({ userId: userId!, cursor: 0, direction: 'forward' }),
    enabled: !!userId,
    staleTime: 30_000,
  });

  const allNotifications = notifications ?? [];
  const mentionNotifications = allNotifications.filter(
    (n) => n.type === 'POST_MENTION' || n.type === 'COMMENT_MENTION' || n.type === 'REPLY_MENTION',
  );
  const displayed = activeTab === 'all' ? allNotifications : mentionNotifications;

  return (
    <div
      data-notifications-dropdown=""
      style={style}
      className="border-border bg-background fixed z-[60] flex max-h-[80vh] flex-col overflow-hidden rounded-2xl border shadow-2xl">
      <div className="border-border flex flex-shrink-0 items-center justify-between border-b px-5 py-4">
        <h2 className="text-base font-semibold">{t('title')}</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => markAllAsReadMutation.mutate()}
            disabled={!notificationCount || markAllAsReadMutation.isPending}
            className="text-primary text-sm hover:underline disabled:pointer-events-none disabled:opacity-40">
            {t('markAllAsRead')}
          </button>
          <button
            onClick={onClose}
            aria-label={t('closeAria')}
            className="hover:bg-accent rounded-full p-1 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="border-border flex flex-shrink-0 border-b px-5">
        <button
          onClick={() => setActiveTab('all')}
          className={cn(
            'mr-5 border-b-2 pb-2 pt-3 text-sm font-medium transition-colors',
            activeTab === 'all'
              ? 'border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground border-transparent',
          )}>
          {t('tabAll')} {notificationCount ? notificationCount : ''}
        </button>
        <button
          onClick={() => setActiveTab('mentions')}
          className={cn(
            'border-b-2 pb-2 pt-3 text-sm font-medium transition-colors',
            activeTab === 'mentions'
              ? 'border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground border-transparent',
          )}>
          {t('tabMentions')}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {isPending ? (
          <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">{t('loading')}</div>
        ) : displayed.length === 0 ? (
          <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
            {t('noNotifications')}
          </div>
        ) : (
          displayed.map((notification) => (
            <NotificationItem key={notification.id} notification={notification} userId={userId} onClose={onClose} />
          ))
        )}
      </div>

      <div className="border-border flex flex-shrink-0 items-center justify-between border-t px-5 py-3">
        <Link
          href="/notifications"
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground text-sm font-medium transition-colors">
          {t('viewAll')}
        </Link>
        <button
          aria-label="Help"
          className="bg-primary text-primary-foreground hover:bg-primary/90 flex h-8 w-8 items-center justify-center rounded-full shadow transition-colors">
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function NotificationItem({
  notification,
  userId,
  onClose,
}: {
  notification: GetActivity;
  userId?: string;
  onClose: () => void;
}) {
  const t = useTranslations('notifications');
  const dateLocale = getDateFnsLocale(useLocale());
  const router = useRouter();
  const { markAsReadMutation } = useNotificationsReadStatusMutations();

  const isActivity = notification.sourceUser.id === userId;
  const isNotification = notification.targetUser.id === userId;
  const userToDisplay = isActivity ? notification.targetUser : notification.sourceUser;
  const isRead = isActivity || notification.isNotificationRead;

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
        if (notification.postId) {
          return `/posts/${notification.postId}`;
        }
        return `/comments/${notification.sourceId}`;
      case 'COMMENT_LIKE':
      case 'REPLY_LIKE':
        if (notification.postId) {
          return `/posts/${notification.postId}`;
        }
        return `/comments/${notification.targetId}`;
      case 'CONTENT_REMOVED':
      case 'ACCOUNT_SUSPENDED':
      case 'WARNING':
        return '/support';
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
    if (isNotification && userId) {
      trackEvent({
        event_name: EVENTS.NOTIFICATION_OPENED,
        user_id: userId,
        properties: {
          notification_id: notification.id,
          metric_version: 1,
          surface: 'dropdown',
        } satisfies NotificationOpenedProps,
      });
    }
    if (isNotification && !notification.isNotificationRead) {
      markAsReadMutation.mutate({ notificationId: notification.id });
    }
    onClose();
    router.push(getNavigationUrl());
  };

  return (
    <div
      onClick={handleClick}
      className={cn(
        'border-border/50 hover:bg-accent/40 flex cursor-pointer items-center gap-3 border-b px-5 py-3 transition-colors last:border-b-0',
        !isRead && 'bg-primary/5',
      )}>
      <div className="flex-shrink-0">
        {!isRead ? <div className="bg-primary h-2 w-2 rounded-full" /> : <div className="h-2 w-2" />}
      </div>

      <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-full">
        {userToDisplay.profilePhoto ? (
          <img src={userToDisplay.profilePhoto} alt={userToDisplay.name} className="h-full w-full object-cover" />
        ) : (
          <FallbackProfilePhoto name={userToDisplay.name} />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <NotificationText notification={notification} userId={userId} />
        <p className="text-muted-foreground mt-0.5 text-xs">
          {t('timeAgo', { time: formatDistanceToNowStrict(new Date(notification.createdAt), { locale: dateLocale }) })}
        </p>
      </div>
    </div>
  );
}

function NotificationText({ notification, userId }: { notification: GetActivity; userId?: string }) {
  const t = useTranslations('notifications');
  const isActivity = notification.sourceUser.id === userId;
  const isNotification = notification.targetUser.id === userId;
  const sourceName = isActivity ? t('you') : notification.sourceUser.name;
  const targetName = isNotification ? t('youLower') : notification.targetUser.name;
  const targetPossessive = isNotification ? t('your') : t('possessiveName', { name: notification.targetUser.name });
  const content = notification.content;
  const bold = (chunks: React.ReactNode) => <b>{chunks}</b>;

  const text = (() => {
    switch (notification.type) {
      case 'CREATE_FOLLOW':
        return isActivity
          ? t.rich('youSentFriendRequest', { name: targetName, bold })
          : t.rich('sentYouFriendRequest', { source: sourceName, bold });
      case 'FRIEND_REQUEST_ACCEPTED':
        return isActivity
          ? t.rich('youAcceptedFriendRequest', { name: targetName, bold })
          : t.rich('acceptedYourFriendRequest', { source: sourceName, bold });
      case 'POST_LIKE':
        return (
          <>
            {t.rich('likedPost', { source: sourceName, target: targetPossessive, bold })}
            {content ? <span className="text-muted-foreground">: &quot;{content}&quot;</span> : null}
          </>
        );
      case 'POST_REPOST':
        return (
          <>
            {t.rich('repostedPost', { source: sourceName, target: targetPossessive, bold })}
            {content ? <span className="text-muted-foreground">: &quot;{content}&quot;</span> : null}
          </>
        );
      case 'POST_QUOTE':
        return (
          <>
            {t.rich('quotedPost', { source: sourceName, target: targetPossessive, bold })}
            {content ? <span className="text-muted-foreground">: &quot;{content}&quot;</span> : null}
          </>
        );
      case 'POST_MENTION':
        return t.rich('mentionedInPost', {
          source: sourceName,
          target: targetName,
          possessive: t('their'),
          bold,
        });
      case 'CREATE_COMMENT':
        return (
          <>
            {t.rich('commentedOnPost', { source: sourceName, target: targetPossessive, bold })}
            {content ? <span className="text-muted-foreground">: &quot;{content}&quot;</span> : null}
          </>
        );
      case 'COMMENT_LIKE':
        return t.rich('likedComment', { source: sourceName, target: targetPossessive, bold });
      case 'COMMENT_MENTION':
        return t.rich('mentionedInComment', {
          source: sourceName,
          target: targetName,
          possessive: t('their'),
          bold,
        });
      case 'CREATE_REPLY':
        return (
          <>
            {t.rich('repliedToComment', { source: sourceName, target: targetPossessive, bold })}
            {content ? <span className="text-muted-foreground">: &quot;{content}&quot;</span> : null}
          </>
        );
      case 'REPLY_LIKE':
        return t.rich('likedReply', { source: sourceName, target: targetPossessive, bold });
      case 'REPLY_MENTION':
        return t.rich('mentionedInReply', {
          source: sourceName,
          target: targetName,
          possessive: t('their'),
          bold,
        });
      // Moderation notices (checklist item 6): translated title + the admin-written detail.
      case 'CONTENT_REMOVED':
      case 'ACCOUNT_SUSPENDED':
      case 'WARNING': {
        const titleKey =
          notification.type === 'CONTENT_REMOVED'
            ? 'moderationContentRemoved'
            : notification.type === 'ACCOUNT_SUSPENDED'
            ? 'moderationAccountSuspended'
            : 'moderationWarning';
        return (
          <>
            <b>{t(titleKey)}</b>
            {content ? <span className="text-muted-foreground"> — {content}</span> : null}
          </>
        );
      }
      case 'MARKETPLACE_MESSAGE_RECEIVED':
        return (
          <>
            {t.rich('marketplaceMessageReceived', { source: sourceName, bold })}
            {content ? <span className="text-muted-foreground">: &quot;{content}&quot;</span> : null}
          </>
        );
      default:
        return null;
    }
  })();

  return <p className="line-clamp-2 text-sm leading-snug">{text}</p>;
}
