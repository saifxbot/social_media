import Image from 'next/image';
import { ReactNode } from 'react';
import NewLogo from '@/vectors/newlogo.svg';

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-black dark:bg-[#132032] dark:text-white">
      <header className="mx-auto flex w-full max-w-4xl items-center px-6 pt-8">
        <Image src={NewLogo} alt="Amanah" priority className="h-8 w-auto" />
      </header>
      <main className="mx-auto w-full max-w-4xl px-6 pb-32 pt-8">{children}</main>
    </div>
  );
}
