import Link from 'next/link';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ChangePasswordForm } from './ChangePasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('settings');
  return { title: `Amanah | ${t('changePassword')}` };
}

export default async function Page() {
  const t = await getTranslations('settings');

  return (
    <>
      <div className="mb-6">
        <Link href="/my-profile/account" className="text-sm text-muted-foreground hover:text-primary-accent">
          ← {t('backToSettings')}
        </Link>
      </div>
      <h1 className="mb-5 text-5xl font-bold">{t('changePassword')}</h1>
      <p className="mb-4 text-lg text-muted-foreground">{t('changePasswordDescription')}</p>
      <div className="max-w-md">
        <Suspense fallback={<div className="h-32 w-full" />}>
          <ChangePasswordForm />
        </Suspense>
      </div>
    </>
  );
}
