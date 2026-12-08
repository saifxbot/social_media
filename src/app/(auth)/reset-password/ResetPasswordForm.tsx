'use client';

import { AuthPrimaryButton, AuthSuccessState, PasswordInput } from '@/components/shared/auth';
import { useToast } from '@/hooks/useToast';
import { isStrongPassword } from '@/lib/auth/passwordPolicy';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChangeEvent, useCallback, useEffect, useState } from 'react';

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const tCommon = useTranslations('common');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [isValid, setIsValid] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const token = searchParams.get('token');
  const email = searchParams.get('email');

  useEffect(() => {
    if (!token || !email) {
      setIsValid(false);
      showToast({
        type: 'error',
        title: t('invalidResetLink'),
        message: t('invalidResetLinkParams'),
      });
    } else {
      setIsValid(true);
    }
  }, [token, email, showToast, t]);

  const onPasswordChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setErrors((p) => ({ ...p, password: '' }));
  }, []);

  const onConfirmPasswordChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setConfirmPassword(e.target.value);
    setErrors((p) => ({ ...p, confirmPassword: '' }));
  }, []);

  const handleSubmit = useCallback(async () => {
    const err: Record<string, string> = {};

    if (!isValid || !token || !email) {
      showToast({
        type: 'error',
        title: t('invalidRequest'),
        message: t('useValidResetLink'),
      });
      return;
    }

    if (!isStrongPassword(password)) {
      err.password = t('passwordRequirements');
    }

    if (!confirmPassword) {
      err.confirmPassword = t('confirmPasswordRequired');
    }

    if (password && confirmPassword && password !== confirmPassword) {
      err.confirmPassword = t('passwordsDoNotMatch');
    }

    if (Object.keys(err).length > 0) {
      setErrors(err);
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          email,
          newPassword: password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 400) {
          showToast({
            type: 'error',
            title: data.error || t('invalidOrExpiredLink'),
            message: t('requestNewResetLink'),
          });
          setTimeout(() => router.replace('/forgot-password'), 3000);
        } else {
          showToast({ type: 'error', title: data.error || tCommon('somethingWentWrong') });
        }
        setLoading(false);
        return;
      }

      setResetComplete(true);
      showToast({
        type: 'success',
        title: t('passwordResetSuccessful'),
        message: t('signInWithNewPassword'),
      });

      setTimeout(() => router.replace('/login'), 2000);
    } catch (error) {
      showToast({ type: 'error', title: t('errorOccurred') });
      setLoading(false);
    }
  }, [password, confirmPassword, token, email, isValid, showToast, router, t, tCommon]);

  if (!isValid) {
    return (
      <div className="flex w-full min-w-0 max-w-full flex-col items-center text-center">
        <div className="mb-4 rounded-lg border border-destructive bg-destructive/10 p-6 sm:p-8">
          <h3 className="mb-2 text-sm font-semibold text-destructive sm:text-base">{t('invalidResetLink')}</h3>
          <p className="mb-4 text-xs text-muted-foreground sm:text-sm">{t('invalidResetLinkExpired')}</p>
          <Link href="/forgot-password" replace className="inline-block text-xs text-[#5FA0FA] hover:opacity-80 sm:text-sm">
            {t('requestNewLink')}
          </Link>
        </div>
      </div>
    );
  }

  if (resetComplete) {
    return (
      <AuthSuccessState
        icon={
          <div className="relative flex h-20 w-20 items-center justify-center sm:h-24 sm:w-24">
            <span className="absolute inset-0 rounded-full bg-[#5FA0FA]/15" aria-hidden />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#5FA0FA] sm:h-20 sm:w-20">
              <svg className="h-8 w-8 text-white sm:h-10 sm:w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </span>
          </div>
        }
        title={t('resetSuccessTitle')}
        description={<p>{t('resetSuccessRedirect')}</p>}
      />
    );
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col">
      <PasswordInput
        id="reset-password"
        label={t('newPassword')}
        value={password}
        onChange={onPasswordChange}
        placeholder="••••••••"
        error={errors.password}
        helperText={<p className="mt-2 text-xs text-black dark:text-white">{t('passwordMinLengthHint')}</p>}
        containerClassName="mb-7"
      />

      <PasswordInput
        id="reset-confirmPassword"
        label={t('repeatNewPassword')}
        value={confirmPassword}
        onChange={onConfirmPasswordChange}
        placeholder="••••••••"
        error={errors.confirmPassword}
        helperText={
          confirmPassword && password === confirmPassword ? (
            <p className="mt-2 text-xs text-[#34c759]">{t('passwordMatches')}</p>
          ) : null
        }
        containerClassName="mb-11"
      />

      <div>
        <AuthPrimaryButton onClick={handleSubmit} isDisabled={loading}>
          {loading ? t('resettingPassword') : t('logInTitle')}
        </AuthPrimaryButton>
      </div>
    </div>
  );
}
