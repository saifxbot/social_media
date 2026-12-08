import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ResetPasswordForm } from './ResetPasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('auth');
  return {
    title: `Amanah | ${t('resetPasswordPageTitle')}`,
  };
}

export default async function Page() {
  const t = await getTranslations('auth');

  return (
    <div className="w-full max-w-full pt-8">
      <h1 className="mb-7 text-2xl font-semibold leading-8 text-black dark:text-white">{t('resetPasswordTitle')}</h1>
      <Suspense fallback={<div className="h-32 w-full" />}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
