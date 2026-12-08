'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { calculateProfileCompletion } from '@/lib/profileCompletion';
import { cn } from '@/lib/cn';
import { UserRound } from 'lucide-react';

interface ProfileCompletionBannerProps {
  className?: string;
}

const FIELD_LABEL_KEYS: Record<string, string> = {
  Name: 'fieldName',
  Phone: 'fieldPhone',
  Birthday: 'fieldBirthday',
  Photo: 'fieldPhoto',
  Bio: 'fieldBio',
  Gender: 'fieldGender',
  'Relationship status': 'fieldRelationshipStatus',
  'Level of education': 'fieldLevelOfEducation',
  'Field of study': 'fieldStudyField',
  Position: 'fieldPosition',
  Company: 'fieldCompany',
};

export function ProfileCompletionBanner({ className }: ProfileCompletionBannerProps) {
  const t = useTranslations('feed');
  const [userData] = useSessionUserData();

  const {
    percentage,
    filledCount,
    totalCount,
    missingLabels: missingFields,
  } = useMemo(() => calculateProfileCompletion(userData), [userData]);

  const translateField = (label: string) => {
    const key = FIELD_LABEL_KEYS[label];
    return key ? t(key as any) : label;
  };

  // Don't show if profile is complete
  if (percentage === 100) return null;

  // Don't show if data is loading
  if (!userData) return null;

  const nonPhotoMissing = missingFields.filter((f) => f !== 'Photo');
  const fieldsPreview = nonPhotoMissing
    .slice(0, 2)
    .map(translateField)
    .join(', ');
  const fieldsSuffix = nonPhotoMissing.length > 2 ? '...' : '';

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'mb-4 overflow-hidden rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-yellow-500/10 p-4 shadow-sm',
        className,
      )}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-orange-500">
            <UserRound className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-foreground">
              {t('profilePercentComplete', { percentage })}
            </h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {percentage < 50
                ? t('completeProfilePrompt')
                : missingFields.length === 1 && missingFields[0] === 'Photo'
                  ? t('almostTherePhoto')
                  : t('almostThereAdd', { fields: `${fieldsPreview}${fieldsSuffix}` })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Progress Bar */}
          <div className="hidden w-24 sm:block">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${percentage}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className={cn(
                  'h-full rounded-full',
                  percentage < 30 && 'bg-red-500',
                  percentage >= 30 && percentage < 70 && 'bg-amber-500',
                  percentage >= 70 && 'bg-green-500',
                )}
              />
            </div>
          </div>

          <Link
            href={
              missingFields.length === 1 && missingFields[0] === 'Photo' && userData?.username
                ? `/${userData.username}`
                : '/edit-profile'
            }
            className="flex-shrink-0 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-sm font-medium text-white transition-all hover:from-amber-600 hover:to-orange-600">
            {missingFields.length === 1 && missingFields[0] === 'Photo' ? t('addPhoto') : t('completeProfile')}
          </Link>
        </div>
      </div>

      {/* Mobile Progress Bar */}
      <div className="mt-3 sm:hidden">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('fieldsCount', { filled: filledCount, total: totalCount })}</span>
          <span>{percentage}%</span>
        </div>
        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${percentage}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className={cn(
              'h-full rounded-full',
              percentage < 30 && 'bg-red-500',
              percentage >= 30 && percentage < 70 && 'bg-amber-500',
              percentage >= 70 && 'bg-green-500',
            )}
          />
        </div>
      </div>
    </motion.div>
  );
}
