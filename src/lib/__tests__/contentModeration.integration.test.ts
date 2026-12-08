/**
 * Integration Tests for AI Content Moderation
 * Tests moderation in /api/ai/assist and /api/posts/generate endpoints
 */

import { POST as assistPOST } from '../../app/api/ai/assist/route';
import { POST as generatePOST } from '../../app/api/posts/generate/POST';
import { moderateContent } from '../contentModeration';

import { getServerUser } from '../getServerUser';
import { generateText } from '../aiGenerate';

// Mock dependencies
jest.mock('../getServerUser');
jest.mock('../aiGenerate');
jest.mock('../contentModeration');

describe('AI Assist Endpoint - Content Moderation', () => {
  const mockUser = { id: 'user123', name: 'Test User' };

  beforeEach(() => {
    jest.clearAllMocks();
    (getServerUser as jest.Mock).mockResolvedValue([mockUser]);
  });

  describe('Input Moderation', () => {
    it('should block request with inappropriate input text', async () => {
      (moderateContent as jest.Mock).mockResolvedValueOnce({
        allowed: false,
        reason: 'blocked_keywords',
        flaggedWords: ['hate'],
      });

      const request = new Request('http://localhost/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          text: 'I hate this post',
          action: 'improve',
        }),
      });

      const response = await assistPOST(request as any);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.error).toContain('inappropriate language');
    });

    it('should allow request with clean input text', async () => {
      (moderateContent as jest.Mock)
        .mockResolvedValueOnce({ allowed: true }) // Input check
        .mockResolvedValueOnce({ allowed: true }); // Output check

      (generateText as jest.Mock).mockResolvedValue('This is improved text');

      const request = new Request('http://localhost/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          text: 'This is a good post',
          action: 'improve',
        }),
      });

      const response = await assistPOST(request as any);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.result).toBe('This is improved text');
    });
  });

  describe('Output Moderation', () => {
    it('should block AI-generated inappropriate content', async () => {
      (moderateContent as jest.Mock)
        .mockResolvedValueOnce({ allowed: true }) // Input check passes
        .mockResolvedValueOnce({
          // Output check fails
          allowed: false,
          reason: 'ai_moderation_flagged',
          categories: { hate: true },
        });

      (generateText as jest.Mock).mockResolvedValue('Inappropriate AI output');

      const request = new Request('http://localhost/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          text: 'Make this funny',
          action: 'funnier',
        }),
      });

      const response = await assistPOST(request as any);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.success).toBe(false);
      expect(data.error).toContain('does not meet our community guidelines');
    });
  });
});

describe('Post Generate Endpoint - Content Moderation', () => {
  const mockUser = { id: 'user123', name: 'Test User' };

  beforeEach(() => {
    jest.clearAllMocks();
    (getServerUser as jest.Mock).mockResolvedValue([mockUser]);
  });

  describe('Array Output Moderation (generate mode)', () => {
    it('should filter out inappropriate items from generated posts', async () => {
      (generateText as jest.Mock).mockResolvedValue(
        JSON.stringify([
          'Alhamdulillah for today',
          'I hate everyone', // Should be filtered
          'May Allah bless us',
          'Violence is the answer', // Should be filtered
          'SubhanAllah',
        ]),
      );

      // First two items pass, next two fail, last one passes
      (moderateContent as jest.Mock)
        .mockResolvedValueOnce({ allowed: true }) // Item 1: pass
        .mockResolvedValueOnce({
          // Item 2: fail
          allowed: false,
          reason: 'blocked_keywords',
          flaggedWords: ['hate'],
        })
        .mockResolvedValueOnce({ allowed: true }) // Item 3: pass
        .mockResolvedValueOnce({
          // Item 4: fail
          allowed: false,
          reason: 'blocked_keywords',
          flaggedWords: ['violence'],
        })
        .mockResolvedValueOnce({ allowed: true }); // Item 5: pass

      const request = new Request('http://localhost/api/posts/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'generate',
          category: 'Daily Reminders',
          tags: ['Islam', 'Blessed'],
        }),
      });

      const response = await generatePOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.result).toHaveLength(3); // Only 3 clean items
      expect(data.result).toEqual(['Alhamdulillah for today', 'May Allah bless us', 'SubhanAllah']);
    });

    it('should return error if all generated items are filtered', async () => {
      (generateText as jest.Mock).mockResolvedValue(JSON.stringify(['hate this', 'violence everywhere', 'kill them']));

      (moderateContent as jest.Mock).mockResolvedValue({
        allowed: false,
        reason: 'blocked_keywords',
      });

      const request = new Request('http://localhost/api/posts/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'generate',
          category: 'Daily Reminders',
          tags: ['Islam'],
        }),
      });

      const response = await generatePOST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('All generated content was filtered');
    });
  });

  describe('Text Output Moderation (improve mode)', () => {
    it('should block inappropriate AI output for text modes', async () => {
      (generateText as jest.Mock).mockResolvedValue('This contains hate speech');

      (moderateContent as jest.Mock).mockResolvedValueOnce({
        allowed: false,
        reason: 'blocked_keywords',
        flaggedWords: ['hate'],
      });

      const request = new Request('http://localhost/api/posts/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'improve',
          content: 'Fix this text',
        }),
      });

      const response = await generatePOST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('does not meet our community guidelines');
    });

    it('should allow clean AI output for text modes', async () => {
      (generateText as jest.Mock).mockResolvedValue('This is improved clean text');

      (moderateContent as jest.Mock).mockResolvedValueOnce({ allowed: true });

      const request = new Request('http://localhost/api/posts/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'improve',
          content: 'Fix this text',
        }),
      });

      const response = await generatePOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.result).toBe('This is improved clean text');
    });
  });
});
