'use client';

import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { z } from 'zod';
import Link from 'next/link';

const inputLabelClass = 'mb-0.5 block text-[10px] font-normal text-[#8E8E93]';
const inputClass =
  'w-full min-w-0 max-w-full rounded-lg border-0 bg-[#F0F0F0] px-3 py-2 text-[14px] text-[#0F172A] outline-none placeholder:text-[#64748B] focus:ring-2 focus:ring-[#5FA0FA]/30';

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const router = useRouter();
  const { showToast } = useToast();

  const onEmailChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    setErrors((p) => ({ ...p, email: '' }));
  }, []);

  const onSubmit = useCallback(async () => {
    const err: Record<string, string> = {};
    const emailResult = z.string().trim().email().safeParse(email);
    if (!emailResult.success) err.email = emailResult.error.issues[0].message;

    if (Object.keys(err).length > 0) {
      setErrors(err);
      return;
    }
    setErrors({});
    setLoading(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrors({ email: data?.error ?? t('somethingWentWrong') });
        setLoading(false);
        return;
      }

      setSubmitted(true);
      showToast({
        type: 'success',
        title: t('checkYourEmail'),
        message: t('resetInstructionsSent'),
      });
    } catch {
      setErrors({ email: t('somethingWentWrong') });
    } finally {
      setLoading(false);
    }
  }, [email, showToast, t]);

  const errorClass = 'mt-0.5 text-xs font-medium text-destructive-foreground sm:text-sm';

  if (submitted) {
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
        <h3 className="mb-1 text-[14px] font-medium text-foreground sm:text-[16px]">
          {t('forgotSuccessTitleLine1')} {t('forgotSuccessTitleLine2')}
        </h3>
        <p className="mb-4 text-[12px] text-muted-foreground sm:mb-5 sm:text-[14px]">
          {t('forgotSuccessDescription')}
        </p>
        <Link href="/login" replace className="text-xs text-[#5FA0FA] hover:opacity-80 sm:text-sm">
          {t('signIn')}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col">
      <div className="mb-3">
        <label htmlFor="forgot-email" className={inputLabelClass}>
          {t('email')}
        </label>
        <input
          id="forgot-email"
          type="text"
          inputMode="email"
          value={email}
          onChange={onEmailChange}
          placeholder="you@example.com"
          className={inputClass}
        />
        {errors.email && <div className={errorClass}>{errors.email}</div>}
      </div>

      <div className="mb-3">
        <Button onClick={onSubmit} disabled={loading} className="w-full">
          {loading ? t('sending') : t('forgotPassword')}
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
