'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useToast } from '@/hooks/useToast';
import Button from '@/components/shared/ui/button';
import { TextInput } from '@/components/shared/ui/form';
import { User, Mail, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export default function RegisterCreatorPage() {
  const t = useTranslations('auth');
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();
  const token = params?.id as string;

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');

  // Validate Token Query
  const {
    data: validationData,
    isLoading: isTokenLoading,
    error: tokenError,
  } = useQuery({
    queryKey: ['validateToken', token],
    queryFn: async () => {
      if (!token) throw new Error('Token is missing');
      const response = await fetch(`/api/register-creator/validate?token=${token}`);
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Token validation failed');
      }
      return response.json();
    },
    enabled: !!token,
    retry: false,
  });

  // Submit Application Mutation
  const {
    mutate: submitApplication,
    isPending: isSubmitting,
    isSuccess,
  } = useMutation({
    mutationFn: async (payload: { email: string; name: string; username: string }) => {
      const response = await fetch('/api/register-creator/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, ...payload }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit application');
      }
      return data;
    },
    onSuccess: () => {
      showToast({
        type: 'success',
        title: 'Application Submitted!',
        message: 'Your application has been received and is pending admin review.',
      });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: 'Submission Failed',
        message: err.message || t('somethingWentWrong'),
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !name || !username) {
      showToast({
        type: 'error',
        title: 'Validation Error',
        message: 'All fields are required.',
      });
      return;
    }
    submitApplication({ email, name, username });
  };

  // Loading state
  if (isTokenLoading) {
    return (
      <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-gradient-to-br from-background via-background/95 to-primary/5 px-4 py-12">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="animate-pulse text-sm font-medium text-muted-foreground">Validating your invitation link...</p>
        </div>
      </div>
    );
  }

  // Error/Expired State
  if (tokenError || (validationData && !validationData.valid)) {
    return (
      <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-gradient-to-br from-background via-background/95 to-primary/5 px-4 py-12">
        <div className="w-full max-w-md transform overflow-hidden rounded-2xl border border-destructive/20 bg-card/60 p-8 text-center shadow-2xl backdrop-blur-xl transition-all">
          <div className="mx-auto flex h-16 w-16 animate-bounce items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Link Expired or Already Used
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            The registration link you used is invalid, has expired, or has already been consumed. Please contact an
            administrator to get a new invite.
          </p>
          <div className="mt-8">
            <button
              onClick={() => router.push('/')}
              className="inline-flex w-full justify-center rounded-xl border border-border bg-background/50 px-6 py-3 text-sm font-semibold text-foreground transition-all hover:bg-accent">
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Success State
  if (isSuccess) {
    return (
      <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-gradient-to-br from-background via-background/95 to-primary/5 px-4 py-12">
        <div className="w-full max-w-lg transform overflow-hidden rounded-2xl border border-border/80 bg-card/50 p-8 text-center shadow-2xl backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-6 text-3xl font-bold tracking-tight text-foreground">Application Received!</h2>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
            Jazakallah Khair! Your creator application has been submitted successfully. Our team will review your
            application shortly and send an email with login credentials once approved.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-4 sm:flex-row">
            <button
              onClick={() => router.push('/')}
              className="inline-flex w-full justify-center rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90">
              Go to Home Page
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Render valid registration form
  return (
    <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-gradient-to-br from-background via-background/95 to-primary/5 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-lg transform overflow-hidden rounded-2xl border border-border/80 bg-card/50 p-8 shadow-2xl backdrop-blur-xl transition-all hover:border-primary/20">
        <div className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
            Creator Invitation Valid
          </span>
          <h1 className="mt-3 bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
            Creator Registration
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Complete the form below to submit your application for review.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <TextInput
              label="Full Name"
              value={name}
              onChange={setName}
              placeholder="e.g., Akasha Ahmad"
              Icon={User}
              required
            />
          </div>

          <div>
            <TextInput
              label="Email Address"
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="e.g., creator@amanah.com"
              Icon={Mail}
              required
            />
          </div>

          <div>
            <TextInput
              label="Desired Username"
              value={username}
              onChange={setUsername}
              placeholder="e.g., akasha_creator"
              Icon={User}
              required
            />
          </div>

          <div className="pt-2">
            <Button type="submit" expand="full" shape="pill" loading={isSubmitting} isDisabled={isSubmitting}>
              Submit Application
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
