import { MyProfileForm } from '@/components/new-profile';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata() {
  const t = await getTranslations('settings');
  return {
    title: t('accountMetaTitle'),
    description: t('accountMetaDescription'),
  };
}

export default async function AccountTabPage() {
  const t = await getTranslations('settings');

  return (
    <div className="w-full">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">{t('accountTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('accountDescription')}</p>
      </div>
      <MyProfileForm hideBackButton />
    </div>
  );
}
