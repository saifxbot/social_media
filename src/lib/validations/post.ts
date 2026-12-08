import { Blob } from 'buffer';
import { z } from 'zod';

// Accept URLs, CDN paths, or blob URLs
const urlOrPathSchema = z.string().refine(
  (value) => {
    // Skip empty strings
    if (!value || value.trim() === '') return false;
    // Accept blob URLs (local preview)
    if (value.startsWith('blob:')) return true;
    // Accept full URLs
    if (value.startsWith('http://') || value.startsWith('https://')) return true;
    // Accept relative paths or CDN paths
    if (value.startsWith('/') || value.includes('/')) return true;
    return false;
  },
  { message: 'Invalid URL or path' },
);

// FormData stringifies everything, so booleans arrive as 'true' / 'false'.
const booleanFromFormData = z.preprocess((v) => (typeof v === 'string' ? v === 'true' : v), z.boolean());

export const postWriteSchema = z
  .object({
    // `content` is optional, but if it is provided, make sure that
    // it does not only contain spaces
    content: z.optional(
      z.string().refine((value) => value.trim() !== '', {
        message: 'Content should not contain only spaces.',
      }),
    ),
    description: z.string().max(300, { message: 'Description must be 300 characters or fewer.' }).optional(),
    visibility: z.enum(['PUBLIC', 'UNLISTED', 'PRIVATE']).default('PUBLIC'),
    category: z.string().max(50).optional(),
    postType: z.enum(['POST', 'VIDEO', 'SHORT', 'PODCAST', 'LIVE']).default('POST'),
    allowComment: booleanFromFormData.default(true),
    allowShare: booleanFromFormData.default(true),
    allowRepost: booleanFromFormData.default(true),
    // Create a quote of this post (text only). Ignored on edit: a quote's target is immutable.
    quoteOfId: z
      .preprocess((v) => (typeof v === 'string' ? parseInt(v, 10) : v), z.number().int().positive())
      .optional(),
    aiSignature: z.string().optional(),
    aiTimestamp: z.preprocess(
      (v) => (typeof v === 'string' ? parseInt(v, 10) : typeof v === 'number' ? v : undefined),
      z.number().optional(),
    ),
    // `files` can be a:
    // * a `Blob` or a URL
    // * an array of `Blob`s or an array of URLs
    // * an array the contains `Blob`s and URLs
    // * undefined
    files: z
      .union([
        z.instanceof(Blob),
        urlOrPathSchema,
        z.array(z.instanceof(Blob)),
        z.array(urlOrPathSchema),
        z.array(z.union([z.instanceof(Blob), urlOrPathSchema])),
      ])
      .optional(),
  })
  .refine((data) => data.content !== undefined || data.files !== undefined, {
    message: "Either 'content' or 'files' must be defined.",
  })
  // A quote is text only: text is required and media is not allowed.
  .refine(
    (data) =>
      data.quoteOfId === undefined ||
      (data.content !== undefined &&
        (data.files === undefined || (Array.isArray(data.files) && data.files.length === 0))),
    { message: 'A quote needs text and cannot include media.' },
  );

export const postCompletionSchema = z.object({
  content: z.string().min(1, { message: 'Content is required for completion.' }),
});
