'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreateChannelForm } from '@/components/channel';

export default function PublicCreateChannelPage() {
  const router = useRouter();
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdHandle, setCreatedHandle] = useState('');

  const handleSuccess = () => {
    setIsSuccess(true);
  };

  const handleCancel = () => {
    router.push('/');
  };

  return (
    <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-gradient-to-br from-background via-background/95 to-primary/5 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-2xl transform overflow-hidden rounded-2xl border border-border/80 bg-card/50 p-8 shadow-2xl backdrop-blur-xl transition-all hover:border-primary/20">
        {!isSuccess ? (
          <>
            <div className="mb-8 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                Public Access
              </span>
              <h1 className="mt-3 bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
                Create a Channel
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">Set up your channel now. No registration required.</p>
            </div>

            <div className="rounded-xl border border-border bg-background/30 p-6 backdrop-blur-sm">
              <CreateChannelForm onSuccess={handleSuccess} onCancelClick={handleCancel} />
            </div>
          </>
        ) : (
          <div className="py-12 text-center">
            <div className="mx-auto flex h-16 w-16 animate-bounce items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
              <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="mt-6 text-3xl font-bold tracking-tight text-foreground">Channel Created Successfully!</h2>
            <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
              Your public channel has been configured and is ready for use. You can now explore channels or go to the
              landing page.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-4 sm:flex-row">
              <button
                onClick={() => router.push('/channels')}
                className="inline-flex justify-center rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md">
                Explore Channels
              </button>
              <button
                onClick={() => router.push('/')}
                className="inline-flex justify-center rounded-xl border border-border bg-background/50 px-6 py-3 text-sm font-semibold text-foreground transition-all hover:bg-accent">
                Back to Home
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
