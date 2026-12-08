import { z } from 'zod';

export const VISIBILITY_OPTIONS = [
  { value: 'PUBLIC', label: 'Everyone' },
  { value: 'UNLISTED', label: 'Friends' },
  { value: 'PRIVATE', label: 'Only me' },
] as const;

export const POST_TYPE_OPTIONS = [
  { value: 'POST', label: 'Post' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'SHORT', label: 'Short' },
  { value: 'PODCAST', label: 'Podcast' },
  { value: 'LIVE', label: 'Live' },
] as const;

export const postFormSchema = z.object({
  title: z.string().max(150, 'Title must be 150 characters or fewer').default(''),
  visibility: z.enum(['PUBLIC', 'UNLISTED', 'PRIVATE']).default('PUBLIC'),
  category: z.string().default(''),
  description: z.string().max(300, 'Description must be 300 characters or fewer').default(''),
  thumbnailIndex: z.number().int().nonnegative().default(0),
  postType: z.enum(['POST', 'VIDEO', 'SHORT', 'PODCAST', 'LIVE']).default('POST'),
  allowComment: z.boolean().default(true),
  allowShare: z.boolean().default(true),
  allowRepost: z.boolean().default(true),
  aiSignature: z.string().optional(),
  aiTimestamp: z.number().optional(),
});

export type PostFormValues = z.infer<typeof postFormSchema>;

export const defaultPostFormValues: PostFormValues = {
  title: '',
  visibility: 'PUBLIC',
  category: '',
  description: '',
  thumbnailIndex: 0,
  postType: 'POST',
  allowComment: true,
  allowShare: true,
  allowRepost: true,
};
