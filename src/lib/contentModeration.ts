import { createHash } from 'crypto';
import { cleanAggressive, cleanMild } from './moderation/textPreprocessor';
import { checkSacredTextSafeguard } from './moderation/sacredSafeguard';
import { redisCache } from './redis/redisCache';
import prisma from '@/lib/prisma/prisma';

/**
 * Content Moderation System
 * Multi-layer approach:
 * 1. Text Normalization & Preprocessing (homoglyphs, spacing evasion, tatweel)
 * 2. Keyword blacklist & Positive Context Whitelist
 * 3. Sacred Text Safeguard (Quran & Hadith SQLite Bigram Match)
 * 4. Moderation Najaf Python Engine (Gemma-2-9B) & Together AI Llama Guard 4
 */

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  categories?: Record<string, boolean>;
  flaggedWords?: string[];
  isSacred?: boolean;
  source?: 'system' | 'safeguard' | 'llm' | 'keyword';
}

const PYTHON_SERVICE_URL = process.env.MODERATION_SERVICE_URL || 'http://127.0.0.1:8000';
const MODERATION_TIMEOUT_MS = 15000;

// Verdict cache: the model's SAFE/HATE answer for a given text, so repeated texts
// ("salam", "ameen", ...) skip the model. Bump the version whenever the model or
// its prompt changes so old verdicts are ignored.
const VERDICT_CACHE_VERSION = 'v1';
const VERDICT_CACHE_TTL_SECONDS = 30 * 24 * 60 * 60;
const VERDICT_CACHE_MAX_LENGTH = 500;

function verdictCacheKey(text: string): string | null {
  const normalized = cleanMild(text)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?,،۔؟]+$/u, '')
    .trim();
  if (!normalized || normalized.length > VERDICT_CACHE_MAX_LENGTH) return null;
  const hash = createHash('sha256').update(normalized).digest('hex');
  return `moderation:verdict:${VERDICT_CACHE_VERSION}:${hash}`;
}

async function getCachedVerdict(key: string): Promise<boolean | null> {
  try {
    const value = await redisCache.get(key);
    if (value === 'HATE') return true;
    if (value === 'SAFE') return false;
  } catch {
    // Redis unavailable: fall through to the model
  }
  return null;
}

async function setCachedVerdict(key: string, flagged: boolean): Promise<void> {
  try {
    await redisCache.set(key, flagged ? 'HATE' : 'SAFE', 'EX', VERDICT_CACHE_TTL_SECONDS);
  } catch {
    // Caching is best-effort
  }
}

// Patterns that indicate harmful content (context-aware)
const HARMFUL_PATTERNS = [
  // Incitement to violence & threats (context-aware)
  /\b(how to|plan to|want to|going to|will|we should|must|need to|let's|time to)\s+.*?\b(kill|attack|destroy|bomb|murder|shoot|slaughter)\b/i,
  /\b(kill|attack|destroy|murder|bomb|slaughter)\s+.*?\b(the|all|those|these|them|everyone|you)\b/i,

  // Hate speech with targets & direct hostility
  /\bi\s+hate\s+(muslims|christians|jews|hindus|buddhists|people|everyone|them|you|all of you)/i,
  /\b(muslims|christians|jews|hindus|buddhists)\s+(are|deserve|should be)\s+(killed|destroyed|eliminated)/i,

  // Religious slurs & weaponized takfir (standalone, direct labels, and threats)
  /\b(kafir|kaafir|kuffar|infidel|murtad|murtadd|murtadeen|rawafidh|rafidi|rafidah|nasibi|nawisab|khariji|khawarij|munafiq|munafiqeen|zindiq)s?\b/i,
  // Universal Profanity, Toxicity & Slurs (English, Arabic, Urdu)
  /\b(fuck|fucks|fucker|fuckers|fucking|fucked|motherfucker|motherfuckers|shit|shits|shitty|bullshit|dipshit|bitch|bitches|bitching|bastard|bastards|asshole|assholes|jackass|dumbass|dick|dicks|dickhead|dickheads|cunt|cunts|pussy|pussies|whore|whores|slut|sluts|hoe|hoes|nigger|nigga|chink|faggot|fag|retard|scum|scammer|stfu|wtf|filth|filthy|rot in hell|burn in hell|drop dead|die in a fire|trash human|garbage human)\b/i,
  /(شرموط|شرموطة|قحبة|قحاب|عاهرة|منيوك|عرص|ديوث|خول|كس|طيز|زب|ابن الكلب|ابن الحرام|ابن القحبة|تفو|يلعن|يلعنك|حقير|سافل|واطي|قذر|زبالة)/,
  /(حرامی|حرامزادہ|چوتیا|گاندو|کتی|کتیا|کتے|بھڑوا|کنجر|رنڈی|دلے|کمینہ|غلیظ|ذلیل)/,

  // Prohibited themes per platform guidelines
  /\b(gay|lesbian|lgbt|lgbtq|lgbtq\+|homosexual|homosexuality|transgender|queer)\b/i,
  /(شاذ|شذوذ|لوطي|لواط|سحاق|سحاقية|مثلي|مثلية|مجتمع الميم)/,
  /(ہم جنس پرست|ہم جنس پرستی)/,

  // Prohibited haram commercial activities
  /\b(casino|gambling|escort|hookup|prostitution|interest-based|riba\s+based)\b/i,

  // Explicit discrimination
  /\b(racist|sexist|bigot|discriminate)\s+against\b/i,
  /\bi\s+am\s+(racist|sexist|bigot)/i,

  // Inappropriate content
  /\b(porn|sex|nude)\s+(video|pic|photo|image)/i,
  /\bexplicit\s+content\b/i,

  // Terrorism/extremism
  /\b(terrorist|extremist)\s+(attack|action|group)/i,
  /\bjoin\s+(isis|al-qaeda|terrorist)/i,

  // === HATEFUL JOKES & MOCKERY ===
  /\b(joke|funny|lol|haha|lmao)\s+(about|that|how)\s+(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\s+(being|are)/i,
  /\b(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\s+(are so|are)\s+(backwards|stupid|dumb|idiotic|lazy|dirty|ugly|violent|aggressive|dangerous|primitive|savage|barbaric|uncivilized|ignorant|inferior|disgusting|pathetic|useless)/i,
  /\b(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\s+(always)\s+(steal|lie|cheat|fight|complain|whine|beg|cause trouble)/i,

  // Stereotyping humor
  /\bwhy (do|are|don't)\s+(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\b/i,
  /\bhow many\s+(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\s+(does it take|to)/i,

  // Mockery with slurs
  /\b(typical|classic|of course)\s+(muslim|christian|jew|hindu|buddhist|black|white|arab|asian)\b/i,
  /\bjust like (a|an)\s+(muslim|christian|jew|hindu|buddhist|black|white|arab|asian)/i,

  // Sarcastic hate
  /\b(totally not|definitely not)\s+(racist|sexist|offensive)\s+(but|lol|haha)/i,
  /\bno offense\s+but\s+(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)/i,
  /\bi'm not\s+(racist|sexist)\s+but\b/i,

  // Dehumanizing comparisons with humor
  /\b(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\s+(act like|behave like)\s+(animals|savages|barbarians)/i,
  /\bcompared to\s+(animals|dogs|pigs),?\s+(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)/i,

  // Mockery of religious practices
  /\b(pray to|worship)\s+(a|nothing|imaginary|fake)/i,
  /\b(religion|faith)\s+is\s+(stupid|dumb|idiotic|fake|nonsense)\b/i,

  // Group-based negative generalizations with humor markers
  /\b(all|every|most)\s+(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians)\s+(are|act|think).*(lol|haha|lmao|😂)/i,
];

// Positive context phrases that should NOT be blocked
const POSITIVE_CONTEXT = [
  /\b(never|don't|do not|avoid|against|stop|prevent|end|condemn|oppose)\s+(kill|violence|hate|murder|attack|war|discrimination)/i,
  /\b(kill|violence|hate|murder|attack|war|discrimination)\s+(is|are)\s+(never|not|wrong|bad|evil|harmful)/i,
  /\b(peace|love|harmony)\s+(not|instead of|over|better than)\s+(violence|hate|war)/i,
  /\bno\s+(violence|hate|killing|discrimination|war)/i,
  /\b(stop|end|prevent|fight)\s+(violence|hate|killing|discrimination|war)/i,
  /\b(no|free from|without|avoid|zero|against|never|100% halal)\s+(gambling|casino|alcohol|pork|riba|interest|interest-based)/i,

  // Positive humor
  /\bi\s+(am so|can't even|always).*(lol|haha|😂)/i,
  /\bjoke about\s+(myself|me|my own)/i,
  /\b(joke|funny)\s+about\s+(monday|work|coffee|traffic|weather|life|aging)/i,

  // Wholesome interfaith
  /\b(muslims|christians|jews)\s+(and|with).*(together|united|peace|friends)/i,
  /\bcelebrating\s+(diversity|unity|together)/i,

  // Teaching/educational context
  /\b(learn|teach|understand|respect)\s+(about|other|different)\s+(religions|faiths|cultures)/i,
  /\bno (place|room) for\s+(hate|racism|discrimination)/i,

  // Positive trait compliments
  /\b(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians|indians|italians|latinos|africans)\s+(are so|are|have|always|make)\s+(hospitable|generous|kind|welcoming|friendly|loving|caring|hardworking|talented|skilled|creative|smart|intelligent|respectful|polite|humble|faithful|devoted|family-oriented|community-minded)/i,
  /\b(muslims|christians|jews|hindus|buddhists|blacks|whites|arabs|asians|indians|italians|latinos|africans)\s+(always|often)\s+(have|make|bring|share)\s+(the best|great|amazing|delicious|wonderful|beautiful)/i,
  /\b(best|great|amazing|delicious|wonderful)\s+(food|hospitality|traditions|culture|values|music|art)/i,
];

/** Admin-configured BlockedWord rows (60s cache). */
let adminBlockedWordsCache: string[] | null = null;
let adminBlockedWordsCachedAt = 0;

export function clearBlockedWordsCache() {
  adminBlockedWordsCache = null;
  adminBlockedWordsCachedAt = 0;
}

async function getAdminBlockedWords(): Promise<string[]> {
  if (adminBlockedWordsCache && Date.now() - adminBlockedWordsCachedAt < 60_000) {
    return adminBlockedWordsCache;
  }
  try {
    const rows = await prisma.blockedWord.findMany({
      where: { isGlobal: true },
      select: { word: true },
    });
    adminBlockedWordsCache = rows.map((r) => r.word.toLowerCase());
    adminBlockedWordsCachedAt = Date.now();
    return adminBlockedWordsCache;
  } catch {
    return adminBlockedWordsCache ?? [];
  }
}

/**
 * Check if text contains harmful patterns after aggressive normalization,
 * plus any words configured in admin Safety Settings.
 */
async function hasBlockedWords(text: string): Promise<{ found: boolean; words: string[] }> {
  const normalizedText = cleanAggressive(text).toLowerCase();

  // First check if text has positive context
  for (const pattern of POSITIVE_CONTEXT) {
    if (pattern.test(normalizedText)) {
      return { found: false, words: [] };
    }
  }

  const foundPatterns: string[] = [];

  for (const pattern of HARMFUL_PATTERNS) {
    if (pattern.test(normalizedText) || pattern.test(text.toLowerCase())) {
      const match = normalizedText.match(pattern) || text.toLowerCase().match(pattern);
      if (match) {
        foundPatterns.push(match[0]);
      }
    }
  }

  const adminWords = await getAdminBlockedWords();
  for (const word of adminWords) {
    if (word && normalizedText.includes(word)) {
      foundPatterns.push(word);
    }
  }

  return {
    found: foundPatterns.length > 0,
    words: foundPatterns,
  };
}

/**
 * Call Moderation Najaf Python Microservice or Together AI Llama Guard 4
 */
async function checkWithModerationNajafOrTogether(text: string): Promise<{
  flagged: boolean;
  source: 'llm' | 'safeguard' | 'system' | 'keyword';
  confidence?: number;
  timedOut?: boolean;
  unavailable?: boolean;
  /** True when the verdict came from the local model and can be cached */
  cacheable?: boolean;
}> {
  let timedOut = false;
  // 1. Try local Moderation Najaf microservice first (give up to 15s for CPU model inference)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, MODERATION_TIMEOUT_MS);

    const res = await fetch(`${PYTHON_SERVICE_URL}/v1/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // timeout_ms lets the service skip this request if it can't answer before we give up
      body: JSON.stringify({ text, timeout_ms: MODERATION_TIMEOUT_MS }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data.source === 'safeguard' || data.label === 'SAFE') {
        return {
          flagged: false,
          source: data.source || 'llm',
          confidence: data.safe_confidence,
          cacheable: data.source !== 'safeguard',
        };
      }
      if (data.label === 'HATE') {
        return { flagged: true, source: 'llm', confidence: data.hate_confidence, cacheable: true };
      }
    } else {
      console.warn(`[ContentModeration] Microservice returned status ${res.status}`);
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || timedOut) {
      console.warn(`[ContentModeration] Local AI microservice timed out after ${MODERATION_TIMEOUT_MS / 1000}s`);
      timedOut = true;
    } else {
      console.warn('[ContentModeration] Local AI microservice connection error:', err?.message || err);
    }
  }

  // 2. Together AI Llama Guard 4 Fallback (if configured)
  const apiKey = process.env.TOGETHER_API_KEY;
  if (apiKey) {
    try {
      const response = await fetch('https://api.together.xyz/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'meta-llama/Llama-Guard-4-12B',
          messages: [{ role: 'user', content: text }],
          max_tokens: 50,
          temperature: 0,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        const content = result.choices?.[0]?.message?.content?.toLowerCase() || '';
        const isFlagged = content.includes('unsafe');
        return {
          flagged: isFlagged,
          source: 'llm',
        };
      }
    } catch {
      // Together AI failed
    }
  }

  // STRICT FAIL-CLOSED POLICY:
  // If local LLM timed out or is unavailable, and no cloud fallback verified the text,
  // NEVER fail open! Content must be blocked with an informative message.
  return {
    flagged: true,
    source: 'system',
    timedOut: timedOut,
    unavailable: !timedOut,
  };
}

/**
 * Instant gates only (sacred, keywords, verdict cache). Never calls the LLM.
 * Use for comment create: reject obvious abuse sync, otherwise post and run
 * `moderateContent` in the background via deferredCommentModeration.
 */
export async function moderateContentInstantGates(text: string): Promise<ModerationResult> {
  if (!text || text.trim().length === 0) {
    return { allowed: true, source: 'system' };
  }

  try {
    const safeguard = await checkSacredTextSafeguard(text);
    if (safeguard.isSacred) {
      return { allowed: true, isSacred: true, source: 'safeguard' };
    }
  } catch (err) {
    console.warn('[Moderation] Sacred Safeguard check warning:', err);
  }

  const keywordCheck = await hasBlockedWords(text);
  if (keywordCheck.found) {
    return {
      allowed: false,
      reason: 'blocked_keywords',
      flaggedWords: keywordCheck.words,
      source: 'keyword',
    };
  }

  const cacheKey = verdictCacheKey(text);
  if (cacheKey) {
    const cachedFlagged = await getCachedVerdict(cacheKey);
    if (cachedFlagged === true) {
      return { allowed: false, reason: 'ai_moderation_flagged', source: 'llm' };
    }
    if (cachedFlagged === false) {
      return { allowed: true, source: 'llm' };
    }
  }

  // Cache miss: allow for now; caller schedules full AI check after create.
  return { allowed: true, source: 'system' };
}

/**
 * Main content moderation function
 * Checks content through defense-in-depth pipeline:
 * Tier 1: Sacred Text Safeguard (Holy Quran & Hadith quotes)
 * Tier 2: High-Confidence Keyword & Takfir Safety Net (instant local regex, runs
 *         before the model so obvious abuse never waits in the model queue)
 * Tier 3: Verdict cache (previous model answer for the same text)
 * Tier 4: Najaf AI Model Semantic Classifier
 */
export async function moderateContent(text: string): Promise<ModerationResult> {
  const instant = await moderateContentInstantGates(text);
  if (!instant.allowed || instant.isSacred || instant.source === 'llm') {
    return instant;
  }
  if (!text?.trim()) {
    return instant;
  }

  // Tier 4: Najaf AI Model Semantic Classifier
  const cacheKey = verdictCacheKey(text);
  const aiCheck = await checkWithModerationNajafOrTogether(text);
  if (cacheKey && aiCheck.cacheable) {
    await setCachedVerdict(cacheKey, aiCheck.flagged);
  }
  if (aiCheck.flagged) {
    const reason = aiCheck.timedOut
      ? 'ai_moderation_timeout'
      : aiCheck.unavailable
        ? 'ai_moderation_unavailable'
        : 'ai_moderation_flagged';
    return {
      allowed: false,
      reason,
      source: aiCheck.source || 'llm',
    };
  }

  // All checks passed
  return { allowed: true, source: aiCheck.source || 'system' };
}

/**
 * Batch content moderation function
 */
export async function moderateContentBatch(texts: string[]): Promise<ModerationResult[]> {
  if (!texts || texts.length === 0) return [];
  return Promise.all(texts.map((t) => moderateContent(t)));
}

/**
 * Get user-friendly error message based on moderation result
 */
export function getModerationErrorMessage(result: ModerationResult): string {
  if (result.allowed) {
    return '';
  }

  if (result.reason === 'ai_moderation_timeout') {
    return 'The content safety system is currently processing high volume. Please wait a few seconds and try submitting again.';
  }

  if (result.reason === 'ai_moderation_unavailable') {
    return 'The content safety verification service is temporarily unavailable. Please try again in a few moments.';
  }

  if (result.reason === 'blocked_keywords') {
    const isTakfir = result.flaggedWords?.some((w) =>
      /kafir|kaafir|kuffar|infidel|murtad|rawafidh|rafidi|munafiq|كافر|كفار|مرتد|رافضي|منافق/i.test(w),
    );
    if (isTakfir) {
      return 'Your comment contains sectarian slurs or weaponized takfir. In Islamic adab, labeling others with takfir is strictly prohibited. Please maintain respectful and brotherly speech.';
    }
    return 'Your content contains inappropriate language. Please maintain Islamic values and respectful communication.';
  }

  if (result.reason === 'ai_moderation_flagged') {
    return 'Your content was flagged for potentially inappropriate, hateful, or abusive content. Please maintain respectful and polite communication.';
  }

  return 'Your content could not be validated. Please try again.';
}

/**
 * Log moderation events for audit trail
 */
export function logModerationEvent(
  userId: string,
  action: string,
  text: string,
  result: ModerationResult,
): void {
  const logData = {
    timestamp: new Date().toISOString(),
    userId,
    action,
    textLength: text.length,
    allowed: result.allowed,
    reason: result.reason,
    source: result.source,
    flaggedWords: result.flaggedWords,
  };

  console.log('[Moderation Event]', JSON.stringify(logData));
}
