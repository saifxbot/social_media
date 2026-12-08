'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { ProfileActionButtons } from '@/components/profile';
import { useUserQuery } from '@/features/profile';
import Link from 'next/link';
import { AmanahButton, AmanahProfileHeader, AmanahProfileIntro } from '@/components/shared/amanah';
import { ForwardArrow } from '@/svg_components';
import {
  Briefcase,
  GraduationCap,
  MapPin,
  Globe,
  Heart,
  Mail,
  Phone,
  Calendar,
  CheckCircle2,
  Pencil,
} from 'lucide-react';
import { calculateProfileCompletion } from '@/lib/profileCompletion';
import { formatBirthDateNumeric } from '@/lib/formatBirthDate';
import CoverPhoto from './CoverPhoto';
import { ProfileView } from '../getProfile';

export function ProfileHeader({
  isOwnProfile,
  initialProfileData,
}: {
  isOwnProfile: boolean;
  initialProfileData: ProfileView;
}) {
  const { data } = useUserQuery(initialProfileData.id);
  const profile = data || initialProfileData;
  const tFeed = useTranslations('feed');
  const tProfile = useTranslations('profileMenu');

  const { percentage } = useMemo(() => calculateProfileCompletion(profile), [profile]);
  const isProfileComplete = percentage === 100;
  const tCommon = useTranslations('common');

  const RELATIONSHIP_LABELS: Record<string, string> = {
    SINGLE: tCommon('statusSingle'),
    IN_A_RELATIONSHIP: tCommon('statusRelationship'),
    ENGAGED: tCommon('statusEngaged'),
    MARRIED: tCommon('statusMarried'),
    DIVORCED: tCommon('statusDivorced'),
    FATHER: tCommon('statusFather'),
    MOTHER: tCommon('statusMother'),
  };

  const birthDate = formatBirthDateNumeric(profile.birthDate);

  const infoItems = [
    {
      label: 'Work',
      value:
        profile.position && profile.company
          ? `${profile.position} at ${profile.company}`
          : profile.company || profile.position,
      icon: Briefcase,
    },
    {
      label: 'Education',
      value:
        profile.studyField && profile.levelOfEducation
          ? `${profile.levelOfEducation} in ${profile.studyField}`
          : profile.levelOfEducation || profile.studyField,
      icon: GraduationCap,
    },
    { label: 'Lives in', value: profile.address, icon: MapPin },
    { label: 'Website', value: profile.website, icon: Globe, isLink: true },
    {
      label: 'Relationship',
      value: profile.relationshipStatus ? RELATIONSHIP_LABELS[profile.relationshipStatus] : null,
      icon: Heart,
    },
    { label: 'Birthday', value: birthDate, icon: Calendar },
    { label: 'Phone', value: profile.phoneNumber, icon: Phone },
    { label: 'Email', value: profile.email, icon: Mail },
  ].filter((item) => Boolean(item.value));

  return (
    <div className="space-y-4">
      <AmanahProfileHeader
        name={profile.name}
        username={profile.username}
        avatarUrl={profile.profilePhoto}
        coverPhotoUrl={profile.coverPhoto}
        followerCount={profile.followerCount ?? 0}
        followingCount={profile.followingCount ?? 0}
        subscriptionCount={initialProfileData.subscriptionCount ?? 0}
        canViewSubscriptions={Boolean(initialProfileData.canViewSubscriptions)}
        isOwnProfile={isOwnProfile}
        actions={
          isOwnProfile ? (
            isProfileComplete ? (
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 shadow-sm dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span>{tFeed('profileCompleted')}</span>
                </span>
                <Link href="/edit-profile">
                  <AmanahButton
                    variant="outline"
                    size="small"
                    leadingIcon={<Pencil className="h-3.5 w-3.5" stroke="currentColor" />}>
                    {tProfile('editProfile')}
                  </AmanahButton>
                </Link>
              </div>
            ) : (
              <Link href="/edit-profile">
                <AmanahButton
                  variant="primary"
                  size="small"
                  trailingIcon={<ForwardArrow className="h-4 w-4" stroke="currentColor" />}>
                  {tFeed('completeYourProfile')}
                </AmanahButton>
              </Link>
            )
          ) : (
            <ProfileActionButtons targetUserId={profile.id} />
          )
        }>
        {/* Intro section */}
        <div className="mt-4">
          <AmanahProfileIntro bio={profile.bio} items={infoItems} title={tCommon('intro')} />
        </div>
      </AmanahProfileHeader>
    </div>
  );
}
