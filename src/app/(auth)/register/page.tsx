import { getTranslations } from 'next-intl/server';
import { UserAuthForm } from '../UserAuthForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getTranslations('auth');
  return {
    title: `Amanah | ${t('createAccountTitle')}`,
  };
}

export default async function Page() {
  const t = await getTranslations('auth');

  return (
    <div className="w-full">
      <h1 className="mb-5 text-2xl font-semibold leading-8">{t('createAccountTitle')}</h1>
      <UserAuthForm mode="register" />
    </div>
  );
}
