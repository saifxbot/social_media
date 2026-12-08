import { z } from 'zod';
import { isValidCountryCode } from '@/lib/location/countries';

export const locationSchema = z.object({
  country: z.string().refine(isValidCountryCode, 'Please select a valid country'),
  source: z.enum(['ip', 'manual']).default('manual'),
});

export type LocationInput = z.infer<typeof locationSchema>;
