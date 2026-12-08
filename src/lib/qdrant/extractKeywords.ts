/**
 * Extract keywords and tags from post content
 * Uses AI to intelligently extract relevant keywords and hashtags
 */

import { generateText } from '../aiGenerate';

export interface ExtractedMetadata {
  keywords: string[];
  tags: string[];
}

/**
 * Extract keywords using AI
 */
export async function extractKeywordsWithAI(content: string): Promise<ExtractedMetadata> {
  if (!content || content.trim().length < 5) {
    return { keywords: [], tags: extractHashtags(content) };
  }

  const promptContent = `Extract keywords from this Islamic social media post. Return ONLY a JSON object with no markdown formatting.

Post: "${content}"

Return format: {"keywords": ["keyword1", "keyword2", ...]}
Rules:
- Extract 3-7 most relevant keywords
- Include Islamic terms if present (e.g., "dua", "salah", "Quran")
- Keywords should be lowercase
- No hashtags, just keywords`;
  const max_tokens = 150;
  const temperature = 0.3;

  try {
    const responseText = await generateText({ content: promptContent, max_tokens, temperature });

    // Parse JSON response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map((k: string) => k.toLowerCase()) : [],
        tags: extractHashtags(content),
      };
    }

    return { keywords: extractBasicKeywords(content), tags: extractHashtags(content) };
  } catch (error) {
    console.error('Keyword extraction failed:', error);
    return { keywords: extractBasicKeywords(content), tags: extractHashtags(content) };
  }
}

/**
 * Extract hashtags from content
 */
export function extractHashtags(content: string): string[] {
  if (!content) return [];

  const hashtagRegex = /#(\w+)/g;
  const matches = content.match(hashtagRegex);

  if (!matches) return [];

  return [...new Set(matches.map((tag) => tag.substring(1).toLowerCase()))];
}

/**
 * Basic keyword extraction fallback (no AI)
 */
export function extractBasicKeywords(content: string): string[] {
  if (!content) return [];

  // Common stop words to filter out
  const stopWords = new Set([
    'the',
    'a',
    'an',
    'and',
    'or',
    'but',
    'in',
    'on',
    'at',
    'to',
    'for',
    'of',
    'with',
    'by',
    'is',
    'are',
    'was',
    'were',
    'be',
    'been',
    'being',
    'have',
    'has',
    'had',
    'do',
    'does',
    'did',
    'will',
    'would',
    'could',
    'should',
    'may',
    'might',
    'must',
    'can',
    'this',
    'that',
    'these',
    'those',
    'i',
    'you',
    'he',
    'she',
    'it',
    'we',
    'they',
    'my',
    'your',
    'his',
    'her',
    'its',
    'our',
    'their',
    'what',
    'which',
    'who',
    'whom',
    'when',
    'where',
    'why',
    'how',
    'all',
    'each',
    'every',
    'both',
    'few',
    'more',
    'most',
    'other',
    'some',
    'such',
    'no',
    'not',
    'only',
    'same',
    'so',
    'than',
    'too',
    'very',
    'just',
    'also',
    'now',
    'here',
    'there',
    'then',
    'once',
    'if',
    'else',
    'as',
    'from',
    'up',
    'down',
    'out',
    'off',
    'over',
    'under',
    'again',
    'further',
    'about',
    'into',
    'through',
    'during',
    'before',
    'after',
    'above',
    'below',
    'between',
    'am',
    'im',
  ]);

  // Clean and tokenize
  const words = content
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 3 && !stopWords.has(word));

  // Count word frequency
  const wordCount = new Map<string, number>();
  words.forEach((word) => {
    wordCount.set(word, (wordCount.get(word) || 0) + 1);
  });

  // Return top keywords by frequency
  return [...wordCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([word]) => word);
}
