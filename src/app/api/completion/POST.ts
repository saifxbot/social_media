import { generateText } from '@/lib/aiGenerate';
import { getServerUser } from '@/lib/getServerUser';
import { postCompletionSchema } from '@/lib/validations/post';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { checkAndHandleRateLimit } from '@/lib/rateLimit';
import { validateAIResponse, logValidationFailure } from '@/lib/aiValidation';
import { getFallbackCompletion } from '@/lib/aiFallbacks';
import { AI_TEMPERATURES } from '@/lib/aiPrompts';

export async function POST(request: Request) {
  const [user] = await getServerUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Rate limiting: Check if user has exceeded limits
  const rateLimitError = await checkAndHandleRateLimit(user.id, 'ai-completion');
  if (rateLimitError) return rateLimitError;

  try {
    const body = await request.json();
    const { content } = postCompletionSchema.parse(body);

    const promptContent = `You are a text completion assistant for an Islamic social media platform.
    Complete the following post naturally and briefly (1-2 sentences max).
    Maintain Islamic values and etiquette.
    Only return the completion text, nothing else.
    Post to complete: "${content}"`;
    const max_tokens = 100;

    // length check should be in frontend debounce layer
    const completion = await generateText({
      content: promptContent,
      max_tokens,
      temperature: AI_TEMPERATURES.completion,
      action: 'completion', // Pass action for cache TTL calculation
    });

    // Validate AI response
    const validation = validateAIResponse(completion, {
      minLength: 3,
      maxLength: 200,
      format: 'text',
      contentRules: {
        noUrls: true,
        noEmails: true,
        noPhone: true,
        maxEmojis: 3,
      },
    });

    let finalCompletion = completion;

    // Use fallback if validation fails
    if (!validation.valid) {
      logValidationFailure('completion', completion, validation);
      console.warn('AI validation failed for completion, using fallback');
      finalCompletion = getFallbackCompletion();
    } else {
      finalCompletion = validation.sanitized as string;
    }

    return NextResponse.json({ completion: finalCompletion }, { status: 200 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: 'Invalid request body', details: error.errors }, { status: 400 });
    }

    console.error('Completion error:', error);
    return NextResponse.json({ error: 'Failed to generate completion' }, { status: 500 });
  }
}
