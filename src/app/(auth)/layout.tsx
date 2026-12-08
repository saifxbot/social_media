import Image from 'next/image';
import Link from 'next/link';
import { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import LoginLeftImage from '@/vectors/login-left-image.webp';
import NewLogo from '@/vectors/newlogo.svg';
import { AuthFooter } from '@/components/shared/auth';

export default async function Layout({ children }: { children: ReactNode }) {
  const t = await getTranslations('auth');

  return (
    <div className="flex min-h-screen w-full flex-col bg-white text-black dark:bg-[#132032] dark:text-white lg:h-screen lg:flex-row lg:overflow-hidden">
      <div className="relative h-56 w-full shrink-0 bg-[#eef3f2] sm:h-72 lg:h-full lg:w-1/2">
        <Image
          src={LoginLeftImage}
          alt="White mosque domes at sunrise"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover object-[center_32%]"
        />
      </div>

      <section className="flex min-h-screen min-w-0 flex-1 flex-col px-6 py-8 sm:px-10 lg:h-screen lg:min-h-0 lg:w-1/2 lg:overflow-y-auto lg:px-[26px] lg:pb-3 lg:pt-12">
        <div className="flex shrink-0 items-center">
          <Link
            href="/"
            className="inline-flex h-8 w-[120px] items-center overflow-hidden"
            aria-label={t('homeAriaLabel')}>
            <Image src={NewLogo} alt="Amanah" priority className="h-8 w-auto max-w-none" />
          </Link>
        </div>

        <main className="mt-[42px] flex shrink-0 items-start dark:mt-[72px]">{children}</main>

        <AuthFooter />
      </section>
    </div>
  );
}
