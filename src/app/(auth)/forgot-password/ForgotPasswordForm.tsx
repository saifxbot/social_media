'use client';

import { AuthInput, AuthPrimaryButton, AuthSuccessState } from '@/components/shared/auth';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

const emailSchema = z.string().trim().email();

function generateCaptchaText() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let text = '';
  for (let i = 0; i < 4; i += 1) {
    text += chars[Math.floor(Math.random() * chars.length)];
  }
  return text;
}

function drawCaptcha(canvas: HTMLCanvasElement, text: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(0, 0, W, H);

  // Noise lines
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * W, Math.random() * H);
    ctx.lineTo(Math.random() * W, Math.random() * H);
    ctx.strokeStyle = `rgba(0,0,0,${0.1 + Math.random() * 0.15})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Noise dots
  for (let i = 0; i < 30; i += 1) {
    ctx.beginPath();
    ctx.arc(Math.random() * W, Math.random() * H, 1, 0, 2 * Math.PI);
    ctx.fillStyle = `rgba(0,0,0,${0.1 + Math.random() * 0.2})`;
    ctx.fill();
  }

  // Draw each character with slight rotation/offset
  const charW = W / (text.length + 1);
  for (let i = 0; i < text.length; i += 1) {
    ctx.save();
    const x = charW * (i + 0.8) + Math.random() * 6 - 3;
    const y = H / 2 + 6 + Math.random() * 6 - 3;
    ctx.translate(x, y);
    ctx.rotate((Math.random() - 0.5) * 0.5);
    ctx.font = `bold ${22 + Math.floor(Math.random() * 6)}px serif`;
    ctx.fillStyle = `rgb(${Math.floor(Math.random() * 80)},${Math.floor(Math.random() * 80)},${Math.floor(
      Math.random() * 80,
    )})`;
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
}

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [captchaText, setCaptchaText] = useState(() => generateCaptchaText());
  const [captchaInput, setCaptchaInput] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (canvasRef.current) drawCaptcha(canvasRef.current, captchaText);
  }, [captchaText]);

  const refreshCaptcha = useCallback(() => {
    const newText = generateCaptchaText();
    setCaptchaText(newText);
    setCaptchaInput('');
    setErrors((p) => ({ ...p, captcha: '' }));
  }, []);

  const onEmailChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    setErrors((p) => ({ ...p, email: '' }));
  }, []);

  const onCaptchaInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setCaptchaInput(e.target.value);
    setErrors((previous) => ({ ...previous, captcha: '' }));
  }, []);

  const handleSubmit = useCallback(async () => {
    const err: Record<string, string> = {};
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) err.email = emailResult.error.issues[0].message;
    if (captchaInput.trim().toLowerCase() !== captchaText.toLowerCase()) {
      err.captcha = t('captchaMismatch');
    }

    if (Object.keys(err).length > 0) {
      setErrors(err);
      if (err.captcha) refreshCaptcha();
      return;
    }
    setErrors({});
    setLoading(true);

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.toLowerCase(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.error) {
          // Don't expose raw SMTP/server errors to the user
          const isSmtpError = response.status === 502 || response.status === 503;
          setErrors({
            email: isSmtpError ? t('emailSendFailed') : data.error,
          });
        } else {
          showToast({ type: 'error', title: t('somethingWentWrong') });
        }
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
  }, [email, captchaInput, captchaText, refreshCaptcha, showToast, t]);

  if (submitted) {
    return (
      <AuthSuccessState
        icon={
          <svg aria-hidden="true" viewBox="0 0 180 180" className="h-40 w-40">
            <circle cx="90" cy="90" r="82" fill="#DCE9FF" />
            <path d="M49 65h82v91H49z" fill="white" />
            <path d="M49 65 67 53h46l18 12" fill="white" />
            <circle cx="90" cy="96" r="31" fill="#5FA0FA" />
            <rect x="77" y="88" width="26" height="17" rx="3" fill="none" stroke="white" strokeWidth="3" />
            <path d="m79 91 11 8 11-8" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" />
            <rect x="70" y="133" width="40" height="7" rx="3.5" fill="#A9CBFF" />
            <rect x="62" y="147" width="56" height="7" rx="3.5" fill="#A9CBFF" />
          </svg>
        }
        title={
          <>
            {t('forgotSuccessTitleLine1')}
            <br />
            {t('forgotSuccessTitleLine2')}
          </>
        }
        description={<p>{t('forgotSuccessDescription')}</p>}
      />
    );
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col">
      <h1 className="mb-7 text-2xl font-semibold leading-8 text-black dark:text-white">{t('forgotPasswordTitle')}</h1>
      <AuthInput
        id="forgot-email"
        type="text"
        inputMode="email"
        label={t('email')}
        value={email}
        onChange={onEmailChange}
        placeholder="erzabilallil@gmail.com"
        error={errors.email}
        containerClassName="mb-7"
      />

      <AuthInput
        id="forgot-captcha"
        type="text"
        label={t('captchaLabel')}
        value={captchaInput}
        onChange={onCaptchaInputChange}
        placeholder="Ft2h"
        error={errors.captcha}
        containerClassName="mb-7"
        autoComplete="off"
      />

      <div className="mb-10 flex h-[70px] items-stretch overflow-hidden rounded-lg bg-[#f0f0f0] p-1 dark:bg-[#424d5b]">
        <canvas ref={canvasRef} width={220} height={62} className="h-full w-[220px] bg-white" />
        <div className="flex flex-1 items-center justify-end">
          <button
            type="button"
            onClick={refreshCaptcha}
            aria-label={t('refreshCaptcha')}
            className="flex h-full w-[66px] items-center justify-center rounded-lg bg-[#5FA0FA] text-white transition-colors hover:bg-[#4a8adf]">
            <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>

      <div>
        <AuthPrimaryButton onClick={handleSubmit} isDisabled={loading}>
          {loading ? t('sending') : t('continue')}
        </AuthPrimaryButton>
      </div>
    </div>
  );
}
