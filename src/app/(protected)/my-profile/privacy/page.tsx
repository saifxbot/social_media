'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Info, Loader2 } from 'lucide-react';
import { AmanahSettingsRow, AmanahSettingsSection, AmanahSwitch } from '@/components/shared/amanah';
import { BlockedAccountsList } from '@/features/blocks';
import { useTranslations } from 'next-intl';

type PersistedPrivacySettingKey = 'showSubscriptions' | 'allowMentions' | 'activityOnChannel';

const DEFAULT_PRIVACY_SETTINGS = {
  showSubscriptions: false,
  allowMentions: true,
  activityOnChannel: true,
  adsOnAmanah: true,
};

export default function PrivacyTabPage() {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const [settings, setSettings] = useState(DEFAULT_PRIVACY_SETTINGS);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [hasSettingsError, setHasSettingsError] = useState(false);
  const [savingSetting, setSavingSetting] = useState<PersistedPrivacySettingKey | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  const fetchSettings = useCallback(async () => {
    setIsLoadingSettings(true);
    setHasSettingsError(false);

    try {
      const response = await fetch('/api/users/me/privacy-settings', { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load privacy settings');

      const data = await response.json();
      setSettings((current) => ({
        ...current,
        showSubscriptions: data.settings?.showSubscriptions ?? DEFAULT_PRIVACY_SETTINGS.showSubscriptions,
        allowMentions: data.settings?.allowMentions ?? DEFAULT_PRIVACY_SETTINGS.allowMentions,
        activityOnChannel: data.settings?.activityOnChannel ?? DEFAULT_PRIVACY_SETTINGS.activityOnChannel,
      }));
    } catch (error) {
      console.error('Failed to load privacy settings:', error);
      setHasSettingsError(true);
    } finally {
      setIsLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const toggleSetting = useCallback(
    async (key: PersistedPrivacySettingKey) => {
      if (isLoadingSettings || savingSetting) return;

      const previousValue = settings[key];
      const nextValue = !previousValue;
      setSettings((current) => ({ ...current, [key]: nextValue }));
      setSavingSetting(key);
      setSaveStatus('idle');

      try {
        const response = await fetch('/api/users/me/privacy-settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [key]: nextValue }),
        });
        if (!response.ok) throw new Error('Could not save privacy setting');

        const data = await response.json();
        setSettings((current) => ({ ...current, [key]: data.settings?.[key] ?? nextValue }));
        setSaveStatus('saved');
      } catch (error) {
        console.error('Failed to save privacy setting:', error);
        setSettings((current) => ({ ...current, [key]: previousValue }));
        setSaveStatus('error');
      } finally {
        setSavingSetting(null);
      }
    },
    [isLoadingSettings, savingSetting, settings],
  );

  const toggleShowSubscriptions = useCallback(() => toggleSetting('showSubscriptions'), [toggleSetting]);
  const toggleMentions = useCallback(() => toggleSetting('allowMentions'), [toggleSetting]);
  const toggleActivity = useCallback(() => toggleSetting('activityOnChannel'), [toggleSetting]);
  const toggleAds = useCallback(() => {
    setSettings((current) => ({ ...current, adsOnAmanah: !current.adsOnAmanah }));
  }, []);

  return (
    <div className="space-y-8 py-2">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('privacyTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('privacyDescription')}</p>
      </div>

      {/* Blocked Accounts */}
      <div>
        <h2 className="mb-4 text-lg font-bold text-foreground">{t('blockedAccounts')}</h2>
        <div className="rounded-2xl border border-border/60 bg-card px-6 py-4 shadow-sm">
          <BlockedAccountsList />
        </div>
      </div>

      {/* General Settings */}
      <AmanahSettingsSection
        title={t('general')}
        headerAction={
          <div className="flex items-center gap-3">
            <div aria-live="polite" className="text-xs font-medium">
              {isLoadingSettings ? (
                <span className="flex items-center gap-1.5 text-[var(--amanah-text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {tCommon('loading')}
                </span>
              ) : hasSettingsError ? (
                <button type="button" onClick={fetchSettings} className="text-destructive hover:underline">
                  {t('couldNotLoadSettingsRetry')}
                </button>
              ) : savingSetting ? (
                <span className="flex items-center gap-1.5 text-[var(--amanah-text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('saving')}
                </span>
              ) : saveStatus === 'saved' ? (
                <span className="flex items-center gap-1.5 text-green-600 dark:text-green-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {t('saved')}
                </span>
              ) : saveStatus === 'error' ? (
                <span className="text-destructive">{t('couldNotSaveTryAgain')}</span>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={t('privacyInformation')}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--amanah-primary)] text-white shadow-sm transition-opacity hover:opacity-80">
              <Info className="h-4 w-4" />
            </button>
          </div>
        }>
        <AmanahSettingsRow
          title={t('showMySubscriptions')}
          description={t('showMySubscriptionsDescription')}
          action={
            <AmanahSwitch
              checked={settings.showSubscriptions}
              disabled={isLoadingSettings || hasSettingsError || savingSetting !== null}
              onChange={toggleShowSubscriptions}
            />
          }
        />

        <AmanahSettingsRow
          title={t('allowMentions')}
          description={t('allowMentionsDescription')}
          action={
            <AmanahSwitch
              checked={settings.allowMentions}
              disabled={isLoadingSettings || hasSettingsError || savingSetting !== null}
              onChange={toggleMentions}
            />
          }
        />

        <AmanahSettingsRow
          title={t('activityOnMyChannel')}
          description={t('notifyAboutComments')}
          action={
            <AmanahSwitch
              checked={settings.activityOnChannel}
              disabled={isLoadingSettings || hasSettingsError || savingSetting !== null}
              onChange={toggleActivity}
            />
          }
        />

        <AmanahSettingsRow
          title={t('adsOnAmanah')}
          description={t('adsOnAmanahDescription')}
          divider={false}
          action={
            <AmanahSwitch
              checked={settings.adsOnAmanah}
              onChange={toggleAds}
            />
          }
        />
      </AmanahSettingsSection>
    </div>
  );
}
