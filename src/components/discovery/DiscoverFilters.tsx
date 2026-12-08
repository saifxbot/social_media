'use client';

import { Select } from '@/components/shared/ui/form';
import { Gender, RelationshipStatus } from '@prisma/client';
import { kebabCase, snakeCase, toUpper } from 'lodash';
import { usePathname, useSearchParams, useRouter } from 'next/navigation';
import { Item } from 'react-stately';
import { useTranslations } from 'next-intl';
import { DiscoverFilterKeys, DiscoverFilters as TDiscoverFilters } from '@/types/definitions';
import { Key, useCallback } from 'react';

export function DiscoverFilters() {
  const t = useTranslations('discover');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const filters = {
    gender: searchParams.get('gender') || undefined,
    relationshipStatus: searchParams.get('relationship-status') || undefined,
  };
  const genderFilters: Gender[] = ['MALE', 'FEMALE'];
  const relationshipStatusFilters: RelationshipStatus[] = [
    'SINGLE',
    'IN_A_RELATIONSHIP',
    'ENGAGED',
    'MARRIED',
    'DIVORCED',
    'FATHER',
    'MOTHER',
  ];

  const updateParams = useCallback(
    <T extends DiscoverFilterKeys>({ key, value }: { key: T; value: TDiscoverFilters[T] }) => {
      const newSearchParams = new URLSearchParams(searchParams);

      if (value === undefined) {
        newSearchParams.delete(key);
      } else {
        newSearchParams.set(key, kebabCase(value));
      }

      const url = `${pathname}?${newSearchParams.toString()}`;
      router.push(url, { scroll: false });
    },
    [pathname, router, searchParams],
  );
  const onSelectGender = useCallback(
    (value: Key | null) => {
      updateParams({
        key: 'gender',
        value: value as TDiscoverFilters['gender'],
      });
    },
    [updateParams],
  );
  const onSelectRelationshipStatus = useCallback(
    (value: Key | null) => {
      updateParams({
        key: 'relationship-status',
        value: value as TDiscoverFilters['relationship-status'],
      });
    },
    [updateParams],
  );

  const genderLabels: Record<Gender, string> = {
    MALE: tCommon('genderMale'),
    FEMALE: tCommon('genderFemale'),
  };

  const statusLabels: Record<RelationshipStatus, string> = {
    SINGLE: tCommon('statusSingle'),
    IN_A_RELATIONSHIP: tCommon('statusRelationship'),
    ENGAGED: tCommon('statusEngaged'),
    MARRIED: tCommon('statusMarried'),
    DIVORCED: tCommon('statusDivorced'),
    FATHER: tCommon('statusFather'),
    MOTHER: tCommon('statusMother'),
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="w-full sm:w-[200px]">
        <Select
          label={t('filterByGender')}
          selectedKey={toUpper(snakeCase(filters.gender)) || null}
          onSelectionChange={onSelectGender}>
          {genderFilters.map((gender) => (
            <Item key={gender}>{genderLabels[gender]}</Item>
          ))}
        </Select>
      </div>
      <div className="w-full sm:w-[200px]">
        <Select
          label={t('filterByStatus')}
          selectedKey={toUpper(snakeCase(filters.relationshipStatus)) || null}
          onSelectionChange={onSelectRelationshipStatus}>
          {relationshipStatusFilters.map((relationship) => (
            <Item key={relationship}>{statusLabels[relationship]}</Item>
          ))}
        </Select>
      </div>
    </div>
  );
}
