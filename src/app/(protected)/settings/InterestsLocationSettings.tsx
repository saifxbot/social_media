'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { InterestPicker } from '@/components/interests/InterestPicker';
import { LocationFields } from '@/components/location/LocationFields';
import { AmanahButton } from '@/components/shared/amanah';
import { useToast } from '@/hooks/useToast';
import { MAX_INTERESTS } from '@/lib/interests/catalog';

const InterestsLocationSettings = () => {
  const t = useTranslations('interests');
  const tLocation = useTranslations('location');
  const tCommon = useTranslations('common');
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [country, setCountry] = useState('');
  const [countryError, setCountryError] = useState('');
  const [interests, setInterests] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/users/me/location').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/users/me/interests').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([locationData, interestData]) => {
        if (cancelled) return;
        setCountry(locationData?.location?.country ?? '');
        setInterests(interestData?.interests ?? []);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = useCallback(async () => {
    if (!country) {
      setCountryError(tLocation('countryRequired'));
      return;
    }
    setSaving(true);
    try {
      const [locationRes, interestsRes] = await Promise.all([
        fetch('/api/users/me/location', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ country, source: 'manual' }),
        }),
        fetch('/api/users/me/interests', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ interests }),
        }),
      ]);
      if (!locationRes.ok || !interestsRes.ok) throw new Error('save failed');
      showToast({ type: 'success', title: t('settingsSaved') });
    } catch {
      showToast({ type: 'error', title: t('settingsSaveFailed') });
    } finally {
      setSaving(false);
    }
  }, [country, interests, showToast, t, tLocation]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  return (
    <div className="max-w-4xl space-y-10">
      <section>
        <h2 className="mb-1 text-lg font-semibold text-foreground">{tLocation('heading')}</h2>
        <p className="mb-4 text-sm text-muted-foreground">{tLocation('settingsDescription')}</p>
        <LocationFields
          idPrefix="settings"
          variant="card"
          country={country}
          countryError={countryError}
          onCountryChange={(value) => {
            setCountry(value);
            setCountryError('');
          }}
        />
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold text-foreground">{t('settingsHeading')}</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {t('settingsDescription', { count: interests.length, max: MAX_INTERESTS })}
        </p>
        <InterestPicker selected={interests} onChange={setInterests} />
      </section>

      <AmanahButton variant="primary" size="large" onClick={handleSave} loading={saving}>
        {saving ? tCommon('saving') : tCommon('saveChanges')}
      </AmanahButton>
    </div>
  );
};

export default InterestsLocationSettings;
