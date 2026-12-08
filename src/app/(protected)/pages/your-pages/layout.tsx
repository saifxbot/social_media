import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages');
  return { title: t('yourPagesMetaTitle') };
}

export default function YourPagesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
