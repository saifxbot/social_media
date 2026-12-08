'use client';

import { useEffect, useState } from 'react';
import { usePreventScroll } from 'react-aria';
import { signOut } from 'next-auth/react';

/**
 * Shown after sign-in when the account is scheduled for deletion: keep it (cancels the schedule)
 * or let the deletion go ahead (signs out; the account is purged when the date passes).
 */
export function PendingDeletionModal() {
  const [scheduledFor, setScheduledFor] = useState<Date | null>(null);
  const [busy, setBusy] = useState<'keep' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  usePreventScroll({ isDisabled: !scheduledFor });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me/deletion')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.pending && data.scheduledFor) setScheduledFor(new Date(data.scheduledFor));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!scheduledFor) return null;

  const msLeft = Math.max(0, scheduledFor.getTime() - Date.now());
  const days = Math.floor(msLeft / 86_400_000);
  const hours = Math.floor((msLeft % 86_400_000) / 3_600_000);
  const timeLeft = days > 0 ? `${days} day${days === 1 ? '' : 's'} ${hours} hour${hours === 1 ? '' : 's'}` : `${hours} hour${hours === 1 ? '' : 's'}`;
  const dateLabel = scheduledFor.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  async function keepAccount() {
    setBusy('keep');
    setError(null);
    try {
      const res = await fetch('/api/auth/me/deletion', { method: 'POST' });
      if (res.ok) {
        setScheduledFor(null);
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Failed to keep your account. Please try again.');
    } catch {
      setError('An unexpected error occurred. Please try again.');
    }
    setBusy(null);
  }

  async function deletePermanently() {
    setBusy('delete');
    setError(null);
    try {
      const res = await fetch('/api/auth/me/deletion', { method: 'DELETE' });
      if (res.ok) {
        await signOut({ callbackUrl: `${window.location.origin}/login`, redirect: true });
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? 'Failed to delete your account. Please try again.');
    } catch {
      setError('An unexpected error occurred. Please try again.');
    }
    setBusy(null);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pending-deletion-title"
        className="mx-4 w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
        <h2 id="pending-deletion-title" className="mb-2 text-xl font-bold text-destructive">
          Your account is scheduled for deletion
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          You have <span className="font-semibold text-foreground">{timeLeft}</span> left before your account and all
          your data (posts, comments, videos, messages and everything else tied to it) is permanently removed on{' '}
          <span className="font-semibold text-foreground">{dateLabel}</span>. You can recover your account now, or
          delete it permanently right away. Deleting it now is final and cannot be undone.
        </p>

        {error && <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={deletePermanently}
            disabled={busy !== null}
            className="flex-1 rounded-lg border border-destructive px-4 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50">
            {busy === 'delete' ? 'Deleting…' : 'Delete permanently'}
          </button>
          <button
            type="button"
            onClick={keepAccount}
            disabled={busy !== null}
            className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">
            {busy === 'keep' ? 'Recovering…' : 'Recover my account'}
          </button>
        </div>
      </div>
    </div>
  );
}
