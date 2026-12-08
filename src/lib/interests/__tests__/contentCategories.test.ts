import { ChannelCategory } from '@prisma/client';
import { ALL_INTEREST_KEYS } from '../catalog';
import { buildInterestContentProfile, unknownOverrideKeys, unmappedInterestCategories } from '../contentCategories';

describe('buildInterestContentProfile', () => {
  it('maps every catalog category to content categories', () => {
    expect(unmappedInterestCategories()).toEqual([]);
  });

  it('only overrides interests that exist in the catalog', () => {
    expect(unknownOverrideKeys()).toEqual([]);
  });

  it('returns nothing for no interests or unknown keys', () => {
    expect(buildInterestContentProfile([])).toEqual({ video: [], channel: [] });
    expect(buildInterestContentProfile(['not-a-real-interest'])).toEqual({ video: [], channel: [] });
  });

  it('maps each interest to its own content category with the same score', () => {
    const { video } = buildInterestContentProfile(['cooking', 'travel']);
    expect(video).toEqual([
      { category: 'COOKING', score: 1 },
      { category: 'TRAVEL', score: 1 },
    ]);
  });

  it('maps pets to the Pets content category', () => {
    const { video } = buildInterestContentProfile(['pets']);
    expect(video.map((c) => c.category)).toEqual(['PETS']);
  });

  it('offers every channel category except Other as an interest', () => {
    const { channel } = buildInterestContentProfile([...ALL_INTEREST_KEYS]);
    expect(channel.map((c) => c.category).sort()).toEqual(
      Object.values(ChannelCategory)
        .filter((c) => c !== 'OTHER')
        .sort(),
    );
  });
});
