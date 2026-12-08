'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle2 } from 'lucide-react';

import ProfileAvatar from '@/components/shared/ui/profile/ProfileAvatar';
import { useProfile } from '@/contexts/ProfileContext';
import { ForwardArrow } from '@/svg_components';
import { calculateProfileCompletion } from '@/lib/profileCompletion';
import { formatBirthDateNumeric } from '@/lib/formatBirthDate';

const RELATIONSHIP_STATUS_LABELS: Record<string, string> = {
  SINGLE: 'Single',
  IN_A_RELATIONSHIP: 'In a relationship',
  ENGAGED: 'Engaged',
  MARRIED: 'Married',
  DIVORCED: 'Divorced',
  FATHER: 'Father',
  MOTHER: 'Mother',
};

function formatRelationshipStatus(status: string | null | undefined): string {
  if (!status) return '';
  return RELATIONSHIP_STATUS_LABELS[status] ?? '';
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ProfileInfo() {
  const profile = useProfile();
  const router = useRouter();
  const tFeed = useTranslations('feed');

  const name = profile?.name ?? '';
  const username = profile?.username ? `@${profile.username}` : '';
  const initials = getInitials(profile?.name);
  const followers = profile?.followerCount ?? 0;
  const following = profile?.followingCount ?? 0;
  const bio = profile?.bio ?? '';
  const birthDate = formatBirthDateNumeric(profile?.birthDate);
  const maritalStatus = formatRelationshipStatus(profile?.relationshipStatus);
  const phone = profile?.phoneNumber ?? '';
  const { percentage } = useMemo(() => calculateProfileCompletion(profile), [profile]);
  const isProfileComplete = percentage === 100;

  return (
    <div className="flex flex-col gap-4">
      {/* Name row */}
      <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center sm:gap-0">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <ProfileAvatar initials={initials} className="h-11 w-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="min-w-0 truncate text-xl font-medium leading-6 text-black dark:text-white">{name}</p>
            <p className="min-w-0 truncate text-base font-normal leading-5 text-light-gray">{username}</p>
          </div>
        </div>
        {isProfileComplete ? (
          <span className="flex h-11 items-center gap-1.5 self-start whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-6 text-sm font-semibold text-emerald-600 dark:text-emerald-400 sm:self-auto">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            {tFeed('profileCompleted')}
          </span>
        ) : (
          <button
            className="flex h-11 items-center gap-2 self-start whitespace-nowrap rounded-full border-2 border-primary bg-primary px-8 text-sm font-medium text-white sm:self-auto"
            onClick={() => router.push('/edit-profile')}>
            {tFeed('completeYourProfile')}
            <ForwardArrow className="h-5 w-5" stroke="white" />
          </button>
        )}
      </div>

      {/* Followers */}
      <p className="text-base font-normal text-black">
        {followers} Followers | {following} Following
      </p>

      {/* Bio row */}
      {[bio, birthDate, maritalStatus, phone].some(Boolean) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-normal text-light-gray">
          {[bio, birthDate, maritalStatus, phone].filter(Boolean).map((part, i, arr) => (
            <span key={i} className="flex items-center gap-3">
              <span className="break-words [overflow-wrap:anywhere]">{part}</span>
              {i < arr.length - 1 && <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-light-gray" />}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
