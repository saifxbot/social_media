import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { moderateContent, moderateContentBatch, logModerationEvent } from '@/lib/contentModeration';
import { checkSacredTextSafeguard } from '@/lib/moderation/sacredSafeguard';
import { generatePostSignature } from '@/lib/moderation/postVerificationSignature';
import { transformThoughtToIslamicPosts, TransformThoughtResponse } from '@/lib/aiThoughtTransformer';
import { checkAndHandleRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    if (!user) {
      return NextResponse.json<TransformThoughtResponse>(
        { success: false, variations: [], error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const rateLimitError = await checkAndHandleRateLimit(user.id, 'ai-transform-thought');
    if (rateLimitError) return rateLimitError;

    const body = await req.json();
    const thought = (body.thought || body.content || body.text || '').trim();

    if (!thought) {
      return NextResponse.json<TransformThoughtResponse>(
        { success: false, variations: [], error: 'Please enter your thoughts to transform.' },
        { status: 400 },
      );
    }

    // 1. Check if the thought is an authentic Sacred Scripture quote (Quran/Hadith)
    const scriptureCheck = await checkSacredTextSafeguard(thought);
    if (scriptureCheck.isSacred) {
      const { signature, timestamp } = generatePostSignature(user.id, thought);
      return NextResponse.json<TransformThoughtResponse>({
        success: true,
        isScripture: true,
        variations: [
          {
            id: `scripture_${timestamp}`,
            style: 'Reflective & Inspiring',
            styleKey: 'reflective',
            text: thought,
            hashtags: ['#Quran', '#Hadith', '#IslamicWisdom'],
            signature,
            timestamp,
          },
        ],
      });
    }

    // 2. Moderate the raw thought input
    const inputModeration = await moderateContent(thought);
    if (!inputModeration.allowed) {
      logModerationEvent(user.id, 'thought-transform-rejected', thought, inputModeration);
      return NextResponse.json<TransformThoughtResponse>(
        {
          success: false,
          variations: [],
          guidanceMessage:
            'The Prophet ﷺ said: "Whoever believes in Allah and the Last Day, let him speak good or remain silent." Please rephrase your thoughts with respectful Islamic manners (Adab).',
          error: 'Content does not meet Islamic community values.',
        },
        { status: 422 },
      );
    }

    // 3. Generate 3 Islamic Variations
    const rawVariations = await transformThoughtToIslamicPosts(thought, user.id);

    // 4. Safety moderation on all AI outputs
    const texts = rawVariations.map((v) => v.text);
    const outputModerations = await moderateContentBatch(texts);

    const safeVariations = rawVariations.filter((_, idx) => outputModerations[idx]?.allowed !== false);

    if (safeVariations.length === 0) {
      return NextResponse.json<TransformThoughtResponse>(
        {
          success: false,
          variations: [],
          error: 'Unable to generate suitable Islamic variations. Please try wording your thoughts differently.',
        },
        { status: 422 },
      );
    }

    return NextResponse.json<TransformThoughtResponse>({
      success: true,
      variations: safeVariations,
    });
  } catch (error) {
    console.error('[Transform Thought API] Error:', error);
    return NextResponse.json<TransformThoughtResponse>(
      {
        success: false,
        variations: [],
        error: 'Failed to transform thought. Please try again.',
      },
      { status: 500 },
    );
  }
}
