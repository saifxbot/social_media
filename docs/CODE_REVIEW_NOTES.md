# Code Review Notes & Technical Debt

> **Purpose**: Track code issues, improvements, and technical debt discovered during code review.
>
> **Status Key**: 🔴 Critical | 🟡 Important | 🟢 Nice-to-have | ✅ Fixed

## 🔴 Critical Issues (Security & Data Integrity)

### Issue #1: Missing AI Content Moderation

**Discovered**: December 26, 2025  
**Status**: 🔴 **CRITICAL - Not Implemented**

#### Problem

No automated system checks AI-generated content for:

- Misleading information
- Offensive humor
- Hate speech against other religions
- Inappropriate content
- Harmful or discriminatory content

#### Current State

- Only relies on prompt-level suggestions like "maintain Islamic values"
- AI models have no enforcement mechanism
- Users can generate and post anything without validation
- Basic HTML sanitization exists (XSS prevention only)

#### Security Risk Level

**HIGH** - Reputational damage if offensive content spreads

#### Recommended Solution

**Phase 1: Quick Fix (1-2 days)**

```typescript
// src/lib/contentModeration.ts
export async function moderateContent(text: string) {
  // 1. Keyword blacklist check
  const blockedWords = ['hate', 'kill', 'violence', ...];
  if (hasBlockedWords(text, blockedWords)) {
    return { allowed: false, reason: 'blocked_keywords' };
  }

  // 2. OpenAI Moderation API (free, fast)
  const modResponse = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ input: text })
  });

  const result = await modResponse.json();
  return {
    allowed: !result.results[0].flagged,
    categories: result.results[0].categories
  };
}
```

**Phase 2: Proper Implementation (1 week)**

1. Integrate OpenAI Moderation API or Perspective API
2. Add user reporting system
3. Create content review queue
4. Log all AI generations for audit trail

**Phase 3: Advanced (2-4 weeks)**

1. Build Islamic content validator (verify Quran/Hadith accuracy)
2. Train custom moderation model
3. Implement rate limiting per user

#### Files Affected

- `src/app/api/ai/assist/route.ts`
- `src/app/api/posts/generate/POST.ts`
- Need to create: `src/lib/contentModeration.ts`

#### References

- Industry standard: Twitter, Facebook use multi-layer AI + human review
- OpenAI Moderation API docs: https://platform.openai.com/docs/guides/moderation

---

## 🟡 Important Issues (Code Quality & Maintenance)

### Issue #2: Duplicate AI Prompt Templates

**Discovered**: December 28, 2025  
**Status**: 🟡 **IMPORTANT - Code Smell**

#### Problem

AI prompts are defined in TWO separate places:

1. `src/lib/aiPrompts.ts` - For post generation
2. `src/app/api/ai/assist/route.ts` - For text assistance

**Overlapping Actions**:

- `improve` - Exists in BOTH files ❌
- `hashtags` - Exists in BOTH files ❌
- `rewrite` - Different implementations ⚠️

#### Why This Is Bad

- **Maintenance nightmare**: Update prompt in one place, forget the other
- **Inconsistency risk**: Same action might behave differently
- **Violates DRY principle**: Don't Repeat Yourself
- **Confusing**: Which is the "source of truth"?

#### Current Structure

```
aiPrompts.ts:
  ├─ generate()
  ├─ rewrite()
  ├─ summarize()
  ├─ improve()    ← DUPLICATE
  └─ hashtags()   ← DUPLICATE

route.ts (ACTION_PROMPTS):
  ├─ improve      ← DUPLICATE
  ├─ grammar
  ├─ funnier
  ├─ professional
  ├─ emotional
  ├─ concise
  ├─ engaging
  ├─ hashtags     ← DUPLICATE
  └─ viral_hook
```

#### Recommended Solution

**Consolidate all prompts into `src/lib/aiPrompts.ts`**

```typescript
// src/lib/aiPrompts.ts - SINGLE SOURCE OF TRUTH

export const AI_PROMPTS = {
  // POST GENERATION (for /api/posts/generate)
  generate: (category: string, tags: string[]) => `...`,
  rewrite: (content: string, tone: string) => `...`,
  summarize: (content: string) => `...`,

  // TEXT ASSISTANCE (for /api/ai/assist)
  improve: (content: string) => `Improve this post by fixing grammar...`,
  grammar: (content: string) => `Fix grammar, spelling, and punctuation...`,
  funnier: (content: string) => `Make this funnier and lighthearted...`,
  professional: (content: string) => `Rewrite to be formal and professional...`,
  emotional: (content: string) => `Make more emotional and touching...`,
  concise: (content: string) => `Make concise and to-the-point...`,
  engaging: (content: string) => `Make more engaging with CTA...`,
  hashtags: (content: string) => `Generate 5-7 relevant hashtags...`,
  viral_hook: (content: string) => `Add attention-grabbing hook...`,
};
```

**Update `route.ts` to import from single source:**

```typescript
// src/app/api/ai/assist/route.ts

// DELETE: const ACTION_PROMPTS = { ... }
// ADD:
import { AI_PROMPTS } from '@/lib/aiPrompts';

const processAIRequest = async (text: string, action: string) => {
  const promptContent = AI_PROMPTS[action](text);
  // ... rest
};
```

#### Benefits After Refactoring

| Before                | After               |
| --------------------- | ------------------- |
| 2 files to maintain   | 1 file to maintain  |
| Duplicate prompts     | Single definition   |
| Can drift out of sync | Always consistent   |
| Confusing structure   | Clear single source |

#### Files Affected

- `src/lib/aiPrompts.ts` (add missing prompts)
- `src/app/api/ai/assist/route.ts` (remove ACTION_PROMPTS, import from lib)

#### Effort Estimate

- **Time**: 30 minutes
- **Risk**: Low (just moving code)
- **Testing**: Verify both endpoints still work

---

## 🟢 Nice-to-Have Improvements

### Issue #3: No Rate Limiting Per User

**Discovered**: December 29, 2025  
**Status**: 🟡 **IMPORTANT - Missing Feature**

#### Problem

Any authenticated user can spam AI endpoints unlimited times:

- Generate 1000 posts in a minute
- Exhaust OpenRouter free tier quota
- Cause server CPU overload (embeddings)
- Increase Qdrant storage costs

#### Current State

- Only authentication check exists
- No per-user rate limits
- No cost tracking per user
- Free tier models have global rate limits (affects all users)

#### Impact

- **Cost**: One user can exhaust monthly quota
- **Performance**: Server slowdown for all users
- **Abuse**: Bot accounts can spam

#### Recommended Solution

**Phase 1: Simple In-Memory Rate Limiting (1 day)**

```typescript
// src/lib/rateLimit.ts
import { RateLimiter } from 'limiter';

const limiters = new Map<string, RateLimiter>();

export function checkRateLimit(userId: string, action: string): boolean {
  const key = `${userId}:${action}`;

  if (!limiters.has(key)) {
    // 10 requests per minute
    limiters.set(key, new RateLimiter({ tokensPerInterval: 10, interval: 'minute' }));
  }

  const limiter = limiters.get(key)!;
  return limiter.tryRemoveTokens(1);
}

// In API route:
if (!checkRateLimit(user.id, 'ai-assist')) {
  return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
}
```

**Phase 2: Redis-Based Distributed Limiting (3 days)**

```typescript
// src/lib/redisRateLimit.ts
import { Redis } from 'ioredis';

export async function checkRateLimit(
  redis: Redis,
  userId: string,
  action: string,
  limit: number,
  window: number,
): Promise<boolean> {
  const key = `ratelimit:${userId}:${action}`;
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, window);
  }

  return count <= limit;
}

// Usage: 10 requests per 60 seconds
const allowed = await checkRateLimit(redis, user.id, 'ai-assist', 10, 60);
```

**Phase 3: Advanced Tiered Limits (1 week)**

```typescript
// Different limits based on user tier
const RATE_LIMITS = {
  free: { ai_assist: 10, post_generate: 5, search: 20 },
  premium: { ai_assist: 100, post_generate: 50, search: 200 },
  admin: { ai_assist: 1000, post_generate: 500, search: 2000 },
};
```

#### Suggested Limits

| **Action**      | **Free User** | **Why**                            |
| --------------- | ------------- | ---------------------------------- |
| AI Assist       | 10/min        | Prevent spam, allow normal writing |
| Post Generate   | 5/min         | Expensive operation                |
| Semantic Search | 20/min        | Embedding generation cost          |
| Keyword Extract | 30/min        | Background job (less critical)     |

#### Files to Modify

- Create: `src/lib/rateLimit.ts`
- Update: `src/app/api/ai/assist/route.ts`
- Update: `src/app/api/posts/generate/POST.ts`
- Update: All AI endpoints

#### Benefits After Implementation

- ✅ Prevent quota exhaustion
- ✅ Fair usage across users
- ✅ Cost predictability
- ✅ Better server stability

---

### Issue #4: No Caching for AI Responses

**Discovered**: December 29, 2025  
**Status**: 🟢 **Nice-to-have**

#### Problem

Every AI request hits the API, even for identical inputs:

- Same prompt generates new response each time
- Wastes API quota (limited free tier)
- Slower response time (800ms vs <10ms cached)
- Unnecessary load on OpenRouter

#### Examples of Cacheable Requests

```
User A: "Make this professional: Hello"
→ API call (800ms)

User B: "Make this professional: Hello" (same text!)
→ Another API call (800ms) ← WASTEFUL!

With cache:
→ Instant return (<10ms) ← EFFICIENT!
```

#### Current State

- Zero caching implemented
- Every request is fresh API call
- Temperature 0.7 makes output non-deterministic (makes caching harder)
- No cache invalidation strategy

#### Recommended Solution

**Strategy 1: Redis Cache with Hash Keys**

```typescript
// src/lib/aiCache.ts
import { createHash } from 'crypto';
import { Redis } from 'ioredis';

export async function getCachedAIResponse(
  redis: Redis,
  prompt: string,
  temperature: number
): Promise<string | null> {
  // Generate cache key from prompt + temperature
  const hash = createHash('sha256')
    .update(`${prompt}:${temperature}`)
    .digest('hex');

  const cached = await redis.get(`ai:${hash}`);
  return cached;
}

export async function cacheAIResponse(
  redis: Redis,
  prompt: string,
  temperature: number,
  response: string,
  ttl: number = 3600 // 1 hour
): Promise<void> {
  const hash = createHash('sha256')
    .update(`${prompt}:${temperature}`)
    .digest('hex');

  await redis.setex(`ai:${hash}`, ttl, response);
}

// In aiGenerate.ts:
const cached = await getCachedAIResponse(redis, prompt, temperature);
if (cached) return cached;

const response = await callOpenRouter(...);
await cacheAIResponse(redis, prompt, temperature, response);
return response;
```

**Strategy 2: Conditional Caching (Smart)**

```typescript
// Only cache low-temperature requests (deterministic)
const shouldCache = temperature <= 0.4;

if (shouldCache) {
  const cached = await getCachedAIResponse(...);
  if (cached) return cached;
}
```

**Strategy 3: User-Specific Caching**

```typescript
// Cache per user to allow personalization
const cacheKey = `ai:${userId}:${hash}`;
```

#### Cache TTL Strategy

| **Action**     | **TTL** | **Reason**              |
| -------------- | ------- | ----------------------- |
| Grammar fix    | 1 hour  | Deterministic, reusable |
| Improve        | 30 min  | Somewhat deterministic  |
| Generate posts | 5 min   | Creative, less reusable |
| Hashtags       | 1 hour  | Stable suggestions      |

#### Benefits

- **Speed**: 800ms → 10ms (80x faster!)
- **Cost**: Reduce API calls by ~30-50%
- **Quota**: Preserve free tier limits
- **UX**: Instant responses for common requests

#### Tradeoffs

- **Freshness**: Cached responses might be stale
- **Storage**: Redis memory usage (~1KB per entry)
- **Complexity**: Cache invalidation logic

#### When NOT to Cache

- Temperature > 0.5 (too creative/random)
- User explicitly wants "new" suggestions
- Post generation (users expect variety)

---

### Issue #5: No AI Response Validation

**Discovered**: December 29, 2025  
**Status**: 🟡 **IMPORTANT - Quality Control Missing**

#### Problem

AI responses are blindly trusted without validation:

- Empty responses crash the app
- Malformed JSON breaks parsing
- Inappropriate content reaches users
- No fallback for bad outputs

#### Current Failures Observed

```typescript
// extractJsonArray.ts tries 5 strategies, but...
const items = extractJsonArray(aiResponse);
if (!items || items.length === 0) {
  // Returns 500 error to user ❌
  return NextResponse.json({ error: 'Failed to parse' }, { status: 500 });
}
```

**Real-world failure cases:**

1. AI returns: `["Post 1", "Post 2"]` → Only 2 posts (expected 5)
2. AI returns: `Here are some ideas: Post 1...` → No JSON at all
3. AI returns: `[""]` → Empty strings
4. AI returns offensive content → No filter

#### Current State

- Minimal validation (length checks only)
- No content quality checks
- No format enforcement
- No fallback content

#### Recommended Solution

**Validation Layer**

````typescript
// src/lib/aiValidation.ts

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: string;
}

export async function validateAIResponse(
  response: string,
  expected: {
    minLength?: number;
    maxLength?: number;
    format?: 'text' | 'json_array' | 'json_object';
    count?: number; // For arrays
    contentRules?: {
      noUrls?: boolean;
      noEmails?: boolean;
      noPhone?: boolean;
      maxEmojis?: number;
    };
  },
): Promise<ValidationResult> {
  const errors: string[] = [];

  // 1. Length validation
  if (expected.minLength && response.length < expected.minLength) {
    errors.push(`Response too short (${response.length} < ${expected.minLength})`);
  }

  if (expected.maxLength && response.length > expected.maxLength) {
    errors.push(`Response too long (${response.length} > ${expected.maxLength})`);
  }

  // 2. Format validation
  if (expected.format === 'json_array') {
    const parsed = extractJsonArray(response);
    if (!parsed || parsed.length === 0) {
      errors.push('Invalid JSON array format');
    } else if (expected.count && parsed.length !== expected.count) {
      errors.push(`Expected ${expected.count} items, got ${parsed.length}`);
    }
  }

  // 3. Content rules
  if (expected.contentRules) {
    if (expected.contentRules.noUrls && /https?:\/\//.test(response)) {
      errors.push('Response contains URLs (not allowed)');
    }

    if (expected.contentRules.noEmails && /\S+@\S+\.\S+/.test(response)) {
      errors.push('Response contains emails (not allowed)');
    }

    const emojiCount = (response.match(/[\u{1F600}-\u{1F64F}]/gu) || []).length;
    if (expected.contentRules.maxEmojis && emojiCount > expected.contentRules.maxEmojis) {
      errors.push(`Too many emojis (${emojiCount} > ${expected.contentRules.maxEmojis})`);
    }
  }

  // 4. Sanitization
  let sanitized = response.trim();
  sanitized = sanitized.replace(/```json\s*/gi, '').replace(/```\s*/g, '');

  return {
    valid: errors.length === 0,
    errors,
    sanitized: errors.length === 0 ? sanitized : undefined,
  };
}
````

**Usage in API Routes**

```typescript
// In /api/posts/generate
const aiResponse = await generateText(...);

const validation = await validateAIResponse(aiResponse, {
  minLength: 20,
  maxLength: 5000,
  format: 'json_array',
  count: 5,
  contentRules: { noUrls: true, maxEmojis: 10 }
});

if (!validation.valid) {
  console.error('AI validation failed:', validation.errors);

  // Return fallback content instead of crashing
  return NextResponse.json({
    result: FALLBACK_POSTS,
    warning: 'Using fallback suggestions'
  });
}

// Use sanitized response
const posts = extractJsonArray(validation.sanitized);
```

**Fallback Content Strategy**

```typescript
// src/lib/aiFallbacks.ts
export const FALLBACK_POSTS = [
  "Alhamdulillah for today's blessings #Gratitude #Islam",
  'May Allah guide us all #Dua #Prayer',
  'Reflecting on the beauty of creation #SubhanAllah',
  'Seeking knowledge is a blessing #IslamicQuotes',
  'Peace and blessings to all #Salam',
];

export const FALLBACK_HASHTAGS = ['Islam', 'Blessed', 'Alhamdulillah', 'Prayer', 'Gratitude'];
```

#### Benefits After Implementation

- ✅ No crashes from bad AI output
- ✅ Better user experience (fallback content)
- ✅ Easier debugging (logged errors)
- ✅ Quality control enforcement

---

### Issue #6: No Monitoring & Analytics for AI Usage

**Discovered**: December 29, 2025  
**Status**: 🟢 **Nice-to-have**

#### Problem

Zero visibility into AI system performance:

- Don't know which models fail most often
- Can't track cost per user
- No success/failure metrics
- Can't identify slow requests
- No A/B testing data

#### Questions We Can't Answer

1. Which AI action is most popular? (improve? grammar? funny?)
2. What's the average response time?
3. Which model has highest success rate?
4. How many requests hit fallback models?
5. What's the daily API cost?
6. Which users generate most AI requests?
7. Are users accepting AI suggestions or rejecting?

#### Current State

- Only console.log statements
- No structured logging
- No metrics collection
- No dashboards

#### Recommended Solution

**Phase 1: Structured Logging**

```typescript
// src/lib/aiLogger.ts
import pino from 'pino';

const logger = pino({
  level: 'info',
  transport: { target: 'pino-pretty' }
});

export function logAIRequest(data: {
  userId: string;
  action: string;
  model: string;
  promptLength: number;
  responseLength: number;
  latency: number;
  success: boolean;
  error?: string;
}) {
  logger.info({
    type: 'ai_request',
    ...data,
    timestamp: new Date().toISOString()
  });
}

// Usage:
const startTime = Date.now();
try {
  const response = await generateText(...);
  logAIRequest({
    userId: user.id,
    action: 'improve',
    model: 'gemini-2.0-flash',
    promptLength: prompt.length,
    responseLength: response.length,
    latency: Date.now() - startTime,
    success: true
  });
} catch (error) {
  logAIRequest({
    userId: user.id,
    action: 'improve',
    model: 'all-models-failed',
    promptLength: prompt.length,
    responseLength: 0,
    latency: Date.now() - startTime,
    success: false,
    error: error.message
  });
}
```

**Phase 2: Metrics Collection**

```typescript
// src/lib/aiMetrics.ts
import { Redis } from 'ioredis';

export async function trackAIMetric(
  redis: Redis,
  metric: {
    type: 'request' | 'success' | 'failure' | 'latency';
    action: string;
    model?: string;
    value?: number;
  },
) {
  const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  const key = `metrics:ai:${date}:${metric.type}:${metric.action}`;

  if (metric.type === 'latency') {
    await redis.lpush(`${key}:samples`, metric.value);
    await redis.ltrim(`${key}:samples`, 0, 999); // Keep last 1000
  } else {
    await redis.incr(key);
  }

  await redis.expire(key, 86400 * 30); // Keep 30 days
}

// Query metrics
export async function getAIMetrics(redis: Redis, date: string) {
  const keys = await redis.keys(`metrics:ai:${date}:*`);
  const metrics: Record<string, number> = {};

  for (const key of keys) {
    const value = await redis.get(key);
    metrics[key] = parseInt(value || '0');
  }

  return metrics;
}
```

**Phase 3: Admin Dashboard Endpoint**

```typescript
// src/app/api/admin/ai-stats/route.ts
export async function GET(req: NextRequest) {
  const stats = {
    today: await getAIMetrics(redis, getTodayDate()),
    actions: {
      improve: await redis.get('metrics:ai:total:improve'),
      grammar: await redis.get('metrics:ai:total:grammar'),
      generate: await redis.get('metrics:ai:total:generate'),
    },
    models: {
      gemini: {
        success: await redis.get('metrics:ai:model:gemini:success'),
        failure: await redis.get('metrics:ai:model:gemini:failure'),
      },
      llama: {
        success: await redis.get('metrics:ai:model:llama:success'),
        failure: await redis.get('metrics:ai:model:llama:failure'),
      },
    },
    avgLatency: await calculateAvgLatency(redis),
  };

  return NextResponse.json(stats);
}
```

#### Metrics to Track

| **Metric**           | **Why Important**      |
| -------------------- | ---------------------- |
| Requests/day         | Quota planning         |
| Success rate         | Model reliability      |
| Avg latency          | Performance monitoring |
| Model fallback rate  | Primary model health   |
| Cost/user            | Abuse detection        |
| Action popularity    | Feature prioritization |
| User acceptance rate | Quality indicator      |

---

### Issue #7: Inconsistent Temperature Settings

**Discovered**: December 29, 2025  
**Status**: 🟢 **Nice-to-have - Optimization**

#### Problem

Temperature values are inconsistent across different AI tasks:

- Post generation: 0.7 (creative)
- Keyword extraction: 0.3 (deterministic)
- Text improvement: 0.7 (should be lower?)
- No documentation explaining choices

#### Why This Matters

Temperature controls AI creativity:

- **0.0-0.3**: Deterministic, factual, consistent
- **0.4-0.7**: Balanced (current default)
- **0.8-1.0**: Very creative, unpredictable

#### Current Settings

```typescript
// aiPrompts.ts
AI_MAX_TOKENS = {
  generate: 500,    // temp: 0.7 ✓ (needs creativity)
  rewrite: 200,     // temp: 0.7 ⚠️ (should be lower)
  summarize: 100,   // temp: 0.7 ⚠️ (should be 0.3)
  improve: 200,     // temp: 0.7 ⚠️ (should be 0.5)
  hashtags: 100     // temp: 0.7 ⚠️ (should be 0.4)
};

// extractKeywords.ts
temperature: 0.3  ✓ (correct for extraction)
```

#### Recommended Temperature Matrix

| **Task**               | **Current** | **Optimal** | **Reason**        |
| ---------------------- | ----------- | ----------- | ----------------- |
| Post generation        | 0.7         | 0.7 ✓       | Need variety      |
| Rewrite (funny)        | 0.7         | 0.8         | More creative     |
| Rewrite (professional) | 0.7         | 0.4         | More formal       |
| Summarize              | 0.7         | 0.3         | Factual only      |
| Improve                | 0.7         | 0.5         | Slight creativity |
| Grammar fix            | 0.7         | 0.2         | Deterministic     |
| Hashtags               | 0.7         | 0.4         | Consistent tags   |
| Keyword extract        | 0.3         | 0.3 ✓       | Correct           |

#### Recommended Implementation

```typescript
// src/lib/aiPrompts.ts
export const AI_TEMPERATURES = {
  // Creative tasks (high variance desired)
  generate: 0.7,
  rewrite_funnier: 0.8,
  viral_hook: 0.8,

  // Balanced tasks
  improve: 0.5,
  rewrite_emotional: 0.6,
  engaging: 0.6,

  // Deterministic tasks (low variance)
  grammar: 0.2,
  summarize: 0.3,
  keywords: 0.3,
  hashtags: 0.4,
  rewrite_professional: 0.4,
  rewrite_concise: 0.4,
};

// Update generateText calls:
await generateText({
  content: prompt,
  max_tokens: AI_MAX_TOKENS[mode],
  temperature: AI_TEMPERATURES[mode], // Dynamic temperature
});
```

---

### Issue #8: No Prompt Version Control

**Discovered**: December 29, 2025  
**Status**: 🟢 **Nice-to-have**

#### Problem

Prompts are hardcoded strings with no versioning:

- Can't A/B test prompt variations
- No rollback if new prompt performs worse
- Can't track which prompt version generated what
- Hard to experiment with improvements

#### Current State

```typescript
// aiPrompts.ts
export const AI_PROMPTS = {
  improve: (content: string) => `Improve this post...`, // v1? v2? Unknown!
};
```

If we change prompt → affects all future requests instantly → can't compare.

#### Recommended Solution

**Strategy: Versioned Prompts with Feature Flags**

```typescript
// src/lib/promptVersions.ts
export const PROMPT_VERSIONS = {
  improve: {
    v1: (content: string) => `Improve this post by fixing grammar...`,
    v2: (content: string) => `You are an expert editor. Improve this post...`,
    v3: (content: string) => `Analyze and enhance this post for clarity...`,
    active: 'v2', // Current production version
  },
  hashtags: {
    v1: (content: string) => `Generate 5-7 relevant hashtags...`,
    v2: (content: string) => `Extract and suggest hashtags based on...`,
    active: 'v1',
  },
};

export function getPrompt(action: string, content: string): string {
  const versions = PROMPT_VERSIONS[action];
  const activeVersion = versions.active;
  return versions[activeVersion](content);
}

// For A/B testing:
export function getPromptVariant(action: string, userId: string, content: string): string {
  const versions = PROMPT_VERSIONS[action];
  const variant = hashUserId(userId) % 2 === 0 ? 'v1' : 'v2'; // 50/50 split
  return versions[variant](content);
}
```

**Track Performance Per Version**

```typescript
await logAIRequest({
  userId: user.id,
  action: 'improve',
  promptVersion: 'v2',
  model: 'gemini',
  success: true,
  userAccepted: true, // Track if user clicked "Apply"
});

// Later: Compare v1 vs v2 acceptance rates
```

#### Benefits

- A/B test prompt improvements
- Safe rollback if new version fails
- Historical analysis of prompt evolution
- Gradual rollout (10% users → 50% → 100%)

---

### Issue #9: No Semantic Deduplication

**Discovered**: December 29, 2025  
**Status**: 🟢 **Nice-to-have**

#### Problem

Users can post near-duplicate content without detection:

- "Alhamdulillah for this blessing" (User A)
- "Alhamdulillah for today's blessings" (User B, 1 min later)

These are semantically identical but not caught as duplicates.

#### Current State

- No duplicate detection
- Vector search exists but not used for this
- Can cause:
  - Spam-like feed experience
  - Reduced content diversity
  - User fatigue ("I've seen this before")

#### Recommended Solution

**Pre-Post Duplicate Check**

```typescript
// src/lib/deduplication.ts
export async function checkDuplicatePost(
  content: string,
  userId: string,
): Promise<{ isDuplicate: boolean; similarPosts: PostPayload[] }> {
  // 1. Search for similar posts
  const similar = await searchSimilarPosts(content, {
    limit: 5,
    userId: userId, // Only check user's own posts
  });

  // 2. Check similarity threshold
  const DUPLICATE_THRESHOLD = 0.95; // 95% similar = duplicate

  for (const post of similar) {
    const similarity = cosineSimilarity(await embedText(content), await embedText(post.content));

    if (similarity >= DUPLICATE_THRESHOLD) {
      return { isDuplicate: true, similarPosts: [post] };
    }
  }

  return { isDuplicate: false, similarPosts: [] };
}

// In POST /api/posts
const dupeCheck = await checkDuplicatePost(content, user.id);
if (dupeCheck.isDuplicate) {
  return NextResponse.json(
    {
      error: 'You recently posted similar content',
      similarPost: dupeCheck.similarPosts[0],
      suggestion: 'Try posting something different or wait 24 hours',
    },
    { status: 409 },
  );
}
```

#### Similarity Thresholds

| **Similarity** | **Action**                                      |
| -------------- | ----------------------------------------------- |
| 0.95 - 1.0     | Block (near duplicate)                          |
| 0.85 - 0.95    | Warn user, allow override                       |
| 0.70 - 0.85    | Show suggestion: "Similar to your post from..." |
| < 0.70         | Allow freely                                    |

---

### Issue #10: Background Worker Has No Retry Limits

**Discovered**: December 29, 2025  
**Status**: 🟡 **IMPORTANT - Stability Issue**

#### Problem

BullMQ worker retries failed jobs infinitely:

- Post indexing fails → Retries forever
- Bad post content causes permanent failure
- Worker gets stuck on problematic posts
- Redis queue fills with failed jobs

#### Current State

```typescript
// workers/worker.ts
new Worker(
  'postQueue',
  async (job) => {
    // If this throws, BullMQ retries with exponential backoff
    // But no max attempts configured!
    await indexPost(post);
  },
  {
    connection: getRedisQueue(),
    concurrency: 5,
    // Missing: attempts limit!
  },
);
```

#### What Happens Now

```
Post 123 fails to index (malformed content)
  → Retry 1 after 1s (fail)
  → Retry 2 after 2s (fail)
  → Retry 3 after 4s (fail)
  → Retry 4 after 8s (fail)
  → ... retries forever!
  → Worker wastes resources on unfixable job
```

#### Recommended Solution

**Configure Retry Limits**

```typescript
// workers/worker.ts
new Worker<PostQueueJob>(
  'postQueue',
  async (job: Job<PostQueueJob>) => {
    const { type, postId } = job.data;

    try {
      if (type === 'index' || type === 'update') {
        const embeddingId = await indexPost(post);
        return { success: true, embeddingId };
      }
    } catch (error) {
      console.error(`Job failed (attempt ${job.attemptsMade}):`, error);

      // If permanent error, don't retry
      if (isPermanentError(error)) {
        console.error(`Permanent failure for post ${postId}, giving up`);
        await markPostAsUnindexable(postId);
        return { success: false, reason: 'permanent_error' };
      }

      throw error; // Retry for transient errors
    }
  },
  {
    connection: getRedisQueue(),
    concurrency: 5,

    // NEW: Retry configuration
    settings: {
      maxRetriesPerRequest: 3, // Try 3 times max
      retryProcessDelay: 5000, // Wait 5s between retries
    },
  },
);

function isPermanentError(error: any): boolean {
  // Errors that won't be fixed by retrying
  return (
    error.message.includes('Empty text') || // No content
    error.message.includes('Post not found') || // Deleted
    error.message.includes('Invalid content') // Malformed
  );
}

async function markPostAsUnindexable(postId: number) {
  await prisma.post.update({
    where: { id: postId },
    data: { embeddingId: 'FAILED' }, // Mark as attempted but failed
  });
}
```

**Dead Letter Queue**

```typescript
// For jobs that fail after all retries
const failedQueue = new Queue('postQueue:failed', {
  connection: getRedisQueue(),
});

// In worker:
failedQueue.add('failed-job', {
  originalJob: job.data,
  attempts: job.attemptsMade,
  error: error.message,
  timestamp: new Date(),
});
```

#### Benefits

- ✅ Don't waste resources on unfixable jobs
- ✅ Clear distinction: temporary vs permanent failures
- ✅ Admin dashboard can show failed jobs
- ✅ Prevents queue from filling with dead jobs

---

## ✅ Fixed Issues

### [No fixed issues yet]

---

## 📋 Quick Reference

### Priority Levels

- 🔴 **Critical**: Security, data loss, major bugs
- 🟡 **Important**: Code quality, maintainability, performance
- 🟢 **Nice-to-have**: Refactoring, optimizations, polish
- ✅ **Fixed**: Resolved and deployed

### How to Add New Issues

1. Choose priority level (🔴/🟡/🟢)
2. Add issue number sequentially
3. Include: Problem, Solution, Files Affected, Effort Estimate
4. Reference code snippets when helpful

### Template for New Issues

```markdown
### Issue #X: [Title]

**Discovered**: [Date]  
**Status**: [Priority] [Description]

#### Problem

[What's wrong?]

#### Current State

[How does it work now?]

#### Recommended Solution

[What should be done?]

#### Files Affected

- [file1.ts]
- [file2.ts]

#### Effort Estimate

- **Time**: [estimate]
- **Risk**: [Low/Medium/High]

---
```

---

**Last Updated**: December 29, 2025  
**Total Issues**: 10 (1 Critical, 3 Important, 6 Nice-to-have)  
**Total Fixed**: 0

---

## Summary: AI System Weaknesses & Improvements

### Critical Path (Must Fix)

1. **Content Moderation** (Issue #1) - 🔴 Security risk
2. **Prompt Duplication** (Issue #2) - 🟡 Maintenance debt

### High Impact (Should Fix Soon)

3. **Rate Limiting** (Issue #3) - 🟡 Cost control
4. **Response Validation** (Issue #5) - 🟡 Quality & stability
5. **Background Worker Retries** (Issue #10) - 🟡 Resource waste

### Performance Optimizations (Nice-to-Have)

6. **Caching** (Issue #4) - 🟢 Speed & cost savings
7. **Monitoring** (Issue #6) - 🟢 Observability
8. **Temperature Tuning** (Issue #7) - 🟢 Output quality
9. **Prompt Versioning** (Issue #8) - 🟢 A/B testing
10. **Semantic Deduplication** (Issue #9) - 🟢 Content quality

### Implementation Priority

```
WEEK 1 (Critical):
  Day 1-2: Content moderation (Issue #1)
  Day 3: Rate limiting basic (Issue #3)
  Day 4-5: Response validation + fallbacks (Issue #5)

WEEK 2 (Important):
  Day 1-2: Consolidate prompts (Issue #2)
  Day 3: Worker retry limits (Issue #10)
  Day 4-5: Caching layer (Issue #4)

WEEK 3+ (Nice-to-Have):
  - Monitoring & analytics (Issue #6)
  - Temperature optimization (Issue #7)
  - Prompt versioning (Issue #8)
  - Semantic deduplication (Issue #9)
```

### Effort Estimates

| **Issue**               | **Impact** | **Effort** | **Priority** |
| ----------------------- | ---------- | ---------- | ------------ |
| #1 Content Moderation   | Critical   | 2 days     | P0           |
| #2 Prompt Consolidation | High       | 0.5 days   | P1           |
| #3 Rate Limiting        | High       | 1 day      | P0           |
| #4 Caching              | Medium     | 2 days     | P2           |
| #5 Response Validation  | High       | 2 days     | P1           |
| #6 Monitoring           | Low        | 3 days     | P3           |
| #7 Temperature Tuning   | Low        | 0.5 days   | P3           |
| #8 Prompt Versioning    | Low        | 1 day      | P3           |
| #9 Deduplication        | Low        | 2 days     | P3           |
| #10 Worker Retry Limits | Medium     | 1 day      | P1           |
