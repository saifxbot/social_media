'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { Camera, Calendar, CheckCircle2, ChevronDown, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import type { GetUser } from '@/types/definitions';
import { useToast } from '@/hooks/useToast';
import { LocationFields } from '@/components/location/LocationFields';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useSessionUserDataMutation } from '@/features/profile/hooks/useSessionUserDataMutation';
import { calculateProfileCompletion } from '@/lib/profileCompletion';
import { AmanahButton, AmanahProfileCompletionCard } from '@/components/shared/amanah';
import { ChangePasswordForm } from './change-password/ChangePasswordForm';
import { DeleteAccountModal } from '@/components/shared/modals';

// Types for our form state
interface ProfileData {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  dob: string;
  bio: string;
  educationLevel: string;
  field: string;
  position: string;
  company: string;
  status: string[];
}

// Stored English values (API-stable); labels come from i18n
const RELATIONSHIP_STATUS_MAP: Record<string, string> = {
  SINGLE: 'Single',
  IN_A_RELATIONSHIP: 'Relationship',
  ENGAGED: 'Engaged',
  MARRIED: 'Married',
  DIVORCED: 'Divorced',
  FATHER: 'Father',
  MOTHER: 'Mother',
};

const RELATIONSHIP_STATUS_REVERSE: Record<string, string> = {
  Single: 'SINGLE',
  Relationship: 'IN_A_RELATIONSHIP',
  Engaged: 'ENGAGED',
  Married: 'MARRIED',
  Divorced: 'DIVORCED',
  Father: 'FATHER',
  Mother: 'MOTHER',
};

const STATUS_OPTION_VALUES = ['Single', 'Relationship', 'Engaged', 'Married', 'Divorced', 'Father', 'Mother'] as const;
const EDUCATION_LEVEL_VALUES = [
  'High School',
  'Bachelor',
  'Master',
  'PhD',
  'Diploma',
  'Certificate',
] as const;

function splitName(fullName: string | null | undefined): { firstName: string; lastName: string } {
  if (!fullName) return { firstName: '', lastName: '' };
  const parts = fullName.trim().split(/\s+/);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ') || '',
  };
}

const AccountSettings = () => {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tPages = useTranslations('pages');
  const tLocation = useTranslations('location');
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [country, setCountry] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const { data: session } = useSession();
  const [userData] = useSessionUserData();
  const { updateSessionUserDataMutation, updateSessionUserPhotosMutation, removeCoverPhotoMutation } =
    useSessionUserDataMutation();
  const { percentage: completionPercentage, sections } = calculateProfileCompletion(userData);

  const statusLabels: Record<(typeof STATUS_OPTION_VALUES)[number], string> = {
    Single: tCommon('statusSingle'),
    Relationship: tCommon('statusRelationship'),
    Engaged: tCommon('statusEngaged'),
    Married: tCommon('statusMarried'),
    Divorced: tCommon('statusDivorced'),
    Father: tCommon('statusFather'),
    Mother: tCommon('statusMother'),
  };

  const educationLabels: Record<(typeof EDUCATION_LEVEL_VALUES)[number], string> = {
    'High School': t('eduHighSchool'),
    Bachelor: t('eduBachelor'),
    Master: t('eduMaster'),
    PhD: t('eduPhd'),
    Diploma: t('eduDiploma'),
    Certificate: t('eduCertificate'),
  };

  const [profileData, setProfileData] = useState<ProfileData>({
    firstName: '',
    lastName: '',
    email: '',
    phoneNumber: '',
    dob: '',
    bio: '',
    educationLevel: '',
    field: '',
    position: '',
    company: '',
    status: [],
  });

  const [isEducationDropdownOpen, setIsEducationDropdownOpen] = useState(false);
  const closeEducation = useCallback(() => setIsEducationDropdownOpen(false), []);
  const [educationDropdownRef] = useClickOutside(closeEducation);
  const [hasInitialized, setHasInitialized] = useState(false);

  // Populate form fields from real user data
  useEffect(() => {
    if (userData && !hasInitialized) {
      const { firstName, lastName } = splitName(userData.name);
      const statusLabels: string[] = [];
      if (userData.relationshipStatus && RELATIONSHIP_STATUS_MAP[userData.relationshipStatus]) {
        statusLabels.push(RELATIONSHIP_STATUS_MAP[userData.relationshipStatus]);
      }

      setProfileData({
        firstName,
        lastName,
        email: userData.email || '',
        phoneNumber: userData.phoneNumber || '',
        dob: userData.birthDate ? new Date(userData.birthDate).toISOString().split('T')[0] : '',
        bio: userData.bio || '',
        educationLevel: userData.levelOfEducation || '',
        field: userData.studyField || '',
        position: userData.position || '',
        company: userData.company || '',
        status: statusLabels,
      });
      setHasInitialized(true);
    }
  }, [userData, hasInitialized]);

  // The completion score counts Location, so this tab has to be able to set it.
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

  const handleInputChange = (field: keyof ProfileData, value: string) => {
    setProfileData((prev) => ({ ...prev, [field]: value }));
  };

  const handleStatusToggle = (status: string) => {
    // Only allow one relationship status at a time
    setProfileData((prev) => ({
      ...prev,
      status: prev.status.includes(status) ? [] : [status],
    }));
  };

  const handleSave = () => {
    if (country) {
      fetch('/api/users/me/location', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ country, source: 'manual' }),
      })
        .then((res) => {
          if (!res.ok) throw new Error('location save failed');
          // Keep the cached user (and so the completion score) in step with what was just saved.
          queryClient.setQueryData<GetUser>(['users', session?.user?.id], (old) => (old ? { ...old, country } : old));
        })
        .catch(() => showToast({ type: 'error', title: tLocation('saveFailed') }));
    }

    const fullName = `${profileData.firstName} ${profileData.lastName}`.trim();
    const relationshipStatus =
      profileData.status.length > 0 ? RELATIONSHIP_STATUS_REVERSE[profileData.status[0]] || null : null;

    updateSessionUserDataMutation.mutate({
      data: {
        username: userData?.username || (session?.user as any)?.username || session?.user?.id || '',
        name: fullName,
        phoneNumber: profileData.phoneNumber || null,
        bio: profileData.bio || null,
        website: userData?.website || null,
        address: userData?.address || null,
        gender: (userData?.gender as 'MALE' | 'FEMALE' | null) || null,
        relationshipStatus: relationshipStatus as any,
        birthDate: profileData.dob || null,
        levelOfEducation: profileData.educationLevel || null,
        studyField: profileData.field || null,
        position: profileData.position || null,
        company: profileData.company || null,
      },
    });
  };

  const handleProfilePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    updateSessionUserPhotosMutation.mutate({ toUpdate: 'profile', formData });
  };

  const handleCoverPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    updateSessionUserPhotosMutation.mutate({ toUpdate: 'cover', formData });
  };

  const isSaving = updateSessionUserDataMutation.isPending;

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-transparent p-4 md:p-8">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Form Sections */}
        <div className="space-y-6 lg:col-span-8">
          <header className="mb-8">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('accountTitle')}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('accountDescription')}</p>
          </header>
          {/* Banner & Profile Image */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <div className="relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20">
              {userData?.coverPhoto ? (
                <img src={userData.coverPhoto} alt={t('coverAlt')} className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <span className="text-4xl italic text-slate-800 opacity-10 dark:text-white dark:opacity-20">
                  Amanah
                </span>
              )}
              <div className="absolute bottom-4 right-4 flex gap-2">
                {userData?.coverPhoto && (
                  <button
                    type="button"
                    onClick={() => removeCoverPhotoMutation.mutate()}
                    disabled={removeCoverPhotoMutation.isPending}
                    title={t('removeCover')}
                    aria-label={t('removeCover')}
                    className="rounded-full bg-white p-2 shadow-md transition-all hover:bg-gray-50 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600">
                    <Trash2 size={18} className="text-red-500" />
                  </button>
                )}
                <label className="cursor-pointer rounded-full bg-white p-2 shadow-md transition-all hover:bg-gray-50 dark:bg-slate-700 dark:hover:bg-slate-600">
                  <Camera size={18} className="text-slate-600 dark:text-slate-300" />
                  <input type="file" accept="image/*" className="hidden" onChange={handleCoverPhotoUpload} />
                </label>
              </div>
            </div>
            <div className="-mt-10 flex flex-col items-center gap-4 px-6 pb-6 md:flex-row md:items-end">
              <div className="relative shrink-0">
                <img
                  src={userData?.profilePhoto || userData?.image || '/images/default-avatar.png'}
                  alt={t('profileAlt')}
                  className="h-24 w-24 rounded-full border-4 border-white object-cover shadow-lg dark:border-slate-700"
                />
              </div>
              <div className="mb-2 min-w-0 flex-1 text-center md:text-left">
                <h2 className="truncate text-xl font-bold text-slate-900 dark:text-white">
                  {profileData.firstName} {profileData.lastName}
                </h2>
                <p className="truncate text-sm text-slate-400 dark:text-slate-500">@{userData?.username || ''}</p>
              </div>
              <label className="mb-2 shrink-0 cursor-pointer rounded-lg bg-blue-500 px-6 py-2 text-sm font-medium text-white transition-all hover:bg-blue-600 hover:shadow-lg hover:shadow-blue-200 dark:hover:shadow-blue-900/30">
                {t('uploadNewPhoto')}
                <input type="file" accept="image/*" className="hidden" onChange={handleProfilePhotoUpload} />
              </label>
            </div>
          </div>
          {/* Personal Info Section */}
          <Section id="section-personal" title={t('personalInfo')}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <InputField
                label={t('firstName')}
                value={profileData.firstName}
                onChange={(value) => handleInputChange('firstName', value)}
              />
              <InputField
                label={t('lastName')}
                value={profileData.lastName}
                onChange={(value) => handleInputChange('lastName', value)}
              />
              <InputField
                label={t('phoneNumber')}
                value={profileData.phoneNumber}
                placeholder={t('phoneNumber')}
                onChange={(value) => handleInputChange('phoneNumber', value.replace(/[^0-9+\-()\s]/g, ''))}
              />
              <InputField
                label={t('email')}
                value={profileData.email}
                placeholder={t('emailAddress')}
                onChange={(value) => handleInputChange('email', value)}
              />
              <div className="relative md:col-span-2">
                <InputField
                  label={t('dateOfBirth')}
                  value={profileData.dob}
                  onChange={(value) => handleInputChange('dob', value)}
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  onClick={(e) => (e.target as any).showPicker?.()}
                />
                <Calendar className="pointer-events-none absolute right-3 top-9 text-slate-400 dark:text-slate-500" size={18} />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 ml-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {tPages('bio')}
                </label>
                <textarea
                  value={profileData.bio}
                  onChange={(e) => handleInputChange('bio', e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-slate-700 outline-none transition-all focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:focus:border-blue-500 dark:focus:ring-blue-900/30"
                />
              </div>
            </div>
          </Section>
          {/* Change Password */}
          <Section title={t('changePassword')}>
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">{t('changePasswordDescription')}</p>
            <ChangePasswordForm />
          </Section>

          {/* Location */}
          <Section id="section-location" title={tLocation('heading')}>
            <LocationFields
              idPrefix="settings"
              variant="card"
              country={country}
              onCountryChange={setCountry}
              hint={tLocation('profileHint')}
            />
          </Section>

          {/* Education */}
          <Section id="section-education" title={t('education')}>
            <div className="space-y-4">
              <div ref={educationDropdownRef} className="relative">
                <label className="mb-1 block text-xs text-slate-400 dark:text-slate-500">{t('levelOfEducation')}</label>
                <div
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800"
                  onClick={() => setIsEducationDropdownOpen(!isEducationDropdownOpen)}>
                  <span className="text-slate-700 dark:text-slate-300">
                    {educationLabels[profileData.educationLevel as (typeof EDUCATION_LEVEL_VALUES)[number]] ||
                      profileData.educationLevel}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`text-slate-400 transition-transform ${isEducationDropdownOpen ? 'rotate-180' : ''}`}
                  />
                </div>
                {isEducationDropdownOpen && (
                  <div className="absolute z-10 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
                    {EDUCATION_LEVEL_VALUES.map((level) => (
                      <div
                        key={level}
                        className="cursor-pointer p-3 first:rounded-t-xl last:rounded-b-xl hover:bg-slate-50 dark:hover:bg-slate-700"
                        onClick={() => {
                          handleInputChange('educationLevel', level);
                          setIsEducationDropdownOpen(false);
                        }}>
                        <span className="text-slate-700 dark:text-slate-300">{educationLabels[level]}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <InputField
                label={t('field')}
                value={profileData.field}
                onChange={(value) => handleInputChange('field', value)}
              />
            </div>
          </Section>

          {/* Professional Position */}
          <Section id="section-professional" title={t('professionalPosition')}>
            <div className="space-y-4">
              <InputField
                label={t('position')}
                value={profileData.position}
                onChange={(value) => handleInputChange('position', value)}
              />
              <InputField
                label={t('company')}
                value={profileData.company}
                onChange={(value) => handleInputChange('company', value)}
              />
            </div>
          </Section>

          {/* Your Status */}
          <Section id="section-status" title={t('yourStatus')}>
            <div className="flex flex-wrap gap-3">
              {STATUS_OPTION_VALUES.map((status) => (
                <button
                  key={status}
                  onClick={() => handleStatusToggle(status)}
                  className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm transition-all ${
                    profileData.status.includes(status)
                      ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-slate-600'
                  }`}>
                  <div
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      profileData.status.includes(status)
                        ? 'border-blue-500 bg-blue-500'
                        : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-700'
                    }`}>
                    {profileData.status.includes(status) && <CheckCircle2 size={14} className="text-white" />}
                  </div>
                  {statusLabels[status]}
                </button>
              ))}
            </div>
          </Section>

          <div className="relative">
            <AmanahButton
              variant="primary"
              size="large"
              onClick={handleSave}
              loading={isSaving}
              className="w-full">
              {isSaving ? t('saving') : t('saveChanges')}
            </AmanahButton>
          </div>

          {/* Danger zone */}
          <Section title={t('dangerZone')}>
            <h4 className="mb-1 font-medium text-slate-800 dark:text-slate-200">{t('deleteAccount')}</h4>
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">{t('deleteAccountDescription')}</p>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="rounded-xl border-2 border-red-500 px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-500 hover:text-white">
              {t('deleteMyAccount')}
            </button>
          </Section>
        </div>

        {/* Right Column: Progress Sidebar */}
        <div className="lg:col-span-4">
          <div className="sticky top-8 space-y-6">
            <AmanahProfileCompletionCard
              percentage={completionPercentage}
              items={[
                { id: 'personal', label: t('personalInfo'), completed: sections.personalInfo, onClick: () => scrollToSection('section-personal') },
                { id: 'education', label: t('education'), completed: sections.education, onClick: () => scrollToSection('section-education') },
                { id: 'location', label: tLocation('heading'), completed: sections.location, onClick: () => scrollToSection('section-location') },
                { id: 'professional', label: t('professionalPosition'), completed: sections.professional, onClick: () => scrollToSection('section-professional') },
                { id: 'status', label: t('yourStatus'), completed: sections.status, onClick: () => scrollToSection('section-status') },
              ]}
            />
          </div>
        </div>
      </div>
      <DeleteAccountModal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)} />
    </div>
  );
};

// --- Sub-components for cleaner code ---

const Section = ({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) => (
  <div id={id} className="space-y-4">
    <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200">{title}</h3>
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-700 dark:bg-slate-800">
      {children}
    </div>
  </div>
);

const InputField = ({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  max,
  onClick,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  max?: string;
  onClick?: (e: React.MouseEvent<HTMLInputElement>) => void;
}) => (
  <div className="flex flex-col gap-1">
    <label className="ml-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
      {label}
    </label>
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      max={max}
      onClick={onClick}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-slate-700 placeholder-slate-400 outline-none transition-all focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:placeholder-slate-500 dark:focus:border-blue-500 dark:focus:ring-blue-900/30"
    />
  </div>
);

const NavItem = ({ label, completed }: { label: string; completed?: boolean }) => (
  <div className="group flex cursor-pointer items-center justify-between">
    <span
      className={`text-sm font-medium transition-colors ${
        completed
          ? 'text-slate-900 dark:text-white'
          : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-400'
      }`}>
      {label}
    </span>
    {completed ? (
      <CheckCircle2 size={18} className="text-green-500 dark:text-green-400" />
    ) : (
      <div className="h-4 w-4 rounded-full border-2 border-slate-300 dark:border-slate-600" />
    )}
  </div>
);

export default AccountSettings;
