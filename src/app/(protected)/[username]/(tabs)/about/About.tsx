import {
  AtSign,
  BuildingBusinessOffice,
  Bullhorn,
  Calendar,
  Heart,
  Mail,
  Other,
  Phone,
  Profile,
  WorldNet,
} from '@/svg_components';
import { capitalize, lowerCase } from 'lodash';
import { useTranslations } from 'next-intl';
import { GetUser } from '@/types/definitions';
import { formatBirthDateLong } from '@/lib/formatBirthDate';
import { AboutItem } from './AboutItem';
import { Briefcase, GraduationCap } from 'lucide-react';

export function About({ profile }: { profile: GetUser }) {
  const t = useTranslations('about');
  const {
    username,
    email,
    name,
    birthDate,
    gender,
    relationshipStatus,
    phoneNumber,
    bio,
    website,
    address,
    company,
    position,
    studyField,
    levelOfEducation,
  } = profile;

  return (
    <div className="flex flex-col">
      <AboutItem field={t('username')} value={username} Icon={AtSign} />
      <AboutItem field={t('email')} value={email} Icon={Mail} />
      <AboutItem field={t('name')} value={name} Icon={Profile} />
      <AboutItem
        field={t('birthDate')}
        value={birthDate !== null ? formatBirthDateLong(birthDate) : null}
        Icon={Calendar}
      />
      <AboutItem field={t('gender')} value={gender && capitalize(gender)} Icon={Other} />
      <AboutItem
        field={t('relationshipStatus')}
        value={relationshipStatus && capitalize(lowerCase(relationshipStatus))}
        Icon={Heart}
      />
      <AboutItem field={t('bio')} value={bio} Icon={Bullhorn} wrap />
      <AboutItem field={t('phoneNumber')} value={phoneNumber} Icon={Phone} />
      <AboutItem field={t('website')} value={website} Icon={WorldNet} />
      <AboutItem field={t('address')} value={address} Icon={BuildingBusinessOffice} wrap />

      {/* Professional */}
      <AboutItem field={t('company')} value={company} Icon={Briefcase as any} />
      <AboutItem field={t('position')} value={position} Icon={Briefcase as any} />

      {/* Education */}
      <AboutItem field={t('levelOfEducation')} value={levelOfEducation} Icon={GraduationCap as any} />
      <AboutItem field={t('fieldOfStudy')} value={studyField} Icon={GraduationCap as any} />
    </div>
  );
}
