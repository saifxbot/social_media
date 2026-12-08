'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/useToast';
import { isStrongPassword } from '@/lib/auth/passwordPolicy';
import { Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { TextInput } from '@/components/shared/ui/form';
import Button from '@/components/shared/ui/button';
import { useTranslations } from 'next-intl';

export default function ForceChangePasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const t = useTranslations('auth');
  const tSettings = useTranslations('settings');
  const tCommon = useTranslations('common');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLoading(true);
      setCurrentError(null);
      setNewError(null);
      setConfirmError(null);

      if (!currentPassword) {
        setCurrentError('Current password is required');
        setLoading(false);
        return;
      }

      if (!isStrongPassword(newPassword)) {
        setNewError(t('passwordRequirements'));
        setLoading(false);
        return;
      }

      if (newPassword !== confirmPassword) {
        setConfirmError(t('passwordsDoNotMatch'));
        setLoading(false);
        return;
      }

      if (currentPassword === newPassword) {
        setNewError('New password must be different from current password');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword,
            newPassword,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          if (response.status === 401) {
            setCurrentError(data.error || 'Current password is incorrect');
          } else if (response.status === 400) {
            if (data.error?.includes('different')) {
              setNewError(data.error);
            } else {
              showToast({ type: 'error', title: data.error || tCommon('somethingWentWrong') });
            }
          } else {
            showToast({ type: 'error', title: data.error || tCommon('somethingWentWrong') });
          }
          setLoading(false);
          return;
        }

        showToast({
          type: 'success',
          title: 'Password Updated',
          message: 'Your password has been changed successfully. Redirecting you to feed...',
        });

        // Force session refresh or redirect
        router.refresh();
        setTimeout(() => {
          router.push('/feed');
        }, 1500);
      } catch (error) {
        showToast({ type: 'error', title: t('errorOccurred') });
        setLoading(false);
      }
    },
    [currentPassword, newPassword, confirmPassword, showToast, router, t, tCommon],
  );

  return (
    <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-gradient-to-br from-background via-background/95 to-primary/5 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md transform overflow-hidden rounded-2xl border border-border/80 bg-card/50 p-8 shadow-2xl backdrop-blur-xl transition-all hover:border-primary/20">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
            Update Password
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This is your first login with temporary credentials. For security reasons, please change your password to
            continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <TextInput
              value={currentPassword}
              onChange={setCurrentPassword}
              label="Temporary Password"
              errorMessage={currentError || undefined}
              Icon={Lock}
              type="password"
              required
            />
          </div>

          <div>
            <TextInput
              value={newPassword}
              onChange={setNewPassword}
              label={tSettings('newPassword')}
              errorMessage={newError || undefined}
              Icon={Lock}
              type="password"
              required
            />
          </div>

          <div>
            <TextInput
              value={confirmPassword}
              onChange={setConfirmPassword}
              label={t('confirmPassword')}
              errorMessage={confirmError || undefined}
              Icon={Lock}
              type="password"
              required
            />
          </div>

          <div className="pt-2">
            <Button type="submit" expand="full" shape="pill" Icon={RotateCcw} loading={loading} isDisabled={loading}>
              Change Password & Continue
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
