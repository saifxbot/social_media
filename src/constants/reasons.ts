export const USER_MODERATION_REASONS = [
  { id: 'SPAM', label: 'Spam or Unsolicited Commercial Content' },
  { id: 'HATE_SPEECH', label: 'Hate Speech or Discrimination' },
  { id: 'HARASSMENT', label: 'Harassment, Bullying, or Threats' },
  { id: 'SAFETY_VIOLATION', label: 'Safety or Illegal Activity' },
  { id: 'IMPERSONATION', label: 'Impersonation or False Identity' },
  { id: 'TERMS_VIOLATION', label: 'General Terms of Service Violation' },
  { id: 'OTHER', label: 'Other Policy Violation' },
] as const;

export const CONTENT_MODERATION_REASONS = [
  { id: 'SPAM_COMMERCIAL', label: 'Spam / Commercial Exploitation' },
  { id: 'HATEFUL_CONTENT', label: 'Hate Speech or Dehumanizing Language' },
  { id: 'HARASSMENT_BULLYING', label: 'Harassment or Personal Attacks' },
  { id: 'NUDITY_SEXUAL', label: 'Nudity or Explicit Sexual Content' },
  { id: 'VIOLENCE_GRAPHIC', label: 'Graphic Violence or Gore' },
  { id: 'COPYRIGHT_INFRINGEMENT', label: 'Copyright / IP Infringement' },
  { id: 'MISINFORMATION', label: 'Harmful Misinformation' },
  { id: 'OTHER', label: 'Other Policy Violation' },
] as const;

export const REMOVAL_TYPES = [
  { id: 'MODERATOR_REMOVAL', label: 'Moderator Manual Action' },
  { id: 'AUTOMATED_RESTRICTION', label: 'Automated System Filter' },
  { id: 'LEGAL_TAKEDOWN', label: 'Legal / DMCA Takedown' },
  { id: 'USER_INITIATED', label: 'User-Initiated Self Removal' },
] as const;

export type UserModerationReason = (typeof USER_MODERATION_REASONS)[number]['id'];
export type ContentModerationReason = (typeof CONTENT_MODERATION_REASONS)[number]['id'];
export type RemovalType = (typeof REMOVAL_TYPES)[number]['id'];
