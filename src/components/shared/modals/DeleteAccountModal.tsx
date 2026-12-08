'use client';

import { useState } from 'react';
import type React from 'react';
import { usePreventScroll } from 'react-aria';
import { signOut } from 'next-auth/react';
import { trackEvent, flushEvents } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';

interface DeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DeleteAccountModal({ isOpen, onClose }: DeleteAccountModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  usePreventScroll({ isDisabled: !isOpen });

  if (!isOpen) return null;

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') onClose();
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose();
  }

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/me', { method: 'DELETE' });
      if (res.ok) {
        trackEvent({ event_name: EVENTS.ACCOUNT_DELETED, properties: { reason: 'user_initiated', scheduled: true } });
        await flushEvents();
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        await signOut({ callbackUrl: `${origin}/login`, redirect: true });
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data?.error ?? 'Failed to delete account. Please try again.');
        setDeleting(false);
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={handleOverlayClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label="Close delete account dialog">
      <div className="mx-4 w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
        <h2 className="mb-2 text-xl font-bold text-destructive">Delete Account</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Your account and everything tied to it will be permanently deleted after a{' '}
          <span className="font-semibold text-foreground">14-day recovery period</span>. Sign in again within 14 days
          if you change your mind and choose to keep your account.
        </p>

        {error && <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="flex-1 rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="flex-1 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition-colors hover:bg-destructive/90 disabled:opacity-50">
            {deleting ? 'Deleting…' : 'Delete My Account'}
          </button>
        </div>
      </div>
    </div>
  );
}
