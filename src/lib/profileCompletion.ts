import type { GetUser } from '@/types/definitions';

export interface ProfileCompletionResult {
  percentage: number;
  filledCount: number;
  totalCount: number;
  sections: {
    personalInfo: boolean;
    education: boolean;
    professional: boolean;
    status: boolean;
    location: boolean;
  };
  missingLabels: string[];
}

interface ProfileLike {
  name?: string | null;
  phoneNumber?: string | null;
  birthDate?: Date | string | null;
  profilePhoto?: string | null;
  bio?: string | null;
  gender?: string | null;
  relationshipStatus?: string | null;
  levelOfEducation?: string | null;
  studyField?: string | null;
  position?: string | null;
  company?: string | null;
  country?: string | null;
}

const FIELDS = [
  { key: 'name', label: 'Name', section: 'personalInfo' },
  { key: 'phoneNumber', label: 'Phone', section: 'personalInfo' },
  { key: 'birthDate', label: 'Birthday', section: 'personalInfo' },
  { key: 'profilePhoto', label: 'Photo', section: 'personalInfo' },
  { key: 'bio', label: 'Bio', section: 'personalInfo' },
  { key: 'gender', label: 'Gender', section: 'personalInfo' },
  { key: 'relationshipStatus', label: 'Relationship status', section: 'status' },
  { key: 'levelOfEducation', label: 'Level of education', section: 'education' },
  { key: 'studyField', label: 'Field of study', section: 'education' },
  { key: 'position', label: 'Position', section: 'professional' },
  { key: 'company', label: 'Company', section: 'professional' },
  { key: 'country', label: 'Location', section: 'location' },
] as const;

type SectionKey = 'personalInfo' | 'education' | 'professional' | 'status' | 'location';

export function calculateProfileCompletion(user: ProfileLike | null | undefined): ProfileCompletionResult {
  if (!user) {
    return {
      percentage: 0,
      filledCount: 0,
      totalCount: FIELDS.length,
      sections: { personalInfo: false, education: false, professional: false, status: false, location: false },
      missingLabels: FIELDS.map((f) => f.label),
    };
  }

  const sectionFilled: Record<SectionKey, { filled: number; total: number }> = {
    personalInfo: { filled: 0, total: 0 },
    education: { filled: 0, total: 0 },
    professional: { filled: 0, total: 0 },
    status: { filled: 0, total: 0 },
    location: { filled: 0, total: 0 },
  };

  const missingLabels: string[] = [];
  let filled = 0;

  for (const { key, label, section } of FIELDS) {
    const value = user[key as keyof ProfileLike];
    const isFilled = value !== null && value !== undefined && value !== '';
    sectionFilled[section].total++;
    if (isFilled) {
      filled++;
      sectionFilled[section].filled++;
    } else {
      missingLabels.push(label);
    }
  }

  return {
    percentage: Math.round((filled / FIELDS.length) * 100),
    filledCount: filled,
    totalCount: FIELDS.length,
    sections: {
      personalInfo: sectionFilled.personalInfo.filled === sectionFilled.personalInfo.total,
      education: sectionFilled.education.filled === sectionFilled.education.total,
      professional: sectionFilled.professional.filled === sectionFilled.professional.total,
      status: sectionFilled.status.filled === sectionFilled.status.total,
      location: sectionFilled.location.filled === sectionFilled.location.total,
    },
    missingLabels,
  };
}
