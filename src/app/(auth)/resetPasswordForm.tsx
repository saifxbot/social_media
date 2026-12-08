'use client';

import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/useToast';
import { isStrongPassword } from '@/lib/auth/passwordPolicy';
import { Hide, View } from '@/svg_components';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const inputLabelClass = 'mb-0.5 block text-[10px] font-normal text-[#8E8E93]';
const inputClass =
  'w-full min-w-0 max-w-full rounded-lg border-0 bg-[#F0F0F0] px-3 py-2 text-[14px] text-[#0F172A] outline-none placeholder:text-[#64748B] focus:ring-2 focus:ring-[#5FA0FA]/30';

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [isValid, setIsValid] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const token = searchParams?.get('token') ?? null;
  const email = searchParams?.get('email') ?? null;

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

  const onPasswordChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setErrors((p) => ({ ...p, password: '' }));
  }, []);

  const onConfirmPasswordChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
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
          showToast({ type: 'error', title: data.error || t('somethingWentWrong') });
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
    } catch {
      showToast({ type: 'error', title: t('errorOccurred') });
      setLoading(false);
    }
  }, [password, confirmPassword, token, email, isValid, showToast, router, t]);

  const errorClass = 'mt-0.5 text-xs font-medium text-destructive-foreground sm:text-sm';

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
      <div className="flex w-full min-w-0 max-w-full flex-col items-center text-center">
        <div className="mb-4 flex flex-col items-center sm:mb-5">
          <div className="relative flex h-20 w-20 flex-shrink-0 items-center justify-center sm:h-24 sm:w-24">
            <span className="absolute inset-0 rounded-full bg-[#5FA0FA]/15" aria-hidden />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#5FA0FA] sm:h-20 sm:w-20">
              <svg className="h-8 w-8 text-white sm:h-10 sm:w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </span>
          </div>
        </div>
        <h3 className="mb-1 text-[14px] font-medium text-foreground sm:text-[16px]">{t('resetSuccessTitle')}</h3>
        <p className="mb-4 text-[12px] text-muted-foreground sm:mb-5 sm:text-[14px]">{t('resetSuccessRedirect')}</p>
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col">
      <div className="mb-3">
        <label htmlFor="reset-password" className={inputLabelClass}>
          {t('newPassword')}
        </label>
        <div className="relative">
          <input
            id="reset-password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={onPasswordChange}
            placeholder="••••••••"
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8E93] hover:text-foreground"
            aria-label={showPassword ? t('hidePassword') : t('showPassword')}>
            {showPassword ? <Hide className="h-4 w-4 sm:h-5 sm:w-5" /> : <View className="h-4 w-4 sm:h-5 sm:w-5" />}
          </button>
        </div>
        {errors.password && <div className={errorClass}>{errors.password}</div>}
      </div>

      <div className="mb-3">
        <label htmlFor="reset-confirmPassword" className={inputLabelClass}>
          {t('confirmPassword')}
        </label>
        <div className="relative">
          <input
            id="reset-confirmPassword"
            type={showConfirmPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={onConfirmPasswordChange}
            placeholder="••••••••"
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8E93] hover:text-foreground"
            aria-label={showConfirmPassword ? t('hidePassword') : t('showPassword')}>
            {showConfirmPassword ? (
              <Hide className="h-4 w-4 sm:h-5 sm:w-5" />
            ) : (
              <View className="h-4 w-4 sm:h-5 sm:w-5" />
            )}
          </button>
        </div>
        {errors.confirmPassword && <div className={errorClass}>{errors.confirmPassword}</div>}
      </div>

      <div className="mb-3">
        <Button onClick={handleSubmit} disabled={loading} className="w-full">
          {loading ? t('resettingPassword') : t('resetPasswordButton')}
        </Button>
      </div>

      <div className="text-center">
        <Link href="/login" replace className="text-xs text-muted-foreground hover:text-primary-accent sm:text-sm">
          {t('signIn')}
        </Link>
      </div>
    </div>
  );
}
