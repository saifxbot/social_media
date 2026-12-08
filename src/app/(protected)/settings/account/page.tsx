'use client';

import { useState } from 'react';
import Link from 'next/link';
import { DeleteAccountModal } from '@/components/shared/modals';
import { ChangePasswordForm } from '@/app/(protected)/settings/change-password/ChangePasswordForm';
import { useTranslations } from 'next-intl';

export default function AccountSettingsPage() {
  const t = useTranslations('settings');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">{t('accountSettingsTitle')}</h1>
        <p className="mt-2 text-muted-foreground">{t('accountSettingsDescription')}</p>
      </div>

      <div className="space-y-6">
        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="mb-4 text-xl font-semibold">{t('accountInformation')}</h2>
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-muted-foreground">{t('accountInformationHint')}</p>
            </div>
            <Link
              href="/my-profile/account"
              className="inline-block rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90">
              {t('goToProfile')}
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="mb-2 text-xl font-semibold">{t('changePassword')}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t('changePasswordDescription')}</p>
          <div className="max-w-md">
            <ChangePasswordForm />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="mb-4 text-xl font-semibold">{t('privacy')}</h2>
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="mb-2 font-medium">{t('dataCollection')}</h3>
              <p className="text-muted-foreground">{t('dataCollectionIntro')}</p>
              <ul className="ml-6 mt-2 list-disc space-y-1 text-muted-foreground">
                <li>{t('dataCollectionSession')}</li>
                <li>{t('dataCollectionFeature')}</li>
                <li>{t('dataCollectionDevice')}</li>
                <li>{t('dataCollectionLifecycle')}</li>
              </ul>
            </div>
            <div>
              <h3 className="mb-2 font-medium">{t('dataRetention')}</h3>
              <p className="text-muted-foreground">{t('dataRetentionDescription')}</p>
            </div>
          </div>
        </div>

        <div className="rounded-lg border-2 border-destructive/50 bg-destructive/5 p-6">
          <h2 className="mb-4 text-xl font-semibold text-destructive">{t('dangerZone')}</h2>
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 font-medium">{t('deleteAccount')}</h3>
              <p className="mb-4 text-sm text-muted-foreground">{t('deleteAccountDescription')}</p>
              <button
                onClick={() => setShowDeleteModal(true)}
                className="rounded-lg border-2 border-destructive bg-background px-4 py-2 font-medium text-destructive hover:bg-destructive hover:text-destructive-foreground">
                {t('deleteMyAccount')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <DeleteAccountModal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)} />
    </div>
  );
}
