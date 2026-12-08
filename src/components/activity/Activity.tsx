import { GetActivity } from '@/types/definitions';
import { marketplaceChatHref } from '@/lib/marketplace/chatHref';
import { SemiBold } from '@/components/shared/misc';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { trackEvent } from '@/lib/event-tracker';
import { EVENTS, type NotificationOpenedProps } from '@/lib/analytics-events';
import { useNotificationsReadStatusMutations, useFriendRequestMutations } from '@/features/activity';
import { ActivityCard } from './ActivityCard';

import { AmanahButton } from '@/components/shared/amanah';

function AcceptDeclineButtons({
  onAccept,
  onDecline,
  loading,
}: {
  onAccept: (e: React.MouseEvent) => void;
  onDecline: (e: React.MouseEvent) => void;
  loading?: boolean;
}) {
  const t = useTranslations('notifications');
  return (
    <>
      <AmanahButton
        variant="primary"
        size="small"
        onClick={onAccept}
        disabled={loading}
        className="min-h-8 rounded-full px-5 text-xs font-semibold">
        {t('accept')}
      </AmanahButton>
      <AmanahButton
        variant="outline"
        size="small"
        onClick={onDecline}
        disabled={loading}
        className="min-h-8 rounded-full px-5 text-xs font-semibold">
        {t('decline')}
      </AmanahButton>
    </>
  );
}

function CancelRequestButton({ onCancel, loading }: { onCancel: (e: React.MouseEvent) => void; loading?: boolean }) {
  const t = useTranslations('notifications');
  return (
    <AmanahButton
      variant="outline"
      size="small"
      onClick={onCancel}
      disabled={loading}
      className="min-h-8 rounded-full px-5 text-xs font-semibold">
      {t('cancelRequest')}
    </AmanahButton>
  );
}

const bold = (chunks: React.ReactNode) => <SemiBold>{chunks}</SemiBold>;

/** Use this component to render individual activities or notifications. */
export function Activity({
  id,
  type,
  sourceId,
  sourceUser,
  targetId,
  targetUser,
  createdAt,
  isNotificationRead,
  content,
  postId,
  businessPageId,
  listingSellerId,
  customQueryKey,
  isArchived,
}: GetActivity & {
  customQueryKey?: (string | { archived: boolean } | undefined)[];
  isArchived?: boolean;
}) {
  const t = useTranslations('notifications');
  const { data: session } = useSession();
  const userId = session?.user.id;
  const router = useRouter();
  const { markAsReadMutation, archiveMutation, unarchiveMutation } =
    useNotificationsReadStatusMutations(customQueryKey);
  const { respondMutation } = useFriendRequestMutations();

  // If this is an activity, the `sourceUser.id` is guaranteed to equal the `userId`.
  const isActivity = sourceUser.id === userId;

  const handleArchive = () => {
    archiveMutation.mutate({ notificationId: id });
  };

  const handleUnarchive = () => {
    unarchiveMutation.mutate({ notificationId: id });
  };

  const isNotification = targetUser.id === userId;
  const userToDisplay = isActivity ? targetUser : sourceUser;

  const sourceProperNoun = isActivity ? t('you') : sourceUser.name;
  const sourcePossessiveNoun = isActivity
    ? t('your')
    : sourceUser.gender === 'MALE'
    ? t('his')
    : sourceUser.gender === 'FEMALE'
    ? t('her')
    : t('their');

  const targetProperNoun = isNotification ? t('youLower') : targetUser.name;
  const targetPossessiveNoun = isNotification ? t('your') : t('possessiveName', { name: targetUser.name });

  const isRead = isActivity || isNotificationRead;
  const navigate = (href: string) => () => {
    if (isNotification && userId) {
      trackEvent({
        event_name: EVENTS.NOTIFICATION_OPENED,
        user_id: userId,
        properties: {
          notification_id: id,
          metric_version: 1,
          surface: 'notifications_page',
        } satisfies NotificationOpenedProps,
      });
    }
    router.push(href);

    // Set the notification as read
    if (!isNotification) return;
    markAsReadMutation.mutate({ notificationId: id });
  };

  const handleMarkAsRead = () => {
    if (!isNotification || isRead) return;
    markAsReadMutation.mutate({ notificationId: id });
  };

  if (type === 'CREATE_FOLLOW') {
    // `sourceId` is the `FriendRequest.id` behind this pending notification (see
    // `src/lib/friendRequestActivity.ts`).
    const requestId = sourceId;

    if (isActivity) {
      // Viewing this from the sender's own activity tab — offer to cancel the request.
      const handleCancel = (e: React.MouseEvent) => {
        e.stopPropagation();
        respondMutation.mutate({ notificationId: id, requestId, action: 'cancel' });
      };
      return (
        <ActivityCard
          type={type}
          user={userToDisplay}
          date={new Date(createdAt)}
          isRead={isRead}
          onMarkAsRead={handleMarkAsRead}
          onArchive={handleArchive}
          onUnarchive={handleUnarchive}
          isArchived={isArchived}
          onClick={navigate(`/${targetUser.username}`)}
          actions={<CancelRequestButton onCancel={handleCancel} loading={respondMutation.isPending} />}>
          {t.rich('youSentFriendRequest', { name: targetUser.name, bold })}
        </ActivityCard>
      );
    }

    const handleAccept = (e: React.MouseEvent) => {
      e.stopPropagation();
      respondMutation.mutate({ notificationId: id, requestId, action: 'accept' });
    };
    const handleDecline = (e: React.MouseEvent) => {
      e.stopPropagation();
      respondMutation.mutate({ notificationId: id, requestId, action: 'decline' });
    };
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        onClick={navigate(`/${sourceUser.username}`)}
        actions={
          <AcceptDeclineButtons onAccept={handleAccept} onDecline={handleDecline} loading={respondMutation.isPending} />
        }>
        {t.rich('sentYouFriendRequest', { source: sourceProperNoun, bold })}
      </ActivityCard>
    );
  }

  if (type === 'FRIEND_REQUEST_ACCEPTED') {
    // `sourceUser` is whoever accepted; `targetUser` is the original sender being notified.
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        onClick={navigate(`/${isActivity ? targetUser.username : sourceUser.username}`)}>
        {isActivity
          ? t.rich('youAcceptedFriendRequest', { name: targetUser.name, bold })
          : t.rich('acceptedYourFriendRequest', { source: sourceUser.name, bold })}
      </ActivityCard>
    );
  }

  if (type === 'POST_LIKE') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(`/posts/${targetId}`)}>
        {t.rich('likedPost', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'POST_REPOST') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(`/posts/${targetId}`)}>
        {t.rich('repostedPost', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'POST_QUOTE') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(`/posts/${sourceId}`)}>
        {t.rich('quotedPost', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'POST_MENTION') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(`/posts/${sourceId}`)}>
        {t.rich('mentionedInPost', {
          source: sourceProperNoun,
          target: targetProperNoun,
          possessive: sourcePossessiveNoun,
          bold,
        })}
      </ActivityCard>
    );
  }

  if (type === 'CREATE_COMMENT') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(postId ? `/posts/${postId}` : `/comments/${sourceId}`)}>
        {t.rich('commentedOnPost', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'COMMENT_LIKE') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(postId ? `/posts/${postId}` : `/comments/${targetId}`)}>
        {t.rich('likedComment', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'COMMENT_MENTION') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(postId ? `/posts/${postId}` : `/comments/${sourceId}`)}>
        {t.rich('mentionedInComment', {
          source: sourceProperNoun,
          target: targetProperNoun,
          possessive: sourcePossessiveNoun,
          bold,
        })}
      </ActivityCard>
    );
  }

  if (type === 'CREATE_REPLY') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(postId ? `/posts/${postId}` : `/comments/${sourceId}`)}>
        {t.rich('repliedToComment', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'REPLY_LIKE') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(postId ? `/posts/${postId}` : `/comments/${targetId}`)}>
        {t.rich('likedReply', { source: sourceProperNoun, target: targetPossessiveNoun, bold })}
      </ActivityCard>
    );
  }
  if (type === 'REPLY_MENTION') {
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(postId ? `/posts/${postId}` : `/comments/${sourceId}`)}>
        {t.rich('mentionedInReply', {
          source: sourceProperNoun,
          target: targetProperNoun,
          possessive: sourcePossessiveNoun,
          bold,
        })}
      </ActivityCard>
    );
  }

  if (
    type === 'BUSINESS_PAGE_APPROVED' ||
    type === 'BUSINESS_PAGE_REJECTED' ||
    type === 'BUSINESS_PAGE_BLOCKED' ||
    type === 'AD_SET_APPROVED' ||
    type === 'AD_SET_REJECTED' ||
    type === 'AD_APPROVED' ||
    type === 'AD_REJECTED' ||
    type === 'AD_CAMPAIGN_APPROVED' ||
    type === 'AD_CAMPAIGN_REJECTED' ||
    type === 'ADVERTISER_ACCOUNT_SUBMITTED' ||
    type === 'ADVERTISER_ACCOUNT_APPROVED' ||
    type === 'ADVERTISER_ACCOUNT_REJECTED' ||
    type === 'ADVERTISER_ACCOUNT_SUSPENDED' ||
    type === 'ADVERTISER_WALLET_CREDITED'
  ) {
    const pageHref = type.startsWith('ADVERTISER_')
      ? '/ads-manager/account'
      : type.startsWith('AD_') || type.startsWith('AD_SET_')
      ? '/ads-manager'
      : businessPageId
      ? `/pages/${businessPageId}`
      : '/pages/your-pages';

    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        onClick={navigate(pageHref)}>
        {content}
      </ActivityCard>
    );
  }

  // Moderation notices (checklist item 6): a translated title, then the message the admin
  // side wrote (what was removed, why). Links to Support for questions about the decision.
  if (type === 'CONTENT_REMOVED' || type === 'ACCOUNT_SUSPENDED' || type === 'WARNING') {
    const titleKey =
      type === 'CONTENT_REMOVED'
        ? 'moderationContentRemoved'
        : type === 'ACCOUNT_SUSPENDED'
        ? 'moderationAccountSuspended'
        : 'moderationWarning';
    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        onClick={navigate('/support')}>
        <b>{t(titleKey)}</b>
        {content ? <> — {content}</> : null}
      </ActivityCard>
    );
  }

  // Marketplace. `sourceId` is always the listing id, so every one of these links to
  // the listing and quotes its title.
  if (type.startsWith('MARKETPLACE_')) {
    const marketplaceCopy: Partial<Record<typeof type, React.ReactNode>> = {
      MARKETPLACE_OFFER_RECEIVED: t.rich('marketplaceOfferReceived', {
        source: sourceProperNoun,
        target: targetPossessiveNoun,
        bold,
      }),
      MARKETPLACE_OFFER_ACCEPTED: t.rich(
        targetProperNoun === t('youLower') ? 'marketplaceOfferAcceptedYour' : 'marketplaceOfferAcceptedThe',
        { source: sourceProperNoun, bold },
      ),
      MARKETPLACE_OFFER_DECLINED: t.rich(
        targetProperNoun === t('youLower') ? 'marketplaceOfferDeclinedYour' : 'marketplaceOfferDeclinedThe',
        { source: sourceProperNoun, bold },
      ),
      MARKETPLACE_OFFER_COUNTERED: t.rich('marketplaceOfferCountered', {
        source: sourceProperNoun,
        bold,
      }),
      MARKETPLACE_ITEM_SOLD: t.rich('marketplaceItemSold', {
        source: sourceProperNoun,
        target: targetProperNoun,
        bold,
      }),
      MARKETPLACE_LISTING_SAVED: t.rich('marketplaceListingSaved', {
        source: sourceProperNoun,
        target: targetPossessiveNoun,
        bold,
      }),
      MARKETPLACE_PRICE_DROP: t.rich('marketplacePriceDrop', {
        target: targetProperNoun,
        bold,
      }),
      MARKETPLACE_LISTING_EXPIRING: t.rich('marketplaceListingExpiring', {
        target: targetPossessiveNoun,
        bold,
      }),
      MARKETPLACE_REVIEW_RECEIVED: t.rich('marketplaceReviewReceived', {
        source: sourceProperNoun,
        target: targetProperNoun,
        bold,
      }),
      MARKETPLACE_SAVED_SEARCH_MATCH: t.rich('marketplaceSavedSearchMatch', {
        target: targetPossessiveNoun,
        bold,
      }),
      MARKETPLACE_MESSAGE_RECEIVED: t.rich('marketplaceMessageReceived', {
        source: sourceProperNoun,
        bold,
      }),
    };

    const copy = marketplaceCopy[type];
    if (!copy) return null;

    return (
      <ActivityCard
        type={type}
        user={userToDisplay}
        date={new Date(createdAt)}
        isRead={isRead}
        onMarkAsRead={handleMarkAsRead}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        isArchived={isArchived}
        quote={content ?? undefined}
        onClick={navigate(
          // Messages open the chat itself (`targetId` is the chat id), on whichever inbox side
          // the viewer is on for this listing; everything else opens the listing.
          type === 'MARKETPLACE_MESSAGE_RECEIVED' && targetId
            ? marketplaceChatHref(targetId, userId, listingSellerId)
            : `/marketplace/${sourceId}`,
        )}>
        {copy}
      </ActivityCard>
    );
  }

  return null;
}
