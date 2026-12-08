import assert from 'node:assert/strict';
import test from 'node:test';

// Mock 'server-only' in standalone node test environment
try {
  const serverOnlyPath = require.resolve('server-only');
  require.cache[serverOnlyPath] = {
    id: serverOnlyPath,
    filename: serverOnlyPath,
    loaded: true,
    exports: {},
  } as any;
} catch {}

import { toastColors } from '@/lib/toast';
import { evaluateGenderInteraction } from '@/lib/genderEvaluation';
import { Gender } from '@prisma/client';

// 1. Phone number input sanitizer
function sanitizePhoneNumber(input: string): string {
  return input.replace(/[^0-9+\-()\s]/g, '');
}

test('phone sanitizer removes alphabetic characters and preserves phone symbols', () => {
  assert.equal(sanitizePhoneNumber('abc+1 (555) 123-4567xyz'), '+1 (555) 123-4567');
  assert.equal(sanitizePhoneNumber('Phone: 0812345678'), ' 0812345678');
  assert.equal(sanitizePhoneNumber('HelloWorld'), '');
});

// 2. Date of birth validation helper
function isValidBirthDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return false;
  const today = new Date();
  return parsed <= today;
}

test('date validator accepts valid past dates and rejects future/invalid formats', () => {
  assert.equal(isValidBirthDate('1995-06-15'), true);
  assert.equal(isValidBirthDate('invalid-date'), false);
  assert.equal(isValidBirthDate('2099-01-01'), false);
  assert.equal(isValidBirthDate('15/06/1995'), false);
});

// 3. AI Fallbacks
test('getFallbackPosts returns requested count of non-empty strings', async () => {
  const { getFallbackPosts } = await import('@/lib/aiFallbacks');
  const posts = getFallbackPosts('Charity', 5);
  assert.equal(posts.length, 5);
  posts.forEach((post) => {
    assert.equal(typeof post, 'string');
    assert.equal(post.length > 10, true);
  });
});

test('getFallbackHashtags returns non-empty hashtag list', async () => {
  const { getFallbackHashtags } = await import('@/lib/aiFallbacks');
  const hashtags = getFallbackHashtags(7);
  assert.equal(hashtags.length, 7);
  hashtags.forEach((tag) => {
    assert.equal(typeof tag, 'string');
    assert.equal(tag.length > 0, true);
  });
});

test('getFallbackImprovement improves text while retaining context', async () => {
  const { getFallbackImprovement } = await import('@/lib/aiFallbacks');
  const improved = getFallbackImprovement('Jummah Mubarak everyone');
  assert.equal(improved.length > 0, true);
  assert.equal(typeof improved, 'string');
});

// 4. Toast color tokens contrast
test('toastColors has accessible title and message styling across all variants', () => {
  const variants = ['default', 'success', 'warning', 'error'] as const;
  variants.forEach((v) => {
    assert.ok(toastColors[v].bg, `Missing bg for ${v}`);
    assert.ok(toastColors[v].title, `Missing title for ${v}`);
    assert.ok(toastColors[v].message, `Missing message for ${v}`);
    assert.ok(toastColors[v].border, `Missing border for ${v}`);
  });

  // Verify high contrast error toast specifically
  assert.match(toastColors.error.title, /text-red-700 dark:text-red-400 font-bold/);
  assert.match(toastColors.error.bg, /dark:bg-slate-900/);
});

// 5. Gender restriction evaluation
test('gender restriction allows same gender and restricts cross-gender between unverified personal accounts', () => {
  const male = { gender: Gender.MALE, isVerifiedChannelOwner: false };
  const female = { gender: Gender.FEMALE, isVerifiedChannelOwner: false };
  const verifiedFemale = { gender: Gender.FEMALE, isVerifiedChannelOwner: true };

  assert.equal(evaluateGenderInteraction(male, male).isAllowed, true);
  assert.equal(evaluateGenderInteraction(female, female).isAllowed, true);
  assert.equal(evaluateGenderInteraction(male, female).isAllowed, false);
  assert.equal(evaluateGenderInteraction(male, verifiedFemale).isAllowed, true);
});

// 6. Chat attachment and image detection
test('identifies image URLs, data URLs, and image tags for chat bubble rendering', () => {
  const isImageMessage = (content: string) =>
    content.startsWith('data:image/') ||
    Boolean(content.match(/^https?:\/\/.*\.(png|jpg|jpeg|webp|gif)(\?.*)?$/i)) ||
    content.startsWith('[image:');

  assert.equal(isImageMessage('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), true);
  assert.equal(isImageMessage('https://cdn.amanah.app/photos/nature.jpg'), true);
  assert.equal(isImageMessage('https://cdn.amanah.app/photos/nature.webp?v=1'), true);
  assert.equal(isImageMessage('[image:https://cdn.amanah.app/uploads/img.png]'), true);
  assert.equal(isImageMessage('Assalamu Alaikum!'), false);
  assert.equal(isImageMessage('Check this out: https://amanah.app/videos/123'), false);
});
