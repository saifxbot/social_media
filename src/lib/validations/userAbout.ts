import { z } from 'zod';
import { sub } from 'date-fns';

const nonEmptyString = z.string().trim().min(3, { message: 'Value must be at least three characters' });

/** Youngest age allowed to hold an account; sign-up and profile edits share it. */
export const MIN_ACCOUNT_AGE = 13;
const MAX_ACCOUNT_AGE = 85;

export const RELATIONSHIP_STATUSES = [
  'SINGLE',
  'IN_A_RELATIONSHIP',
  'ENGAGED',
  'MARRIED',
  'DIVORCED',
  'FATHER',
  'MOTHER',
] as const;
export type RelationshipStatusValue = (typeof RELATIONSHIP_STATUSES)[number];

export const userAboutSchema = z.object({
  username: nonEmptyString.regex(/^[a-zA-Z0-9_]+$/, {
    message: 'Only alphanumeric characters and underscores are allowed',
  }),
  // email: nonEmptyString.email(),
  name: nonEmptyString,
  phoneNumber: nonEmptyString
    .regex(/^([+]?[\s0-9]+)?(\d{3}|[(]?[0-9]+[)])?([-]?[\s]?[0-9])+$/, { message: 'Invalid phone number' })
    .nullable(),
  bio: z.string().trim().min(1).nullable(),
  website: nonEmptyString
    .regex(/^(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+\.[a-zA-Z]{2,})(?:\/[^\s]*)?$/, {
      message: 'Invalid website',
    })
    .nullable(),
  address: nonEmptyString.nullable(),
  gender: z.union([z.literal('FEMALE'), z.literal('MALE')]).nullable(),
  relationshipStatus: z.enum(RELATIONSHIP_STATUSES).nullable(),
  birthDate: z.nullable(
    z.string().superRefine((value, ctx) => {
      const today = new Date();
      const selectedDate = new Date(value);

      const min = sub(today, { years: MAX_ACCOUNT_AGE });
      const max = sub(today, { years: MIN_ACCOUNT_AGE });

      if (Number.isNaN(selectedDate.getTime())) {
        ctx.addIssue({ message: 'Invalid date of birth', code: z.ZodIssueCode.invalid_date });
        return;
      }

      if (selectedDate > max) {
        ctx.addIssue({
          message: `You must be at least ${MIN_ACCOUNT_AGE} years old`,
          code: z.ZodIssueCode.invalid_date,
        });
      }

      if (selectedDate < min) {
        ctx.addIssue({
          message: `You must be younger than ${MAX_ACCOUNT_AGE} years old`,
          code: z.ZodIssueCode.invalid_date,
        });
      }
    }),
  ),
  levelOfEducation: z.string().nullable().optional(),
  studyField: z.string().nullable().optional(),
  position: z.string().nullable().optional(),
  company: z.string().nullable().optional(),
});

export type UserAboutSchema = z.infer<typeof userAboutSchema>;
