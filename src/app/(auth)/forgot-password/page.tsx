import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('auth');
  return {
    title: `Amanah | ${t('forgotPasswordPageTitle')}`,
  };
}

export default function Page() {
  return (
    <div className="w-full max-w-full pt-8">
      <Suspense fallback={<div className="h-32 w-full" />}>
        <ForgotPasswordForm />
      </Suspense>
    </div>
  );
}
