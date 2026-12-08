import { ReactNode } from 'react';

type AuthSuccessStateProps = {
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  className?: string;
};

export function AuthSuccessState({ icon, title, description, className = '' }: AuthSuccessStateProps) {
  return (
    <div className={`flex min-h-[510px] w-full flex-col items-center justify-center pb-10 text-center ${className}`}>
      <div className="mb-8">{icon}</div>
      <h2 className="mb-3 text-2xl font-medium leading-8 text-black dark:text-white">{title}</h2>
      <div className="max-w-[440px] text-base leading-6 text-[#8e8e93]">{description}</div>
    </div>
  );
}
