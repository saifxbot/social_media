import Link from 'next/link';
import { BookOpen, CircleHelp, FileText, MessageCircle, ShieldCheck } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata() {
  const t = await getTranslations('support');
  return {
    title: t('metaTitle'),
  };
}

export default async function SupportPage() {
  const t = await getTranslations('support');

  const supportTopics = [
    {
      title: t('gettingStarted'),
      description: t('gettingStartedDescription'),
      icon: BookOpen,
    },
    {
      title: t('accountAndPrivacy'),
      description: t('accountAndPrivacyDescription'),
      icon: ShieldCheck,
    },
    {
      title: t('communityGuidelines'),
      description: t('communityGuidelinesDescription'),
      icon: FileText,
    },
  ];

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <section className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-10">
        <div className="max-w-2xl">
          <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CircleHelp className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{t('howCanWeHelp')}</h1>
          <p className="mt-3 text-base text-muted-foreground">{t('intro')}</p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {supportTopics.map(({ title, description, icon: Icon }) => (
            <article key={title} className="rounded-2xl border border-border bg-background p-5">
              <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="mt-4 font-semibold text-foreground">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
            </article>
          ))}
        </div>

        <div className="mt-8 flex flex-col justify-between gap-4 rounded-2xl bg-muted p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-foreground">{t('needMoreHelp')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('needMoreHelpDescription')}</p>
          </div>
          <Link
            href="/my-profile"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {t('openSettings')}
          </Link>
        </div>
      </section>
    </main>
  );
}
