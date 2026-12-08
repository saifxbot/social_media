import { generateText } from '@/lib/aiGenerate';
import { getServerUser } from '@/lib/getServerUser';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractJsonArray } from '@/lib/extractJsonArray';
import { AI_PROMPTS, AI_MAX_TOKENS, AI_TEMPERATURES } from '@/lib/aiPrompts';
import {
  moderateContent,
  moderateContentBatch,
  getModerationErrorMessage,
  logModerationEvent,
} from '@/lib/contentModeration';
import { checkAndHandleRateLimit } from '@/lib/rateLimit';
import { validateAIResponse, logValidationFailure } from '@/lib/aiValidation';
import { getFallbackPosts, getFallbackHashtags, getFallbackImprovement } from '@/lib/aiFallbacks';

const postAISchema = z.object({
  mode: z.enum(['generate', 'rewrite', 'summarize', 'improve', 'hashtags']),
  tags: z.array(z.string()).optional(),
  category: z.string().optional(),
  content: z.string().optional(),
  tone: z.enum(['funnier', 'professional', 'emotional', 'concise', 'engaging']).optional(),
});

export async function POST(request: Request) {
  const [user] = await getServerUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Rate limiting: Check if user has exceeded limits
  const rateLimitError = await checkAndHandleRateLimit(user.id, 'post-generate');
  if (rateLimitError) return rateLimitError;

  try {
    const body = await request.json();
    const params = postAISchema.parse(body);

    // Validate required fields based on mode
    if (params.mode === 'generate' && (!params.tags || !params.category)) {
      return NextResponse.json({ error: 'tags and category are required for generate mode' }, { status: 400 });
    }
    if (params.mode === 'rewrite' && (!params.content || !params.tone)) {
      return NextResponse.json({ error: 'content and tone are required for rewrite mode' }, { status: 400 });
    }
    if (['summarize', 'improve', 'hashtags'].includes(params.mode) && !params.content) {
      return NextResponse.json({ error: `content is required for ${params.mode} mode` }, { status: 400 });
    }

    // Build prompt based on mode
    let promptContent = '';
    switch (params.mode) {
      case 'generate':
        promptContent = AI_PROMPTS.generate(params.category!, params.tags!);
        break;
      case 'rewrite':
        promptContent = AI_PROMPTS.rewrite(params.content!, params.tone!);
        break;
      case 'summarize':
        promptContent = AI_PROMPTS.summarize(params.content!);
        break;
      case 'improve':
        promptContent = AI_PROMPTS.improve(params.content!);
        break;
      case 'hashtags':
        promptContent = AI_PROMPTS.hashtags(params.content!);
        break;
    }

    let response = '';
    try {
      response = await generateText({
        content: promptContent,
        max_tokens: AI_MAX_TOKENS[params.mode],
        temperature: AI_TEMPERATURES[params.mode],
        action: params.mode, // Pass mode for cache TTL calculation
      });
    } catch (genError) {
      console.warn(`[AI Generate] generateText failed for mode "${params.mode}", switching to fallback content:`, genError);
      response = '';
    }

    // Handle array responses (generate, hashtags)
    if (params.mode === 'generate' || params.mode === 'hashtags') {
      let items: string[];

      if (!response) {
        if (params.mode === 'generate') {
          items = getFallbackPosts(params.category, 5);
        } else {
          items = getFallbackHashtags(7);
        }
      } else {
        // Validate AI response format
        const validation = validateAIResponse(response, {
          format: 'json_array',
          arrayMinCount: params.mode === 'generate' ? 3 : 3, // At least 3 items
          minLength: 10,
          maxLength: 500,
          contentRules: {
            noUrls: true,
            noEmails: true,
            noPhone: true,
            maxEmojis: 5,
            allowEmpty: false,
          },
        });

        // Use fallback if validation fails
        if (!validation.valid) {
          logValidationFailure(`post-generate-${params.mode}`, response, validation);
          console.warn(`AI validation failed for ${params.mode}, using fallback content`);

          if (params.mode === 'generate') {
            items = getFallbackPosts(params.category, 5);
          } else {
            items = getFallbackHashtags(7);
          }
        } else {
          items = validation.parsedArray || [];
        }
      }

      // Content moderation: Batch check all items at once (1 API call instead of N)
      const moderationResults = await moderateContentBatch(items);

      const moderatedItems: string[] = [];
      items.forEach((item, index) => {
        const moderation = moderationResults[index];
        if (moderation.allowed) {
          moderatedItems.push(item);
        } else {
          logModerationEvent(user.id, `post-generate-${params.mode}`, item, moderation);
          console.warn('[Moderation] Filtered AI-generated item:', moderation.reason);
        }
      });

      if (moderatedItems.length === 0) {
        return NextResponse.json(
          {
            error: 'All generated content was filtered. Please try different inputs.',
          },
          { status: 400 },
        );
      }

      return NextResponse.json(
        {
          result: params.mode === 'generate' ? moderatedItems.slice(0, 5) : moderatedItems.slice(0, 7),
          mode: params.mode,
        },
        { status: 200 },
      );
    }

    // Handle text responses (rewrite, summarize, improve)
    // Validate AI response
    const validation = validateAIResponse(response, {
      minLength: 10,
      maxLength: 1000,
      format: 'text',
      contentRules: {
        noUrls: true,
        noEmails: true,
        noPhone: true,
        maxEmojis: 10,
      },
    });

    let finalResult = response;

    // Use fallback if validation fails
    if (!validation.valid) {
      logValidationFailure(`post-generate-${params.mode}`, response, validation);
      console.warn(`AI validation failed for ${params.mode}, using fallback`);
      finalResult = getFallbackImprovement(params.content || '');
    } else {
      finalResult = validation.sanitized as string;
    }

    // Content moderation: Check AI output
    const moderation = await moderateContent(finalResult);
    if (!moderation.allowed) {
      logModerationEvent(user.id, `post-generate-${params.mode}`, finalResult, moderation);
      return NextResponse.json(
        {
          error: 'The AI generated content that does not meet our community guidelines. Please try different inputs.',
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        result: finalResult.trim(),
        mode: params.mode,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid request body', details: error.errors }, { status: 400 });
    }

    console.error('Post AI error:', error);
    return NextResponse.json({ error: 'Failed to process AI request' }, { status: 500 });
  }
}
