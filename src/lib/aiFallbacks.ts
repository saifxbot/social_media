import 'server-only';

/**
 * Fallback Content for AI Failures
 *
 * Provides high-quality fallback content when AI generation fails
 * or produces invalid responses. Content is Islamic-themed and
 * appropriate for the Amanah platform.
 */

/**
 * Fallback posts for generation failures
 * Covers different categories with authentic Islamic content
 */
export const FALLBACK_POSTS: Record<string, string[]> = {
  // General Islamic posts
  general: [
    "Alhamdulillah for today's blessings. May Allah continue to guide us. 🤲",
    "SubhanAllah, reflecting on the beauty of Allah's creation today. 🌟",
    'May Allah grant us patience, wisdom, and strength in all we do. Ameen. 💚',
    'Sending prayers and good vibes to everyone today. May Allah bless you all. ☪️',
    "Remember: With hardship comes ease. Trust in Allah's plan. 🌙",
  ],

  // Dua category
  dua: [
    'Ya Allah, grant us steadfastness in faith and success in this life and the Hereafter. Ameen. 🤲',
    'May Allah bless us with knowledge, understanding, and the strength to practice what we learn. 🌟',
    'O Allah, forgive our sins, guide us on the straight path, and accept our prayers. Ameen. 💚',
    'Ya Rahman, Ya Raheem, shower Your mercy upon us and our loved ones. Ameen. ☪️',
    'May Allah protect us from all harm and grant us peace in our hearts. Ameen. 🌙',
  ],

  // Quran category
  quran: [
    '"And He is with you wherever you are." - Quran 57:4. SubhanAllah. 📖',
    '"Indeed, with hardship comes ease." - Quran 94:6. A reminder we all need. 💚',
    '"Remember Me, and I will remember you." - Quran 2:152. What a beautiful promise. 🌟',
    '"Allah does not burden a soul beyond what it can bear." - Quran 2:286. 🤲',
    '"And whoever relies upon Allah - then He is sufficient for him." - Quran 65:3. ☪️',
  ],

  // Hadith category
  hadith: [
    'The Prophet ﷺ said: "The best of people are those who are most beneficial to others." Let\'s strive to help. 💚',
    '"A good word is charity." - Prophet Muhammad ﷺ. Let\'s spread positivity today. 🌟',
    '"The strong person is not the one who can overpower others, but the one who controls themselves when angry." ﷺ 🤲',
    '"Whoever believes in Allah and the Last Day should speak good or remain silent." - Prophet Muhammad ﷺ ☪️',
    '"The most beloved deeds to Allah are those done consistently, even if small." ﷺ Keep going! 🌙',
  ],

  // Salah category
  salah: [
    'Prayer is the key to paradise. Have you prayed today? 🕌',
    "The best action is prayer performed on time. Let's not delay. ⏰",
    'In Salah, we find peace, guidance, and closeness to Allah. 🤲',
    'Remember: Prayer is better than sleep. Start your day with Fajr. 🌅',
    'Five times a day, we return to Allah. What a beautiful rhythm of life. 💚',
  ],

  // Ramadan category
  ramadan: [
    'May Allah grant us the blessing of fasting with sincerity and devotion. Ramadan Kareem! 🌙',
    'Ramadan: A month of mercy, forgiveness, and spiritual growth. Alhamdulillah. ☪️',
    "The best deed in Ramadan is to read Quran and reflect. Let's make the most of it. 📖",
    'May this Ramadan purify our hearts and bring us closer to Allah. Ameen. 🤲',
    'Ramadan Mubarak! May Allah accept our fasts and prayers. 💚',
  ],
};

/**
 * Fallback hashtags for hashtag generation failures
 */
export const FALLBACK_HASHTAGS: string[] = [
  'Islam',
  'Muslim',
  'Alhamdulillah',
  'Blessed',
  'Faith',
  'Prayer',
  'Quran',
  'Dua',
  'SubhanAllah',
  'IslamicQuotes',
  'MuslimLife',
  'Jummah',
  'Sunnah',
  'Hadith',
  'IslamicReminder',
];

/**
 * Fallback improved text (when improvement fails)
 */
export function getFallbackImprovement(originalText: string): string {
  // If original text is reasonable, return it
  if (originalText && originalText.length > 10 && originalText.length < 1000) {
    return originalText.trim();
  }

  // Otherwise, return a generic improved version
  return 'May Allah bless you with success in all your endeavors. Alhamdulillah for His countless blessings.';
}

/**
 * Fallback completion (for autocomplete failures)
 */
export const FALLBACK_COMPLETIONS: string[] = [
  'for all the blessings in my life. 🤲',
  'for another beautiful day. May Allah guide us.',
  'and asking for His continued guidance and mercy.',
  'for the opportunity to grow closer to Him.',
  'for today and always. SubhanAllah.',
];

/**
 * Get fallback posts for a specific category
 * Returns a random selection from the category (or general if not found)
 */
export function getFallbackPosts(category: string = 'general', count: number = 5): string[] {
  const categoryKey = category.toLowerCase();
  const posts = FALLBACK_POSTS[categoryKey] || FALLBACK_POSTS.general;

  // If we have enough posts, return a random selection
  if (posts.length >= count) {
    return shuffleArray([...posts]).slice(0, count);
  }

  // Otherwise, repeat posts to reach the count
  const result: string[] = [];
  while (result.length < count) {
    result.push(...posts);
  }
  return result.slice(0, count);
}

/**
 * Get fallback hashtags
 * Returns a random selection of hashtags
 */
export function getFallbackHashtags(count: number = 5): string[] {
  return shuffleArray([...FALLBACK_HASHTAGS]).slice(0, count);
}

/**
 * Get fallback completion
 * Returns a random completion from the list
 */
export function getFallbackCompletion(): string {
  return FALLBACK_COMPLETIONS[Math.floor(Math.random() * FALLBACK_COMPLETIONS.length)];
}

/**
 * Shuffle array using Fisher-Yates algorithm
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Get appropriate fallback content based on action type
 */
export function getFallbackContent(
  action: string,
  context?: {
    category?: string;
    count?: number;
    originalText?: string;
  },
): string | string[] {
  switch (action) {
    case 'generate':
      return getFallbackPosts(context?.category, context?.count || 5);

    case 'hashtags':
      return getFallbackHashtags(context?.count || 5);

    case 'completion':
      return getFallbackCompletion();

    case 'improve':
    case 'grammar':
    case 'rewrite':
      return getFallbackImprovement(context?.originalText || '');

    default:
      return context?.originalText || 'May Allah bless you.';
  }
}
