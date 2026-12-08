/** Curated ad-targeting interests with predictive search (Meta-style). */

export const AD_INTERESTS = [
  // Faith & community
  'Islam',
  'Quran',
  'Hadith',
  'Islamic education',
  'Islamic finance',
  'Halal lifestyle',
  'Halal food',
  'Mosque',
  'Charity & zakat',
  'Ramadan',
  'Hajj & Umrah',
  'Islamic fashion',
  'Family values',
  'Youth & community',
  // Causes
  'Humanitarian aid',
  'Poverty relief',
  'Education',
  'Healthcare',
  'Orphan care',
  'Disaster relief',
  'Environmental causes',
  'Social justice',
  'Volunteering',
  'Nonprofit',
  'Fundraising',
  'Donation',
  // Lifestyle
  'Fitness',
  'Health & wellness',
  'Nutrition',
  'Cooking',
  'Parenting',
  'Marriage & relationships',
  'Home & garden',
  'Travel',
  'Outdoor recreation',
  'Photography',
  'Art & culture',
  'Music',
  'Books & reading',
  'Movies & TV',
  'Gaming',
  'Sports',
  'Football',
  'Cricket',
  'Basketball',
  // Shopping & business
  'Online shopping',
  'Fashion',
  'Beauty',
  'Luxury goods',
  'Electronics',
  'Mobile phones',
  'Technology',
  'Software',
  'Startups',
  'Entrepreneurship',
  'Small business',
  'Marketing',
  'Real estate',
  'Investing',
  'Personal finance',
  'Insurance',
  'Banking',
  'Cryptocurrency',
  // Career & learning
  'Careers',
  'Job search',
  'Remote work',
  'Online courses',
  'Languages',
  'Science',
  'Engineering',
  'Medicine',
  'Law',
  // News & society
  'News',
  'Politics',
  'Current events',
  'Local community',
  'Pets',
  'Cars',
  'Motorcycles',
  'Food & dining',
  'Coffee',
  'Restaurants',
  'Events',
  'Weddings',
  'Baby & kids',
  'Toys',
  'Interior design',
  'DIY',
  'Sustainability',
  'Green living',
] as const;

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function rankInterest(name: string, q: string) {
  const n = name.toLowerCase();
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(/\s+/).some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 3;
  return 9;
}

/** Predictive interest suggestions for the audience step. */
export function searchAdInterests(query: string, limit = 12): string[] {
  const q = normalize(query);
  if (q.length < 1) return [];

  return [...AD_INTERESTS]
    .map((name) => ({ name, rank: rankInterest(name, q) }))
    .filter((item) => item.rank < 9)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((item) => item.name);
}

/** Popular chips shown before the user types. */
export const POPULAR_AD_INTERESTS = [
  'Charity & zakat',
  'Islamic education',
  'Halal lifestyle',
  'Humanitarian aid',
  'Family values',
  'Health & wellness',
  'Education',
  'Technology',
  'Travel',
  'Personal finance',
] as const;
