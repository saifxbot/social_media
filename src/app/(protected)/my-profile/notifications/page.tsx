'use client';

import { useState, useEffect, useCallback } from 'react';
import { Bell, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  AmanahButton,
  AmanahSettingsRow,
  AmanahSettingsSection,
  AmanahSwitch,
} from '@/components/shared/amanah';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';

export default function NotificationsTabPage() {
  const t = useTranslations('settings');
  const { showToast } = useToast();
  const [pushSettings, setPushSettings] = useState({
    subscriptions: true,
    comments: true,
    likes: true,
    mentions: true,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/users/me/notification-settings');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setPushSettings({
            subscriptions: data.settings.subscriptions ?? true,
            comments: data.settings.comments ?? true,
            likes: data.settings.likes ?? true,
            mentions: data.settings.mentions ?? true,
          });
        }
      } else {
        showToast({ type: 'error', title: t('couldNotLoadNotificationSettings') });
      }
    } catch (e) {
      console.error('Failed to load notification settings:', e);
      showToast({ type: 'error', title: t('couldNotLoadNotificationSettings') });
    } finally {
      setIsLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const togglePush = (key: keyof typeof pushSettings) => {
    setPushSettings((prev) => ({ ...prev, [key]: !prev[key] }));
    setSavedSuccess(false);
    setSaveError(null);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSavedSuccess(false);
    setSaveError(null);
    try {
      const res = await fetch('/api/users/me/notification-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushSettings),
      });

      if (res.ok) {
        showToast({ type: 'success', title: t('notificationPreferencesSavedToast') });
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 4000);
      } else {
        const data = await res.json().catch(() => null);
        const message = data?.error || t('failedSaveNotificationPreferences');
        showToast({ type: 'error', title: message });
        setSaveError(message);
      }
    } catch (e) {
      console.error('Failed to save notification settings:', e);
      const message = t('failedSaveNotificationPreferencesRetry');
      showToast({ type: 'error', title: message });
      setSaveError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-8 py-2">
      <div>
        <h1 className="text-2xl font-bold text-[var(--amanah-text)]">{t('notificationsSettingsTitle')}</h1>
        <p className="mt-1 text-sm text-[var(--amanah-text-muted)]">{t('notificationsSettingsDescription')}</p>
      </div>

      {savedSuccess && (
        <div className="flex items-center gap-2.5 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm font-semibold text-green-700 dark:text-green-400">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{t('notificationPreferencesSaved')}</span>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-semibold text-red-700 dark:text-red-400">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--amanah-primary)] border-t-transparent" />
        </div>
      ) : (
        <AmanahSettingsSection
          title={t('pushInAppNotifications')}
          description={t('pushInAppDescription')}
          headerAction={
            <div className="bg-[var(--amanah-primary)]/10 flex h-10 w-10 items-center justify-center rounded-xl text-[var(--amanah-primary)]">
              <Bell className="h-5 w-5" />
            </div>
          }>
          <AmanahSettingsRow
            title={t('newSubscriptions')}
            description={t('newSubscriptionsDescription')}
            action={<AmanahSwitch checked={pushSettings.subscriptions} onChange={() => togglePush('subscriptions')} />}
          />

          <AmanahSettingsRow
            title={t('commentsReplies')}
            description={t('commentsRepliesDescription')}
            action={<AmanahSwitch checked={pushSettings.comments} onChange={() => togglePush('comments')} />}
          />

          <AmanahSettingsRow
            title={t('likesEngagement')}
            description={t('likesEngagementDescription')}
            action={<AmanahSwitch checked={pushSettings.likes} onChange={() => togglePush('likes')} />}
          />

          <AmanahSettingsRow
            title={t('mentionsTags')}
            description={t('mentionsTagsDescription')}
            divider={false}
            action={<AmanahSwitch checked={pushSettings.mentions} onChange={() => togglePush('mentions')} />}
          />
        </AmanahSettingsSection>
      )}

      <div className="flex justify-end pt-2">
        <AmanahButton
          variant="primary"
          size="medium"
          onClick={handleSave}
          loading={isSaving}
          disabled={isSaving || isLoading}>
          {t('savePreferences')}
        </AmanahButton>
      </div>
    </div>
  );
}
