'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthCheckbox, AuthInput, AuthPrimaryButton, AuthRadioGroup, PasswordInput } from '@/components/shared/auth';
import { ExternalLink } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { isStrongPassword } from '@/lib/auth/passwordPolicy';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { subYears } from 'date-fns';
import { trackEvent } from '@/lib/event-tracker';
import { EVENTS, AUTH_METHOD } from '@/lib/analytics-events';
import { MIN_ACCOUNT_AGE } from '@/lib/validations/userAbout';
import { LocationFields } from '@/components/location/LocationFields';
import { useDetectedLocation } from '@/hooks/useDetectedLocation';
import { GoogleSignInButton } from './GoogleSignInButton';
// Web Apple sign-in is disabled until the Services ID is configured (mobile-only for now).
// import { AppleSignInButton } from './AppleSignInButton';

const POST_SIGNUP_PATH = '/interests';

const emailSchema = z.string().trim().email();

const MIN_AGE = MIN_ACCOUNT_AGE;

function validateDOB(
  value: string,
  t: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  if (!value.trim()) return t('dobRequired');
  const [mm, dd, yyyy] = value.split('/');
  if (!mm || !dd || !yyyy) return t('dobSelectAll');
  const d = new Date(parseInt(yyyy, 10), parseInt(mm, 10) - 1, parseInt(dd, 10));
  if (Number.isNaN(d.getTime())) return t('dobInvalid');
  if (d > new Date()) return t('dobFuture');
  const minDate = subYears(new Date(), MIN_AGE);
  if (d > minDate) return t('dobMinAge', { age: MIN_AGE });
  return null;
}

export function UserAuthForm({ mode }: { mode: 'login' | 'register' }) {
  const t = useTranslations('auth');
  const tLocation = useTranslations('location');

  // Common fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Registration-only fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [dateOfBirthInput, setDateOfBirthInput] = useState('');
  const [gender, setGender] = useState<'' | 'MALE' | 'FEMALE'>('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [country, setCountry] = useState('');
  const [locationSource, setLocationSource] = useState<'ip' | 'manual'>('manual');
  const [locationTouched, setLocationTouched] = useState(false);

  // Error handling
  const [loginErrors, setLoginErrors] = useState<Record<string, string>>({});
  const [registerErrors, setRegisterErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [navigating, setNavigating] = useState(false);

  // Email verification (OTP) step
  const [authStep, setAuthStep] = useState<'form' | 'otp'>('form');
  const [otpOrigin, setOtpOrigin] = useState<'register' | 'login'>('register');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [canResend, setCanResend] = useState(true);

  const detectedLocation = useDetectedLocation(mode === 'register');

  // Pre-fill from the IP guess, but never overwrite something the user already chose.
  useEffect(() => {
    if (!detectedLocation?.country || locationTouched) return;
    setCountry(detectedLocation.country);
    setLocationSource('ip');
  }, [detectedLocation, locationTouched]);

  const onCountryChange = useCallback((value: string) => {
    setCountry(value);
    setLocationTouched(true);
    setLocationSource('manual');
    setRegisterErrors((p) => ({ ...p, country: '' }));
  }, []);

  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams?.get('from') || '/feed';
  const { showToast } = useToast();

  const onEmailChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setEmail(e.target.value);
      if (mode === 'login') setLoginErrors((p) => ({ ...p, email: '' }));
      else setRegisterErrors((p) => ({ ...p, email: '' }));
    },
    [mode],
  );

  const onPasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setPassword(e.target.value);
      if (mode === 'login') setLoginErrors((p) => ({ ...p, password: '' }));
      else setRegisterErrors((p) => ({ ...p, password: '', confirmPassword: '' }));
    },
    [mode],
  );

  const onConfirmPasswordChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setConfirmPassword(e.target.value);
    setRegisterErrors((p) => ({ ...p, confirmPassword: '' }));
  }, []);

  const onFirstNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFirstName(e.target.value);
    setRegisterErrors((p) => ({ ...p, firstName: '' }));
  }, []);

  const onLastNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setLastName(e.target.value);
    setRegisterErrors((p) => ({ ...p, lastName: '' }));
  }, []);

  const onPhoneNumberChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setPhoneNumber(e.target.value);
  }, []);

  const onGenderChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setGender(e.target.value as 'MALE' | 'FEMALE');
    setRegisterErrors((p) => ({ ...p, gender: '' }));
  }, []);

  const genderOptions = useMemo(
    () => [
      { value: 'MALE', label: t('genderMale') },
      { value: 'FEMALE', label: t('genderFemale') },
    ],
    [t],
  );

  const onOtpCodeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
    setOtpError('');
  }, []);

  const dateOfBirth = useMemo(() => {
    if (dobMonth && dobDay && dobYear) return `${dobMonth}/${dobDay}/${dobYear}`;
    return '';
  }, [dobMonth, dobDay, dobYear]);

  const toggleRememberMe = useCallback(() => setRememberMe((prev) => !prev), []);
  const toggleAcceptedTerms = useCallback(() => {
    setAcceptedTerms((prev) => !prev);
    setRegisterErrors((prev) => ({ ...prev, acceptedTerms: '' }));
  }, []);
  const onDateOfBirthChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    const [year = '', month = '', day = ''] = value.split('-');
    setDateOfBirthInput(value);
    setDobMonth(month);
    setDobDay(day);
    setDobYear(year);
    setRegisterErrors((prev) => ({ ...prev, dateOfBirth: '' }));
  }, []);

  const finishSignIn = useCallback(
    async (onBeforeNavigate?: () => void, destination: string = callbackUrl) => {
      const signInResult = await signIn('credentials', {
        email: email.toLowerCase(),
        password,
        redirect: false,
      });

      if (signInResult?.error || !signInResult?.ok) {
        return false;
      }

      if (rememberMe) {
        localStorage.setItem('rememberMe', 'true');
      } else {
        localStorage.removeItem('rememberMe');
      }

      onBeforeNavigate?.();
      setNavigating(true);
      router.replace(destination);
      return true;
    },
    [email, password, rememberMe, callbackUrl, router],
  );

  const handleVerifyOtp = useCallback(async () => {
    const code = otpCode.trim();
    if (code.length !== 6) {
      setOtpError(t('enterSixDigitCode'));
      return;
    }
    setOtpError('');
    setOtpSubmitting(true);

    try {
      const response = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.toLowerCase(), code }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setOtpSubmitting(false);
        setOtpError(data?.error || t('invalidCode'));
        return;
      }

      // New accounts go through interest selection first; it carries on to the original destination.
      const destination =
        otpOrigin === 'register' ? `${POST_SIGNUP_PATH}?from=${encodeURIComponent(callbackUrl)}` : callbackUrl;
      const ok = await finishSignIn(() => {
        if (otpOrigin === 'login') {
          trackEvent({
            event_name: EVENTS.ACCOUNT_SIGNED_IN,
            properties: { signin_method: AUTH_METHOD.EMAIL },
          });
        }
      }, destination);

      if (!ok) {
        setOtpSubmitting(false);
        setOtpError(t('verifiedSignInFailed'));
      }
    } catch (error) {
      setOtpSubmitting(false);
      setOtpError(t('somethingWentWrong'));
    }
  }, [otpCode, email, otpOrigin, callbackUrl, finishSignIn, t]);

  const handleResendOtp = useCallback(async () => {
    if (!canResend) return;
    setCanResend(false);
    setOtpError('');
    try {
      const response = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.toLowerCase() }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        showToast({ type: 'error', title: data?.error || t('resendFailed') });
      } else {
        showToast({ type: 'success', title: t('newCodeSent') });
      }
    } catch (error) {
      showToast({ type: 'error', title: t('resendFailed') });
    } finally {
      setTimeout(() => setCanResend(true), 30000);
    }
  }, [canResend, email, showToast, t]);

  const handleSubmit = useCallback(async () => {
    if (mode === 'login') {
      const err: Record<string, string> = {};
      const emailResult = emailSchema.safeParse(email);
      if (!emailResult.success) err.email = emailResult.error.issues[0].message;
      if (!password.trim()) err.password = t('passwordRequired');
      if (Object.keys(err).length > 0) {
        setLoginErrors(err);
        return;
      }
      setLoginErrors({});

      setLoading(true);

      // Pre-validate credentials to get a detailed error message,
      // since NextAuth v5 only returns generic "CredentialsSignin" errors
      const preCheck = await fetch('/api/auth/validate-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.toLowerCase(), password }),
      });

      if (!preCheck.ok) {
        setLoading(false);
        const responseBody = await preCheck.json().catch(() => null);

        if (responseBody?.requiresOtp) {
          setOtpOrigin('login');
          setAuthStep('otp');
          showToast({ type: 'success', title: t('verifyEmailNewCode') });
          return;
        }

        const error = responseBody?.error || t('loginFailed');
        const field = responseBody?.field;
        if (field === 'email' || field === 'password') {
          setLoginErrors({ [field]: error });
        } else {
          showToast({ type: 'error', title: error || t('loginFailedShort') });
        }
        return;
      }

      const ok = await finishSignIn(() => {
        trackEvent({
          event_name: EVENTS.ACCOUNT_SIGNED_IN,
          properties: { signin_method: AUTH_METHOD.EMAIL },
        });
      });

      if (!ok) {
        setLoading(false);
        showToast({ type: 'error', title: t('somethingWentWrong') });
      }
    } else {
      // Register mode
      const err: Record<string, string> = {};
      if (!firstName.trim()) err.firstName = t('firstNameRequired');
      if (!lastName.trim()) err.lastName = t('lastNameRequired');
      const emailResult = emailSchema.safeParse(email);
      if (!emailResult.success) err.email = emailResult.error.issues[0].message;
      const dobErr = validateDOB(dateOfBirth, t);
      if (dobErr) err.dateOfBirth = dobErr;
      if (!gender) err.gender = t('genderRequired');
      if (!country) err.country = tLocation('countryRequired');
      if (!password) err.password = t('passwordRequired');
      else if (!isStrongPassword(password)) err.password = t('passwordRequirements');
      if (password !== confirmPassword) err.confirmPassword = t('passwordsDoNotMatch');
      if (!acceptedTerms) err.acceptedTerms = t('mustAgreeTerms');

      if (Object.keys(err).length > 0) {
        setRegisterErrors(err);
        return;
      }
      setRegisterErrors({});

      setLoading(true);

      try {
        const response = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.toLowerCase(),
            password,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            phoneNumber: phoneNumber.trim(),
            gender,
            country,
            locationSource,
            acceptedTerms,
            dateOfBirth: new Date(
              parseInt(dobYear, 10),
              parseInt(dobMonth, 10) - 1,
              parseInt(dobDay, 10),
            ).toISOString(),
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          if (response.status === 409) {
            setRegisterErrors({ email: data.error || t('accountAlreadyExists') });
          } else {
            showToast({ type: 'error', title: data.error || t('registrationFailed') });
          }
          setLoading(false);
          return;
        }

        if (data.otpDelivered === false) {
          showToast({
            type: 'error',
            title: t('accountCreatedNoEmail'),
            message: t('useResendCodeHint'),
          });
        } else {
          showToast({
            type: 'success',
            title: t('accountCreatedVerify'),
          });
        }

        // Track sign-up event
        trackEvent({
          event_name: EVENTS.ACCOUNT_SIGNED_UP,
          user_id: data.user?.id,
          properties: { signup_method: AUTH_METHOD.EMAIL },
        });

        setLoading(false);
        setOtpOrigin('register');
        setAuthStep('otp');
      } catch (error) {
        showToast({ type: 'error', title: t('registrationError') });
        setLoading(false);
      }
    }
  }, [
    email,
    password,
    confirmPassword,
    firstName,
    lastName,
    phoneNumber,
    dobMonth,
    dobDay,
    dobYear,
    dateOfBirth,
    gender,
    country,
    locationSource,
    acceptedTerms,
    mode,
    showToast,
    finishSignIn,
    t,
    tLocation,
  ]);

  return (
    <>
      {navigating && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#5FA0FA] border-t-transparent" />
          <p className="mt-4 text-sm text-[#8E8E93]">{t('takingToFeed')}</p>
        </div>
      )}
      <div className="flex w-full min-w-0 flex-col">
        {authStep === 'otp' ? (
          /* OTP Verification Step */
          <>
            <h2 className="mb-2 text-xl font-bold text-foreground">{t('verifyEmailTitle')}</h2>
            <p className="mb-8 text-sm text-muted-foreground">{t('verifyEmailDescription', { email })}</p>

            <AuthInput
              id="auth-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              label={t('verificationCode')}
              value={otpCode}
              onChange={onOtpCodeChange}
              placeholder="123456"
              error={otpError}
              containerClassName="mb-8"
            />

            <div className="mb-8">
              <AuthPrimaryButton onClick={handleVerifyOtp} isDisabled={otpSubmitting} className="h-12">
                {otpSubmitting ? t('verifying') : t('verify')}
              </AuthPrimaryButton>
            </div>

            <div className="text-center text-base">
              {t('noCode')}{' '}
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={!canResend}
                className="font-medium text-[#5fa0fa] hover:underline disabled:no-underline disabled:opacity-50">
                {t('resendCode')}
              </button>
            </div>
          </>
        ) : mode === 'login' ? (
          /* Login Mode */
          <>
            <AuthInput
              id="auth-email"
              type="text"
              inputMode="email"
              label={t('loginLabel')}
              value={email}
              onChange={onEmailChange}
              placeholder={t('emailOrPhone')}
              error={loginErrors.email}
              containerClassName="mb-8"
            />

            <PasswordInput
              id="auth-password"
              label={t('password')}
              value={password}
              onChange={onPasswordChange}
              placeholder={t('enterPassword')}
              error={loginErrors.password}
              containerClassName="mb-6"
            />

            <div className="mb-14 flex items-center justify-between">
              <AuthCheckbox checked={rememberMe} onChange={toggleRememberMe} label={t('rememberMe')} />
              <Link href="/forgot-password" replace className="text-base text-[#5fa0fa] hover:underline">
                {t('forgotPassword')}
              </Link>
            </div>

            <div className="mb-[52px]">
              <AuthPrimaryButton onClick={handleSubmit} isDisabled={loading} className="h-12">
                {loading ? t('signingIn') : t('signIn')}
              </AuthPrimaryButton>
            </div>

            <div className="mb-[38px] border-t border-[#e5e5ea] pt-11 dark:mb-[27px] dark:border-[#8e8e93] dark:pt-[46px]">
              <div className="flex flex-col gap-3">
                <GoogleSignInButton />
                {/* <AppleSignInButton /> */}
              </div>
            </div>

            <div className="text-center text-base">
              {t('noAccount')}{' '}
              <Link href="/register" replace className="font-medium text-[#5fa0fa] hover:underline">
                {t('signUpNow')}
              </Link>
            </div>
          </>
        ) : (
          /* Register Mode */
          <>
            {/* Row 1: First Name | Last Name */}
            <div className="mb-8 grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
              <AuthInput
                id="auth-firstName"
                type="text"
                label={t('firstName')}
                value={firstName}
                onChange={onFirstNameChange}
                placeholder="Erza"
                error={registerErrors.firstName}
              />
              <AuthInput
                id="auth-lastName"
                type="text"
                label={t('lastName')}
                value={lastName}
                onChange={onLastNameChange}
                placeholder="Bilalli"
                error={registerErrors.lastName}
              />
            </div>

            {/* Row 2: Email | Phone number */}
            <div className="mb-8 grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
              <AuthInput
                id="auth-email"
                type="text"
                inputMode="email"
                label={t('email')}
                value={email}
                onChange={onEmailChange}
                placeholder="erzabilallil@gmail.com"
                error={registerErrors.email}
              />

              <AuthInput
                id="auth-phone"
                type="tel"
                inputMode="tel"
                label="Phone number (optional)"
                value={phoneNumber}
                onChange={onPhoneNumberChange}
                placeholder="+1 234 567 8900"
              />
            </div>

            {/* Row 3: Date of birth | Gender */}
            <div className="mb-8 grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
              <AuthInput
                id="auth-dob"
                type="date"
                label={t('dateOfBirth')}
                value={dateOfBirthInput}
                onChange={onDateOfBirthChange}
                max={subYears(new Date(), MIN_AGE).toISOString().split('T')[0]}
                error={registerErrors.dateOfBirth}
              />
              <AuthRadioGroup
                name="gender"
                label={t('gender')}
                value={gender}
                options={genderOptions}
                onChange={onGenderChange}
                error={registerErrors.gender}
              />
            </div>

            {/* Row 3b: Location (pre-filled from IP, always editable) */}
            <LocationFields
              idPrefix="auth"
              className="mb-8"
              country={country}
              onCountryChange={onCountryChange}
              countryError={registerErrors.country}
            />

            {/* Row 4: Password | Confirm Password */}
            <div className="mb-7 grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
              <PasswordInput
                id="auth-password"
                label={t('password')}
                value={password}
                onChange={onPasswordChange}
                placeholder="••••••••"
                error={registerErrors.password}
              />

              <PasswordInput
                id="auth-confirmPassword"
                label={t('confirmPassword')}
                value={confirmPassword}
                onChange={onConfirmPasswordChange}
                placeholder="••••••••"
                error={registerErrors.confirmPassword}
              />
            </div>

            <div className="mb-4 flex items-center justify-between">
              <AuthCheckbox checked={rememberMe} onChange={toggleRememberMe} label={t('rememberMe')} />
              <Link
                href="/forgot-password"
                replace
                className="hidden text-base text-[#5fa0fa] hover:underline dark:block">
                {t('forgotPassword')}
              </Link>
            </div>

            <div className="mb-2 flex items-center gap-3">
              <AuthCheckbox
                checked={acceptedTerms}
                onChange={toggleAcceptedTerms}
                ariaLabel={t('agreeTermsAria')}
                label={
                  <span>
                    {t('agreeTermsPrefix')}{' '}
                    <Link
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#5fa0fa] hover:underline">
                      {t('terms')}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>{' '}
                    {t('and')}{' '}
                    <Link
                      href="/privacy-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#5fa0fa] hover:underline">
                      {t('privacyPolicy')}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </span>
                }
              />
            </div>
            {registerErrors.acceptedTerms && (
              <p role="alert" className="mb-5 text-xs font-medium text-red-500">
                {registerErrors.acceptedTerms}
              </p>
            )}

            <div className="mb-8 dark:mb-[55px]">
              <AuthPrimaryButton onClick={handleSubmit} isDisabled={loading}>
                {loading ? t('creatingAccount') : t('createAccount')}
              </AuthPrimaryButton>
            </div>

            <div className="mb-8 border-t border-[#e5e5ea] pt-8 dark:border-[#8e8e93] dark:pt-[55px]">
              <div className="flex flex-col gap-3">
                <GoogleSignInButton />
                {/* <AppleSignInButton /> */}
              </div>
            </div>

            <div className="text-center text-base">
              {t('haveAccount')}{' '}
              <Link href="/login" replace className="font-medium text-[#5fa0fa] hover:underline">
                {t('logInTitle')}
              </Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}
