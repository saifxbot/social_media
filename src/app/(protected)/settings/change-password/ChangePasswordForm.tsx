'use client';

import { AmanahButton } from '@/components/shared/amanah';
import { useToast } from '@/hooks/useToast';
import { isStrongPassword } from '@/lib/auth/passwordPolicy';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

const inputClass =
  'w-full rounded-xl border border-border bg-background px-4 py-3 pr-11 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400';

function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  show,
  onToggleShow,
  showLabel,
  hideLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  show: boolean;
  onToggleShow: () => void;
  showLabel: string;
  hideLabel: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          className={inputClass}
        />
        <button
          type="button"
          onClick={onToggleShow}
          className="absolute right-3 top-1/2 z-10 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label={show ? hideLabel : showLabel}>
          {show ? <EyeOff className="h-5 w-5" strokeWidth={2} /> : <Eye className="h-5 w-5" strokeWidth={2} />}
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

export function ChangePasswordForm() {
  const t = useTranslations('auth');
  const tSettings = useTranslations('settings');
  const tCommon = useTranslations('common');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [changeComplete, setChangeComplete] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = useCallback(async () => {
    setLoading(true);
    setCurrentError(null);
    setNewError(null);
    setConfirmError(null);

    if (!currentPassword) {
      setCurrentError(tSettings('currentPasswordRequired'));
      setLoading(false);
      return;
    }

    if (!isStrongPassword(newPassword)) {
      setNewError(t('passwordRequirements'));
      setLoading(false);
      return;
    }

    if (!confirmPassword) {
      setConfirmError(t('confirmPasswordRequired'));
      setLoading(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setConfirmError(t('passwordsDoNotMatch'));
      setLoading(false);
      return;
    }

    if (currentPassword === newPassword) {
      setNewError(tSettings('passwordMustDiffer'));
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
          setCurrentError(data.error || tSettings('incorrectCurrentPassword'));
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

      setChangeComplete(true);
      setLoading(false);
      showToast({
        type: 'success',
        title: tSettings('passwordChangedToastTitle'),
        message: tSettings('passwordChangedToastMessage'),
      });

      setTimeout(() => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setChangeComplete(false);
      }, 2000);
    } catch {
      showToast({ type: 'error', title: t('errorOccurred') });
      setLoading(false);
    }
  }, [currentPassword, newPassword, confirmPassword, showToast, t, tCommon, tSettings]);

  if (changeComplete) {
    return (
      <div className="rounded-xl border border-border bg-muted/20 p-6 text-center">
        <h3 className="mb-2 text-lg font-semibold text-foreground">{tSettings('passwordChangedTitle')}</h3>
        <p className="text-sm text-muted-foreground">{tSettings('passwordChangedMessage')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PasswordField
        id="current-password"
        label={tSettings('currentPassword')}
        value={currentPassword}
        onChange={(value) => {
          setCurrentPassword(value);
          setCurrentError(null);
        }}
        error={currentError}
        show={showCurrent}
        onToggleShow={() => setShowCurrent((v) => !v)}
        showLabel={t('showPassword')}
        hideLabel={t('hidePassword')}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <PasswordField
          id="new-password"
          label={tSettings('newPassword')}
          value={newPassword}
          onChange={(value) => {
            setNewPassword(value);
            setNewError(null);
          }}
          error={newError}
          show={showNew}
          onToggleShow={() => setShowNew((v) => !v)}
          showLabel={t('showPassword')}
          hideLabel={t('hidePassword')}
        />
        <PasswordField
          id="confirm-password"
          label={t('confirmPassword')}
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            setConfirmError(null);
          }}
          error={confirmError}
          show={showConfirm}
          onToggleShow={() => setShowConfirm((v) => !v)}
          showLabel={t('showPassword')}
          hideLabel={t('hidePassword')}
        />
      </div>
      <p className="text-xs text-muted-foreground">{tSettings('passwordHint')}</p>
      <AmanahButton
        type="button"
        variant="primary"
        size="large"
        onClick={handleSubmit}
        loading={loading}
        disabled={loading}
        className="w-full">
        {tSettings('changePassword')}
      </AmanahButton>
    </div>
  );
}
