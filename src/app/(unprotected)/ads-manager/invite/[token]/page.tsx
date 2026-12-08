'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import {
  AmanahButton,
  AmanahCard,
  AmanahTypography,
} from '@/components/shared/amanah';

type InvitePreview = {
  email: string;
  role: string;
  expiresAt: string;
  businessName: string;
};

export default function AcceptAdvertiserInvitePage() {
  const t = useTranslations('adsManager');
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [emailMatches, setEmailMatches] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/ads-manager/account/invites/${token}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || t('inviteUnavailable'));
          setInvite(null);
          return;
        }
        setInvite(json.invite);
        setEmailMatches(Boolean(json.viewer?.emailMatches));
      } catch {
        if (!cancelled) setError(t('failedLoadInvite'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, sessionStatus, t]);

  async function accept() {
    if (!token) return;
    setAccepting(true);
    setError('');
    try {
      const res = await fetch(`/api/ads-manager/account/invites/${token}`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('couldNotAcceptInvite'));
        return;
      }
      router.push(json.redirectTo || '/ads-manager');
    } catch {
      setError(t('couldNotAcceptInvite'));
    } finally {
      setAccepting(false);
    }
  }

  const callbackUrl = `/ads-manager/invite/${token}`;
  const loggedIn = sessionStatus === 'authenticated' && Boolean(session?.user);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-10">
      <AmanahCard variant="outlined" className="p-6 shadow-sm">
        <AmanahTypography variant="body" muted>
          {t('inviteBrand')}
        </AmanahTypography>
        <AmanahTypography as="h1" variant="heading" className="mt-1">
          {t('teamInvite')}
        </AmanahTypography>

        {loading ? (
          <AmanahTypography variant="body" muted className="mt-4">
            {t('loadingInvite')}
          </AmanahTypography>
        ) : error && !invite ? (
          <AmanahTypography variant="body" className="mt-4 text-[var(--amanah-danger)]">
            {error}
          </AmanahTypography>
        ) : invite ? (
          <div className="mt-4 space-y-4">
            <AmanahTypography variant="body">
              {t('inviteBody', {
                businessName: invite.businessName,
                role: invite.role,
              })}
            </AmanahTypography>
            <AmanahTypography variant="body" muted>
              {t('inviteEmailHint', { email: invite.email })}
            </AmanahTypography>

            {error && (
              <AmanahTypography variant="body" className="text-[var(--amanah-danger)]">
                {error}
              </AmanahTypography>
            )}

            {!loggedIn ? (
              <div className="flex flex-wrap gap-2">
                <AmanahButton
                  variant="primary"
                  size="small"
                  onClick={() => router.push(`/login?from=${encodeURIComponent(callbackUrl)}`)}>
                  {t('logInToAccept')}
                </AmanahButton>
                <AmanahButton
                  variant="outline"
                  size="small"
                  onClick={() => router.push(`/register?from=${encodeURIComponent(callbackUrl)}`)}>
                  {t('createAccount')}
                </AmanahButton>
              </div>
            ) : !emailMatches ? (
              <div className="space-y-2">
                <AmanahTypography variant="body" className="text-amber-700 dark:text-amber-300">
                  {t('emailMismatch', { email: invite.email })}
                </AmanahTypography>
                <AmanahButton
                  variant="outline"
                  size="small"
                  onClick={() => router.push(`/login?from=${encodeURIComponent(callbackUrl)}`)}>
                  {t('switchAccount')}
                </AmanahButton>
              </div>
            ) : (
              <AmanahButton
                variant="primary"
                size="small"
                disabled={accepting}
                loading={accepting}
                onClick={() => void accept()}>
                {accepting ? t('joining') : t('acceptAndOpen')}
              </AmanahButton>
            )}
          </div>
        ) : null}
      </AmanahCard>
    </div>
  );
}
