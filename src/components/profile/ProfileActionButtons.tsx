'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useOverlayTriggerState } from 'react-stately';
import { useTranslations } from 'next-intl';
import { useFriendsMutations } from '@/features/friends';
import { useUserQuery } from '@/features/profile';
import { useUserBlockMutations } from '@/features/blocks';
import { useRouter } from 'next/navigation';
import { Mail, UserCheck, UserPlus, Clock, Check, X, MoreHorizontal, Ban, Flag } from 'lucide-react';
import { AmanahButton, AmanahMenu, AmanahMenuItem } from '@/components/shared/amanah';
import { useDialogs } from '@/hooks/useDialogs';
import { useOpenDirectMessage } from '@/hooks/useOpenDirectMessage';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { ReportDialog } from '@/components/shared/report/ReportDialog';
import { evaluateGenderInteraction, toDirectMessageGenderResult } from '@/lib/genderEvaluation';
import { useToast } from '@/hooks/useToast';
import { Popover } from '@/components/shared/ui/overlay/Popover';

export function ProfileActionButtons({ targetUserId }: { targetUserId: string }) {
  const t = useTranslations('common');
  const tReports = useTranslations('reports');
  const [currentUser] = useSessionUserData();
  const { data: targetUser, isPending: isUserLoading } = useUserQuery(targetUserId);
  const friendStatus = targetUser?.friendStatus ?? 'NONE';
  const requestId = targetUser?.pendingRequestId ?? null;

  const genderCheck = useMemo(() => {
    if (!currentUser || !targetUser) return null;
    if (currentUser.id === targetUser.id) return null;
    return evaluateGenderInteraction(
      {
        gender: currentUser.gender as any,
        isVerifiedChannelOwner: currentUser.isVerifiedChannelOwner,
      },
      {
        gender: targetUser.gender as any,
        isVerifiedChannelOwner: targetUser.isVerifiedChannelOwner,
      },
    );
  }, [currentUser, targetUser]);
  const isGenderRestricted =
    genderCheck && !genderCheck.isAllowed
      ? genderCheck.reason || 'Cross-gender interaction is restricted between personal profiles.'
      : false;
  const messageRestriction =
    genderCheck && !genderCheck.isAllowed ? toDirectMessageGenderResult(genderCheck).reason || isGenderRestricted : false;
  const {
    sendRequestMutation,
    cancelRequestMutation,
    acceptRequestMutation,
    declineRequestMutation,
    unfriendMutation,
  } = useFriendsMutations({ targetUserId });
  const { blockMutation } = useUserBlockMutations();
  const { confirm } = useDialogs();
  const router = useRouter();
  const openDirectMessage = useOpenDirectMessage();
  const { showToast } = useToast();
  const [isHovered, setIsHovered] = useState(false);
  const menuState = useOverlayTriggerState({});
  const { isOpen: menuOpen, setOpen: setMenuOpen } = menuState;
  const [reportOpen, setReportOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleBlock = useCallback(() => {
    setMenuOpen(false);
    const displayName = targetUser?.name || targetUser?.username || 'this user';
    confirm({
      title: `Block ${displayName}?`,
      message:
        "They won't be able to see your profile, posts, or message you, and you won't see theirs. You can unblock them later from Friends > Blocked.",
      onConfirm: () => {
        blockMutation.mutate(targetUserId, {
          onSuccess: () => router.push('/friends'),
        });
      },
    });
  }, [blockMutation, confirm, router, setMenuOpen, targetUser?.name, targetUser?.username, targetUserId]);

  const isPending =
    isUserLoading ||
    sendRequestMutation.isPending ||
    cancelRequestMutation.isPending ||
    acceptRequestMutation.isPending ||
    declineRequestMutation.isPending ||
    unfriendMutation.isPending;

  const handleMessage = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      openDirectMessage(targetUserId).catch((error) => {
        showToast({ title: error instanceof Error ? error.message : t('somethingWentWrong'), type: 'error' });
      });
    },
    [openDirectMessage, targetUserId, showToast, t],
  );

  const handlePrimaryClick = useCallback(() => {
    if (friendStatus === 'FRIENDS') {
      unfriendMutation.mutate();
    } else if (friendStatus === 'PENDING_OUTGOING' && requestId) {
      cancelRequestMutation.mutate({ requestId });
    } else if (friendStatus === 'NONE') {
      sendRequestMutation.mutate();
    }
  }, [friendStatus, requestId, unfriendMutation, cancelRequestMutation, sendRequestMutation]);

  return (
    <div className="flex flex-row items-center gap-2">
      {friendStatus === 'PENDING_INCOMING' && requestId ? (
        <>
          <AmanahButton
            onClick={() => acceptRequestMutation.mutate({ requestId })}
            disabled={isPending}
            loading={isPending}
            variant="primary"
            size="small"
            leadingIcon={<Check className="h-4 w-4" />}>
            {t('accept')}
          </AmanahButton>
          <AmanahButton
            onClick={() => declineRequestMutation.mutate({ requestId })}
            disabled={isPending}
            variant="outline"
            size="small"
            leadingIcon={<X className="h-4 w-4" />}>
            {t('decline')}
          </AmanahButton>
        </>
      ) : (
        <AmanahButton
          onClick={handlePrimaryClick}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          disabled={isPending || (Boolean(isGenderRestricted) && friendStatus === 'NONE')}
          loading={isPending}
          title={Boolean(isGenderRestricted) && friendStatus === 'NONE' ? String(isGenderRestricted) : undefined}
          variant={friendStatus === 'FRIENDS' ? (isHovered ? 'danger' : 'outline') : 'primary'}
          size="small"
          leadingIcon={
            !isPending ? (
              friendStatus === 'FRIENDS' ? (
                <UserCheck className="h-4 w-4" />
              ) : friendStatus === 'PENDING_OUTGOING' ? (
                <Clock className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )
            ) : undefined
          }>
          {friendStatus === 'FRIENDS'
            ? isHovered
              ? t('unfriend')
              : t('friends')
            : friendStatus === 'PENDING_OUTGOING'
            ? isHovered
              ? t('cancelRequest')
              : t('requested')
            : Boolean(isGenderRestricted) && friendStatus === 'NONE'
            ? t('restricted')
            : t('addFriend')}
        </AmanahButton>
      )}

      <AmanahButton
        type="button"
        variant="outline"
        size="small"
        onClick={handleMessage}
        disabled={Boolean(messageRestriction)}
        title={messageRestriction ? String(messageRestriction) : 'Send Message'}
        aria-label="Send Message"
        className="rounded-full !p-2.5">
        <Mail className="h-4 w-4" />
      </AmanahButton>

      <div ref={menuRef} className="relative">
        <AmanahButton
          type="button"
          variant="outline"
          size="small"
          onClick={menuState.toggle}
          aria-label="More options"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="rounded-full !p-2.5">
          <MoreHorizontal className="h-4 w-4" />
        </AmanahButton>

        {menuOpen && (
          <Popover
            state={menuState}
            triggerRef={menuRef}
            placement="bottom end"
            shouldFlip
            offset={8}
            containerPadding={8}
            className="z-[100] !mt-0 w-[200px] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain">
            <AmanahMenu fullWidth>
              <AmanahMenuItem
                onClick={() => {
                  setMenuOpen(false);
                  setReportOpen(true);
                }}
                icon={<Flag className="h-5 w-5" />}
                className="!px-4 !py-2.5">
                {t('report')}
              </AmanahMenuItem>
              <AmanahMenuItem
                onClick={handleBlock}
                disabled={blockMutation.isPending}
                icon={<Ban className="h-5 w-5 text-[var(--amanah-accent-red)]" />}
                className="!px-4 !py-2.5 !text-[var(--amanah-accent-red)]">
                {t('block')}
              </AmanahMenuItem>
            </AmanahMenu>
          </Popover>
        )}
      </div>

      {reportOpen && (
        <ReportDialog
          targetType="USER"
          targetId={targetUserId}
          title={tReports('reportUser')}
          open={reportOpen}
          onOpenChange={setReportOpen}
        />
      )}
    </div>
  );
}
