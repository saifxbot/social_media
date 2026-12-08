'use client';

import { useState, useRef, ChangeEvent, DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  Upload,
  AlertTriangle,
  MapPin,
  Phone,
  Globe,
  Info,
  Image,
  Shield,
  CheckSquare,
  Square,
  FileText,
} from 'lucide-react';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { PageCreatePreview } from '@/components/pages/PageCreatePreview';
import { BusinessPageOpenHoursPicker, formatOpenHoursValue } from '@/components/pages/BusinessPageOpenHoursPicker';
import { BusinessPageLocationInput } from '@/components/pages/BusinessPageLocationInput';
import { BUSINESS_PAGE_NAME_MAX_LENGTH, namesMatch, validateBusinessPageContact } from '@/lib/validations/businessPage';
import { BUSINESS_PAGE_CATEGORIES, translateBusinessPageCategory } from '@/lib/businessPage/categories';
import { AmanahButton, AmanahInput, AmanahSelect, AmanahTextarea } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const STEP_KEYS = [
  'stepRequirements',
  'stepBasicInfo',
  'stepMedia',
  'stepContact',
  'stepVerification',
  'stepReview',
] as const;

function StepIndicator({ current, total, labels }: { current: number; total: number; labels: string[] }) {
  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="flex min-w-max items-center justify-center gap-0">
        {Array.from({ length: total }).map((_, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <div key={i} className="flex items-center">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all ${
                    done
                      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30'
                      : active
                      ? 'border-2 border-primary bg-primary/10 text-primary shadow-md shadow-primary/20'
                      : 'border border-border/60 bg-background/60 text-muted-foreground'
                  }`}>
                  {done ? <CheckCircle className="h-3.5 w-3.5" /> : i + 1}
                </div>
                <span
                  className={`text-center text-[10px] leading-tight ${
                    active ? 'font-semibold text-primary' : done ? 'text-muted-foreground' : 'text-muted-foreground/40'
                  }`}>
                  {labels[i]}
                </span>
              </div>
              {i < total - 1 && (
                <div
                  className={`mx-1 mb-5 h-0.5 w-8 transition-all sm:w-14 lg:w-20 ${
                    done ? 'bg-primary' : 'bg-border/40'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RequirementCheckbox({
  label,
  checked,
  onToggle,
  emphasized = false,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  /** Bolder styling for a "select all" style control */
  emphasized?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-all ${
        checked ? 'border-primary/50 bg-primary/5' : 'border-border/50 bg-card/50 hover:border-border'
      }`}>
      {checked ? (
        <CheckSquare className="h-5 w-5 flex-shrink-0 text-primary" />
      ) : (
        <Square className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
      )}
      <span
        className={`text-sm ${emphasized ? 'font-semibold' : ''} ${
          checked ? 'text-foreground' : 'text-muted-foreground'
        }`}>
        {label}
      </span>
    </button>
  );
}

function FileDropzone({
  label,
  hint,
  preview,
  onChange,
  initials,
  accept = 'image/jpeg,image/png',
  fileName,
  largePreview = false,
}: {
  label: string;
  hint: string;
  preview: string | null;
  onChange: (file: File) => void;
  initials?: string;
  accept?: string;
  fileName?: string | null;
  /** Wider preview useful for ID / document images */
  largePreview?: boolean;
}) {
  const t = useTranslations('pages');
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const isPdfSelected = Boolean(fileName && !preview && accept.includes('application/pdf'));

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onChange(file);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onChange(file);
  };

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
        dragging
          ? 'border-primary bg-primary/5'
          : 'border-border/50 bg-card/40 hover:border-primary/50 hover:bg-primary/5'
      }`}>
      {preview ? (
        <img
          src={preview}
          alt={t('filePreviewAlt', { label })}
          className={
            largePreview
              ? 'mx-auto max-h-48 w-full max-w-sm rounded-2xl object-contain'
              : 'mx-auto h-24 w-24 rounded-2xl object-cover'
          }
        />
      ) : isPdfSelected || (fileName && accept.includes('application/pdf')) ? (
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
          <FileText className="h-8 w-8 text-primary" />
        </div>
      ) : accept.includes('application/pdf') ? (
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-background/60">
          <FileText className="h-8 w-8 text-muted-foreground" />
        </div>
      ) : initials ? (
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/20 text-xl font-bold text-primary">
          {initials}
        </div>
      ) : (
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-background/60">
          <Image className="h-8 w-8 text-muted-foreground" />
        </div>
      )}
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {fileName ? (
          <p className="mt-1 truncate text-xs text-primary">{fileName}</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">{t('orDragAndDrop')}</p>
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
          </>
        )}
      </div>
      <div className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5">
        <Upload className="h-3.5 w-3.5 text-primary" />
        <span className="text-xs font-medium text-primary">{fileName ? t('replaceFile') : t('chooseFile')}</span>
      </div>
      <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={handleChange} />
    </div>
  );
}

function createDocPreview(file: File): string | null {
  if (file.type.startsWith('image/')) return URL.createObjectURL(file);
  return null;
}

export default function CreatePagePage() {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const stepLabels = STEP_KEYS.map((key) => t(key));
  const router = useRouter();
  const { data: session } = useSession();
  const accountName = session?.user?.name?.trim() ?? '';
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [imageWarning, setImageWarning] = useState(false);

  // Step 1: Requirements
  const [requirements, setRequirements] = useState({
    halal: false,
    muslimsOnly: false,
    decentMedia: false,
    noInterest: false,
    noProhibited: false,
  });

  // Step 2: Basic Info
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [bio, setBio] = useState('');
  const [about, setAbout] = useState('');

  // Step 3: Media
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  // Step 3: Contact
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [hoursPreset, setHoursPreset] = useState('Sat – Thu');
  const [hoursCustomDays, setHoursCustomDays] = useState<string[]>([]);
  const [hoursOpenTime, setHoursOpenTime] = useState('08:00');
  const [hoursCloseTime, setHoursCloseTime] = useState('22:00');
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});

  // Step 4: Verification documents
  const [businessLicenseFile, setBusinessLicenseFile] = useState<File | null>(null);
  const [businessLicensePreview, setBusinessLicensePreview] = useState<string | null>(null);
  const [shareRegisterFile, setShareRegisterFile] = useState<File | null>(null);
  const [shareRegisterPreview, setShareRegisterPreview] = useState<string | null>(null);
  const [nationalIdFile, setNationalIdFile] = useState<File | null>(null);
  const [nationalIdPreview, setNationalIdPreview] = useState<string | null>(null);
  const [nationalIdFullName, setNationalIdFullName] = useState('');
  const [docError, setDocError] = useState<string | null>(null);
  const [idNameError, setIdNameError] = useState<string | null>(null);

  const openHours = formatOpenHoursValue(hoursPreset, hoursCustomDays, hoursOpenTime, hoursCloseTime);

  const allRequirementsMet = Object.values(requirements).every(Boolean);

  const setDocFile = (
    file: File,
    setFile: (f: File) => void,
    setPreview: (url: string | null) => void,
    previousPreview: string | null,
  ) => {
    if (previousPreview) URL.revokeObjectURL(previousPreview);
    setFile(file);
    setPreview(createDocPreview(file));
    setDocError(null);
  };

  const handleLogoChange = (file: File) => {
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };
  const handleCoverChange = (file: File) => {
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const toggleReq = (key: keyof typeof requirements) => {
    setRequirements((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAllReq = () => {
    const nextValue = !allRequirementsMet;
    setRequirements({
      halal: nextValue,
      muslimsOnly: nextValue,
      decentMedia: nextValue,
      noInterest: nextValue,
      noProhibited: nextValue,
    });
  };

  const validateContactStep = () => {
    const result = validateBusinessPageContact({ address, location, phone, website, openHours });
    if (!result.success) {
      setContactErrors(result.fieldErrors);
      return false;
    }
    setContactErrors({});
    if (result.data.website) setWebsite(result.data.website);
    if (result.data.address) setAddress(result.data.address);
    if (result.data.location) setLocation(result.data.location);
    return true;
  };

  const validateDocsStep = () => {
    if (!accountName) {
      setDocError(t('profileNameRequired'));
      return false;
    }
    if (!nationalIdFile) {
      setDocError(t('nationalIdRequired'));
      return false;
    }
    if (!nationalIdFullName.trim()) {
      setIdNameError(t('idNameRequired'));
      return false;
    }
    if (!namesMatch(nationalIdFullName, accountName)) {
      setIdNameError(t('idNameMismatch', { accountName }));
      return false;
    }
    setIdNameError(null);
    setDocError(null);
    return true;
  };

  const canProceed = () => {
    if (step === 0) return allRequirementsMet;
    if (step === 1) return name.trim().length >= 2 && !!category;
    return true;
  };

  const handleContinue = () => {
    setError(null);
    setDocError(null);
    if (step === 3 && !validateContactStep()) return;
    if (step === 4 && !validateDocsStep()) return;
    setStep((s) => s + 1);
  };

  const handleSubmit = async () => {
    if (!validateContactStep()) {
      setStep(3);
      return;
    }
    if (!validateDocsStep()) {
      setStep(4);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('category', category);
      formData.append('bio', bio);
      formData.append('about', about);
      formData.append('address', address);
      formData.append('location', location);
      formData.append('phone', phone);
      formData.append('website', website);
      formData.append('openHours', openHours);
      formData.append('nationalIdFullName', nationalIdFullName.trim());
      if (logoFile) formData.append('logo', logoFile);
      if (coverFile) formData.append('cover', coverFile);
      if (businessLicenseFile) formData.append('businessLicense', businessLicenseFile);
      if (shareRegisterFile) formData.append('shareRegister', shareRegisterFile);
      if (nationalIdFile) formData.append('nationalId', nationalIdFile);

      const res = await fetch('/api/business-pages', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? t('somethingWentWrongRetry'));
        return;
      }

      // Page created — check if images couldn't be uploaded
      if (data.imageUploadWarning) {
        setImageWarning(true);
      }
      setSubmitted(true);
    } catch {
      setError(tCommon('networkError'));
    } finally {
      setSubmitting(false);
    }
  };

  const initials =
    name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 1)
      .toUpperCase() || 'AN';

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

  const showPreview = step === 5;

  const previewProps = {
    name,
    category,
    bio,
    about,
    location,
    logoPreview,
    coverPreview,
    initials,
  };

  const stepForm = (
    <div className="rounded-3xl border border-border/50 bg-card/70 p-6 backdrop-blur-sm sm:p-8">
      {/* STEP 0: Requirements */}
      {step === 0 && (
        <div>
          <div className="mb-1 flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-bold text-foreground">{t('communityRequirements')}</h2>
          </div>
          <p className="mb-6 text-sm text-muted-foreground">{t('communityRequirementsDescription')}</p>
          <div className="space-y-3">
            <RequirementCheckbox
              label={t('reqHalal')}
              checked={requirements.halal}
              onToggle={() => toggleReq('halal')}
            />
            <RequirementCheckbox
              label={t('reqMuslimsOnly')}
              checked={requirements.muslimsOnly}
              onToggle={() => toggleReq('muslimsOnly')}
            />
            <RequirementCheckbox
              label={t('reqDecentMedia')}
              checked={requirements.decentMedia}
              onToggle={() => toggleReq('decentMedia')}
            />
            <RequirementCheckbox
              label={t('reqNoInterest')}
              checked={requirements.noInterest}
              onToggle={() => toggleReq('noInterest')}
            />
            <RequirementCheckbox
              label={t('reqModeration')}
              checked={requirements.noProhibited}
              onToggle={() => toggleReq('noProhibited')}
            />
            <div className="my-1 border-t border-border/50" />
            <RequirementCheckbox
              label={t('reqAgreeAll')}
              checked={allRequirementsMet}
              onToggle={toggleAllReq}
              emphasized
            />
          </div>
        </div>
      )}

      {/* STEP 1: Basic Info */}
      {step === 1 && (
        <div>
          <h2 className="mb-1 text-xl font-bold text-foreground">{t('basicInformation')}</h2>
          <p className="mb-6 text-sm text-muted-foreground">{t('basicInformationDescription')}</p>
          <div className="space-y-4">
            <AmanahInput
              label={t('businessName')}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('businessNamePlaceholder')}
              maxLength={BUSINESS_PAGE_NAME_MAX_LENGTH}
            />
            <AmanahSelect label={t('category')} required value={category} onChange={(e) => setCategory(e.target.value)}>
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
          </div>
        </div>
      )}

      {/* STEP 2: Media */}
      {step === 2 && (
        <div>
          <h2 className="mb-1 text-xl font-bold text-foreground">{t('mediaCustomization')}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t('mediaCustomizationDescription')}</p>
          {/* Content guideline warning */}
          <div className="mb-5 flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{t('contentGuidelines')}</p>
              <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">{t('contentGuidelinesBody')}</p>
            </div>
          </div>
          <div className="mb-5 grid gap-4 sm:grid-cols-2">
            <FileDropzone
              label={t('uploadProfileLogo')}
              hint={t('mediaHint')}
              preview={logoPreview}
              onChange={handleLogoChange}
              initials={initials}
            />
            <FileDropzone
              label={t('uploadCoverPhoto')}
              hint={t('mediaHint')}
              preview={coverPreview}
              onChange={handleCoverChange}
            />
          </div>
        </div>
      )}

      {/* STEP 3: Contact & Location */}
      {step === 3 && (
        <div>
          <h2 className="mb-1 text-xl font-bold text-foreground">{t('contactLocationTitle')}</h2>
          <p className="mb-6 text-sm text-muted-foreground">{t('contactLocationDescription')}</p>
          <div className="space-y-4">
            <AmanahInput
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setContactErrors((prev) => ({ ...prev, address: '' }));
              }}
              placeholder={t('streetAddressPlaceholder')}
              leadingElement={<MapPin className="h-4 w-4" />}
              state={contactErrors.address ? 'error' : 'default'}
              message={contactErrors.address}
            />
            <BusinessPageLocationInput
              value={location}
              onChange={(value) => {
                setLocation(value);
                setContactErrors((prev) => ({ ...prev, location: '' }));
              }}
              placeholder={t('cityCountryPlaceholder')}
              state={contactErrors.location ? 'error' : 'default'}
              message={contactErrors.location}
            />
            <AmanahInput
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setContactErrors((prev) => ({ ...prev, phone: '' }));
              }}
              placeholder={t('phonePlaceholder')}
              leadingElement={<Phone className="h-4 w-4" />}
              state={contactErrors.phone ? 'error' : 'default'}
              message={contactErrors.phone}
            />
            <AmanahInput
              value={website}
              onChange={(e) => {
                setWebsite(e.target.value);
                setContactErrors((prev) => ({ ...prev, website: '' }));
              }}
              placeholder={t('websitePlaceholder')}
              leadingElement={<Globe className="h-4 w-4" />}
              state={contactErrors.website ? 'error' : 'default'}
              message={contactErrors.website}
            />
            <BusinessPageOpenHoursPicker
              preset={hoursPreset}
              onPresetChange={setHoursPreset}
              selectedDays={hoursCustomDays}
              onSelectedDaysChange={setHoursCustomDays}
              openTime={hoursOpenTime}
              onOpenTimeChange={setHoursOpenTime}
              closeTime={hoursCloseTime}
              onCloseTimeChange={setHoursCloseTime}
            />
          </div>
        </div>
      )}

      {/* STEP 4: Verification Documents */}
      {step === 4 && (
        <div>
          <h2 className="mb-1 text-xl font-bold text-foreground">{t('verificationDocsTitle')}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t('verificationDocsDescription')}</p>
          <div className="mb-4 flex gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <Shield className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
            <p className="text-xs text-muted-foreground">{t('docsPrivacyNote')}</p>
          </div>
          {!accountName && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-600">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              {t('noProfileNameWarning')}
            </div>
          )}
          <div className="mb-5">
            <AmanahInput
              label={t('fullNameOnId')}
              value={nationalIdFullName}
              onChange={(e) => {
                setNationalIdFullName(e.target.value);
                setIdNameError(null);
              }}
              placeholder={accountName || t('idNameExample')}
              state={idNameError ? 'error' : 'default'}
              message={idNameError ?? (accountName ? t('mustMatchAccountName', { accountName }) : undefined)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-1">
            <FileDropzone
              label={t('nationalIdPassport')}
              hint={t('nationalIdHint')}
              preview={nationalIdPreview}
              fileName={nationalIdFile?.name}
              largePreview
              accept="image/jpeg,image/png,application/pdf"
              onChange={(file) => setDocFile(file, setNationalIdFile, setNationalIdPreview, nationalIdPreview)}
            />
            <FileDropzone
              label={t('businessLicense')}
              hint={t('businessLicenseHint')}
              preview={businessLicensePreview}
              fileName={businessLicenseFile?.name}
              largePreview
              accept="image/jpeg,image/png,application/pdf"
              onChange={(file) =>
                setDocFile(file, setBusinessLicenseFile, setBusinessLicensePreview, businessLicensePreview)
              }
            />
            <FileDropzone
              label={t('shareRegister')}
              hint={t('shareRegisterHint')}
              preview={shareRegisterPreview}
              fileName={shareRegisterFile?.name}
              largePreview
              accept="image/jpeg,image/png,application/pdf"
              onChange={(file) => setDocFile(file, setShareRegisterFile, setShareRegisterPreview, shareRegisterPreview)}
            />
          </div>
          {docError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-destructive-foreground/30 bg-destructive px-4 py-3 text-sm text-destructive-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span className="min-w-0 break-words">{docError}</span>
            </div>
          )}
        </div>
      )}

      {/* STEP 5: Review & Submit */}
      {step === 5 && (
        <div>
          <h2 className="mb-1 text-xl font-bold text-foreground">{t('reviewSubmitTitle')}</h2>
          <p className="mb-6 text-sm text-muted-foreground">{t('reviewSubmitDescription')}</p>
          <div className="space-y-4">
            {/* Summary card */}
            <div className="flex items-center gap-4 rounded-2xl border border-border/50 bg-background/50 p-4">
              {logoPreview ? (
                <img src={logoPreview} alt={t('logoAlt')} className="h-16 w-16 rounded-2xl object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/20 text-xl font-bold text-primary">
                  {initials}
                </div>
              )}
              <div>
                <p className="text-lg font-bold text-foreground">{name || t('pageNameFallback')}</p>
                <p className="text-sm text-muted-foreground">
                  {category ? translateBusinessPageCategory(t, category) : t('categoryFallback')}
                </p>
                {location && <p className="text-xs text-muted-foreground">📍 {location}</p>}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {about && (
                <div className="rounded-xl border border-border/40 bg-background/40 p-3">
                  <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t('about')}</p>
                  <p className="line-clamp-3 text-sm text-foreground">{about}</p>
                </div>
              )}
              {phone && (
                <div className="rounded-xl border border-border/40 bg-background/40 p-3">
                  <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t('phone')}</p>
                  <p className="text-sm text-foreground">{phone}</p>
                </div>
              )}
              {website && (
                <div className="rounded-xl border border-border/40 bg-background/40 p-3">
                  <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t('website')}</p>
                  <p className="text-sm text-primary">{website}</p>
                </div>
              )}
              {openHours && (
                <div className="rounded-xl border border-border/40 bg-background/40 p-3">
                  <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t('openHours')}</p>
                  <p className="text-sm text-foreground">{openHours}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border/40 bg-background/40 p-3">
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{t('verificationDocsTitle')}</p>
              <p className="mb-3 text-sm text-foreground">
                {t('nameOnId')} <span className="font-medium">{nationalIdFullName || t('missing')}</span>
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    label: t('nationalIdPassport'),
                    file: nationalIdFile,
                    preview: nationalIdPreview,
                    optional: false,
                  },
                  {
                    label: t('businessLicenseLabel'),
                    file: businessLicenseFile,
                    preview: businessLicensePreview,
                    optional: true,
                  },
                  {
                    label: t('shareRegisterLabel'),
                    file: shareRegisterFile,
                    preview: shareRegisterPreview,
                    optional: true,
                  },
                ].map((doc) => (
                  <div key={doc.label} className="rounded-xl border border-border/40 bg-background/60 p-2">
                    {doc.preview ? (
                      <img src={doc.preview} alt={doc.label} className="mb-2 h-28 w-full rounded-lg object-contain" />
                    ) : (
                      <div className="mb-2 flex h-28 items-center justify-center rounded-lg bg-muted/40">
                        <FileText className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                    <p className="text-xs font-medium text-foreground">{doc.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {doc.file?.name ?? (doc.optional ? t('notProvidedOptional') : t('missing'))}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <Shield className="h-4 w-4 text-primary" /> {t('whatHappensNext')}
              </p>
              <p className="mt-2">{t('whatHappensNextBody')}</p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-destructive-foreground/30 bg-destructive px-4 py-3 text-sm text-destructive-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span className="min-w-0 break-words">{error}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  // ── Success screen shown after page is created ──────────────────────────────
  if (submitted) {
    return (
      <div className="flex flex-col">
        <DashboardNavbar title={t('createTitle')} trailing={navIcons} />
        <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-20 text-center">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 ring-8 ring-primary/10">
            <CheckCircle className="h-10 w-10 text-primary" />
          </div>
          <h2 className="mb-2 text-2xl font-bold text-foreground">{t('submissionSuccessTitle')}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{t('submissionSuccessDescription', { name })}</p>
          {imageWarning && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-left text-xs text-amber-500">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{t('imageUploadWarning')}</span>
            </div>
          )}
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
            <AmanahButton
              onClick={() => router.push('/pages/your-pages')}
              leadingIcon={<CheckCircle className="h-4 w-4" />}>
              {t('goToYourPages')}
            </AmanahButton>
            <AmanahButton variant="outline" onClick={() => router.push('/feed')}>
              {t('goToFeed')}
            </AmanahButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <DashboardNavbar title={t('createTitle')} trailing={navIcons} />

      <div className="w-full p-4 sm:p-6">
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
          {t('createInfoBanner')}
        </div>

        <div className="mb-8">
          <StepIndicator current={step} total={STEP_KEYS.length} labels={stepLabels} />
        </div>

        <div className={showPreview ? 'grid items-start gap-6 lg:grid-cols-2' : ''}>
          {stepForm}
          {showPreview && <PageCreatePreview {...previewProps} />}
        </div>

        {/* Navigation buttons */}
        <div className="mt-6 flex items-center justify-between">
          <AmanahButton
            variant="outline"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            leadingIcon={<ChevronLeft className="h-4 w-4" />}>
            {tCommon('back')}
          </AmanahButton>

          {step < STEP_KEYS.length - 1 ? (
            <AmanahButton
              onClick={handleContinue}
              disabled={!canProceed()}
              trailingIcon={<ChevronRight className="h-4 w-4" />}>
              {tCommon('continue')}
            </AmanahButton>
          ) : (
            <AmanahButton
              onClick={handleSubmit}
              loading={submitting}
              trailingIcon={!submitting ? <CheckCircle className="h-4 w-4" /> : undefined}>
              {submitting ? t('submitting') : t('submitForReview')}
            </AmanahButton>
          )}
        </div>
      </div>
    </div>
  );
}
