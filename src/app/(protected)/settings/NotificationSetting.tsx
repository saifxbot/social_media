'use client';

import React, { useState } from 'react';
import {
  AmanahSettingsRow,
  AmanahSettingsSection,
  AmanahSwitch,
} from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import LanguageDropdown from './LanguageDropdown';

const NotificationSetting = () => {
  const t = useTranslations('settings');
  const [settings, setSettings] = useState({
    subscriptions: true,
    mentions: true,
    recommended: true,
    reusingContent: true,
    activityOnChannel: true,
    promotional: false,
    activityOnComments: true,
    emailActivity: true,
    generalUpdates: true,
    creatorUpdates: false,
  });

  const toggle = (key: keyof typeof settings) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="min-h-screen bg-transparent">
      <div className="max-w-3xl space-y-6 px-3 py-4 sm:px-6">
        <header className="mb-4">
          <h1 className="text-xl font-bold text-[var(--amanah-text)]">{t('notificationsTitle')}</h1>
          <p className="text-sm text-[var(--amanah-text-muted)]">{t('notificationsDescription')}</p>
        </header>

        <AmanahSettingsSection title={t('general')}>
          <AmanahSettingsRow
            title={t('subscriptions')}
            description={t('subscriptionsDescription')}
            action={<AmanahSwitch checked={settings.subscriptions} onChange={() => toggle('subscriptions')} />}
          />
          <AmanahSettingsRow
            title={t('mentions')}
            description={t('mentionsDescription')}
            action={<AmanahSwitch checked={settings.mentions} onChange={() => toggle('mentions')} />}
          />
          <AmanahSettingsRow
            title={t('recommendedVideos')}
            description={t('recommendedVideosDescription')}
            action={<AmanahSwitch checked={settings.recommended} onChange={() => toggle('recommended')} />}
          />
          <AmanahSettingsRow
            title={t('reusingContent')}
            description={t('reusingContentDescription')}
            action={<AmanahSwitch checked={settings.reusingContent} onChange={() => toggle('reusingContent')} />}
          />
          <AmanahSettingsRow
            title={t('activityOnChannel')}
            description={t('activityOnChannelDescription')}
            action={
              <AmanahSwitch checked={settings.activityOnChannel} onChange={() => toggle('activityOnChannel')} />
            }
          />
          <AmanahSettingsRow
            title={t('promotional')}
            description={t('promotionalDescription')}
            action={<AmanahSwitch checked={settings.promotional} onChange={() => toggle('promotional')} />}
          />
          <AmanahSettingsRow
            title={t('activityOnComments')}
            description={t('activityOnCommentsDescription')}
            divider={false}
            action={
              <AmanahSwitch checked={settings.activityOnComments} onChange={() => toggle('activityOnComments')} />
            }
          />
        </AmanahSettingsSection>

        <AmanahSettingsSection title={t('emailNotifications')}>
          <AmanahSettingsRow
            title={t('emailActivity')}
            description={t('emailActivityDescription')}
            action={<AmanahSwitch checked={settings.emailActivity} onChange={() => toggle('emailActivity')} />}
          />
          <AmanahSettingsRow
            title={t('generalUpdates')}
            description={t('generalUpdatesDescription')}
            action={<AmanahSwitch checked={settings.generalUpdates} onChange={() => toggle('generalUpdates')} />}
          />
          <AmanahSettingsRow
            title={t('creatorUpdates')}
            description={t('creatorUpdatesDescription')}
            divider={false}
            action={<AmanahSwitch checked={settings.creatorUpdates} onChange={() => toggle('creatorUpdates')} />}
          />
          <div className="pt-4">
            <LanguageDropdown />
          </div>
        </AmanahSettingsSection>
      </div>
    </div>
  );
};

export default NotificationSetting;
