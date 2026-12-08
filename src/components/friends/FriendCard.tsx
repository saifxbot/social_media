'use client';

import React, { useState } from 'react';
import { Mail, UserPlus, UserCheck, UserX, Clock, Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { GetUser } from '@/types/definitions';
import { useFriendsMutations, useDismissFriendSuggestion } from '@/features/friends';
import { AmanahBadge, AmanahButton, AmanahFriendCard } from '@/components/shared/amanah';
import { useOpenDirectMessage } from '@/hooks/useOpenDirectMessage';

interface FriendCardProps {
  user: GetUser;
  isSuggestion?: boolean;
  canDismiss?: boolean;
}

export function FriendCard({ user, isSuggestion = false, canDismiss = false }: FriendCardProps) {
  const t = useTranslations('friends');
  const tCommon = useTranslations('common');
  const openDirectMessage = useOpenDirectMessage();
  const [isOpeningChat, setIsOpeningChat] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const dismissSuggestion = useDismissFriendSuggestion();

  const targetUserId = user.id;
  const { friendStatus } = user;
  const requestId = user.pendingRequestId;
  const {
    sendRequestMutation,
    cancelRequestMutation,
    acceptRequestMutation,
    declineRequestMutation,
    unfriendMutation,
  } = useFriendsMutations({ targetUserId });

  const isProcessing =
    sendRequestMutation.isPending ||
    cancelRequestMutation.isPending ||
    acceptRequestMutation.isPending ||
    declineRequestMutation.isPending ||
    unfriendMutation.isPending ||
    dismissSuggestion.isPending;

  const runMutation = async (fn: () => Promise<unknown>) => {
    setErrorMsg(null);
    try {
      await fn();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('failedFriendStatus'));
    }
  };

  const handleMessage = async (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (isOpeningChat) return;
    setIsOpeningChat(true);
    try {
      await openDirectMessage(targetUserId);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('failedOpenConversation'));
    } finally {
      setIsOpeningChat(false);
    }
  };

  const profileUrl = user.username ? `/${user.username}` : '#';

  const requestActions = requestId ? (
    <>
      <AmanahButton
        className="min-w-max flex-auto whitespace-nowrap"
        size="small"
        variant="primary"
        onClick={() => runMutation(() => acceptRequestMutation.mutateAsync({ requestId }))}
        loading={isProcessing}
        leadingIcon={<Check className="h-3.5 w-3.5" />}>
        {t('accept')}
      </AmanahButton>
      <AmanahButton
        className="min-w-max flex-auto whitespace-nowrap"
        variant="outline"
        size="small"
        onClick={() => runMutation(() => declineRequestMutation.mutateAsync({ requestId }))}
        loading={isProcessing}
        leadingIcon={<X className="h-3.5 w-3.5" />}>
        {t('decline')}
      </AmanahButton>
    </>
  ) : null;

  const outgoingActions = requestId ? (
    <AmanahButton
      className="min-w-max flex-auto whitespace-nowrap"
      size="small"
      variant="outline"
      onClick={() => runMutation(() => cancelRequestMutation.mutateAsync({ requestId }))}
      loading={isProcessing}
      leadingIcon={<Clock className="h-3.5 w-3.5" />}>
      {t('cancelRequest')}
    </AmanahButton>
  ) : null;

  const suggestionActions = (
    <div className="flex w-full flex-wrap gap-2">
      {friendStatus === 'PENDING_INCOMING' && requestActions}
      {friendStatus === 'PENDING_OUTGOING' && outgoingActions}
      {friendStatus === 'NONE' && (
        <AmanahButton
          className="min-w-max flex-auto whitespace-nowrap"
          size="small"
          variant="primary"
          onClick={() => runMutation(() => sendRequestMutation.mutateAsync())}
          loading={isProcessing}
          leadingIcon={<UserPlus className="h-3.5 w-3.5" />}>
          {t('addFriend')}
        </AmanahButton>
      )}
      {friendStatus === 'FRIENDS' && (
        <AmanahButton
          className="min-w-max flex-auto whitespace-nowrap"
          size="small"
          variant="secondary"
          disabled
          leadingIcon={<UserCheck className="h-3.5 w-3.5" />}>
          {t('friends')}
        </AmanahButton>
      )}

      {canDismiss && (
        <AmanahButton
          variant="ghost"
          size="small"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setErrorMsg(null);
            dismissSuggestion.mutate(targetUserId, {
              onError: (err) => {
                setErrorMsg(err instanceof Error ? err.message : t('failedFriendStatus'));
              },
            });
          }}
          loading={dismissSuggestion.isPending}
          aria-label={t('removeSuggestion')}
          className="shrink-0 px-2"
          leadingIcon={<UserX className="h-3.5 w-3.5" />}>
          <span className="sr-only">{t('dismiss')}</span>
        </AmanahButton>
      )}
    </div>
  );

  return (
    <AmanahFriendCard
      name={user.name ?? t('anonymousUser')}
      username={user.username}
      avatar={user.profilePhoto}
      coverPhoto={user.coverPhoto}
      profileHref={profileUrl}
      bio={user.bio}
      meta={user.followerCount !== undefined ? t('followersCount', { count: user.followerCount }) : undefined}
      badge={
        user.gender === 'MALE' || user.gender === 'FEMALE' ? (
          <AmanahBadge variant="neutral">
            {user.gender === 'MALE' ? tCommon('genderMale') : tCommon('genderFemale')}
          </AmanahBadge>
        ) : undefined
      }
      error={errorMsg}
      actions={
        isSuggestion ? (
          suggestionActions
        ) : (
          <div className="flex w-full flex-wrap gap-2">
            <AmanahButton
              className="min-w-max flex-auto whitespace-nowrap"
              variant="outline"
              size="small"
              onClick={handleMessage}
              loading={isOpeningChat}
              leadingIcon={<Mail className="h-3.5 w-3.5 shrink-0" />}>
              {t('message')}
            </AmanahButton>

            <AmanahButton
              className="min-w-max flex-auto whitespace-nowrap"
              variant="outline"
              size="small"
              onClick={() => runMutation(() => unfriendMutation.mutateAsync())}
              loading={isProcessing}>
              {t('unfriend')}
            </AmanahButton>
          </div>
        )
      }
    />
  );
}
