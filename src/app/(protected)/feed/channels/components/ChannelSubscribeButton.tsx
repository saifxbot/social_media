'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { AmanahButton } from '@/components/shared/amanah';
import { useSubscribeMutation } from '@/app/(protected)/videos/mutations/useSubscriptionMutation';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/cn';

export function ChannelSubscribeButton({
  handle,
  isSubscribed,
  className,
}: {
  handle: string;
  isSubscribed: boolean;
  className?: string;
}) {
  const t = useTranslations('channels');
  const { showToast } = useToast();
  const { mutate, isPending } = useSubscribeMutation();

  const handleClick = useCallback(() => {
    mutate({ handle, isSubscribed }, { onError: () => showToast({ type: 'error', title: t('subscribeFailed') }) });
  }, [handle, isSubscribed, mutate, showToast, t]);

  return (
    <AmanahButton
      size="small"
      fullWidth
      variant={isSubscribed ? 'ghost' : 'primary'}
      loading={isPending}
      disabled={isPending}
      onClick={handleClick}
      className={cn(
        'rounded-full',
        isSubscribed && 'bg-[var(--amanah-surface-raised)] text-[var(--amanah-text)]',
        className,
      )}>
      {isSubscribed ? t('subscribed') : t('subscribe')}
    </AmanahButton>
  );
}
