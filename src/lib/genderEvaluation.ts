export interface GenderCheckResult {
  isAllowed: boolean;
  reason?: string;
  code?: 'USER_NOT_FOUND' | 'GENDER_MISSING' | 'OPPOSITE_GENDER';
}

export const OPPOSITE_GENDER_DM_MESSAGE =
  'Direct messaging between opposite sexes is not permitted based on community guidelines.';

export type GenderType = 'MALE' | 'FEMALE' | string | null;

export interface GenderPolicyUser {
  gender: GenderType;
  isVerifiedChannelOwner: boolean;
}

/**
 * Pure evaluation function for Islamic cross-gender interaction rules.
 * Safe to be imported in both Client and Server components (zero node/database dependencies).
 */
export function evaluateGenderInteraction(
  sourceUser: GenderPolicyUser | null,
  targetUser: GenderPolicyUser | null,
): GenderCheckResult {
  if (!sourceUser || !targetUser) return { isAllowed: false, code: 'USER_NOT_FOUND', reason: 'User not found.' };

  if (sourceUser.isVerifiedChannelOwner || targetUser.isVerifiedChannelOwner) return { isAllowed: true };

  if (!sourceUser.gender || !targetUser.gender) {
    return {
      isAllowed: false,
      code: 'GENDER_MISSING',
      reason: 'Both personal profiles must complete their gender information.',
    };
  }

  const isOppositeGender =
    (sourceUser.gender === 'MALE' && targetUser.gender === 'FEMALE') ||
    (sourceUser.gender === 'FEMALE' && targetUser.gender === 'MALE');

  return isOppositeGender
    ? {
        isAllowed: false,
        code: 'OPPOSITE_GENDER',
        reason:
          'Cross-gender interaction is restricted between personal profiles unless interacting with a verified channel owner.',
      }
    : { isAllowed: true };
}

/** Same rule as evaluateGenderInteraction, worded for direct messaging. */
export function toDirectMessageGenderResult(check: GenderCheckResult): GenderCheckResult {
  return check.code === 'OPPOSITE_GENDER' ? { ...check, reason: OPPOSITE_GENDER_DM_MESSAGE } : check;
}
