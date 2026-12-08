'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, MapPin, Phone, Globe, Save } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { useToast } from '@/hooks/useToast';
import { BUSINESS_PAGE_NAME_MAX_LENGTH, validateBusinessPageContact } from '@/lib/validations/businessPage';
import { BUSINESS_PAGE_CATEGORIES } from '@/lib/businessPage/categories';
import { BusinessPageLocationInput } from '@/components/pages/BusinessPageLocationInput';
import { AmanahButton, AmanahInput, AmanahSelect, AmanahSkeleton, AmanahTextarea } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type EditablePage = {
  id: string;
  name: string;
  category: string;
  bio: string | null;
  about: string | null;
  address: string | null;
  location: string | null;
  phone: string | null;
  website: string | null;
  openHours: string | null;
  ourValues: string[];
  ownerId: string;
};

export default function EditPagePage() {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const id = useParams<{ id: string }>()?.id ?? '';
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [notAllowed, setNotAllowed] = useState(false);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [bio, setBio] = useState('');
  const [about, setAbout] = useState('');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [openHours, setOpenHours] = useState('');
  const [ourValues, setOurValues] = useState('');

  const fetchPage = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/business-pages/${id}`);
      const data = await res.json();
      if (!res.ok) {
        setNotAllowed(true);
        return;
      }
      const page: EditablePage = data.page;
      setOwnerId(page.ownerId ?? null);
      setName(page.name ?? '');
      setCategory(page.category ?? '');
      setBio(page.bio ?? '');
      setAbout(page.about ?? '');
      setAddress(page.address ?? '');
      setLocation(page.location ?? '');
      setPhone(page.phone ?? '');
      setWebsite(page.website ?? '');
      setOpenHours(page.openHours ?? '');
      setOurValues((page.ourValues ?? []).join(', '));
    } catch {
      setNotAllowed(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  useEffect(() => {
    if (sessionStatus === 'loading' || loading || ownerId === null) return;
    if (session?.user?.id !== ownerId) setNotAllowed(true);
  }, [sessionStatus, session?.user?.id, loading, ownerId]);

  const handleSave = async () => {
    setError(null);

    if (name.trim().length < 2) {
      setError(t('businessNameMinLength'));
      return;
    }
    if (name.trim().length > BUSINESS_PAGE_NAME_MAX_LENGTH) {
      setError(`Business name must be at most ${BUSINESS_PAGE_NAME_MAX_LENGTH} characters.`);
      return;
    }
    if (!category) {
      setError(t('categoryRequired'));
      return;
    }

    const contactResult = validateBusinessPageContact({ address, location, phone, website, openHours });
    if (!contactResult.success) {
      setFieldErrors(contactResult.fieldErrors);
      setError(contactResult.error);
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      const res = await fetch(`/api/business-pages/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          category,
          bio,
          about,
          address: contactResult.data.address ?? address,
          location: contactResult.data.location ?? location,
          phone,
          website: contactResult.data.website ?? website,
          openHours,
          ourValues: ourValues
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? t('somethingWentWrongRetry'));
        return;
      }
      showToast({ title: t('pageUpdatedTitle'), message: t('pageUpdatedMessage'), type: 'success' });
      router.push(`/pages/${id}`);
    } catch {
      setError(tCommon('networkError'));
    } finally {
      setSaving(false);
    }
  };

  const navIcons = (
    <>
      <SettingsButton />
      <SupportButton />
      <NotificationBellButton />
      <MessageButton />
      <ThemeSwitch />
      <ProfileIconDropdown />
    </>
  );

  if (notAllowed) {
    return (
      <div className="flex flex-col">
        <DashboardNavbar title={t('editPage')} trailing={navIcons} />
        <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-20 text-center">
          <AlertTriangle className="mb-4 h-10 w-10 text-muted-foreground" />
          <h2 className="mb-2 text-xl font-bold text-foreground">{t('cantEditTitle')}</h2>
          <p className="mb-6 text-sm text-muted-foreground">{t('cantEditDescription')}</p>
          <AmanahButton onClick={() => router.push('/pages/your-pages')}>{t('backToYourPages')}</AmanahButton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <DashboardNavbar title={t('editPage')} trailing={navIcons} />

      <div className="mx-auto w-full max-w-2xl p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6">
        <Link
          href={`/pages/${id}`}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          {t('backToPage')}
        </Link>

        {loading ? (
          <div className="space-y-4">
            <AmanahSkeleton className="h-12" />
            <AmanahSkeleton className="h-12" />
            <AmanahSkeleton className="h-28" />
            <AmanahSkeleton className="h-12" />
          </div>
        ) : (
          <div className="rounded-3xl border border-border/50 bg-card/70 p-6 backdrop-blur-sm sm:p-8">
            <h2 className="mb-1 text-xl font-bold text-foreground">{t('pageDetails')}</h2>
            <p className="mb-6 text-sm text-muted-foreground">{t('pageDetailsDescription')}</p>

            <div className="space-y-4">
              <AmanahInput
                label={t('businessName')}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={BUSINESS_PAGE_NAME_MAX_LENGTH}
              />
              <AmanahSelect
                label={t('category')}
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t('selectCategory')}</option>
                {BUSINESS_PAGE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {t(c.labelKey)}
                  </option>
                ))}
              </AmanahSelect>
              <AmanahInput
                label={t('shortBio')}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={t('shortBioPlaceholder')}
                maxLength={150}
              />
              <AmanahTextarea
                label={t('about')}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder={t('aboutPlaceholder')}
                rows={4}
                maxLength={1000}
                className="resize-none"
              />

              <div className="my-2 border-t border-border/50" />

              <AmanahInput
                label={t('address')}
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, address: '' }));
                }}
                placeholder={t('streetAddressPlaceholder')}
                leadingElement={<MapPin className="h-4 w-4" />}
                state={fieldErrors.address ? 'error' : 'default'}
                message={fieldErrors.address}
              />
              <BusinessPageLocationInput
                label={t('location')}
                value={location}
                onChange={(value) => {
                  setLocation(value);
                  setFieldErrors((prev) => ({ ...prev, location: '' }));
                }}
                placeholder={t('cityCountryPlaceholder')}
                state={fieldErrors.location ? 'error' : 'default'}
                message={fieldErrors.location}
              />
              <AmanahInput
                label={t('phone')}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, phone: '' }));
                }}
                placeholder={t('phonePlaceholder')}
                leadingElement={<Phone className="h-4 w-4" />}
                state={fieldErrors.phone ? 'error' : 'default'}
                message={fieldErrors.phone}
              />
              <AmanahInput
                label={t('website')}
                value={website}
                onChange={(e) => {
                  setWebsite(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, website: '' }));
                }}
                placeholder={t('websitePlaceholder')}
                leadingElement={<Globe className="h-4 w-4" />}
                state={fieldErrors.website ? 'error' : 'default'}
                message={fieldErrors.website}
              />
              <AmanahInput
                label={t('openHours')}
                value={openHours}
                onChange={(e) => setOpenHours(e.target.value)}
                placeholder={t('openHoursPlaceholder')}
                maxLength={200}
              />
              <AmanahInput
                label={t('ourValuesLabel')}
                value={ourValues}
                onChange={(e) => setOurValues(e.target.value)}
                placeholder={t('ourValuesPlaceholder')}
                description={t('ourValuesDescription')}
              />
            </div>

            {error && (
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                {error}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
              <AmanahButton className="w-full sm:w-auto" variant="outline" onClick={() => router.push(`/pages/${id}`)} disabled={saving}>
                {tCommon('cancel')}
              </AmanahButton>
              <AmanahButton
                className="w-full sm:w-auto"
                onClick={handleSave}
                loading={saving}
                leadingIcon={!saving ? <Save className="h-4 w-4" /> : undefined}>
                {saving ? tCommon('saving') : tCommon('saveChanges')}
              </AmanahButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
