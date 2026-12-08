import { getTranslations } from 'next-intl/server';
import { UserAuthForm } from '../UserAuthForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getTranslations('auth');
  return {
    title: `Amanah | ${t('logInTitle')}`,
  };
}

export default async function Page(props: { searchParams: Promise<{ revoked?: string }> }) {
  const t = await getTranslations('auth');
  // Set by middleware when it signs out a revoked session or sanctioned user (checklist item 7).
  const { revoked } = await props.searchParams;

  return (
    <div className="w-full">
      <h1 className="mb-6 text-2xl font-semibold leading-8">{t('logInTitle')}</h1>
      {revoked === '1' && (
        <p role="status" className="mb-6 rounded-lg border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
          {t('sessionRevoked')}
        </p>
      )}
      <UserAuthForm mode="login" />
    </div>
  );
}
