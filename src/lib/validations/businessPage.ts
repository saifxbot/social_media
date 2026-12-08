import { z } from 'zod';

const emptyToUndefined = (value: unknown) => {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

function hasEnoughLetters(value: string, minLetters = 2): boolean {
  const letters = value.replace(/[^a-zA-Z\u00C0-\u024F]/g, '');
  return letters.length >= minLetters;
}

function isMostlyPunctuation(value: string): boolean {
  const withoutSpace = value.replace(/\s/g, '');
  if (!withoutSpace) return true;
  const alphanumerics = withoutSpace.replace(/[^a-zA-Z0-9]/g, '');
  return alphanumerics.length / withoutSpace.length < 0.4;
}

/** Title-cases free-text place names (e.g. "sukkur" -> "Sukkur", "new york, usa" -> "New York, Usa"). */
export function toTitleCase(value: string): string {
  return value.replace(/\p{L}[\p{L}'-]*/gu, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

export function normalizeWebsite(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const optionalPhoneSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .max(30, { message: 'Phone number is too long' })
    .refine((value) => /^[+]?[\d\s().-]+$/.test(value), {
      message: 'Phone number may only contain digits, spaces, +, (), and -',
    })
    .refine((value) => (value.match(/\d/g) ?? []).length >= 7, {
      message: 'Phone number must contain at least 7 digits',
    })
    .optional(),
);

const optionalWebsiteSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .max(200, { message: 'Website is too long' })
    .refine((value) => {
      try {
        const url = new URL(normalizeWebsite(value));
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
        // Require a real hostname with a dot (e.g. example.com), not bare words like "Nick"
        return /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/.test(
          url.hostname,
        );
      } catch {
        return false;
      }
    }, { message: 'Enter a valid website URL (e.g. https://yourbusiness.com)' })
    .transform((value) => normalizeWebsite(value))
    .optional(),
);

const optionalPlaceSchema = (label: string, max: number) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(max, { message: `${label} is too long` })
      .refine((value) => value.length >= 2, { message: `${label} must be at least 2 characters` })
      .refine((value) => hasEnoughLetters(value), {
        message: `${label} must include letters`,
      })
      .refine((value) => !isMostlyPunctuation(value), {
        message: `Enter a valid ${label.toLowerCase()}`,
      })
      .transform(toTitleCase)
      .optional(),
  );

export const businessPageContactSchema = z.object({
  address: optionalPlaceSchema('Address', 200),
  location: optionalPlaceSchema('Location', 120),
  phone: optionalPhoneSchema,
  website: optionalWebsiteSchema,
  openHours: z.preprocess(emptyToUndefined, z.string().max(200).optional()),
});

/** Normalize person names for comparison (case/spacing/punctuation insensitive). */
export function normalizePersonName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function namesMatch(submitted: string, accountName: string): boolean {
  const a = normalizePersonName(submitted);
  const b = normalizePersonName(accountName);
  return a.length > 0 && a === b;
}

export const nationalIdFullNameSchema = z
  .string({ required_error: 'Full name as on ID / passport is required' })
  .trim()
  .min(2, { message: 'Full name as on ID / passport is required' })
  .max(120, { message: 'Full name is too long' })
  .refine((value) => hasEnoughLetters(value), {
    message: 'Enter the full name exactly as shown on your ID / passport',
  });

export const BUSINESS_PAGE_NAME_MAX_LENGTH = 40;

export function formatBusinessPageName(name: string): string {
  if (name.length <= BUSINESS_PAGE_NAME_MAX_LENGTH) return name;
  return `${name.slice(0, BUSINESS_PAGE_NAME_MAX_LENGTH).trimEnd()}...`;
}

export const businessPageCreateFieldsSchema = z
  .object({
    name: z
      .string({ required_error: 'Business name is required' })
      .trim()
      .min(2, { message: 'Business name must be at least 2 characters' })
      .max(BUSINESS_PAGE_NAME_MAX_LENGTH, {
        message: `Business name must be at most ${BUSINESS_PAGE_NAME_MAX_LENGTH} characters`,
      }),
    category: z
      .string({ required_error: 'Category is required' })
      .trim()
      .min(1, { message: 'Category is required' }),
    about: z.preprocess(emptyToUndefined, z.string().max(1000).optional()),
    bio: z.preprocess(emptyToUndefined, z.string().max(150).optional()),
    actionButton: z.preprocess(emptyToUndefined, z.string().max(60).optional()),
    actionDestination: z.preprocess(emptyToUndefined, z.string().max(200).optional()),
    nationalIdFullName: z.preprocess(emptyToUndefined, nationalIdFullNameSchema),
  })
  .merge(businessPageContactSchema);

export const BUSINESS_PAGE_VERIFICATION_DOC_KEYS = [
  'businessLicenseUrl',
  'shareRegisterUrl',
  'nationalIdUrl',
  'nationalIdFullName',
] as const;

export function omitBusinessPageVerificationDocs<T extends Record<string, unknown>>(page: T) {
  const {
    businessLicenseUrl: _a,
    shareRegisterUrl: _b,
    nationalIdUrl: _c,
    nationalIdFullName: _d,
    ...rest
  } = page as T & {
    businessLicenseUrl?: unknown;
    shareRegisterUrl?: unknown;
    nationalIdUrl?: unknown;
    nationalIdFullName?: unknown;
  };
  return rest;
}

export const businessPageUpdateFieldsSchema = businessPageCreateFieldsSchema.partial().extend({
  name: z
    .string()
    .trim()
    .min(2, { message: 'Business name must be at least 2 characters' })
    .max(BUSINESS_PAGE_NAME_MAX_LENGTH, {
      message: `Business name must be at most ${BUSINESS_PAGE_NAME_MAX_LENGTH} characters`,
    })
    .optional(),
  category: z.string().trim().min(1, { message: 'Category is required' }).optional(),
});

export type BusinessPageContactInput = z.infer<typeof businessPageContactSchema>;
export type BusinessPageCreateFields = z.infer<typeof businessPageCreateFieldsSchema>;

export function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid input';
}

export function validateBusinessPageContact(input: {
  address?: string | null;
  location?: string | null;
  phone?: string | null;
  website?: string | null;
  openHours?: string | null;
}): { success: true; data: BusinessPageContactInput } | { success: false; error: string; fieldErrors: Record<string, string> } {
  const result = businessPageContactSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { success: false, error: formatZodError(result.error), fieldErrors };
  }
  return { success: true, data: result.data };
}
