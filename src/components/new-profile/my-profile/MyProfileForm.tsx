'use client';

import { cn } from '@/lib/cn';
import { ArrowChevronBack, Calendar, Check, Edit } from '@/svg_components';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import type { GetUser } from '@/types/definitions';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useSessionUserDataMutation } from '@/features/profile/hooks/useSessionUserDataMutation';
import { calculateProfileCompletion } from '@/lib/profileCompletion';
import { AmanahButton, AmanahProfileCompletionCard } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import { LocationFields } from '@/components/location/LocationFields';
import { useToast } from '@/hooks/useToast';
import type { RelationshipStatusValue } from '@/lib/validations/userAbout';
import { ChangePasswordForm } from '@/app/(protected)/settings/change-password/ChangePasswordForm';
import EditCoverPhotoModal from './EditCoverPhotoModal';
import EditProfilePhotoModal from './EditProfilePhotoModal';

interface ProfileFormData {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  levelOfEducation: string;
  field: string;
  position: string;
  company: string;
  status: string[];
  bio: string;
}

interface MyProfileFormProps {
  onBack?: () => void;
  /** When true, hides the back button row (e.g. when used in My Profile > Account tab) */
  hideBackButton?: boolean;
}

const STATUS_OPTIONS = ['Single', 'Relationship', 'Engaged', 'Father', 'Divorced', 'Mother', 'Married'] as const;

const EDUCATION_LEVELS = ['High School', 'Associate', 'Bachelor', 'Master', 'Doctorate', 'Other'] as const;

const FORM_STATUS_MAP: Record<(typeof STATUS_OPTIONS)[number], RelationshipStatusValue> = {
  Single: 'SINGLE',
  Relationship: 'IN_A_RELATIONSHIP',
  Engaged: 'ENGAGED',
  Father: 'FATHER',
  Divorced: 'DIVORCED',
  Mother: 'MOTHER',
  Married: 'MARRIED',
};

const DB_STATUS_MAP = Object.fromEntries(
  Object.entries(FORM_STATUS_MAP).map(([label, value]) => [value, label]),
) as Record<RelationshipStatusValue, string>;

function formatBirthDate(date: Date | string | null | undefined): string {
  if (!date) return '';

  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(date)) {
    return date.slice(0, 10);
  }

  const d = new Date(date);
  if (isNaN(d.getTime())) return '';

  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${yyyy}-${mm}-${dd}`;
}

function parseBirthDate(dob: string): string | null {
  if (!dob) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : null;
}

export default function MyProfileForm({ onBack, hideBackButton }: MyProfileFormProps) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tAuth = useTranslations('auth');
  const tAds = useTranslations('adsManager');
  const tPages = useTranslations('pages');
  const tNav = useTranslations('nav');
  const tLocation = useTranslations('location');
  const { data: session } = useSession();
  const [userData] = useSessionUserData();
  const { updateSessionUserDataMutation, updateSessionUserPhotosMutation, removeCoverPhotoMutation } =
    useSessionUserDataMutation();

  const [formData, setFormData] = useState<ProfileFormData>({
    firstName: '',
    lastName: '',
    phoneNumber: '',
    dateOfBirth: '',
    gender: '',
    levelOfEducation: '',
    field: '',
    position: '',
    company: '',
    status: [],
    bio: '',
  });

  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [country, setCountry] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/users/me/location')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.location) return;
        setCountry(data.location.country ?? '');
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [coverPhotoPreview, setCoverPhotoPreview] = useState<string | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);
  const [isEducationOpen, setIsEducationOpen] = useState(false);
  const closeEducation = useCallback(() => setIsEducationOpen(false), []);
  const [educationDropdownRef] = useClickOutside(closeEducation);
  const [isCoverPhotoModalOpen, setIsCoverPhotoModalOpen] = useState(false);
  const [isProfilePhotoModalOpen, setIsProfilePhotoModalOpen] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);

  // Populate form once user data is available
  useEffect(() => {
    if (!userData) return;
    const nameParts = (userData.name ?? '').split(' ');

    setFormData({
      firstName: nameParts[0] ?? '',
      lastName: nameParts.slice(1).join(' '),
      phoneNumber: userData.phoneNumber ?? '',
      dateOfBirth: formatBirthDate(userData.birthDate),
      gender: userData.gender ?? '',
      levelOfEducation: (userData as any).levelOfEducation ?? '',
      field: (userData as any).studyField ?? '',
      position: (userData as any).position ?? '',
      company: (userData as any).company ?? '',
      status: userData.relationshipStatus
        ? [DB_STATUS_MAP[userData.relationshipStatus as RelationshipStatusValue] ?? ''].filter(Boolean)
        : [],
      bio: userData.bio ?? '',
    });
    setCoverPhotoPreview(userData.coverPhoto ?? null);
    setProfilePhotoPreview(userData.profilePhoto ?? null);
  }, [userData]);

  const handleInputChange = (key: keyof ProfileFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleDateOfBirthPicked = (isoDate: string) => {
    if (!isoDate) return;
    const [yyyy, mm, dd] = isoDate.split('-');
    setFormData((prev) => ({ ...prev, dateOfBirth: `${mm}/${dd}/${yyyy}` }));
  };

  const handleStatusToggle = (status: string) => {
    setFormData((prev) => ({
      ...prev,
      // One status is stored, so picking a status replaces the previous one.
      status: prev.status.includes(status) ? [] : [status],
    }));
  };

  const handleProfilePhotoApply = async (dataUrl: string) => {
    setProfilePhotoPreview(dataUrl);
    setIsProfilePhotoModalOpen(false);
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const fd = new FormData();
    fd.append('file', blob, 'profile.jpg');
    updateSessionUserPhotosMutation.mutate({ toUpdate: 'profile', formData: fd });
  };

  const handleCoverPhotoApply = async (dataUrl: string) => {
    setCoverPhotoPreview(dataUrl);
    setIsCoverPhotoModalOpen(false);
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const fd = new FormData();
    fd.append('file', blob, 'cover.jpg');
    updateSessionUserPhotosMutation.mutate({ toUpdate: 'cover', formData: fd });
  };

  const handleCoverPhotoDelete = () => {
    const previous = coverPhotoPreview;
    setCoverPhotoPreview(null);
    removeCoverPhotoMutation.mutate(undefined, {
      onError: () => setCoverPhotoPreview(previous),
    });
  };

  const scrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSave = () => {
    const currentUserId = session?.user?.id;
    const currentUsername = userData?.username || (session?.user as any)?.username || session?.user?.id;
    if (!currentUsername) return;
    const mappedStatus =
      formData.status.map((s) => FORM_STATUS_MAP[s as (typeof STATUS_OPTIONS)[number]]).find(Boolean) ?? null;

    if (country) {
      fetch('/api/users/me/location', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ country, source: 'manual' }),
      })
        .then((res) => {
          if (!res.ok) throw new Error('location save failed');
          // Keep the cached user (and so the completion score) in step with what was just saved.
          queryClient.setQueryData<GetUser>(['users', currentUserId], (old) =>
            old ? { ...old, country } : old,
          );
        })
        .catch(() => showToast({ type: 'error', title: tLocation('saveFailed') }));
    }

    updateSessionUserDataMutation.mutate({
      data: {
        username: currentUsername,
        name: `${formData.firstName} ${formData.lastName}`.trim(),
        phoneNumber: formData.phoneNumber || null,
        birthDate: parseBirthDate(formData.dateOfBirth),
        bio: formData.bio || null,
        website: userData?.website ?? null,
        address: userData?.address ?? null,
        gender: (formData.gender as 'MALE' | 'FEMALE') || null,
        relationshipStatus: mappedStatus,
        levelOfEducation: formData.levelOfEducation || null,
        studyField: formData.field || null,
        position: formData.position || null,
        company: formData.company || null,
      },
    });
  };

  // Compute completion from the live userData (same source as dashboard banner)
  const { percentage: completionPercentage, sections } = useMemo(
    () => calculateProfileCompletion(userData),
    [userData],
  );

  const isPersonalInfoComplete = sections.personalInfo;
  const isEducationComplete = sections.education;
  const isProfessionalComplete = sections.professional;
  const isStatusComplete = sections.status;

  const educationLabels: Record<(typeof EDUCATION_LEVELS)[number], string> = {
    'High School': t('eduHighSchool'),
    Associate: t('eduAssociate'),
    Bachelor: t('eduBachelor'),
    Master: t('eduMaster'),
    Doctorate: t('eduDoctorate'),
    Other: tAds('other'),
  };

  const statusLabels: Record<(typeof STATUS_OPTIONS)[number], string> = {
    Single: tCommon('statusSingle'),
    Relationship: tCommon('statusRelationship'),
    Engaged: tCommon('statusEngaged'),
    Father: tCommon('statusFather'),
    Divorced: tCommon('statusDivorced'),
    Mother: tCommon('statusMother'),
    Married: tCommon('statusMarried'),
  };

  return (
    <div className="flex min-w-0 flex-col gap-6 lg:flex-row">
      {/* Main Form Area */}
      <div className="min-w-0 flex-1">
        {/* Header (back row hidden when used in My Profile > Account tab) */}
        {!hideBackButton && (
          <div className="mb-6 flex items-center gap-2">
            <button
              onClick={onBack}
              className="flex items-center gap-1 text-sm font-medium text-foreground transition-colors hover:text-primary">
              <ArrowChevronBack className="h-4 w-4" stroke="currentColor" />
              <span>{tNav('myProfile')}</span>
            </button>
          </div>
        )}

        {/* Banner */}
        <div className="relative mb-6">
          <div className="flex h-[140px] w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-r from-primary/15 via-muted to-primary/15">
            {coverPhotoPreview ? (
              <img src={coverPhotoPreview} alt={t('coverAlt')} className="h-full w-full object-cover" />
            ) : (
              <span className="font-arabic text-3xl text-foreground">رمضان كريم</span>
            )}
          </div>
          <button
            onClick={() => setIsCoverPhotoModalOpen(true)}
            className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-card text-foreground shadow-md transition-colors hover:bg-muted">
            <Edit className="h-4 w-4" stroke="#6B7280" strokeWidth={2} />
          </button>
        </div>

        {/* Profile Avatar Section */}
        <div className="mb-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setIsProfilePhotoModalOpen(true)}
              className="relative h-16 w-16 overflow-hidden rounded-full bg-muted ring-2 ring-transparent ring-offset-2 transition-all hover:ring-[#4B9BD8]">
              {profilePhotoPreview ? (
                <img src={profilePhotoPreview} alt={t('profileAlt')} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-muted text-xl font-semibold text-muted-foreground">
                  {formData.firstName?.[0]?.toUpperCase() ?? '?'}
                </div>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold text-foreground">
                {formData.firstName} {formData.lastName}
              </p>
              <p className="truncate text-sm text-muted-foreground">@{userData?.username ?? ''}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsProfilePhotoModalOpen(true)}
            disabled={updateSessionUserPhotosMutation.isPending}
            className="w-full rounded-full bg-[#4B9BD8] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#3A8AC7] disabled:opacity-60 sm:w-auto">
            {updateSessionUserPhotosMutation.isPending ? tAds('uploading') : t('uploadNewPhoto')}
          </button>
        </div>

        {/* Form Sections */}
        <div className="space-y-8">
          {/* Personal Info */}
          <section id="section-personal">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{t('personalInfo')}</h2>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('firstName')}</label>
                  <input
                    type="text"
                    value={formData.firstName}
                    onChange={(e) => handleInputChange('firstName', e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('lastName')}</label>
                  <input
                    type="text"
                    value={formData.lastName}
                    onChange={(e) => handleInputChange('lastName', e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('phoneNumber')}</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder={t('phoneNumber')}
                    value={formData.phoneNumber}
                    onChange={(e) => handleInputChange('phoneNumber', e.target.value.replace(/[^0-9+\-()\s]/g, ''))}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{tAuth('dateOfBirth')}</label>
                  <div className="relative">
                    <input
                      type="date"
                      value={formData.dateOfBirth}
                      max={new Date().toISOString().slice(0, 10)}
                      onClick={(e) => (e.target as any).showPicker?.()}
                      onChange={(e) => handleInputChange('dateOfBirth', e.target.value)}
                      className="w-full cursor-pointer rounded-xl border border-border bg-background px-4 py-3 pr-10 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:h-5 [&::-webkit-calendar-picker-indicator]:w-5 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
                    />
                    <Calendar
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 stroke-muted-foreground"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs text-gray-500">{tAuth('gender')}</label>
                  {userData?.gender ? (
                    // Chosen at sign-up and can't be changed, so show only that value.
                    <div className="w-full cursor-not-allowed rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground opacity-70">
                      {userData.gender === 'MALE' ? tCommon('genderMale') : tCommon('genderFemale')}
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      {['MALE', 'FEMALE'].map((g) => {
                        const isSelected = formData.gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => handleInputChange('gender', g)}
                            className={cn(
                              'flex-1 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors',
                              isSelected
                                ? 'border-[#4B9BD8] bg-blue-50 text-[#4B9BD8]'
                                : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300',
                            )}>
                            {g === 'MALE' ? tCommon('genderMale') : tCommon('genderFemale')}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs text-muted-foreground">{tPages('bio')}</label>
                  <textarea
                    value={formData.bio}
                    onChange={(e) => handleInputChange('bio', e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Education */}
          <section id="section-education">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{t('education')}</h2>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('levelOfEducation')}</label>
                  <div ref={educationDropdownRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={isEducationOpen}
                      onClick={() => setIsEducationOpen(!isEducationOpen)}
                      className="flex w-full items-center justify-between rounded-xl border border-border bg-background px-4 py-3 text-left text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400">
                      <span>
                        {formData.levelOfEducation
                          ? (educationLabels[formData.levelOfEducation as (typeof EDUCATION_LEVELS)[number]] ??
                            formData.levelOfEducation)
                          : t('selectLevel')}
                      </span>
                      <svg
                        className={cn('h-5 w-5 text-gray-400 transition-transform', isEducationOpen && 'rotate-180')}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {isEducationOpen && (
                      <div className="absolute z-10 mt-1 w-full rounded-xl border border-border bg-popover py-1 text-popover-foreground shadow-lg">
                        {EDUCATION_LEVELS.map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => {
                              handleInputChange('levelOfEducation', level);
                              setIsEducationOpen(false);
                            }}
                            className={cn(
                              'w-full px-4 py-2 text-left text-sm hover:bg-accent',
                              formData.levelOfEducation === level ? 'bg-primary/15 text-primary' : 'text-foreground',
                            )}>
                            {educationLabels[level]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('field')}</label>
                  <input
                    type="text"
                    value={formData.field}
                    onChange={(e) => handleInputChange('field', e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Location */}
          <section id="section-location">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{tLocation('heading')}</h2>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <LocationFields
                idPrefix="profile"
                variant="card"
                country={country}
                onCountryChange={setCountry}
                hint={tLocation('profileHint')}
              />
            </div>
          </section>

          {/* Professional Position */}
          <section id="section-professional">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{t('professionalPosition')}</h2>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('position')}</label>
                  <input
                    type="text"
                    value={formData.position}
                    onChange={(e) => handleInputChange('position', e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">{t('company')}</label>
                  <input
                    type="text"
                    value={formData.company}
                    onChange={(e) => handleInputChange('company', e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Your Status */}
          <section id="section-status">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{t('yourStatus')}</h2>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <div className="flex flex-wrap gap-3">
                {STATUS_OPTIONS.map((status) => {
                  const isSelected = formData.status.includes(status);
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => handleStatusToggle(status)}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors',
                        isSelected
                          ? 'border-blue-400 bg-blue-50 text-blue-600'
                          : 'border-border bg-background text-foreground hover:border-muted-foreground/50',
                      )}>
                      <div
                        className={cn(
                          'flex h-4 w-4 items-center justify-center rounded border',
                          isSelected ? 'border-blue-400 bg-blue-400' : 'border-border bg-background',
                        )}>
                        {isSelected && <Check className="h-3 w-3" stroke="white" strokeWidth={3} />}
                      </div>
                      {statusLabels[status]}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Save Button */}
          <AmanahButton
            type="button"
            variant="primary"
            size="large"
            onClick={handleSave}
            loading={updateSessionUserDataMutation.isPending}
            disabled={!userData && !session?.user}
            className="w-full">
            {updateSessionUserDataMutation.isPending ? t('saving') : tCommon('save')}
          </AmanahButton>

          {/* Change Password */}
          <section id="section-password">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{t('changePassword')}</h2>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <p className="mb-4 text-sm text-muted-foreground">{t('changePasswordDescription')}</p>
              <ChangePasswordForm />
            </div>
          </section>
        </div>
      </div>

      {/* Right Sidebar - Progress */}
      <div className="hidden w-[260px] shrink-0 lg:block">
        <div className="sticky top-6">
          <AmanahProfileCompletionCard
            percentage={completionPercentage}
            items={[
              { id: 'personal', label: t('personalInfo'), completed: isPersonalInfoComplete, onClick: () => scrollToSection('section-personal') },
              { id: 'education', label: t('education'), completed: isEducationComplete, onClick: () => scrollToSection('section-education') },
              { id: 'location', label: tLocation('heading'), completed: sections.location, onClick: () => scrollToSection('section-location') },
              { id: 'professional', label: t('professionalPosition'), completed: isProfessionalComplete, onClick: () => scrollToSection('section-professional') },
              { id: 'status', label: t('yourStatus'), completed: isStatusComplete, onClick: () => scrollToSection('section-status') },
            ]}
          />
        </div>
      </div>

      {/* Edit Cover Photo Modal */}
      <EditCoverPhotoModal
        isOpen={isCoverPhotoModalOpen}
        onClose={() => setIsCoverPhotoModalOpen(false)}
        onApply={handleCoverPhotoApply}
        onDelete={handleCoverPhotoDelete}
        currentCoverPhoto={coverPhotoPreview}
      />

      {/* Edit Profile Photo Modal */}
      <EditProfilePhotoModal
        isOpen={isProfilePhotoModalOpen}
        onClose={() => setIsProfilePhotoModalOpen(false)}
        onApply={handleProfilePhotoApply}
        currentPhoto={profilePhotoPreview}
      />
    </div>
  );
}
