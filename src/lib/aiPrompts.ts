/**
 * AI prompts for post generation and transformation
 */

export const AI_PROMPTS = {
  generate: (category: string, tags: string[]) => `You are an AI post generator for an Islamic social media platform.
    Generate exactly 5 inspiring posts based on:
    Category: "${category}"
    Tags: ${tags.join(', ')}

    Rules:
    - Each post should be 1-2 sentences
    - Include relevant hashtags
    - Maintain Islamic values
    - DO NOT use markdown formatting
    - Return ONLY a valid JSON array with 5 strings, nothing else

    Example: ["First post #hashtag", "Second post #hashtag", "Third post", "Fourth post", "Fifth post"]`,

  rewrite: (content: string, tone: string) => `Rewrite this post to make it ${tone} while maintaining Islamic values:

    Original: "${content}"

    Return ONLY the rewritten post, nothing else.`,

  summarize: (content: string) => `Summarize this post in 1 concise sentence while preserving its Islamic message:

    "${content}"

    Return ONLY the summary, nothing else.`,

  improve: (
    content: string,
  ) => `You are a writing assistant for an Islamic social media platform. Improve the following text to make it clearer, more engaging, and better written while maintaining Islamic values and etiquette. Only return the improved text, nothing else.

    Text to transform: "${content}"`,

  hashtags: (
    content: string,
  ) => `You are a social media expert for an Islamic platform. Add 5-7 relevant hashtags to the following text. Include both topic-specific and general Islamic community hashtags. Return the original text followed by the hashtags.

    Text to transform: "${content}"`,

  // AI Assist-specific prompts (consolidated from /api/ai/assist/route.ts)
  grammar: (
    content: string,
  ) => `You are a grammar assistant. Fix any grammar, spelling, and punctuation errors in the following text. Maintain the original meaning and tone. Only return the corrected text, nothing else.

    Text to transform: "${content}"`,

  funnier: (
    content: string,
  ) => `You are a content creator for an Islamic social media platform. Make the following text funnier and more lighthearted while keeping it appropriate and respectful. Add relevant emojis. Only return the funnier version, nothing else.

    Text to transform: "${content}"`,

  professional: (
    content: string,
  ) => `You are a professional writing assistant. Rewrite the following text to be more formal, professional, and polished while maintaining its core message. Only return the professional version, nothing else.

    Text to transform: "${content}"`,

  emotional: (
    content: string,
  ) => `You are a heartfelt writing assistant. Rewrite the following text to be more emotional, touching, and heartfelt while maintaining sincerity and Islamic values. Only return the emotional version, nothing else.

    Text to transform: "${content}"`,

  concise: (
    content: string,
  ) => `You are a writing editor. Make the following text more concise and to-the-point while preserving the key message. Remove unnecessary words. Only return the concise version, nothing else.

    Text to transform: "${content}"`,

  engaging: (
    content: string,
  ) => `You are a social media expert. Make the following text more engaging and likely to receive interactions. Add a call-to-action and relevant emojis. Only return the engaging version, nothing else.

    Text to transform: "${content}"`,

  viral_hook: (
    content: string,
  ) => `You are a viral content expert. Add an attention-grabbing hook at the beginning of the following text that would make people stop scrolling. Keep it appropriate for an Islamic platform. Only return the text with the hook, nothing else.

    Text to transform: "${content}"`,

  /** Ads Manager — write a short sponsored headline from brief context. */
  ad_write_headline: (context: string) => `You write sponsored ad headlines for Amanah, an Islamic social platform.
Write ONE short, catchy ad headline (max 80 characters) based on this brief.
Rules:
- No quotes, no markdown, no hashtags
- Clear benefit or emotional pull
- Appropriate for a Muslim audience
- Return ONLY the headline

Brief: ${context}`,

  /** Ads Manager — write ad body/description from brief context. */
  ad_write_description: (context: string) => `You write sponsored ad descriptions for Amanah, an Islamic social platform.
Write ONE ad description (2-3 sentences, max 400 characters) based on this brief.
Rules:
- No quotes, no markdown, no hashtags
- Persuasive but respectful; invite action without hype or deception
- Appropriate for a Muslim audience
- Return ONLY the description

Brief: ${context}`,

  ad_improve_headline: (
    content: string,
  ) => `You write sponsored ad headlines for Amanah, an Islamic social platform.
Improve this ad headline. Keep it under 80 characters. Make it clearer and more compelling.
No quotes, markdown, or hashtags. Return ONLY the improved headline.

Headline: "${content}"`,

  ad_improve_description: (
    content: string,
  ) => `You write sponsored ad copy for Amanah, an Islamic social platform.
Improve this ad description. Keep it under 400 characters, 2-3 sentences.
No quotes, markdown, or hashtags. Return ONLY the improved description.

Description: "${content}"`,
};

export const AI_MAX_TOKENS = {
  generate: 500,
  rewrite: 200,
  summarize: 100,
  improve: 300,
  hashtags: 300,
  grammar: 300,
  funnier: 300,
  professional: 300,
  emotional: 300,
  concise: 300,
  engaging: 300,
  viral_hook: 300,
  ad_write_headline: 80,
  ad_write_description: 220,
  ad_improve_headline: 80,
  ad_improve_description: 220,
} as const;

/**
 * AI Temperature settings per task type
 * Temperature controls creativity vs determinism:
 * - 0.0-0.3: Deterministic, factual, consistent (grammar, summarize)
 * - 0.4-0.6: Balanced creativity (improve, hashtags, professional)
 * - 0.7-0.9: High creativity for variety (generate, funnier, viral hooks)
 */
export const AI_TEMPERATURES = {
  // Deterministic tasks (low variance)
  grammar: 0.2, // Grammar fixes should be consistent
  summarize: 0.3, // Summaries should be factual

  // Semi-deterministic tasks
  hashtags: 0.4, // Hashtags should be relevant and stable
  professional: 0.4, // Professional tone is formal
  concise: 0.4, // Brevity is deterministic

  // Balanced creativity
  improve: 0.5, // Slight creativity in improvements
  emotional: 0.6, // Emotional tone needs some variance
  engaging: 0.6, // Engagement tactics vary

  // Creative tasks (high variance)
  generate: 0.7, // Post generation needs variety
  rewrite: 0.7, // Rewrites should be creative
  funnier: 0.8, // Humor requires more creativity
  viral_hook: 0.8, // Viral content needs high creativity
  ad_write_headline: 0.7,
  ad_write_description: 0.65,
  ad_improve_headline: 0.55,
  ad_improve_description: 0.55,

  // Completion (balanced)
  completion: 0.6, // Text completion needs some variety
} as const;

/**
 * Islamic content categories for AI post generation
 */
export const ISLAMIC_CATEGORIES = [
  'Daily Reminders',
  'Quran Reflections',
  'Hadith Wisdom',
  'Dua & Prayers',
  'Islamic Stories',
  'Community Building',
  'Gratitude & Shukr',
  'Ramadan & Fasting',
  'Friday Blessings',
  'Family & Parenting',
  'Self-Improvement',
  'Charity & Sadaqah',
  'Knowledge Seeking',
  'Patience & Sabr',
  'Love & Mercy',
] as const;

/**
 * Popular Islamic hashtags for AI post generation
 */
export const ISLAMIC_TAGS = [
  'Islam',
  'Muslim',
  'Quran',
  'Sunnah',
  'Hadith',
  'Alhamdulillah',
  'SubhanAllah',
  'MashaAllah',
  'InshaaAllah',
  'Tawakkul',
  'Deen',
  'Ummah',
  'Jannah',
  'Blessed',
  'Faith',
  'Prayer',
  'Salah',
  'Dawah',
  'IslamicReminders',
  'MuslimCommunity',
] as const;

export type IslamicCategory = (typeof ISLAMIC_CATEGORIES)[number];
export type IslamicTag = (typeof ISLAMIC_TAGS)[number];
