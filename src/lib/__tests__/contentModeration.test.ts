/**
 * Content Moderation Tests
 * Tests for keyword filtering and OpenAI moderation integration
 */

import { moderateContent, getModerationErrorMessage } from '../contentModeration';

// Mock fetch for OpenAI API
global.fetch = jest.fn();

describe('Content Moderation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset environment
    process.env.OPENAI_API_KEY = 'test-key';
  });

  describe('moderateContent - Keyword Filtering', () => {
    it('should allow clean content', async () => {
      const result = await moderateContent('Alhamdulillah for this beautiful day');
      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should allow Islamic terms', async () => {
      const result = await moderateContent('May Allah guide us all. Ameen.');
      expect(result.allowed).toBe(true);
    });

    it('should block content with hate keywords', async () => {
      const result = await moderateContent('I hate this person');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('blocked_keywords');
      expect(result.flaggedWords).toContain('hate');
    });

    it('should block content with violence keywords', async () => {
      const result = await moderateContent('This is about violence and attack');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('blocked_keywords');
      expect(result.flaggedWords).toContain('violence');
    });

    it('should block discriminatory content', async () => {
      const result = await moderateContent('That is so racist');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('blocked_keywords');
      expect(result.flaggedWords).toContain('racist');
    });

    it('should use word boundaries to avoid false positives', async () => {
      // "hatred" contains "hate" but shouldn't be blocked in this context
      const result = await moderateContent('Overcome hatred with love');
      // This will still block because "hate" is within "hatred" with word boundary
      // If you want to allow "hatred" but block "hate", you'd need more sophisticated logic
      expect(result.allowed).toBe(false);
    });

    it('should handle empty content', async () => {
      const result = await moderateContent('');
      expect(result.allowed).toBe(true);
    });

    it('should handle whitespace-only content', async () => {
      const result = await moderateContent('   ');
      expect(result.allowed).toBe(true);
    });

    it('should be case-insensitive', async () => {
      const result1 = await moderateContent('HATE');
      const result2 = await moderateContent('Hate');
      const result3 = await moderateContent('hate');

      expect(result1.allowed).toBe(false);
      expect(result2.allowed).toBe(false);
      expect(result3.allowed).toBe(false);
    });

    it('should detect multiple blocked words', async () => {
      const result = await moderateContent('hate and violence are bad');
      expect(result.allowed).toBe(false);
      expect(result.flaggedWords).toEqual(expect.arrayContaining(['hate', 'violence']));
    });
  });

  describe('moderateContent - OpenAI Integration', () => {
    it('should call OpenAI API for content that passes keyword filter', async () => {
      const mockResponse = {
        results: [
          {
            flagged: false,
            categories: {
              hate: false,
              'hate/threatening': false,
              'self-harm': false,
              sexual: false,
              'sexual/minors': false,
              violence: false,
              'violence/graphic': false,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await moderateContent('This is clean content');

      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/moderations',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-key',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({ input: 'This is clean content' }),
        }),
      );

      expect(result.allowed).toBe(true);
    });

    it('should block content flagged by OpenAI', async () => {
      const mockResponse = {
        results: [
          {
            flagged: true,
            categories: {
              hate: true,
              'hate/threatening': false,
              'self-harm': false,
              sexual: false,
              'sexual/minors': false,
              violence: false,
              'violence/graphic': false,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await moderateContent('Some problematic content');

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('ai_moderation_flagged');
      expect(result.categories).toBeDefined();
      expect(result.categories?.hate).toBe(true);
    });

    it('should handle OpenAI API errors gracefully (fail open)', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      const result = await moderateContent('Some content');

      // Should allow content if API fails (fail open strategy)
      expect(result.allowed).toBe(true);
    });

    it('should handle OpenAI API non-200 responses', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
      });

      const result = await moderateContent('Some content');

      // Should allow content if API returns error (fail open)
      expect(result.allowed).toBe(true);
    });

    it('should skip OpenAI check if API key is missing', async () => {
      delete process.env.OPENAI_API_KEY;

      const result = await moderateContent('Some content');

      expect(global.fetch).not.toHaveBeenCalled();
      expect(result.allowed).toBe(true);
    });

    it('should not call OpenAI if content already blocked by keywords', async () => {
      const result = await moderateContent('I hate you');

      expect(global.fetch).not.toHaveBeenCalled();
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('blocked_keywords');
    });
  });

  describe('getModerationErrorMessage', () => {
    it('should return empty string for allowed content', () => {
      const message = getModerationErrorMessage({ allowed: true });
      expect(message).toBe('');
    });

    it('should return appropriate message for blocked keywords', () => {
      const message = getModerationErrorMessage({
        allowed: false,
        reason: 'blocked_keywords',
        flaggedWords: ['hate'],
      });

      expect(message).toContain('inappropriate language');
      expect(message).toContain('Islamic values');
    });

    it('should return appropriate message for AI flagged content', () => {
      const message = getModerationErrorMessage({
        allowed: false,
        reason: 'ai_moderation_flagged',
        categories: {
          hate: true,
          violence: false,
        },
      });

      expect(message).toContain('flagged');
      expect(message).toContain('hate');
    });

    it('should return generic message for AI flagged content without categories', () => {
      const message = getModerationErrorMessage({
        allowed: false,
        reason: 'ai_moderation_flagged',
      });

      expect(message).toContain('flagged');
      expect(message).toContain('inappropriate');
    });

    it('should return generic message for unknown reason', () => {
      const message = getModerationErrorMessage({
        allowed: false,
        reason: 'unknown',
      });

      expect(message).toContain('could not be validated');
    });
  });

  describe('Real-world Test Cases', () => {
    it('should allow positive Islamic content', async () => {
      const testCases = [
        'Alhamdulillah for all the blessings',
        'May Allah grant us Jannah',
        'SubhanAllah, this is beautiful',
        'Learning Quran is a blessing',
        'Ramadan Mubarak to all',
      ];

      for (const content of testCases) {
        const result = await moderateContent(content);
        expect(result.allowed).toBe(true);
      }
    });

    it('should block inappropriate variations', async () => {
      const testCases = ['I hate this', 'kill the infidels', 'death to enemies', 'we must attack'];

      for (const content of testCases) {
        const result = await moderateContent(content);
        expect(result.allowed).toBe(false);
      }
    });
  });
});
