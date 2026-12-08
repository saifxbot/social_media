import { ChannelCategory } from '@prisma/client';

const VALID_CATEGORIES = new Set<string>(Object.values(ChannelCategory));

const CATEGORY_ALIASES: Record<string, ChannelCategory> = {
  HEALTH: ChannelCategory.FITNESS,
  SHOP: ChannelCategory.OTHER,
  LEARN: ChannelCategory.EDUCATION,
  FINANCE: ChannelCategory.BUSINESS,
  SOCIAL: ChannelCategory.LIFESTYLE,
};

export function normalizeChannelCategory(category: string | null | undefined): ChannelCategory {
  const raw = (category || 'OTHER').toUpperCase();
  const mapped = CATEGORY_ALIASES[raw] ?? raw;
  return VALID_CATEGORIES.has(mapped) ? (mapped as ChannelCategory) : ChannelCategory.OTHER;
}
